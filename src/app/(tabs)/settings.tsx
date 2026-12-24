import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { TapPressable } from '@/components/TapPressable';
import { type ConfirmTvInfo, ConfirmTvModal } from '@/components/ConfirmTvModal';
import { discoverTvs } from '@/discovery/discover';
import type { FoundTv } from '@/discovery/types';
import { PinModal } from '@/components/PinModal';
import { NeedsPairingError, type TvDriver, TvError, WrongPinError } from '@/drivers/TvDriver';
import { createTvDriver } from '@/services';
import { useServices } from '@/ServicesProvider';
import { type AuthKind, type DriverKind, newClientId, type Settings } from '@/settings';
import { colors } from '@/theme';

const MAKER: Record<DriverKind, string> = { bravia: 'ソニー', mock: 'デモ' };

const AUTHS: { kind: AuthKind; label: string }[] = [
  { kind: 'pin', label: '番号で登録（かんたん）' },
  { kind: 'psk', label: '事前共有キー' },
];

const DRIVERS: { kind: DriverKind; label: string }[] = [
  { kind: 'bravia', label: 'ソニー BRAVIA' },
  { kind: 'mock', label: 'デモ（実機なし）' },
];

type Result = { ok: boolean; text: string } | null;

type ScanState =
  | { phase: 'idle' }
  | { phase: 'scanning'; done: number; total: number; found: FoundTv[] }
  | { phase: 'done'; found: FoundTv[] }
  | { phase: 'error'; text: string };

export default function SettingsScreen() {
  const { settings, ready } = useServices();
  if (!ready) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />;
  return <SettingsForm initial={settings} />;
}

function SettingsForm({ initial }: { initial: Settings }) {
  const { updateSettings, settings: saved } = useServices();
  const [draft, setDraft] = useState<Settings>(initial);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [scan, setScan] = useState<ScanState>({ phase: 'idle' });
  /** 登録前の確認待ち（確認画面に出す情報と、確認後に保存する設定） */
  const [pending, setPending] = useState<{
    info: ConfirmTvInfo;
    settings: Settings;
    tv: TvDriver;
    needsPin: boolean;
  } | null>(null);
  /** テレビ画面の番号の入力待ち */
  const [pinStep, setPinStep] = useState<{
    tv: TvDriver;
    settings: Settings;
    busy: boolean;
    error: string | null;
  } | null>(null);
  const cancelled = useRef(false);
  /** 直前に番号を申し込んだ相手。番号の表示中にやり直したとき、同じ申し込みを使い続けるため */
  const lastPairing = useRef<{ host: string; clientId: string; at: number } | null>(null);

  useEffect(
    () => () => {
      cancelled.current = true;
    },
    [],
  );

  const choose = (tv: FoundTv) => set({ driver: tv.driver, host: tv.host, model: tv.model });

  const startScan = async () => {
    cancelled.current = false;
    setResult(null);
    setScan({ phase: 'scanning', done: 0, total: 0, found: [] });
    try {
      const found = await discoverTvs({
        onProgress: (done, total) =>
          setScan((s) => (s.phase === 'scanning' ? { ...s, done, total } : s)),
        onFound: (tv) => setScan((s) => (s.phase === 'scanning' ? { ...s, found: [...s.found, tv] } : s)),
        isCancelled: () => cancelled.current,
      });
      if (cancelled.current) return;
      setScan({ phase: 'done', found });
      if (found.length === 1) choose(found[0]);
    } catch (e) {
      setScan({ phase: 'error', text: e instanceof TvError ? e.message : '探索に失敗しました' });
    }
  };

  const set = (patch: Partial<Settings>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setResult(null);
  };

  const fail = (e: unknown, fallback: string) =>
    setResult({ ok: false, text: e instanceof TvError ? e.message : fallback });

  const confirmInfo = (next: Settings, powerOn?: boolean, nextHint?: string): ConfirmTvInfo => ({
    maker: MAKER[next.driver],
    model: next.model,
    host: next.host.trim(),
    powerOn,
    nextHint,
    multipleFound: scan.phase === 'done' && scan.found.length > 1,
  });

  /** 接続を確かめてから設定を保存する（登録の最後の段階） */
  const finish = async (tv: TvDriver, next: Settings) => {
    await tv.connect();
    const s = await tv.getStatus();
    await tv.disconnect();
    const withModel = { ...next, model: tv.modelName ?? next.model };
    await updateSettings(withModel);
    setDraft(withModel);
    return s;
  };

  /**
   * 登録の流れ：
   * 1. 新しいテレビ（IPか機種名が前回と違う）なら、テレビ画面に何も出さずに機種名だけ取得して確認画面を出す
   *    （「はい」を押す前にテレビに番号が出ないように。識別できないドライバーは接続テストで代用）
   * 2. 前回と同じテレビなら接続テスト。登録が切れていれば確認画面へ
   * 3. 番号で登録する場合は、テレビ画面に出た4桁の番号を入力
   * 4. 最後に保存する
   */
  const saveAndTest = async () => {
    setBusy(true);
    setResult(null);
    const tv = createTvDriver(draft);
    try {
      const differs = (model?: string) =>
        draft.driver !== 'mock' &&
        (draft.driver !== saved.driver || draft.host.trim() !== saved.host.trim() || model !== saved.model);
      if (tv.identify && differs(draft.model)) {
        const { model } = await tv.identify();
        const next: Settings = { ...draft, model: model ?? draft.model };
        if (differs(next.model)) {
          setPending({
            settings: next,
            tv,
            needsPin: !!tv.startPairing,
            info: confirmInfo(
              next,
              undefined,
              draft.auth === 'pin' ? '「はい」を押すと、テレビ画面に4桁の番号が表示されます。' : undefined,
            ),
          });
          return;
        }
      }
      await tv.connect();
      const s = await tv.getStatus();
      await tv.disconnect();
      const next: Settings = { ...draft, model: tv.modelName ?? draft.model };
      const isNewTv =
        next.driver !== 'mock' &&
        (next.driver !== saved.driver || next.host.trim() !== saved.host.trim() || next.model !== saved.model);
      if (isNewTv) {
        setPending({ settings: next, tv, needsPin: false, info: confirmInfo(next, s.powerOn) });
        return;
      }
      await updateSettings(next);
      setDraft(next);
      setResult({ ok: true, text: `接続できました（電源 ${s.powerOn ? 'ON' : '待機中'}）` });
    } catch (e) {
      if (e instanceof NeedsPairingError && tv.startPairing) {
        // まだ登録されていない → 機種名を確認してから番号で登録
        const next: Settings = { ...draft, model: tv.modelName ?? draft.model };
        setPending({
          settings: next,
          tv,
          needsPin: true,
          info: confirmInfo(next, undefined, '「はい」を押すと、テレビ画面に4桁の番号が表示されます。'),
        });
        return;
      }
      fail(e, '接続に失敗しました');
    } finally {
      setBusy(false);
    }
  };

  /**
   * 番号で登録するための設定とドライバーを、新しい識別子で作る。
   * （前に登録した識別子のままだと、テレビが番号をすぐ取り消すため）
   */
  const freshPairing = (base: Settings, reuseRecent: boolean) => {
    const host = base.host.trim();
    const last = lastPairing.current;
    const recent = reuseRecent && last?.host === host && Date.now() - last.at < 60_000;
    const clientId = recent ? last.clientId : newClientId();
    if (!recent) lastPairing.current = { host, clientId, at: Date.now() };
    const settings: Settings = { ...base, clientId };
    return { settings, tv: createTvDriver(settings) };
  };

  const confirmRegister = async () => {
    if (!pending) return;
    const { info, needsPin } = pending;
    const usePin = needsPin && pending.settings.auth === 'pin';
    const { settings: next, tv } = usePin ? freshPairing(pending.settings, true) : pending;
    setPending(null);
    setBusy(true);
    try {
      if (needsPin && tv.startPairing) {
        const started = await tv.startPairing();
        if (started === 'pinShown') {
          setPinStep({ tv, settings: next, busy: false, error: null });
          return;
        }
      }
      await finish(tv, next);
      setResult({ ok: true, text: `${info.maker} ${info.model ?? ''} を登録しました` });
    } catch (e) {
      fail(e, '登録に失敗しました');
    } finally {
      setBusy(false);
    }
  };

  const cancelRegister = () => {
    setPending(null);
    setResult({
      ok: false,
      text: '登録しませんでした。一覧から別のテレビを選ぶか、IPアドレスを確認してください。',
    });
  };

  const submitPin = async (pin: string) => {
    if (!pinStep) return;
    const { tv, settings: next } = pinStep;
    const complete = tv.completePairing?.bind(tv);
    if (!complete) return;
    setPinStep({ ...pinStep, busy: true, error: null });
    try {
      await complete(pin);
      lastPairing.current = null;
    } catch (e) {
      // 番号の表示中に申し込み直すとテレビが登録を取り消すので、自動では出し直さない
      const error =
        e instanceof WrongPinError
          ? '番号が違うか、時間切れです。テレビに番号が出ていればもう一度入力し、消えていれば「番号を出し直す」を押してください。'
          : e instanceof TvError
            ? e.message
            : '登録に失敗しました';
      setPinStep({ tv, settings: next, busy: false, error });
      return;
    }
    setPinStep(null);
    setBusy(true);
    try {
      await finish(tv, next);
      setResult({ ok: true, text: `${MAKER[next.driver]} ${tv.modelName ?? next.model ?? ''} を登録しました` });
    } catch (e) {
      fail(e, '登録後の接続に失敗しました');
    } finally {
      setBusy(false);
    }
  };

  /** テレビの番号が消えてしまったとき */
  const renewPin = async () => {
    if (!pinStep) return;
    const { tv, settings: next } = freshPairing(pinStep.settings, false);
    const start = tv.startPairing?.bind(tv);
    if (!start) return;
    setPinStep({ tv, settings: next, busy: true, error: null });
    try {
      if ((await start({ renew: true })) === 'alreadyPaired') {
        setPinStep(null);
        await finish(tv, next);
        setResult({ ok: true, text: `${MAKER[next.driver]} ${tv.modelName ?? next.model ?? ''} を登録しました` });
        return;
      }
      setPinStep({
        tv,
        settings: next,
        busy: false,
        error: 'テレビに出た新しい番号を入力してください。出ていなければ、もう一度「番号を出し直す」を押してください。',
      });
    } catch (e) {
      setPinStep({ tv, settings: next, busy: false, error: e instanceof TvError ? e.message : '番号を出せませんでした' });
    }
  };

  const cancelPin = () => {
    setPinStep(null);
    setResult({ ok: false, text: '登録をキャンセルしました。テレビ画面の表示はしばらくすると消えます。' });
  };

  const isBravia = draft.driver === 'bravia';

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <ConfirmTvModal info={pending?.info ?? null} onConfirm={confirmRegister} onCancel={cancelRegister} />
      <PinModal
        // エラー（番号違い）のたびに作り直して入力欄を空にする
        key={pinStep ? `pin-open-${pinStep.error ?? ''}` : 'pin-closed'}
        visible={!!pinStep}
        model={pinStep?.settings.model}
        busy={pinStep?.busy ?? false}
        error={pinStep?.error ?? null}
        onSubmit={submitPin}
        onRenew={renewPin}
        onCancel={cancelPin}
      />
      <TapPressable
        onPress={startScan}
        disabled={scan.phase === 'scanning'}
        style={({ pressed }) => [styles.scanBtn, (pressed || scan.phase === 'scanning') && { opacity: 0.7 }]}
      >
        {scan.phase === 'scanning' ? (
          <View style={styles.scanRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.scanText}>
              テレビを探しています…{scan.total ? ` ${Math.round((scan.done / scan.total) * 100)}%` : ''}
            </Text>
          </View>
        ) : (
          <Text style={styles.scanText}>📡 テレビを自動で探す</Text>
        )}
      </TapPressable>

      {(scan.phase === 'scanning' || scan.phase === 'done') &&
        scan.found.map((tv) => {
          const selected = draft.host === tv.host && draft.driver === tv.driver;
          return (
            <TapPressable key={tv.host} onPress={() => choose(tv)} style={[styles.found, selected && styles.foundOn]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.foundTitle}>
                  {tv.maker} {tv.model ?? ''}
                </Text>
                <Text style={styles.foundSub}>{tv.host}</Text>
              </View>
              <Text style={[styles.foundPick, selected && { color: colors.accent }]}>{selected ? '✓ 選択中' : '選ぶ'}</Text>
            </TapPressable>
          );
        })}

      {scan.phase === 'done' && scan.found.length === 0 && (
        <Text style={styles.scanNote}>
          テレビが見つかりませんでした。次を確認してください：{'\n'}
          ・スマホとテレビが同じWi-Fi（同じルーター）につながっている{'\n'}
          ・テレビの［リモートコントロール機能］がオン（下の「テレビ側の準備」）{'\n'}
          ・iPhone の場合：設定 → プライバシーとセキュリティ → ローカルネットワーク で Expo Go がオン{'\n'}
          見つからない場合は下でIPアドレスを直接入力できます。
        </Text>
      )}
      {scan.phase === 'done' && scan.found.length > 1 && (
        <Text style={styles.scanNote}>
          複数のテレビが見つかりました。マンションの共用ネットワークなどでは他の部屋のテレビが表示されることがあります。機種名を見て、お手元のテレビを選んでください。
        </Text>
      )}
      {scan.phase === 'done' && scan.found.length > 0 && (
        <Text style={styles.scanNote}>選んだら、下の「接続テストして登録」を押してください。</Text>
      )}
      {scan.phase === 'error' && <Text style={[styles.scanNote, { color: colors.danger }]}>{scan.text}</Text>}

      <Text style={styles.label}>テレビの種類</Text>
      <View style={styles.segment}>
        {DRIVERS.map((d) => (
          <TapPressable
            key={d.kind}
            onPress={() => set({ driver: d.kind })}
            style={[styles.segBtn, draft.driver === d.kind && styles.segBtnOn]}
          >
            <Text style={[styles.segText, draft.driver === d.kind && styles.segTextOn]}>{d.label}</Text>
          </TapPressable>
        ))}
      </View>

      {isBravia && (
        <>
          <Text style={styles.label}>テレビのIPアドレス</Text>
          <TextInput
            value={draft.host}
            onChangeText={(host) => set({ host, model: undefined })}
            placeholder="例: 192.168.1.20"
            placeholderTextColor={colors.sub}
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Text style={styles.label}>登録方法</Text>
          <View style={styles.segment}>
            {AUTHS.map((a) => (
              <TapPressable
                key={a.kind}
                onPress={() => set({ auth: a.kind })}
                style={[styles.segBtn, draft.auth === a.kind && styles.segBtnOn]}
              >
                <Text style={[styles.segText, draft.auth === a.kind && styles.segTextOn]}>{a.label}</Text>
              </TapPressable>
            ))}
          </View>
          {draft.auth === 'psk' && (
            <>
              <Text style={styles.label}>事前共有キー</Text>
              <TextInput
                value={draft.psk}
                onChangeText={(psk) => set({ psk })}
                placeholder="テレビで設定したキー"
                placeholderTextColor={colors.sub}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </>
          )}
        </>
      )}

      <TapPressable
        onPress={saveAndTest}
        disabled={busy}
        style={({ pressed }) => [styles.primary, (pressed || busy) && { opacity: 0.7 }]}
      >
        {busy ? (
          <ActivityIndicator color={colors.text} />
        ) : (
          <Text style={styles.primaryText}>
            {isBravia ? '接続テストして登録' : '保存'}
          </Text>
        )}
      </TapPressable>

      {result && <Text style={[styles.result, { color: result.ok ? colors.green : colors.danger }]}>{result.text}</Text>}

      {isBravia && (
        <View style={styles.help}>
          <Text style={styles.helpTitle}>テレビ側の準備（最初の1回だけ）</Text>
          {draft.auth === 'pin' ? (
            <Text style={styles.helpText}>
              テレビのホームボタン →［設定］→［通信設定］（新しい機種は［ネットワークとインターネット］）→［モバイル機器設定］→［リモートコントロール機能］をオン。{'\n'}
              番号がすぐ消えるときは、同じ画面の［モバイル機器の登録解除］で「TVリモコン (スマホ)」を削除してください。{'\n'}
              あとは「接続テストして登録」を押し、テレビ画面に出る4桁の番号を入力するだけです。
            </Text>
          ) : (
            <Text style={styles.helpText}>
              1. テレビのホームボタン →［設定］→［ブラビア設定］→［IPコントロール］を開く{'\n'}
              　（機種によっては［ネットワークとインターネット］→［ホームネットワーク］の中）{'\n'}
              2.［認証］を「事前共有キー」（または「標準と事前共有キー」）にする{'\n'}
              3.［事前共有キー］を設定し、上の欄にも同じものを入力。1234や誕生日など推測されやすいものは避けてください{'\n'}
              4.［リモートコントロール機能］や［リモートスタート］がある場合はオンにする
            </Text>
          )}
          <Text style={styles.helpText}>
            ※ スマホとテレビを同じWi-Fiにつないでください。ブラウザ版（Codespacesのプレビュー）からはテレビに接続できません。スマホの
            Expo Go アプリで試してください。
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  scanBtn: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  scanText: { color: colors.accent, fontWeight: '700', fontSize: 15 },
  scanNote: { color: colors.sub, fontSize: 13, lineHeight: 20 },
  found: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  foundOn: { borderColor: colors.accent },
  foundTitle: { color: colors.text, fontWeight: '600', fontSize: 15 },
  foundSub: { color: colors.sub, fontSize: 12, marginTop: 2 },
  foundPick: { color: colors.sub, fontWeight: '600' },
  label: { color: colors.sub, fontSize: 13, marginTop: 8 },
  segment: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnOn: { borderColor: colors.accent, backgroundColor: colors.surfaceHi },
  segText: { color: colors.sub, fontWeight: '600' },
  segTextOn: { color: colors.text },
  input: {
    height: 46,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  primary: {
    marginTop: 16,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.bg, fontWeight: '700', fontSize: 15 },
  result: { fontSize: 14, marginTop: 4 },
  help: { marginTop: 20, backgroundColor: colors.surface, borderRadius: 12, padding: 14, gap: 8 },
  helpTitle: { color: colors.text, fontWeight: '600' },
  helpText: { color: colors.sub, fontSize: 13, lineHeight: 20 },
});

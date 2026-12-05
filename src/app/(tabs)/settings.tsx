import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { type ConfirmTvInfo, ConfirmTvModal } from '@/components/ConfirmTvModal';
import { discoverTvs } from '@/discovery/discover';
import type { FoundTv } from '@/discovery/types';
import { TvError } from '@/drivers/TvDriver';
import { createTvDriver } from '@/services';
import { useServices } from '@/ServicesProvider';
import type { DriverKind, Settings } from '@/settings';
import { colors } from '@/theme';

const MAKER: Record<DriverKind, string> = { bravia: 'ソニー', mock: 'デモ' };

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
  const [pending, setPending] = useState<{ info: ConfirmTvInfo; settings: Settings } | null>(null);
  const cancelled = useRef(false);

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

  /**
   * 登録の流れ：
   * 1. 保存せずに接続テストして機種名を取得
   * 2. 新しいテレビ（IPか機種名が前回と違う）なら確認画面で機種名を見せる
   * 3. 「はい」で初めて保存する
   */
  const saveAndTest = async () => {
    setBusy(true);
    setResult(null);
    try {
      const tv = createTvDriver(draft);
      await tv.connect();
      const s = await tv.getStatus();
      await tv.disconnect();
      const next: Settings = { ...draft, model: tv.modelName ?? draft.model };
      const isNewTv =
        next.driver !== 'mock' &&
        (next.driver !== saved.driver || next.host.trim() !== saved.host.trim() || next.model !== saved.model);
      if (isNewTv) {
        setPending({
          settings: next,
          info: {
            maker: MAKER[next.driver],
            model: next.model,
            host: next.host.trim(),
            powerOn: s.powerOn,
            multipleFound: scan.phase === 'done' && scan.found.length > 1,
          },
        });
        return;
      }
      await updateSettings(next);
      setDraft(next);
      setResult({ ok: true, text: `接続できました（電源 ${s.powerOn ? 'ON' : '待機中'}）` });
    } catch (e) {
      setResult({ ok: false, text: e instanceof TvError ? e.message : '接続に失敗しました' });
    } finally {
      setBusy(false);
    }
  };

  const confirmRegister = async () => {
    if (!pending) return;
    const { settings: next, info } = pending;
    setPending(null);
    await updateSettings(next);
    setDraft(next);
    setResult({ ok: true, text: `${info.maker} ${info.model ?? ''} を登録しました` });
  };

  const cancelRegister = () => {
    setPending(null);
    setResult({
      ok: false,
      text: '登録しませんでした。一覧から別のテレビを選ぶか、IPアドレスを確認してください。',
    });
  };

  const isBravia = draft.driver === 'bravia';

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <ConfirmTvModal info={pending?.info ?? null} onConfirm={confirmRegister} onCancel={cancelRegister} />
      <Pressable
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
      </Pressable>

      {(scan.phase === 'scanning' || scan.phase === 'done') &&
        scan.found.map((tv) => {
          const selected = draft.host === tv.host && draft.driver === tv.driver;
          return (
            <Pressable key={tv.host} onPress={() => choose(tv)} style={[styles.found, selected && styles.foundOn]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.foundTitle}>
                  {tv.maker} {tv.model ?? ''}
                </Text>
                <Text style={styles.foundSub}>{tv.host}</Text>
              </View>
              <Text style={[styles.foundPick, selected && { color: colors.accent }]}>{selected ? '✓ 選択中' : '選ぶ'}</Text>
            </Pressable>
          );
        })}

      {scan.phase === 'done' && scan.found.length === 0 && (
        <Text style={styles.scanNote}>
          テレビが見つかりませんでした。次を確認してください：{'\n'}
          ・スマホとテレビが同じWi-Fi（同じルーター）につながっている{'\n'}
          ・テレビの［IPコントロール］が有効（下の「テレビ側の準備」）{'\n'}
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
        <Text style={styles.scanNote}>選んだら、下で事前共有キーを入力して「接続テストして登録」を押してください。</Text>
      )}
      {scan.phase === 'error' && <Text style={[styles.scanNote, { color: colors.danger }]}>{scan.text}</Text>}

      <Text style={styles.label}>テレビの種類</Text>
      <View style={styles.segment}>
        {DRIVERS.map((d) => (
          <Pressable
            key={d.kind}
            onPress={() => set({ driver: d.kind })}
            style={[styles.segBtn, draft.driver === d.kind && styles.segBtnOn]}
          >
            <Text style={[styles.segText, draft.driver === d.kind && styles.segTextOn]}>{d.label}</Text>
          </Pressable>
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

      <Pressable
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
      </Pressable>

      {result && <Text style={[styles.result, { color: result.ok ? colors.green : colors.danger }]}>{result.text}</Text>}

      {isBravia && (
        <View style={styles.help}>
          <Text style={styles.helpTitle}>テレビ側の準備（最初の1回だけ）</Text>
          <Text style={styles.helpText}>
            1. テレビのホームボタン →［設定］→［ブラビア設定］→［IPコントロール］を開く{'\n'}
            　（機種によっては［ネットワークとインターネット］→［ホームネットワーク］の中）{'\n'}
            2.［認証］を「事前共有キー」（または「標準と事前共有キー」）にする{'\n'}
            3.［事前共有キー］を設定し、上の欄にも同じものを入力。1234や誕生日など推測されやすいものは避けてください（同じネットワークの他人に操作されるのを防ぐため）{'\n'}
            4.［遠隔操作］や［リモートスタート］がある場合はオンにする（待機中から電源を入れるため）{'\n'}
            5. IPアドレスは［ネットワークとインターネット］の接続中のWi-Fi/有線の詳細で確認
          </Text>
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

import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { TvError } from '@/drivers/TvDriver';
import { useServices } from '@/ServicesProvider';
import type { DriverKind, Settings } from '@/settings';
import { colors } from '@/theme';

const DRIVERS: { kind: DriverKind; label: string }[] = [
  { kind: 'bravia', label: 'ソニー BRAVIA' },
  { kind: 'mock', label: 'デモ（実機なし）' },
];

type Result = { ok: boolean; text: string } | null;

export default function SettingsScreen() {
  const { settings, ready } = useServices();
  if (!ready) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />;
  return <SettingsForm initial={settings} />;
}

function SettingsForm({ initial }: { initial: Settings }) {
  const { updateSettings } = useServices();
  const [draft, setDraft] = useState<Settings>(initial);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);

  const set = (patch: Partial<Settings>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setResult(null);
  };

  const saveAndTest = async () => {
    setBusy(true);
    setResult(null);
    try {
      const tv = await updateSettings(draft);
      await tv.connect();
      const s = await tv.getStatus();
      await tv.disconnect();
      setResult({ ok: true, text: `接続できました（電源 ${s.powerOn ? 'ON' : '待機中'}）` });
    } catch (e) {
      setResult({ ok: false, text: e instanceof TvError ? e.message : '接続に失敗しました' });
    } finally {
      setBusy(false);
    }
  };

  const isBravia = draft.driver === 'bravia';

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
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
            onChangeText={(host) => set({ host })}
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
          <Text style={styles.primaryText}>保存して接続テスト</Text>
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
            3.［事前共有キー］に好きな文字列（例: 1234）を設定し、上の欄にも同じものを入力{'\n'}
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

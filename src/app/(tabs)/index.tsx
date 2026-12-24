import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TapPressable } from '@/components/TapPressable';
import {
  type ChannelNumber,
  type RemoteKey,
  type TvApp,
  TV_APP_LABELS,
  type TvDriver,
  TvError,
  type TvStatus,
} from '@/drivers/TvDriver';
import { useServices } from '@/ServicesProvider';
import { colors } from '@/theme';

type BtnProps = {
  k: RemoteKey;
  label: string;
  onPress: (k: RemoteKey) => void;
  color?: string;
  dark?: boolean;
};

function Btn({ k, label, onPress, color, dark }: BtnProps) {
  return (
    <TapPressable
      accessibilityLabel={label}
      onPress={() => onPress(k)}
      style={({ pressed }) => [
        styles.btn,
        color ? { backgroundColor: color } : null,
        pressed && { opacity: 0.6 },
      ]}
    >
      <Text style={[styles.btnText, dark && { color: colors.bg }]}>{label}</Text>
    </TapPressable>
  );
}

const CHANNELS: ChannelNumber[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const APPS: TvApp[] = ['youtube', 'primeVideo'];

const message = (e: unknown) => (e instanceof TvError ? e.message : '操作に失敗しました');

export default function RemoteScreen() {
  const { tv, ready, tvKey } = useServices();
  if (!ready) return null;
  // テレビ（設定）が変わったら画面ごと作り直して状態をリセットする
  return <Remote key={tvKey} tv={tv} />;
}

function Remote({ tv }: { tv: TvDriver }) {
  const [status, setStatus] = useState<TvStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setStatus(await tv.getStatus());
    } catch (e) {
      setError(message(e));
    }
  }, [tv]);

  useEffect(() => {
    let alive = true;
    tv.connect()
      .then(async () => {
        if (alive) await refresh();
      })
      .catch((e) => {
        if (alive) setError(message(e));
      })
      .finally(() => {
        if (alive) setConnecting(false);
      });
    return () => {
      alive = false;
      tv.disconnect();
    };
  }, [tv, refresh]);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  };

  const press = (key: RemoteKey) => run(() => tv.sendKey(key));

  const statusLine = connecting
    ? '接続しています…'
    : status?.connected
      ? `接続中 ／ 電源 ${status.powerOn ? 'ON' : 'OFF'}`
      : '未接続';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>{tv.name}</Text>
        <Text style={styles.statusLine}>{statusLine}</Text>
        {status?.powerOn && (
          <Text style={styles.statusLine}>
            {status.channel ? `${status.channel} ／ ` : ''}音量{' '}
            {status.muted ? 'ミュート' : (status.volume ?? '-')}
          </Text>
        )}
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Link href="/settings" style={styles.errorLink}>
              設定を確認する ›
            </Link>
          </View>
        )}
      </View>

      {tv.launchApp && (
        <View style={styles.row}>
          {APPS.map((app) => (
            <TapPressable
              key={app}
              accessibilityLabel={`${TV_APP_LABELS[app]}を起動`}
              onPress={() => run(() => tv.launchApp!(app))}
              style={({ pressed }) => [styles.btn, styles.appBtn, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.btnText}>▶ {TV_APP_LABELS[app]}</Text>
            </TapPressable>
          ))}
        </View>
      )}

      <View style={styles.row}>
        <Btn onPress={press} k="power" label="電源" color={colors.danger} />
        <Btn onPress={press} k="input" label="入力切替" />
        <Btn onPress={press} k="home" label="ホーム" />
      </View>

      <View style={styles.grid}>
        {CHANNELS.map((n) => (
          <TapPressable
            key={n}
            accessibilityLabel={`チャンネル${n}`}
            onPress={() => run(async () => (tv.setChannel ? tv.setChannel(n) : tv.sendKey(`num${n}`)))}
            style={({ pressed }) => [styles.btn, styles.numBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.btnText}>{n}</Text>
          </TapPressable>
        ))}
      </View>

      <View style={styles.row}>
        <View style={styles.col}>
          <Btn onPress={press} k="volumeUp" label="音量 ＋" />
          <Btn onPress={press} k="mute" label="消音" />
          <Btn onPress={press} k="volumeDown" label="音量 −" />
        </View>
        <View style={[styles.col, { flex: 1.8 }]}>
          <View style={styles.row}>
            <View style={styles.spacer} />
            <Btn onPress={press} k="up" label="▲" />
            <View style={styles.spacer} />
          </View>
          <View style={styles.row}>
            <Btn onPress={press} k="left" label="◀" />
            <Btn onPress={press} k="ok" label="決定" color={colors.accent} />
            <Btn onPress={press} k="right" label="▶" />
          </View>
          <View style={styles.row}>
            <Btn onPress={press} k="back" label="戻る" />
            <Btn onPress={press} k="down" label="▼" />
            <View style={styles.spacer} />
          </View>
        </View>
        <View style={styles.col}>
          <Btn onPress={press} k="channelUp" label="CH ＋" />
          <View style={[styles.btn, styles.ghost]} />
          <Btn onPress={press} k="channelDown" label="CH −" />
        </View>
      </View>

      <View style={styles.row}>
        <Btn onPress={press} k="guide" label="番組表" />
        <Btn onPress={press} k="rec" label="● 録画" color={colors.red} />
      </View>

      <View style={styles.row}>
        <Btn onPress={press} k="blue" label="青" color={colors.blue} />
        <Btn onPress={press} k="red" label="赤" color={colors.red} />
        <Btn onPress={press} k="green" label="緑" color={colors.green} />
        <Btn onPress={press} k="yellow" label="黄" color={colors.yellow} dark />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  statusCard: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, gap: 4 },
  statusTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  statusLine: { color: colors.sub, fontSize: 13 },
  errorBox: { marginTop: 6, gap: 4 },
  errorText: { color: colors.danger, fontSize: 13 },
  errorLink: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.surfaceHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghost: { backgroundColor: 'transparent' },
  spacer: { flex: 1 },
  numBtn: { flexBasis: '30%', flexGrow: 1 },
  appBtn: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  btnText: { color: colors.text, fontSize: 15, fontWeight: '600' },
});

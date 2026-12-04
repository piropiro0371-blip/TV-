import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RemoteKey, TvStatus } from '@/drivers/TvDriver';
import { tv } from '@/services';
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
    <Pressable
      accessibilityLabel={label}
      onPress={() => onPress(k)}
      style={({ pressed }) => [
        styles.btn,
        color ? { backgroundColor: color } : null,
        pressed && { opacity: 0.6 },
      ]}
    >
      <Text style={[styles.btnText, dark && { color: colors.bg }]}>{label}</Text>
    </Pressable>
  );
}

export default function RemoteScreen() {
  const [status, setStatus] = useState<TvStatus | null>(null);

  const refresh = useCallback(async () => setStatus(await tv.getStatus()), []);

  useEffect(() => {
    tv.connect().then(refresh);
  }, [refresh]);

  const press = async (key: RemoteKey) => {
    await tv.sendKey(key);
    await refresh();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>{tv.name}</Text>
        <Text style={styles.statusLine}>
          {status?.connected ? '接続中' : '接続しています…'} ／ 電源 {status?.powerOn ? 'ON' : 'OFF'}
        </Text>
        <Text style={styles.statusLine}>
          CH {status?.channel ?? '-'} ／ 音量 {status?.muted ? 'ミュート' : status?.volume ?? '-'}
        </Text>
      </View>

      <View style={styles.row}>
        <Btn onPress={press} k="power" label="電源" color={colors.danger} />
        <Btn onPress={press} k="input" label="入力切替" />
        <Btn onPress={press} k="home" label="ホーム" />
      </View>

      <View style={styles.grid}>
        {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => (
          <Pressable
            key={n}
            accessibilityLabel={`チャンネル${n}`}
            onPress={async () => {
              await tv.setChannel?.(n);
              await refresh();
            }}
            style={({ pressed }) => [styles.btn, styles.numBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.btnText}>{n}</Text>
          </Pressable>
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
  btnText: { color: colors.text, fontSize: 15, fontWeight: '600' },
});

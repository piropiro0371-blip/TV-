import { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TapPressable } from '@/components/TapPressable';
import type { Channel, Program } from '@/epg/EpgProvider';
import { useServices } from '@/ServicesProvider';
import { colors } from '@/theme';

const HOURS = 6;
const PX_PER_MIN = 2;
const COL_W = 120;

const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Web と ネイティブ両方で動く確認ダイアログ */
function confirm(title: string, message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'キャンセル', style: 'cancel', onPress: () => resolve(false) },
      { text: '予約する', onPress: () => resolve(true) },
    ]),
  );
}

function notice(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n${message}`);
  else Alert.alert(title, message);
}

export default function GuideScreen() {
  const { tvKey } = useServices();
  // テレビ（設定）が変わったら予約表示をリセットする
  return <Guide key={tvKey} />;
}

function Guide() {
  const { tv, epg } = useServices();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [reserved, setReserved] = useState<Set<string>>(new Set());

  const from = useMemo(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return d;
  }, []);

  useEffect(() => {
    const to = new Date(from.getTime() + HOURS * 3600_000);
    epg.getChannels().then(setChannels);
    epg.getPrograms(from, to).then(setPrograms);
  }, [epg, from]);

  const reserve = async (p: Program) => {
    if (!tv.scheduleRecording) {
      notice(
        'アプリから直接予約できません',
        'このテレビはアプリからの録画予約に対応していません。リモコン画面の「番組表」ボタンでテレビの番組表を開いて予約してください。',
      );
      return;
    }
    const ok = await confirm('録画予約', `${p.title}\n${hhmm(p.start)}〜${hhmm(p.end)}`);
    if (!ok) return;
    await tv.scheduleRecording({
      programId: p.id,
      channelId: p.channelId,
      title: p.title,
      start: p.start,
      end: p.end,
    });
    setReserved((s) => new Set(s).add(p.id));
  };

  const endTime = from.getTime() + HOURS * 3600_000;

  return (
    <ScrollView>
      <ScrollView horizontal>
        <View>
          <View style={styles.headerRow}>
            <View style={styles.timeCol} />
            {channels.map((c) => (
              <View key={c.id} style={styles.chHeader}>
                <Text style={styles.chText}>{c.name}</Text>
              </View>
            ))}
          </View>
          <View style={styles.body}>
            <View style={styles.timeCol}>
              {Array.from({ length: HOURS }, (_, i) => (
                <View key={i} style={{ height: 60 * PX_PER_MIN }}>
                  <Text style={styles.timeText}>{(from.getHours() + i) % 24}時</Text>
                </View>
              ))}
            </View>
            {channels.map((c) => (
              <View key={c.id} style={{ width: COL_W, height: HOURS * 60 * PX_PER_MIN }}>
                {programs
                  .filter((p) => p.channelId === c.id)
                  .map((p) => {
                    const top = Math.max(0, (p.start.getTime() - from.getTime()) / 60_000) * PX_PER_MIN;
                    const end = Math.min(p.end.getTime(), endTime);
                    const height = ((end - Math.max(p.start.getTime(), from.getTime())) / 60_000) * PX_PER_MIN;
                    const isReserved = reserved.has(p.id);
                    return (
                      <TapPressable
                        key={p.id}
                        onPress={() => reserve(p)}
                        style={[styles.prog, { top, height: height - 2 }, isReserved && styles.progReserved]}
                      >
                        <Text style={styles.progTime}>
                          {hhmm(p.start)} {isReserved ? '● 予約済' : ''}
                        </Text>
                        <Text style={styles.progTitle} numberOfLines={3}>
                          {p.title}
                        </Text>
                      </TapPressable>
                    );
                  })}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <Text style={styles.note}>
        {tv.scheduleRecording
          ? '番組をタップすると録画予約できます（番組データはデモ）'
          : '番組データはデモです。録画予約はリモコン画面の「番組表」からテレビ側で行ってください'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', backgroundColor: colors.surface },
  chHeader: { width: COL_W, padding: 8, borderLeftWidth: 1, borderColor: colors.border },
  chText: { color: colors.text, fontWeight: '600', fontSize: 13 },
  body: { flexDirection: 'row' },
  timeCol: { width: 44 },
  timeText: { color: colors.sub, fontSize: 12, padding: 4 },
  prog: {
    position: 'absolute',
    left: 1,
    right: 1,
    backgroundColor: colors.surfaceHi,
    borderRadius: 6,
    padding: 6,
    overflow: 'hidden',
  },
  progReserved: { borderWidth: 2, borderColor: colors.red },
  progTime: { color: colors.sub, fontSize: 11 },
  progTitle: { color: colors.text, fontSize: 13, fontWeight: '600' },
  note: { color: colors.sub, fontSize: 12, padding: 12 },
});

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { TapPressable } from '@/components/TapPressable';
import type { RecordingRequest } from '@/drivers/TvDriver';
import { useServices } from '@/ServicesProvider';
import { colors } from '@/theme';

type Rec = RecordingRequest & { id: string };

const fmt = (d: Date) =>
  `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

export default function RecordingsScreen() {
  const { tv } = useServices();
  const [items, setItems] = useState<Rec[]>([]);

  const load = useCallback(() => {
    tv.listRecordings?.().then(setItems);
  }, [tv]);

  useFocusEffect(load);

  if (!tv.listRecordings) {
    return (
      <Text style={styles.empty}>
        このテレビの録画予約はアプリから一覧できません。{'\n'}テレビ本体の録画予約リストで確認してください。
      </Text>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      ListEmptyComponent={<Text style={styles.empty}>予約はありません。番組表から追加できます。</Text>}
      renderItem={({ item }) => (
        <View style={styles.card}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.sub}>
              {fmt(item.start)} 〜 {fmt(item.end)}
            </Text>
          </View>
          <TapPressable
            onPress={async () => {
              await tv.cancelRecording?.(item.id);
              load();
            }}
            style={styles.cancel}
          >
            <Text style={styles.cancelText}>取消</Text>
          </TapPressable>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  empty: { color: colors.sub, textAlign: 'center', marginTop: 40, lineHeight: 22, paddingHorizontal: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  title: { color: colors.text, fontWeight: '600', fontSize: 15 },
  sub: { color: colors.sub, fontSize: 12, marginTop: 2 },
  cancel: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.surfaceHi },
  cancelText: { color: colors.danger, fontWeight: '600' },
});

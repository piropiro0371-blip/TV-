import { Modal, StyleSheet, Text, View } from 'react-native';
import { TapPressable } from '@/components/TapPressable';
import { colors } from '@/theme';

export interface ConfirmTvInfo {
  maker: string;
  model?: string;
  host: string;
  /** 電源状態（未登録で取得できないときは undefined） */
  powerOn?: boolean;
  /** 「はい」の後に起きることの説明 */
  nextHint?: string;
  /** 直前の検索で複数台見つかっていたか */
  multipleFound: boolean;
}

interface Props {
  info: ConfirmTvInfo | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** テレビ登録前の確認ステップ。機種名を大きく見せて、手元のテレビと同じか確かめてもらう */
export function ConfirmTvModal({ info, onConfirm, onCancel }: Props) {
  return (
    <Modal visible={!!info} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        {info && (
          <View style={styles.card}>
            <Text style={styles.step}>登録前の確認</Text>
            <Text style={styles.title}>このテレビを登録しますか？</Text>

            <View style={styles.modelBox}>
              <Text style={styles.modelLabel}>機種名</Text>
              <Text style={styles.model} selectable>
                {info.model ?? '（取得できませんでした）'}
              </Text>
              <Text style={styles.meta}>
                {info.maker} ／ IPアドレス {info.host}
                {info.powerOn === undefined ? '' : ` ／ 電源 ${info.powerOn ? 'ON' : '待機中'}`}
              </Text>
            </View>

            <Text style={styles.body}>
              お手元のテレビの機種名と同じか確認してください。機種名はテレビ本体の背面などのラベルや、テレビの設定メニューの［バージョン情報］などで確認できます。
            </Text>

            {info.multipleFound && (
              <Text style={styles.warn}>
                ⚠ このWi-Fiには複数のテレビがあります。マンションの共用ネットワークなどでは、他の部屋のテレビが表示されることがあります。
              </Text>
            )}

            {info.nextHint && <Text style={styles.hint}>{info.nextHint}</Text>}

            <TapPressable onPress={onConfirm} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <Text style={styles.primaryText}>はい、このテレビです</Text>
            </TapPressable>
            <TapPressable onPress={onCancel} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>違う（登録しない）</Text>
            </TapPressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 12 },
  step: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  modelBox: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 4,
  },
  modelLabel: { color: colors.sub, fontSize: 12 },
  model: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: 0.5 },
  meta: { color: colors.sub, fontSize: 12 },
  body: { color: colors.sub, fontSize: 13, lineHeight: 20 },
  warn: { color: colors.yellow, fontSize: 13, lineHeight: 20 },
  hint: { color: colors.text, fontSize: 13, lineHeight: 20 },
  primary: {
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: { color: colors.bg, fontWeight: '700', fontSize: 15 },
  secondary: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  pressed: { opacity: 0.7 },
});

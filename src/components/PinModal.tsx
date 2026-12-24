import { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { TapPressable } from '@/components/TapPressable';
import { colors } from '@/theme';

interface Props {
  visible: boolean;
  model?: string;
  busy: boolean;
  error: string | null;
  onSubmit: (pin: string) => void;
  /** 番号を出し直す */
  onRenew: () => void;
  onCancel: () => void;
}

/** テレビ画面に表示された4桁の番号を入力してもらう */
export function PinModal({ visible, model, busy, error, onSubmit, onRenew, onCancel }: Props) {
  const [pin, setPin] = useState('');
  const ready = pin.length === 4 && !busy;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.step}>テレビに登録</Text>
          <Text style={styles.title}>テレビ画面の番号を入力</Text>
          <Text style={styles.body}>
            {model ? `${model} の` : 'テレビの'}画面に4桁の番号が表示されています。その番号を入力してください。
          </Text>
          <TextInput
            value={pin}
            onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            maxLength={4}
            autoFocus
            placeholder="0000"
            placeholderTextColor={colors.border}
            style={styles.input}
            onSubmitEditing={() => ready && onSubmit(pin)}
            accessibilityLabel="テレビに表示された番号"
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <Text style={styles.note}>
            番号はテレビの画面にだけ表示されるので、他の部屋のテレビを間違って登録することはありません。
          </Text>
          <TapPressable
            onPress={() => onSubmit(pin)}
            disabled={!ready}
            style={({ pressed }) => [styles.primary, (!ready || pressed) && { opacity: 0.5 }]}
          >
            {busy ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.primaryText}>登録する</Text>}
          </TapPressable>
          <TapPressable
            onPress={onRenew}
            disabled={busy}
            style={({ pressed }) => [styles.secondary, (busy || pressed) && { opacity: 0.5 }]}
          >
            <Text style={styles.secondaryText}>番号を出し直す</Text>
          </TapPressable>
          <TapPressable onPress={onCancel} style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.7 }]}>
            <Text style={styles.secondaryText}>キャンセル</Text>
          </TapPressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 12 },
  step: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  body: { color: colors.sub, fontSize: 14, lineHeight: 21 },
  input: {
    height: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.bg,
    color: colors.text,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 16,
    textAlign: 'center',
  },
  error: { color: colors.danger, fontSize: 13, lineHeight: 20 },
  note: { color: colors.sub, fontSize: 12, lineHeight: 18 },
  primary: {
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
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
});

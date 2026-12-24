import { Pressable, type PressableProps } from 'react-native';
import { tapFeedback } from '@/tapFeedback';

/** タップすると控えめな音と振動が出る Pressable。ボタンにはこれを使う */
export function TapPressable({ onPress, ...props }: PressableProps) {
  return (
    <Pressable
      {...props}
      onPress={(e) => {
        tapFeedback();
        onPress?.(e);
      }}
    />
  );
}

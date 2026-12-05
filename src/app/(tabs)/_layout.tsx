import { Tabs } from 'expo-router';
import { type ColorValue, Platform, Text } from 'react-native';
import { colors } from '@/theme';

function TabIcon({ glyph, color }: { glyph: string; color: ColorValue }) {
  return <Text style={{ color, fontSize: 18, lineHeight: 22 }}>{glyph}</Text>;
}

const icon = (glyph: string) =>
  function Icon({ color }: { color: ColorValue }) {
    return <TabIcon glyph={glyph} color={color} />;
  };

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg, borderBottomColor: colors.border },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          ...(Platform.OS === 'web' ? { height: 64, paddingBottom: 8 } : null),
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.sub,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'リモコン', tabBarIcon: icon('◉') }} />
      <Tabs.Screen name="guide" options={{ title: '番組表', tabBarIcon: icon('▦') }} />
      <Tabs.Screen name="recordings" options={{ title: '録画予約', tabBarIcon: icon('●') }} />
      <Tabs.Screen name="settings" options={{ title: '設定', tabBarIcon: icon('⚙') }} />
    </Tabs>
  );
}

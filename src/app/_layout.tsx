import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ServicesProvider } from '@/ServicesProvider';

export default function RootLayout() {
  return (
    <ServicesProvider>
      <StatusBar style="light" />
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </ServicesProvider>
  );
}

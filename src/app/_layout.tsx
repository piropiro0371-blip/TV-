import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ServicesProvider } from '@/ServicesProvider';
import { prepareTapFeedback } from '@/tapFeedback';

export default function RootLayout() {
  useEffect(prepareTapFeedback, []);

  return (
    <ServicesProvider>
      <StatusBar style="light" />
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </ServicesProvider>
  );
}

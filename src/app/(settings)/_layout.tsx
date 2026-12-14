import { Stack } from 'expo-router';

import { systemColors } from '@/lib/system-colors';

export default function SettingsLayout() {
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: systemColors.systemGroupedBackground },
      }}>
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </Stack>
  );
}

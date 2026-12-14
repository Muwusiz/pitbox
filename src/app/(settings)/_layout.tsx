import { Stack } from 'expo-router';

import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

export default function SettingsLayout() {
  return (
    <Stack
      screenOptions={{
        ...stackScreenOptions,
        contentStyle: { backgroundColor: systemColors.systemGroupedBackground },
      }}>
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </Stack>
  );
}

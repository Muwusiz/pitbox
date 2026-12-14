import { Stack } from 'expo-router';

import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

export default function GarageLayout() {
  return (
    <Stack
      screenOptions={{
        ...stackScreenOptions,
        contentStyle: { backgroundColor: systemColors.systemBackground },
      }}>
      <Stack.Screen name="index" options={{ title: 'Garage' }} />
    </Stack>
  );
}

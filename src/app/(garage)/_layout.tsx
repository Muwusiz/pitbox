import { Stack } from 'expo-router';

import { systemColors } from '@/lib/system-colors';

export default function GarageLayout() {
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: systemColors.systemBackground },
      }}>
      <Stack.Screen name="index" options={{ title: 'Garage' }} />
    </Stack>
  );
}

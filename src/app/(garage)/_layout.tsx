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
      {/* A half-height sheet, the same medium detent as a system form. */}
      <Stack.Screen
        name="new-car"
        options={{
          title: 'New car',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
        }}
      />
      <Stack.Screen name="car/[id]" />
    </Stack>
  );
}

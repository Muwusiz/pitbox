import { Stack } from 'expo-router';

import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

// This group has no index route, so without this the tab would open on
// whichever screen sorts first (ESCs).
export const unstable_settings = {
  initialRouteName: 'settings',
};

export default function SettingsLayout() {
  return (
    <Stack
      screenOptions={{
        ...stackScreenOptions,
        contentStyle: { backgroundColor: systemColors.systemGroupedBackground },
      }}>
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="servos" options={{ title: 'Servos' }} />
      <Stack.Screen name="escs" options={{ title: 'ESCs' }} />
      <Stack.Screen
        name="servo/new"
        options={{
          title: 'New servo',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="servo/[id]"
        options={{
          title: 'Edit servo',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="esc/new"
        options={{
          title: 'New ESC',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="esc/[id]"
        options={{
          title: 'Edit ESC',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
    </Stack>
  );
}

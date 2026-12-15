import { Stack } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';
import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

// This group has no index route, so without this the tab would open on
// whichever screen sorts first (ESCs).
export const unstable_settings = {
  initialRouteName: 'settings',
};

export default function SettingsLayout() {
  useDataVersion();

  return (
    <Stack
      screenOptions={{
        ...stackScreenOptions,
        headerTintColor: accentHex(),
        contentStyle: { backgroundColor: systemColors.systemGroupedBackground },
      }}>
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="garage-stats" options={{ title: 'Stats on each car' }} />
      <Stack.Screen name="section-order" options={{ title: 'Section order' }} />
      <Stack.Screen
        name="volts"
        options={{
          title: 'Volts per cell',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="share"
        options={{
          title: 'Share this garage',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.6, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="join"
        options={{
          title: 'Join a garage',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.75, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="invite"
        options={{
          title: 'Invite someone',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.65],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen name="people" options={{ title: 'People' }} />
      <Stack.Screen name="servos" options={{ title: 'Servos' }} />
      <Stack.Screen name="escs" options={{ title: 'ESCs' }} />
      <Stack.Screen name="deleted" options={{ title: 'Recently Deleted' }} />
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

import { Stack } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';
import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

// This group has no index route, so without this the tab would open on
// whichever screen sorts first.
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
      <Stack.Screen name="car-layout" options={{ title: 'Car screen', headerLargeTitle: false }} />
      <Stack.Screen
        name="value/new"
        options={{
          title: 'New value',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="value/[valueId]"
        options={{
          title: 'Edit value',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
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
        name="recover"
        options={{
          title: 'Recover my garage',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.75, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="recovery-code"
        options={{
          title: 'Recovery code',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.65],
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
      <Stack.Screen name="deleted" options={{ title: 'Recently Deleted' }} />
    </Stack>
  );
}

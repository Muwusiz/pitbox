import { Stack } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';
import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

// This group has no index route, so without this the tab would open on
// whichever screen sorts first.
export const unstable_settings = {
  initialRouteName: 'library',
};

export default function LibraryLayout() {
  useDataVersion();

  return (
    <Stack
      screenOptions={{
        ...stackScreenOptions,
        headerTintColor: accentHex(),
        contentStyle: { backgroundColor: systemColors.systemGroupedBackground },
      }}>
      <Stack.Screen name="library" options={{ title: 'Library' }} />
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
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
    </Stack>
  );
}

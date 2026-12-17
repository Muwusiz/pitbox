import { Stack } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';
import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

// This group has no index route, so without this the tab would open on
// whichever screen sorts first.
export const unstable_settings = {
  initialRouteName: 'todos',
};

export default function TodosLayout() {
  useDataVersion();

  return (
    <Stack
      screenOptions={{
        ...stackScreenOptions,
        headerTintColor: accentHex(),
        contentStyle: { backgroundColor: systemColors.systemGroupedBackground },
      }}>
      <Stack.Screen name="todos" options={{ title: 'To-dos' }} />
      <Stack.Screen
        name="todo/pick-car"
        options={{
          title: 'Pick car',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="todo/new"
        options={{
          title: 'New to-do',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="todo/[todoId]"
        options={{
          title: 'Edit to-do',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
    </Stack>
  );
}

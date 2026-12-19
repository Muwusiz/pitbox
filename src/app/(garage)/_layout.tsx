import { Stack } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';
import { stackScreenOptions } from '@/lib/stack-options';
import { systemColors } from '@/lib/system-colors';

export default function GarageLayout() {
  useDataVersion();

  return (
    <Stack
      screenOptions={{
        ...stackScreenOptions,
        headerTintColor: accentHex(),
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
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="part/[kind]/[id]"
        options={{
          title: '',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen name="car/[id]" />
      <Stack.Screen
        name="car/[id]/gearing"
        options={{ title: 'Gearing calculator', headerLargeTitle: false }}
      />
      <Stack.Screen name="car/[id]/history" options={{ title: 'History' }} />
      <Stack.Screen
        name="car/[id]/copy/[field]"
        options={{
          title: 'Copy value',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/pick/esc"
        options={{
          title: 'Pick ESC',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/pick/servo"
        options={{
          title: 'Pick servo',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/pick/new-esc"
        options={{
          title: 'New ESC',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/pick/new-servo"
        options={{
          title: 'New servo',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/notes"
        options={{
          title: 'Notes',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/rename"
        options={{
          title: 'Rename',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/value/new"
        options={{
          title: 'New value',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1.0],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/todo/new"
        options={{
          title: 'New to-do',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/todo/[todoId]"
        options={{
          title: 'Edit to-do',
          headerLargeTitle: false,
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5],
          sheetExpandsWhenScrolledToEdge: false,
        }}
      />
      <Stack.Screen
        name="car/[id]/photo/[photoId]"
        options={{
          presentation: 'fullScreenModal',
          title: '',
          headerLargeTitle: false,
          headerBackVisible: false,
          headerTransparent: true,
          contentStyle: { backgroundColor: '#000000' },
        }}
      />
    </Stack>
  );
}

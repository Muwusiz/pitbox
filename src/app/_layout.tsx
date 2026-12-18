import { DarkTheme, ThemeProvider } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';

import { DataProvider } from '@/data/data-provider';
import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';
import { checkTestVersion } from '@/lib/test-version';
import { useKeepPlace } from '@/lib/use-keep-place';
import { SyncProvider } from '@/sync/sync-provider';

function RootTabs() {
  useDataVersion();
  useKeepPlace();

  return (
    <NativeTabs tintColor={accentHex()}>
      <NativeTabs.Trigger name="(garage)">
        <NativeTabs.Trigger.Label>Garage</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'car', selected: 'car.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(todos)">
        <NativeTabs.Trigger.Label>To-dos</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="checklist" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(library)">
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'books.vertical', selected: 'books.vertical.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(settings)">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

export default function RootLayout() {
  useEffect(checkTestVersion, []);

  return (
    // Pitbox is dark only. Without a dark navigation theme, React Navigation
    // draws native headers, back buttons and menus in light mode.
    <ThemeProvider value={DarkTheme}>
      <DataProvider>
        <SyncProvider>
          <RootTabs />
        </SyncProvider>
      </DataProvider>
    </ThemeProvider>
  );
}

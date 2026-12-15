import { NativeTabs } from 'expo-router/native-tabs';

import { DataProvider } from '@/data/data-provider';

export default function RootLayout() {
  return (
    <DataProvider>
      <NativeTabs>
        <NativeTabs.Trigger name="(garage)">
          <NativeTabs.Trigger.Label>Garage</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'car', selected: 'car.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(settings)">
          <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="gearshape" />
        </NativeTabs.Trigger>
      </NativeTabs>
    </DataProvider>
  );
}

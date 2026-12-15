import { Button, Host } from '@expo/ui/swift-ui';
import { buttonStyle, controlSize, tint } from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';

/**
 * The main action on the garage screen: SwiftUI's own prominent glass button
 * (iOS 26), tinted with the app accent so it reads as glass over a black screen.
 */
export function AddCarButton() {
  const router = useRouter();
  useDataVersion();

  return (
    <Host matchContents>
      <Button
        label="Add car"
        systemImage="plus"
        onPress={() => router.push('/new-car')}
        modifiers={[buttonStyle('glassProminent'), controlSize('large'), tint(accentHex())]}
      />
    </Host>
  );
}

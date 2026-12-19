import { Button, Host } from '@expo/ui/swift-ui';
import { buttonStyle, controlSize, tint } from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';

import { accentHex } from '@/data/settings';

/** The one thing to do in an empty garage. */
export function AddCarButton() {
  const router = useRouter();

  return (
    <Host matchContents style={{ marginTop: 20 }}>
      <Button
        label="Add car"
        onPress={() => router.push('/new-car')}
        modifiers={[buttonStyle('borderedProminent'), controlSize('large'), tint(accentHex())]}
      />
    </Host>
  );
}

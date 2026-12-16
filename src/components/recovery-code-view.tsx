import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text } from 'react-native';

import { accentHex } from '@/data/settings';
import { systemColors } from '@/lib/system-colors';
import { useRequest } from '@/lib/use-request';
import { readRecoveryCode } from '@/sync/key-store';
import { useSync } from '@/sync/sync-provider';

/** The code that gets the owner back in. Shown after sharing, and from Settings. */
export function RecoveryCodeView() {
  const { garage, newRecoveryCode } = useSync();
  const [code, setCode] = useState(() => (garage ? readRecoveryCode(garage.garage_id) : null));
  const { busy, error, run } = useRequest();
  const action = [styles.action, { color: accentHex() }];

  const make = () => void run(async () => setCode(await newRecoveryCode()));

  const askReplace = () => {
    // The web preview has no alerts.
    if (Platform.OS === 'web') {
      make();
      return;
    }

    Alert.alert('Replace the recovery code?', 'The code you saved before stops working.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace', style: 'destructive', onPress: make },
    ]);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      {code ? (
        <Text selectable accessibilityLabel="Recovery code" style={styles.code}>
          {code}
        </Text>
      ) : null}
      <Text style={styles.text}>
        {code
          ? 'Save this somewhere other than this phone, such as a password manager. It gets you back into the garage as its owner if you lose the phone or delete Pitbox. Anyone who has it can take over the garage.'
          : "This phone doesn't have the garage's recovery code. If you saved one, it still works. Making a new one replaces it."}
      </Text>
      {error ? <Text style={[styles.text, styles.error]}>{error}</Text> : null}
      {code ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void Share.share({ message: code })}
          hitSlop={12}>
          <Text style={action}>Copy or save code</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={askReplace}
        hitSlop={12}>
        <Text style={[action, busy && styles.disabled]}>
          {code ? 'Replace with a new code' : 'Make a new code'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    gap: 24,
    padding: 24,
  },
  code: {
    fontSize: 24,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    color: systemColors.label,
  },
  text: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
  error: {
    color: '#FF453A',
  },
  action: {
    fontSize: 17,
  },
  disabled: {
    opacity: 0.4,
  },
});

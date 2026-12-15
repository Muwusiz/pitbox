import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { systemColors } from '@/lib/system-colors';

export function AddCarButton() {
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add car"
      onPress={() => router.push('/new-car')}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Text style={styles.label}>Add car</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: systemColors.systemBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: systemColors.separator,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontSize: 17,
    fontWeight: '600',
    color: systemColors.label,
  },
});

import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { accentHex } from '@/data/settings';

/** Web stand-in for the native button in an empty garage. */
export function AddCarButton() {
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/new-car')}
      style={[styles.button, { backgroundColor: accentHex() }]}>
      <Text style={styles.label}>Add car</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: 20,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: 24,
  },
  label: {
    fontSize: 17,
    color: '#FFFFFF',
  },
});

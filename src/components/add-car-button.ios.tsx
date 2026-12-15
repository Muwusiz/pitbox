import { useRouter } from 'expo-router';
import { GlassView } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text } from 'react-native';

import { systemColors } from '@/lib/system-colors';

export function AddCarButton() {
  const router = useRouter();

  return (
    <GlassView glassEffectStyle="regular" isInteractive style={styles.glass}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add car"
        onPress={() => router.push('/new-car')}
        style={styles.button}>
        <SymbolView name="plus" size={16} weight="semibold" tintColor={systemColors.label} />
        <Text style={styles.label}>Add car</Text>
      </Pressable>
    </GlassView>
  );
}

const styles = StyleSheet.create({
  glass: {
    borderRadius: 22,
  },
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  label: {
    fontSize: 17,
    fontWeight: '600',
    color: systemColors.label,
  },
});

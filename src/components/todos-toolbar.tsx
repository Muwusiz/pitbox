import { Stack, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';

/** The To-dos tab's plus button in the web preview. */
export function TodosToolbar({ canAdd }: { canAdd: boolean }) {
  const router = useRouter();
  useDataVersion();

  return (
    <Stack.Screen
      options={{
        headerRight: () => canAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add to-do"
            onPress={() => router.push('/todo/pick-car')}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: accentHex() },
              pressed && styles.pressed,
            ]}>
            <Text style={styles.label}>+</Text>
          </Pressable>
        ) : null,
      }}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    borderRadius: 22,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontSize: 24,
    color: '#FFFFFF',
  },
});

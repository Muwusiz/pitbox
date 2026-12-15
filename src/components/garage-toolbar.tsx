import { Stack, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';

interface GarageToolbarProps {
  canEdit: boolean;
  editing: boolean;
  onToggleEditing: () => void;
}

/** The plus button in the web preview. Reordering is phone-only, so there is no Edit. */
export function GarageToolbar(_props: GarageToolbarProps) {
  const router = useRouter();
  useDataVersion();

  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add car"
            onPress={() => router.push('/new-car')}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: accentHex() },
              pressed && styles.pressed,
            ]}>
            <Text style={styles.label}>+</Text>
          </Pressable>
        ),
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

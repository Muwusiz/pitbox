import { Stack, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SORT_LABELS } from '@/data/garage-sort';
import { GARAGE_SORTS, accentHex, activeSettings, writeSetting } from '@/data/settings';
import { useDataVersion, useMutate } from '@/data/store';

interface GarageToolbarProps {
  canEdit: boolean;
  canSort: boolean;
  editing: boolean;
  onToggleEditing: () => void;
}

/** The order and the plus button in the web preview. Reordering is phone-only, so there is no Edit. */
export function GarageToolbar({ canSort }: GarageToolbarProps) {
  const router = useRouter();
  const mutate = useMutate();
  const sort = activeSettings.garageSort;
  const nextSort = GARAGE_SORTS[(GARAGE_SORTS.indexOf(sort) + 1) % GARAGE_SORTS.length];
  useDataVersion();

  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <View style={styles.buttons}>
          {canSort ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sort cars"
              onPress={() => mutate((db) => writeSetting(db, 'garage_sort', nextSort))}>
              <Text style={styles.sort}>{SORT_LABELS[sort]}</Text>
            </Pressable>
          ) : null}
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
          </View>
        ),
      }}
    />
  );
}

const styles = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sort: {
    fontSize: 15,
    color: '#FFFFFF',
  },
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

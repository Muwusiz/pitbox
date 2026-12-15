import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatHistoryDate } from '@/data/history';
import { listDeletedCars, restoreCar, type CarWithValues } from '@/data/repo';
import { useDataVersion, useDb, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Deleted cars in the web preview. */
export function DeletedCars() {
  useDataVersion();
  const db = useDb();
  const mutate = useMutate();
  const deleted = listDeletedCars(db);

  const restore = (car: CarWithValues) => {
    mutate((current) => restoreCar(current, car.id));
  };

  const askRestore = (car: CarWithValues) => {
    const confirmed = window.confirm(`Restore ${car.name}?`);

    if (confirmed) {
      restore(car);
    }
  };

  if (deleted.length === 0) {
    return (
      <View style={[styles.screen, styles.emptyScreen]}>
        <Text style={styles.emptyText}>No deleted cars.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      {deleted.map((car) => (
        <View key={car.id} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            onPress={() => askRestore(car)}
            style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
            <Text style={styles.name} numberOfLines={1}>
              {car.name}
            </Text>
            <Text style={styles.deleted}>
              {`Deleted ${car.deleted_at ? formatHistoryDate(car.deleted_at) : ''}`}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Restore ${car.name}`}
            onPress={() => restore(car)}
            hitSlop={8}
            style={({ pressed }) => [styles.restoreButton, pressed && styles.pressed]}>
            <Text style={styles.restoreLabel}>Restore</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  emptyScreen: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  open: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
    color: systemColors.label,
  },
  deleted: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  restoreButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  restoreLabel: {
    fontSize: 15,
    color: systemColors.label,
  },
  pressed: {
    opacity: 0.6,
  },
});

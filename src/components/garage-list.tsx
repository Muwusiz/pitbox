import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { carStats } from '@/data/display';
import { deleteCar, listTodos, type CarWithValues } from '@/data/repo';
import { useCoverPhotos, useDb, useMutate } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { photoUri } from '@/lib/photo-files';
import { systemColors } from '@/lib/system-colors';

interface GarageListProps {
  cars: CarWithValues[];
  /** Reorder is phone-only; the web preview gets search only. */
  canReorder?: boolean;
}

/** The garage in the web preview. iOS gets the native SwiftUI list instead. */
export function GarageList({ cars }: GarageListProps) {
  const db = useDb();
  const covers = useCoverPhotos();
  const mutate = useMutate();
  const router = useRouter();

  const openCar = (car: CarWithValues) => {
    router.push(`/car/${car.id}`);
  };

  const requestDelete = (car: CarWithValues) => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
    });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      {cars.map((car) => {
        const openTodos = listTodos(db, car.id).filter((todo) => !todo.done).length;
        const stats = carStats(car.values, openTodos).join(' · ');
        const cover = covers.get(car.id);

        return (
          <View key={car.id} style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => openCar(car)}
              style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
              {cover ? (
                <Image
                  source={photoUri(cover)}
                  style={styles.cover}
                  contentFit="cover"
                  transition={150}
                />
              ) : (
                <View style={styles.placeholder} />
              )}
              <View style={styles.text}>
                <Text style={styles.name} numberOfLines={1}>
                  {car.name}
                </Text>
                {stats === '' ? null : (
                  <Text style={styles.stats} numberOfLines={1}>
                    {stats}
                  </Text>
                )}
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${car.name}`}
              onPress={() => requestDelete(car)}
              hitSlop={8}
              style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
              <Text style={styles.deleteLabel}>Delete</Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 12,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    opacity: 0.6,
  },
  placeholder: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.36)',
  },
  cover: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.36)',
  },
  text: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
    color: systemColors.label,
  },
  stats: {
    marginTop: 2,
    fontSize: 15,
    color: systemColors.secondaryLabel,
    fontVariant: ['tabular-nums'],
  },
  deleteButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  deleteLabel: {
    fontSize: 15,
    color: '#FF453A',
  },
});

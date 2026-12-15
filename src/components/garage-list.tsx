import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { carStats } from '@/data/display';
import { deleteCar, listTodos, type CarWithValues } from '@/data/repo';
import { useCoverPhotos, useDb, useMutate } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { hasPhotoFile, photoUri } from '@/lib/photo-files';
import { systemColors } from '@/lib/system-colors';

interface GarageListProps {
  cars: CarWithValues[];
  /** Reorder is phone-only; the web preview gets search only. */
  canReorder?: boolean;
  editing?: boolean;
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
        const stats = carStats(car.values);
        const cover = covers.get(car.id);

        return (
          <View key={car.id} style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => openCar(car)}
              style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
              <View style={styles.top}>
                {cover && hasPhotoFile(cover) ? (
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
                  <Text style={styles.name} numberOfLines={2}>
                    {car.name}
                  </Text>
                  {stats.length === 0 ? null : (
                    <View style={styles.stats}>
                      {stats.map((stat) => (
                        <View key={stat.key} style={styles.stat}>
                          <Text style={styles.value} numberOfLines={1}>
                            {stat.value}
                            {stat.unit ? <Text style={styles.small}> {stat.unit}</Text> : null}
                          </Text>
                          <Text style={styles.small} numberOfLines={1}>
                            {stat.label}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                  {openTodos === 0 ? null : (
                    <Text style={styles.small}>
                      {openTodos} pending maintenance
                    </Text>
                  )}
                </View>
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
    gap: 12,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    opacity: 0.6,
  },
  placeholder: {
    width: 144,
    height: 128,
    borderRadius: 16,
    backgroundColor: 'rgba(118, 118, 128, 0.36)',
  },
  cover: {
    width: 144,
    height: 128,
    borderRadius: 16,
    backgroundColor: 'rgba(118, 118, 128, 0.36)',
  },
  text: {
    flex: 1,
    gap: 8,
  },
  name: {
    fontSize: 20,
    fontWeight: '600',
    color: systemColors.label,
  },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
  },
  stat: {
    width: '50%',
  },
  value: {
    fontSize: 17,
    fontWeight: '600',
    color: systemColors.label,
    fontVariant: ['tabular-nums'],
  },
  small: {
    fontSize: 12,
    fontWeight: '400',
    color: systemColors.secondaryLabel,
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

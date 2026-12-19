import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { carStats } from '@/data/display';
import { deleteCar, listTodos, type CarWithValues } from '@/data/repo';
import type { SearchResults } from '@/data/search';
import { useCoverPhotos, useDb, useMutate } from '@/data/store';
import { todoCount } from '@/data/todos';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { hasPhotoFile, photoUri } from '@/lib/photo-files';
import { addPhotosFromLibrary } from '@/lib/photo-picker';
import { systemColors } from '@/lib/system-colors';

interface GarageListProps {
  found: SearchResults;
  /** Reorder is phone-only; the web preview gets search only. */
  canReorder?: boolean;
  editing?: boolean;
}

/** The garage in the web preview. iOS gets the native SwiftUI list instead. */
export function GarageList({ found }: GarageListProps) {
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
      {found.cars.map(({ car, reasons }) => {
        const openTodos = listTodos(db, car.id).filter((todo) => !todo.done).length;
        const stats = carStats(car.values);
        const cover = covers.get(car.id);
        const hasCover = cover !== undefined && hasPhotoFile(cover);

        return (
          <View key={car.id} style={styles.row}>
            {hasCover ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add a photo of ${car.name}`}
                onPress={() => void addPhotosFromLibrary(mutate, car.id)}
                style={styles.placeholder}>
                <Text style={styles.small}>Add photo</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => openCar(car)}
              style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
              <View style={styles.top}>
                {hasCover ? (
                  <Image
                    source={photoUri(cover)}
                    style={styles.cover}
                    contentFit="cover"
                    transition={150}
                  />
                ) : null}
                <View style={styles.text}>
                  <Text style={styles.name} numberOfLines={2}>
                    {car.name}
                  </Text>
                  {reasons.map((reason) => (
                    <Text key={reason} style={styles.small}>
                      {reason}
                    </Text>
                  ))}
                  {stats.length === 0 || reasons.length > 0 ? null : (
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
                    <Text style={styles.small}>{todoCount(openTodos)}</Text>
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
      {found.parts.length > 0 ? <Text style={styles.small}>Library</Text> : null}
      {found.parts.map((part) => (
        <Pressable
          key={part.id}
          accessibilityRole="button"
          onPress={() => router.push(`/part/${part.kind}/${part.id}`, { withAnchor: true })}
          style={styles.row}>
          <Text style={styles.value}>{part.label}</Text>
          <Text style={styles.small}>{part.kind === 'esc' ? 'ESC' : 'Servo'}</Text>
        </Pressable>
      ))}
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
    alignItems: 'center',
    justifyContent: 'center',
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

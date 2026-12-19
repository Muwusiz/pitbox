import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CarRef } from '@/data/servos';
import { systemColors } from '@/lib/system-colors';

/** Web stand-in for the cars with a library part. */
export function UsedBy({ cars, onOpen }: { cars: CarRef[]; onOpen: (carId: string) => void }) {
  return (
    <View style={styles.section}>
      <Text style={styles.title}>Used by</Text>
      {cars.length === 0 ? <Text style={styles.title}>No cars</Text> : null}
      {cars.map((car) => (
        <Pressable
          key={car.id}
          accessibilityRole="button"
          onPress={() => onOpen(car.id)}
          style={styles.row}>
          <Text style={styles.name}>{car.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  title: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  row: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  name: {
    fontSize: 17,
    color: systemColors.label,
  },
});

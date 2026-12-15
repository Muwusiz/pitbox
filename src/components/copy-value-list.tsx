import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { setCarField } from '@/data/car-edit';
import { copyValueText } from '@/data/copy';
import type { FieldKey } from '@/data/fields';
import { useCopySources, useDb, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Web stand-in for the native list of cars to copy a value from. */
export function CopyValueList({ carId, fieldKey }: { carId: string; fieldKey: FieldKey }) {
  const db = useDb();
  const router = useRouter();
  const mutate = useMutate();

  return (
    <ScrollView contentContainerStyle={styles.list}>
      {useCopySources(carId, fieldKey).map((source) => (
        <Pressable
          key={source.carId}
          accessibilityRole="button"
          style={styles.row}
          onPress={() => {
            mutate((current) => setCarField(current, carId, fieldKey, source.value, source.date));
            router.back();
          }}>
          <Text style={styles.label}>{source.carName}</Text>
          <Text style={styles.value}>{copyValueText(db, fieldKey, source.value)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: systemColors.separator,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  value: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
  },
});

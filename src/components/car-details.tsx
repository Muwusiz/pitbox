import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  FIELD_SECTIONS,
  calculatedRows,
  fieldRows,
  sectionHasValues,
} from '@/data/display';
import { deleteCar, type CarWithValues } from '@/data/repo';
import { useMutate } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { systemColors } from '@/lib/system-colors';

/** One car in the web preview. iOS gets the native SwiftUI form instead. */
export function CarDetails({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();

  const requestDelete = () => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
      router.back();
    });
  };

  const addDetails = (section: string) => {
    // The field picker arrives in M2-2.
    console.log('Add details', car.id, section);
  };

  const rename = () => {
    // Renaming arrives with the field editor in M2-2.
    console.log('Rename', car.id);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {FIELD_SECTIONS.map((section) => {
        if (section.key === 'servo' && !sectionHasValues(car.values, section.key)) {
          return null;
        }

        const rows = fieldRows(car.values, section.key);
        const calculated = section.key === 'performance' ? calculatedRows(car.values) : [];

        return (
          <View key={section.key} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.group}>
              {rows.map((row) => (
                <View key={row.key} style={styles.row}>
                  <Text style={styles.label}>{row.label}</Text>
                  <View style={styles.values}>
                    <View style={styles.valueLine}>
                      <Text style={styles.value}>{row.value}</Text>
                      {row.unit ? <Text style={styles.secondary}>{row.unit}</Text> : null}
                    </View>
                    {row.detail ? <Text style={styles.secondary}>{row.detail}</Text> : null}
                  </View>
                </View>
              ))}
              {calculated.map((row) => (
                <View key={row.key} style={styles.row}>
                  <Text style={styles.label}>{row.label}</Text>
                  <View style={styles.valueLine}>
                    <Text style={styles.value}>{row.value}</Text>
                    {row.unit ? <Text style={styles.secondary}>{row.unit}</Text> : null}
                    <Text style={styles.secondary}>calculated</Text>
                  </View>
                </View>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={() => addDetails(section.key)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Text style={styles.secondary}>Add details</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={rename}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
          <Text style={styles.actionLabel}>Rename</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={requestDelete}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
          <Text style={styles.destructiveLabel}>Delete car</Text>
        </Pressable>
      </View>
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
    gap: 24,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pressed: {
    opacity: 0.6,
  },
  values: {
    alignItems: 'flex-end',
  },
  valueLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  label: {
    flexShrink: 1,
    fontSize: 17,
    color: systemColors.label,
  },
  value: {
    fontSize: 17,
    color: systemColors.label,
    fontVariant: ['tabular-nums'],
  },
  secondary: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  actions: {
    gap: 8,
  },
  actionButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  actionLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  destructiveLabel: {
    fontSize: 17,
    color: '#FF453A',
  },
});

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  FIELD_SECTIONS,
  calculatedRows,
  fieldLabel,
  fieldRows,
  sectionHasValues,
} from '@/data/display';
import { editableFieldsInSection, editorFieldKey, emptyEditableFields } from '@/data/edit';
import { deleteCar, type CarWithValues } from '@/data/repo';
import { useMutate } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { systemColors } from '@/lib/system-colors';

/** One car in the web preview. iOS gets the native SwiftUI form instead. */
export function CarDetails({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const [pickerSection, setPickerSection] = useState<string | null>(null);

  const requestDelete = () => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
      router.back();
    });
  };

  const openField = (fieldKey: string) => {
    setPickerSection(null);
    router.push(`/car/${car.id}/edit/${editorFieldKey(fieldKey)}`);
  };

  const rename = () => {
    router.push(`/car/${car.id}/rename`);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {FIELD_SECTIONS.map((section) => {
        if (section.key === 'servo' && !sectionHasValues(car.values, section.key)) {
          return null;
        }

        const rows = fieldRows(car.values, section.key);
        const calculated = section.key === 'performance' ? calculatedRows(car.values) : [];
        const emptyFields = emptyEditableFields(car.values, section.key);
        const canAddDetails =
          editableFieldsInSection(section.key).length > 0 && emptyFields.length > 0;
        const pickerOpen = pickerSection === section.key;

        return (
          <View key={section.key} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.group}>
              {rows.map((row) => (
                <Pressable
                  key={row.key}
                  accessibilityRole="button"
                  onPress={() => openField(row.key)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <Text style={styles.label}>{row.label}</Text>
                  <View style={styles.values}>
                    <View style={styles.valueLine}>
                      <Text style={styles.value}>{row.value}</Text>
                      {row.unit ? <Text style={styles.secondary}>{row.unit}</Text> : null}
                    </View>
                    {row.detail ? <Text style={styles.secondary}>{row.detail}</Text> : null}
                  </View>
                </Pressable>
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
              {canAddDetails ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: pickerOpen }}
                    onPress={() => setPickerSection(pickerOpen ? null : section.key)}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                    <Text style={styles.secondary}>Add details</Text>
                  </Pressable>
                  {pickerOpen
                    ? emptyFields.map((field) => (
                        <Pressable
                          key={field.key}
                          accessibilityRole="button"
                          onPress={() => openField(field.key)}
                          style={({ pressed }) => [styles.pickerRow, pressed && styles.pressed]}>
                          <Text style={styles.label}>{fieldLabel(field.key)}</Text>
                        </Pressable>
                      ))
                    : null}
                </>
              ) : null}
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
  pickerRow: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingLeft: 32,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: systemColors.separator,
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

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  orderedSections,
  calculatedRows,
  fieldLabel,
  fieldRows,
  sectionHasValues,
  servoRatingRows,
} from '@/data/display';
import {
  editableFieldsInSection,
  editorFieldKey,
  emptyEditableFields,
  stepFieldInfo,
  stepFieldValue,
} from '@/data/edit';
import { escLabel } from '@/data/escs';
import { deleteCar, getCar, setValue, type CarWithValues } from '@/data/repo';
import { servoLabel } from '@/data/servos';
import { useEsc, useMutate, usePhotos, useServo } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { addPhotosFromLibrary } from '@/lib/photo-picker';
import { systemColors } from '@/lib/system-colors';

import { PhotoGallery } from './photo-gallery';
import { TodoSection } from './todo-section';

/** One car in the web preview. iOS gets the native SwiftUI form instead. */
export function CarDetails({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const photos = usePhotos(car.id);
  const esc = useEsc(car.values.esc_id);
  const servo = useServo(car.values.servo_id);
  const escName = esc ? escLabel(esc) : (car.values.esc_id ?? '').trim() || undefined;
  const servoName = servo ? servoLabel(servo) : (car.values.servo_id ?? '').trim() || undefined;
  const [pickerSection, setPickerSection] = useState<string | null>(null);

  const requestDelete = () => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
      router.back();
    });
  };

  const openField = (fieldKey: string) => {
    setPickerSection(null);

    if (fieldKey === 'esc_id') {
      router.push(`/car/${car.id}/pick/esc`);
      return;
    }

    if (fieldKey === 'servo_id') {
      router.push(`/car/${car.id}/pick/servo`);
      return;
    }

    router.push(`/car/${car.id}/edit/${editorFieldKey(fieldKey)}`);
  };

  const stepField = (fieldKey: string, delta: number) => {
    // Read the stored value inside the mutation so quick taps each count.
    mutate((db) => {
      const stored = getCar(db, car.id)?.values[fieldKey];
      const next = stepFieldValue(fieldKey, stored, delta);

      if (next !== null) {
        setValue(db, car.id, fieldKey, next);
      }
    });
  };

  const rename = () => {
    router.push(`/car/${car.id}/rename`);
  };

  const openHistory = () => {
    router.push(`/car/${car.id}/history`);
  };

  const openPhoto = (photoId: string) => {
    router.push(`/car/${car.id}/photo/${photoId}`);
  };

  const addPhoto = () => {
    void addPhotosFromLibrary(mutate, car.id);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {photos.length > 0 ? (
        <PhotoGallery photos={photos} onPressPhoto={openPhoto} />
      ) : null}
      {orderedSections().map((section) => {
        if (section.key === 'servo' && !sectionHasValues(car.values, section.key)) {
          return null;
        }

        const rows = fieldRows(car.values, section.key, {
          esc_id: escName,
          servo_id: servoName,
        });
        const ratingRows =
          section.key === 'servo' ? servoRatingRows(servo?.ratings ?? []) : [];
        const calculated = section.key === 'performance' ? calculatedRows(car.values) : [];
        const emptyFields = emptyEditableFields(car.values, section.key);
        const canAddDetails =
          editableFieldsInSection(section.key).length > 0 && emptyFields.length > 0;
        const pickerOpen = pickerSection === section.key;

        return (
          <View key={section.key} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.group}>
              {rows.map((row) => {
                const stepInfo = stepFieldInfo(row.key, car.values[row.key]);

                if (stepInfo !== null) {
                  const atMin = stepInfo.value <= stepInfo.min;
                  const atMax = stepInfo.value >= stepInfo.max;

                  return (
                    <View key={row.key} style={styles.row}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => openField(row.key)}
                        style={({ pressed }) => [styles.rowLabelButton, pressed && styles.pressed]}>
                        <Text style={styles.label}>{row.label}</Text>
                      </Pressable>
                      <View style={styles.inlineValues}>
                        <View style={styles.values}>
                          <View style={styles.valueLine}>
                            <Text style={styles.value}>{row.value}</Text>
                            {row.unit ? <Text style={styles.secondary}>{row.unit}</Text> : null}
                          </View>
                          {row.detail ? (
                            <Text style={styles.secondary}>{row.detail}</Text>
                          ) : null}
                        </View>
                        <View style={styles.stepperButtons}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Decrease ${row.label}`}
                            disabled={atMin}
                            onPress={() => stepField(row.key, -1)}
                            style={({ pressed }) => [
                              styles.stepButton,
                              atMin && styles.stepButtonDisabled,
                              pressed && styles.pressed,
                            ]}>
                            <Text style={styles.stepButtonLabel}>−</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Increase ${row.label}`}
                            disabled={atMax}
                            onPress={() => stepField(row.key, 1)}
                            style={({ pressed }) => [
                              styles.stepButton,
                              atMax && styles.stepButtonDisabled,
                              pressed && styles.pressed,
                            ]}>
                            <Text style={styles.stepButtonLabel}>+</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                }

                return (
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
                );
              })}
              {ratingRows.map((row) => (
                <View key={row.key} style={styles.row}>
                  <Text style={styles.label}>{row.label}</Text>
                  <Text style={styles.value}>{row.value}</Text>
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
      <TodoSection car={car} />
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={addPhoto}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
          <Text style={styles.actionLabel}>Add photo</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={rename}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
          <Text style={styles.actionLabel}>Rename</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={openHistory}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
          <Text style={styles.actionLabel}>History</Text>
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
  rowLabelButton: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  inlineValues: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperButtons: {
    flexDirection: 'row',
    gap: 4,
  },
  stepButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  stepButtonDisabled: {
    opacity: 0.35,
  },
  stepButtonLabel: {
    fontSize: 20,
    color: systemColors.label,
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

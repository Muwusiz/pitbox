import { useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { carSections, hasDetails } from '@/data/car-sections';
import { servoSpecs, topSpeedStat } from '@/data/display';
import { escLabel } from '@/data/escs';
import { deleteCar, duplicateCar, type CarWithValues } from '@/data/repo';
import { servoLabel } from '@/data/servos';
import { accentHex } from '@/data/settings';
import { useEsc, useMutate, usePhotos, useServo } from '@/data/store';
import { askDuplicateName } from '@/lib/ask-duplicate-name';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { addPhotosFromLibrary } from '@/lib/photo-picker';
import { systemColors } from '@/lib/system-colors';

import { CalculatedFieldRow, FieldRow } from './field-row';
import { PhotoGallery } from './photo-gallery';
import { TodoSection } from './todo-section';

/** One car in the web preview. iOS gets the native SwiftUI form instead. */
export function CarDetails({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const photos = usePhotos(car.id);
  const esc = useEsc(car.values.esc_id);
  const servo = useServo(car.values.servo_id);
  const specs = servoSpecs(servo?.ratings ?? []);
  const speed = topSpeedStat(car.values);
  const escName = esc ? escLabel(esc) : (car.values.esc_id ?? '').trim() || undefined;
  const servoName = servo ? servoLabel(servo) : (car.values.servo_id ?? '').trim() || undefined;
  const partNames: Partial<Record<string, string>> = { esc_id: escName, servo_id: servoName };
  /** Whether the empty rows show too, so they can be filled in. */
  const [editing, setEditing] = useState(() => !hasDetails(car));

  const requestDelete = () => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
      router.back();
    });
  };

  const rename = () => {
    router.push(`/car/${car.id}/rename`);
  };

  const duplicate = () => {
    askDuplicateName(car.name, (name) => {
      const copy = mutate((db) => duplicateCar(db, car.id, name));

      router.push(`/car/${copy.id}`);
    });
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
    <View style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        {speed ? (
          <View style={styles.speed}>
            <Text style={styles.value}>{`${speed.value} ${speed.unit ?? ''}`}</Text>
            <Text style={styles.speedLabel}>{speed.label}</Text>
          </View>
        ) : null}
        {photos.length > 0 ? (
          <PhotoGallery photos={photos} onPressPhoto={openPhoto} />
        ) : null}
        {carSections(car, editing).map((section) => {
          if (section.key === 'maintenance') {
            return <TodoSection key={section.key} car={car} title={section.title} />;
          }

          return (
            <View key={section.key} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={styles.group}>
                {section.rows.map((row) =>
                  'calculated' in row ? (
                    <CalculatedFieldRow key={row.key} row={row.calculated} />
                  ) : (
                    <Fragment key={row.key}>
                      <FieldRow
                        car={car}
                        fieldKey={row.key}
                        filled={row.filled}
                        partName={partNames[row.key]}
                      />
                      {row.key === 'servo_id' && row.filled && specs ? (
                        <View style={styles.row}>
                          <Text style={styles.label}>{specs.label}</Text>
                          <Text style={styles.value}>{specs.value}</Text>
                        </View>
                      ) : null}
                    </Fragment>
                  )
                )}
              </View>
            </View>
          );
        })}
        <View style={styles.actions}>
          {editing ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/car/${car.id}/value/new`)}
              style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
              <Text style={[styles.actionLabel, { color: accentHex() }]}>New value</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/car/${car.id}/notes`)}
            style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
            <Text style={styles.actionLabel}>{car.values.notes ? 'Notes' : 'Add notes'}</Text>
          </Pressable>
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
            onPress={duplicate}
            style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
            <Text style={styles.actionLabel}>Duplicate</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/car/${car.id}/gearing`)}
            style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
            <Text style={styles.actionLabel}>Gearing calculator</Text>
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
      <Pressable
        accessibilityRole="button"
        onPress={() => setEditing((current) => !current)}
        style={styles.editButton}>
        <Text style={styles.actionLabel}>{editing ? 'Done' : 'Edit'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  content: {
    padding: 16,
    paddingBottom: 80,
    gap: 24,
  },
  speed: {
    alignItems: 'flex-end',
  },
  speedLabel: {
    fontSize: 12,
    color: systemColors.secondaryLabel,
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
  editButton: {
    position: 'absolute',
    right: 20,
    bottom: 12,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: systemColors.systemBackground,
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

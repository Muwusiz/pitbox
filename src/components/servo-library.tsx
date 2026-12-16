import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DISPLAY_UNITS } from '@/data/display';
import {
  carsUsingServo,
  deleteServo,
  servoLabel,
  type Servo,
  type ServoRating,
} from '@/data/servos';
import { useMutate, useServos } from '@/data/store';
import { torqueFromKgCm } from '@/data/units';
import { systemColors } from '@/lib/system-colors';

import { LibrarySwitch, type LibraryProps } from './library-switch';

function highestRating(servo: Servo): ServoRating | null {
  let highest: ServoRating | null = null;

  for (const rating of servo.ratings) {
    if (!highest || rating.voltage > highest.voltage) {
      highest = rating;
    }
  }

  return highest;
}

function ratingSummary(rating: ServoRating): string {
  const parts: string[] = [];

  if (rating.speed_s60 !== null) {
    parts.push(`${rating.speed_s60.toFixed(2)} s`);
  }

  const torque = torqueFromKgCm(rating.torque_kgcm, DISPLAY_UNITS.torque);

  if (torque !== null) {
    parts.push(`${Math.round(torque)} ${DISPLAY_UNITS.torque}`);
  }

  const voltage = `${rating.voltage.toFixed(1)} V`;

  return parts.length === 0 ? voltage : `${parts.join(' · ')} at ${voltage}`;
}

function usedByMessage(count: number): string {
  return count === 1
    ? 'Used by 1 car. It keeps showing it.'
    : `Used by ${count} cars. They keep showing it.`;
}

/** The servo library in the web preview. iOS gets the native SwiftUI list instead. */
export function ServoLibrary({ onSwitch }: LibraryProps) {
  const servos = useServos();
  const mutate = useMutate();
  const router = useRouter();

  const remove = (servo: Servo) => {
    const count = mutate((db) => carsUsingServo(db, servo.id).length);

    if (count > 0) {
      const confirmed = window.confirm(
        `Delete ${servoLabel(servo)}?\n\n${usedByMessage(count)}`
      );

      if (!confirmed) {
        return;
      }
    }

    mutate((db) => deleteServo(db, servo.id));
  };

  if (servos.length === 0) {
    return (
      <View style={[styles.screen, styles.emptyScreen]}>
        <LibrarySwitch kind="servos" onSwitch={onSwitch} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/servo/new')}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
          <Text style={styles.addLabel}>Add servo</Text>
        </Pressable>
        <View style={styles.emptyContent}>
          <Text style={styles.emptyText}>No servos yet. Add the ones your cars use.</Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      <LibrarySwitch kind="servos" onSwitch={onSwitch} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/servo/new')}
        style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
        <Text style={styles.addLabel}>Add servo</Text>
      </Pressable>
      {servos.map((servo) => {
        const highest = highestRating(servo);
        const summary = [servo.size, highest && ratingSummary(highest)]
          .filter(Boolean)
          .join(' · ');

        return (
          <View key={servo.id} style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/servo/${servo.id}`)}
              style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
              <Text style={styles.name} numberOfLines={1}>
                {servoLabel(servo)}
              </Text>
              {summary === '' ? null : (
                <Text style={styles.summary} numberOfLines={1}>
                  {summary}
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${servoLabel(servo)}`}
              onPress={() => remove(servo)}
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
    backgroundColor: systemColors.systemGroupedBackground,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  addButton: {
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  addLabel: {
    fontSize: 17,
    color: systemColors.label,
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
  pressed: {
    opacity: 0.6,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
    color: systemColors.label,
  },
  summary: {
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
  emptyScreen: {
    padding: 16,
  },
  emptyContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});

import { Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PartNameFields } from '@/components/part-name-fields';
import { DISPLAY_UNITS } from '@/data/display';
import {
  addServo,
  deleteServo,
  evaluateServoInput,
  updateServo,
  type Servo,
  type ServoInput,
  type ServoRating,
} from '@/data/servos';
import { SERVO_SIZES } from '@/data/servo-size';
import { useCars, useMutate, useServo, useServos } from '@/data/store';
import { torqueFromKgCm, torqueToKgCm } from '@/data/units';
import { systemColors } from '@/lib/system-colors';

const RED = '#FF453A';

interface RatingDraft {
  key: string;
  voltage: string;
  speed: string;
  torque: string;
  initial?: {
    voltage: string;
    speed: string;
    torque: string;
  };
  source?: ServoRating;
}

interface InitialServoState {
  brand: string;
  model: string;
  /** Empty for none. */
  size: string;
  ratings: RatingDraft[];
}

type ParsedNumber = number | null | 'invalid';

function trimmed(value: number, places: number): string {
  const factor = 10 ** places;
  const rounded = Math.round(value * factor) / factor;
  const text = rounded.toFixed(places);

  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}

function formatTorqueInput(torqueKgcm: number | null): string {
  if (torqueKgcm === null) {
    return '';
  }

  const display = torqueFromKgCm(torqueKgcm, DISPLAY_UNITS.torque);

  return display === null ? '' : trimmed(display, 2);
}

function draftFromRating(rating: ServoRating, index: number): RatingDraft {
  const voltage = trimmed(rating.voltage, 2);
  const speed = rating.speed_s60 === null ? '' : trimmed(rating.speed_s60, 3);
  const torque = formatTorqueInput(rating.torque_kgcm);

  return {
    key: `existing-${index}`,
    voltage,
    speed,
    torque,
    initial: { voltage, speed, torque },
    source: rating,
  };
}

function buildInitialState(servo: Servo | undefined): InitialServoState {
  if (!servo) {
    return {
      brand: '',
      model: '',
      size: '',
      ratings: [{ key: 'new-0', voltage: '', speed: '', torque: '' }],
    };
  }

  return {
    brand: servo.brand ?? '',
    model: servo.model ?? '',
    size: servo.size ?? '',
    ratings: servo.ratings.map(draftFromRating),
  };
}

function parseInputNumber(text: string): ParsedNumber {
  const value = text.trim();

  if (value === '') {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : 'invalid';
}

function sameOptionalNumber(a: number | null, b: number | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }

  return a === b;
}

function initialNumber(draft: RatingDraft, field: 'voltage' | 'speed' | 'torque'): number | null {
  if (!draft.initial) {
    return null;
  }

  const parsed = parseInputNumber(draft.initial[field]);

  return typeof parsed === 'number' ? parsed : null;
}

function buildInput(
  brand: string,
  model: string,
  size: string,
  drafts: RatingDraft[]
): ServoInput {
  return {
    brand: brand.trim(),
    model: model.trim(),
    size: size || null,
    ratings: drafts.map((draft) => {
      const voltageParsed = parseInputNumber(draft.voltage);
      const speedParsed = parseInputNumber(draft.speed);
      const torqueParsed = parseInputNumber(draft.torque);

      const voltage =
        draft.source &&
        typeof voltageParsed === 'number' &&
        sameOptionalNumber(voltageParsed, initialNumber(draft, 'voltage'))
          ? draft.source.voltage
          : typeof voltageParsed === 'number'
            ? voltageParsed
            : 0;

      let speed: number | null;

      if (speedParsed === null) {
        speed = null;
      } else if (
        draft.source &&
        typeof speedParsed === 'number' &&
        sameOptionalNumber(speedParsed, initialNumber(draft, 'speed'))
      ) {
        speed = draft.source.speed_s60;
      } else {
        speed = typeof speedParsed === 'number' ? speedParsed : 0;
      }

      let torqueKgcm: number | null;

      if (torqueParsed === null) {
        torqueKgcm = null;
      } else if (
        draft.source &&
        typeof torqueParsed === 'number' &&
        sameOptionalNumber(torqueParsed, initialNumber(draft, 'torque'))
      ) {
        torqueKgcm = draft.source.torque_kgcm;
      } else if (typeof torqueParsed === 'number') {
        torqueKgcm = torqueToKgCm(torqueParsed, DISPLAY_UNITS.torque) ?? 0;
      } else {
        torqueKgcm = 0;
      }

      return { voltage, speed_s60: speed, torque_kgcm: torqueKgcm };
    }),
  };
}

interface ComparableRating {
  voltage: number | null;
  speed: number | null;
  torque: number | null;
}

function comparableNumber(parsed: ParsedNumber): number | null {
  if (parsed === null) {
    return null;
  }

  return parsed === 'invalid' ? Number.NaN : parsed;
}

function comparableRatings(drafts: RatingDraft[]): ComparableRating[] {
  return drafts.map((draft) => ({
    voltage: comparableNumber(parseInputNumber(draft.voltage)),
    speed: comparableNumber(parseInputNumber(draft.speed)),
    torque: comparableNumber(parseInputNumber(draft.torque)),
  }));
}

function sortKey(value: number | null): number {
  if (value === null) {
    return Number.POSITIVE_INFINITY;
  }

  return Number.isNaN(value) ? Number.MAX_VALUE : value;
}

function sameValue(a: number | null, b: number | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }

  if (Number.isNaN(a) || Number.isNaN(b)) {
    return Number.isNaN(a) && Number.isNaN(b);
  }

  return a === b;
}

function sameRatings(a: ComparableRating[], b: ComparableRating[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  const compare = (left: ComparableRating, right: ComparableRating): number =>
    sortKey(left.voltage) - sortKey(right.voltage) ||
    sortKey(left.speed) - sortKey(right.speed) ||
    sortKey(left.torque) - sortKey(right.torque);

  const sortedA = [...a].sort(compare);
  const sortedB = [...b].sort(compare);

  return sortedA.every((item, index) => {
    const other = sortedB[index];

    return (
      sameValue(item.voltage, other.voltage) &&
      sameValue(item.speed, other.speed) &&
      sameValue(item.torque, other.torque)
    );
  });
}

/** Adding or editing a servo in the web preview. iOS gets the native sheet form instead. */
export function ServoForm({
  servoId,
  onDone,
}: {
  servoId?: string;
  onDone: (servoId: string | null) => void;
}) {
  const existing = useServo(servoId);
  const servos = useServos();
  const cars = useCars();
  const mutate = useMutate();
  const [initial] = useState(() => buildInitialState(existing));
  const [brand, setBrand] = useState(initial.brand);
  const [model, setModel] = useState(initial.model);
  const [size, setSize] = useState(initial.size);
  const [ratings, setRatings] = useState<RatingDraft[]>(initial.ratings);
  const nextKey = useRef(0);

  const usedBy = servoId
    ? cars
        .filter((car) => car.values.servo_id === servoId)
        .map((car) => car.name)
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    : [];

  const input = buildInput(brand, model, size, ratings);
  const evaluation = evaluateServoInput(input);
  const changed =
    brand.trim() !== initial.brand.trim() ||
    model.trim() !== initial.model.trim() ||
    size !== initial.size ||
    !sameRatings(comparableRatings(ratings), comparableRatings(initial.ratings));
  const canSave = evaluation.ok && changed;

  const addRating = () => {
    const key = `added-${nextKey.current}`;
    nextKey.current += 1;
    setRatings((current) => [...current, { key, voltage: '', speed: '', torque: '' }]);
  };

  const updateRating = (
    key: string,
    patch: Partial<Pick<RatingDraft, 'voltage' | 'speed' | 'torque'>>
  ) => {
    setRatings((current) =>
      current.map((rating) => (rating.key === key ? { ...rating, ...patch } : rating))
    );
  };

  const removeRating = (key: string) => {
    setRatings((current) => current.filter((rating) => rating.key !== key));
  };

  const save = () => {
    if (!canSave) {
      return;
    }

    const saved = mutate((db) =>
      servoId ? updateServo(db, servoId, input) : addServo(db, input)
    );

    onDone(saved.id);
  };

  const confirmRemove = () => {
    if (!servoId) {
      return;
    }

    mutate((db) => deleteServo(db, servoId));
    onDone(null);
  };

  const remove = () => {
    if (!servoId) {
      return;
    }

    const count = usedBy.length;

    if (count > 0) {
      const confirmed = window.confirm(
        `Delete servo?\n\n${
          count === 1
            ? 'Used by 1 car. It keeps showing it.'
            : `Used by ${count} cars. They keep showing it.`
        }`
      );

      if (!confirmed) {
        return;
      }
    }

    confirmRemove();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: servoId ? 'Edit servo' : 'New servo' }} />
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => onDone(null)} hitSlop={8}>
          <Text style={styles.action}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSave }}
          disabled={!canSave}
          onPress={save}
          hitSlop={8}>
          <Text style={[styles.action, !canSave && styles.disabled]}>Save</Text>
        </Pressable>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Servo</Text>
        <PartNameFields
          kind="servo"
          brand={brand}
          model={model}
          onBrandChange={setBrand}
          onModelChange={setModel}
          library={servos.map((item) => item.brand)}
          autoFocus={!servoId}
        />
        <View style={styles.sizes}>
          <Text style={styles.secondary}>Size</Text>
          {SERVO_SIZES.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: size === option }}
              onPress={() => setSize(size === option ? '' : option)}>
              <Text style={[styles.action, size !== option && styles.disabled]}>{option}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {servoId && usedBy.length > 0 ? (
        <View style={styles.usedByRow}>
          <Text style={styles.usedByLabel}>Used by</Text>
          <Text style={styles.usedByValue}>{usedBy.join(', ')}</Text>
        </View>
      ) : null}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Ratings</Text>
        {ratings.map((rating) => (
          <View key={rating.key} style={styles.ratingCard}>
            <View style={styles.fieldLine}>
              <Text style={styles.fieldLabel}>Voltage</Text>
              <TextInput
                accessibilityLabel="Voltage"
                keyboardType="decimal-pad"
                placeholder="6.0"
                placeholderTextColor={systemColors.secondaryLabel}
                value={rating.voltage}
                onChangeText={(value) => updateRating(rating.key, { voltage: value })}
                style={[styles.input, styles.flexInput]}
              />
              <Text style={styles.unit}>V</Text>
            </View>
            <View style={styles.fieldLine}>
              <Text style={styles.fieldLabel}>Speed</Text>
              <TextInput
                accessibilityLabel="Speed"
                keyboardType="decimal-pad"
                placeholder="0.10"
                placeholderTextColor={systemColors.secondaryLabel}
                value={rating.speed}
                onChangeText={(value) => updateRating(rating.key, { speed: value })}
                style={[styles.input, styles.flexInput]}
              />
              <Text style={styles.unit}>s/60°</Text>
            </View>
            <View style={styles.fieldLine}>
              <Text style={styles.fieldLabel}>Torque</Text>
              <TextInput
                accessibilityLabel="Torque"
                keyboardType="decimal-pad"
                placeholder="Torque"
                placeholderTextColor={systemColors.secondaryLabel}
                value={rating.torque}
                onChangeText={(value) => updateRating(rating.key, { torque: value })}
                style={[styles.input, styles.flexInput]}
              />
              <Text style={styles.unit}>{DISPLAY_UNITS.torque}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => removeRating(rating.key)}
              hitSlop={8}
              style={({ pressed }) => [styles.deleteRowButton, pressed && styles.pressed]}>
              <Text style={styles.deleteRowLabel}>Delete</Text>
            </Pressable>
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={addRating}
          style={({ pressed }) => [styles.addRow, pressed && styles.pressed]}>
          <Text style={styles.secondary}>Add voltage</Text>
        </Pressable>
      </View>
      {evaluation.ok ? null : <Text style={styles.error}>{evaluation.error}</Text>}
      {servoId ? (
        <Pressable
          accessibilityRole="button"
          onPress={remove}
          style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
          <Text style={styles.deleteLabel}>Delete servo</Text>
        </Pressable>
      ) : null}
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
    gap: 16,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  action: {
    fontSize: 17,
    color: systemColors.label,
  },
  disabled: {
    opacity: 0.4,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  sizes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
  },
  usedByRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  usedByLabel: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  usedByValue: {
    flex: 1,
    fontSize: 15,
    color: systemColors.label,
  },
  ratingCard: {
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  fieldLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fieldLabel: {
    width: 64,
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  flexInput: {
    flex: 1,
  },
  unit: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
  },
  deleteRowButton: {
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  deleteRowLabel: {
    fontSize: 15,
    color: RED,
  },
  addRow: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  secondary: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  pressed: {
    opacity: 0.6,
  },
  error: {
    fontSize: 15,
    color: RED,
    paddingHorizontal: 4,
  },
  deleteButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  deleteLabel: {
    fontSize: 17,
    color: RED,
  },
});

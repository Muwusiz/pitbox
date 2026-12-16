import {
  Button,
  Form,
  HStack,
  Host,
  LabeledContent,
  Picker,
  Section,
  SwipeActions,
  Text,
  TextField,
  VStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  keyboardType,
  pickerStyle,
  shapes,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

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
import { accentHex } from '@/data/settings';
import { useCars, useMutate, useServo, useServos } from '@/data/store';
import { torqueFromKgCm, torqueToKgCm } from '@/data/units';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const RED = '#FF453A';
const unitStyle = [font({ textStyle: 'body' }), foregroundStyle(secondary)];
const fieldLabelStyle = [
  font({ textStyle: 'subheadline' }),
  foregroundStyle(secondary),
  frame({ width: 64, alignment: 'leading' }),
];
const ratingLineStyle = [frame({ minHeight: 44 })];
const errorStyle = [font({ textStyle: 'footnote' }), foregroundStyle(RED)];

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
    // A rating row left completely blank is ignored rather than rejected.
    ratings: drafts
      .filter((draft) => (draft.voltage + draft.speed + draft.torque).trim() !== '')
      .map((draft) => {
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

function usedByMessage(count: number): string {
  return count === 1
    ? 'Used by 1 car. It keeps showing it.'
    : `Used by ${count} cars. They keep showing it.`;
}

function RatingRow({
  rating,
  unit,
  onChange,
  onDelete,
}: {
  rating: RatingDraft;
  unit: string;
  onChange: (patch: Partial<Pick<RatingDraft, 'voltage' | 'speed' | 'torque'>>) => void;
  onDelete: () => void;
}) {
  const voltageState = useNativeState(rating.voltage);
  const speedState = useNativeState(rating.speed);
  const torqueState = useNativeState(rating.torque);

  return (
    <SwipeActions>
      <VStack
        alignment="leading"
        spacing={0}
        modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <HStack spacing={8} alignment="center" modifiers={ratingLineStyle}>
          <Text modifiers={fieldLabelStyle}>Voltage</Text>
          <TextField
            text={voltageState}
            placeholder="6.0"
            onTextChange={(text) => onChange({ voltage: text })}
            modifiers={[
              accessibilityLabel('Voltage'),
              keyboardType('decimal-pad'),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
            ]}
          />
          <Text modifiers={unitStyle}>V</Text>
        </HStack>
        <HStack spacing={8} alignment="center" modifiers={ratingLineStyle}>
          <Text modifiers={fieldLabelStyle}>Speed</Text>
          <TextField
            text={speedState}
            placeholder="0.10"
            onTextChange={(text) => onChange({ speed: text })}
            modifiers={[
              accessibilityLabel('Speed'),
              keyboardType('decimal-pad'),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
            ]}
          />
          <Text modifiers={unitStyle}>s/60°</Text>
        </HStack>
        <HStack spacing={8} alignment="center" modifiers={ratingLineStyle}>
          <Text modifiers={fieldLabelStyle}>Torque</Text>
          <TextField
            text={torqueState}
            placeholder={unit === 'oz-in' ? '400' : '30'}
            onTextChange={(text) => onChange({ torque: text })}
            modifiers={[
              accessibilityLabel('Torque'),
              keyboardType('decimal-pad'),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
            ]}
          />
          <Text modifiers={unitStyle}>{unit}</Text>
        </HStack>
      </VStack>
      <SwipeActions.Actions edge="trailing">
        <Button label="Delete" role="destructive" onPress={onDelete} />
      </SwipeActions.Actions>
    </SwipeActions>
  );
}

/** Adding or editing a servo on the phone. */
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
    patch: Partial<Pick<RatingDraft, 'voltage' | 'speed' | 'torque'>>,
  ) => {
    setRatings((current) =>
      current.map((rating) => (rating.key === key ? { ...rating, ...patch } : rating)),
    );
  };

  const removeRating = (key: string) => {
    setRatings((current) => current.filter((rating) => rating.key !== key));
  };

  const save = () => {
    if (!canSave) {
      return;
    }

    const saved = mutate((db) => (servoId ? updateServo(db, servoId, input) : addServo(db, input)));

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
      Alert.alert('Delete servo?', usedByMessage(count), [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: confirmRemove },
      ]);
      return;
    }

    confirmRemove();
  };

  return (
    <>
      <Stack.Screen options={{ title: servoId ? 'Edit servo' : 'New servo' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => onDone(null)}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!canSave} onPress={save}>
          Save
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section>
            <PartNameFields
              kind="servo"
              brand={brand}
              model={model}
              onBrandChange={setBrand}
              onModelChange={setModel}
              library={servos.map((item) => item.brand)}
              autoFocus={!servoId}
            />
            <Picker
              label="Size"
              selection={size}
              onSelectionChange={(value) => setSize(String(value))}
              modifiers={[pickerStyle('menu'), tint('secondary')]}>
              <Text modifiers={[tag('')]}>Not set</Text>
              {SERVO_SIZES.map((option) => (
                <Text key={option} modifiers={[tag(option)]}>
                  {option}
                </Text>
              ))}
            </Picker>
          </Section>
          {servoId && usedBy.length > 0 ? (
            <Section>
              <LabeledContent label="Used by">
                <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(secondary)]}>
                  {usedBy.join(', ')}
                </Text>
              </LabeledContent>
            </Section>
          ) : null}
          <Section
            title="Ratings"
            // Always here, empty or not: adding or removing a footer makes
            // SwiftUI rebuild the section, which closes the keyboard.
            footer={
              <Text modifiers={errorStyle}>
                {evaluation.ok || !changed ? '' : evaluation.error}
              </Text>
            }>
            {ratings.map((rating) => (
              <RatingRow
                key={rating.key}
                rating={rating}
                unit={DISPLAY_UNITS.torque}
                onChange={(patch) => updateRating(rating.key, patch)}
                onDelete={() => removeRating(rating.key)}
              />
            ))}
            <Button onPress={addRating} modifiers={[buttonStyle('plain')]}>
              <Text
                modifiers={[
                  foregroundStyle(accentHex()),
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                  contentShape(shapes.rectangle()),
                ]}>
                Add voltage
              </Text>
            </Button>
          </Section>
          {servoId ? (
            <Section>
              <Button
                role="destructive"
                onPress={remove}
                modifiers={[
                  buttonStyle('plain'),
                  frame({ maxWidth: Infinity, alignment: 'center' }),
                ]}>
                <Text modifiers={[foregroundStyle(RED)]}>Delete servo</Text>
              </Button>
            </Section>
          ) : null}
        </Form>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

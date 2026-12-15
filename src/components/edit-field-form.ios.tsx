import {
  Button,
  DatePicker,
  Form,
  HStack,
  Host,
  Picker,
  Section,
  Spacer,
  Stepper,
  Text,
  TextField,
  VStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  autocorrectionDisabled,
  buttonStyle,
  contentShape,
  datePickerStyle,
  font,
  foregroundStyle,
  frame,
  keyboardType,
  pickerStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { CopySource } from '@/data/copy';
import { fieldHint, fieldLabel, formatFieldValue } from '@/data/display';
import {
  CUSTOM_PITCH,
  PITCH_OPTIONS,
  editKindForField,
  editorFieldKey,
  evaluateBestSpeed,
  evaluateCells,
  evaluateFieldInput,
  evaluatePitch,
  formatCellCount,
  formatDateValue,
  initialCells,
  initialDateObject,
  initialFieldInput,
  pitchSelection,
  unitForField,
} from '@/data/edit';
import type { FieldKey } from '@/data/fields';
import { setValue, type CarWithValues } from '@/data/repo';
import { useCopySources, useMutate } from '@/data/store';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const hintStyle = [font({ textStyle: 'footnote' }), foregroundStyle(secondary)];
const unitStyle = [font({ textStyle: 'body' }), foregroundStyle(secondary)];
const voltageStyle = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];

function hintFooter(fieldKey: string) {
  const hint = fieldHint(fieldKey);

  return hint ? <Text modifiers={hintStyle}>{hint}</Text> : undefined;
}

/**
 * Editing one car field on the phone. The control follows the field kind;
 * parsing, validation and unit conversion live in `src/data/edit.ts`.
 */
export function EditFieldForm({ car, fieldKey }: { car: CarWithValues; fieldKey: string }) {
  const router = useRouter();
  const mutate = useMutate();
  const kind = editKindForField(fieldKey);
  const stored = car.values[fieldKey];

  const [input, setInput] = useState(() => initialFieldInput(fieldKey, stored));
  const textState = useNativeState(initialFieldInput(fieldKey, stored));

  const storedCellsValue = car.values.cells;
  const [cells, setCells] = useState(() => initialCells(storedCellsValue));

  const initialPitch = pitchSelection(stored);
  const [pitchOption, setPitchOption] = useState<string>(initialPitch.option);
  const [pitchCustom, setPitchCustom] = useState(initialPitch.custom);
  const pitchCustomState = useNativeState(initialPitch.custom);

  const [speedDate, setSpeedDate] = useState(() =>
    initialDateObject(car.values.best_speed_date)
  );

  const copyFieldKey = editorFieldKey(fieldKey) as FieldKey;
  const copySourceList = useCopySources(car.id, copyFieldKey);

  const fieldResult = evaluateFieldInput(fieldKey, stored, input);
  const cellsResult = evaluateCells(storedCellsValue, cells);
  const pitchResult = evaluatePitch(stored, pitchOption, pitchCustom);
  const bestSpeedResult = evaluateBestSpeed(
    car.values.best_speed_kmh,
    car.values.best_speed_date,
    input,
    formatDateValue(speedDate)
  );

  let canSave = false;

  switch (kind) {
    case 'cells':
      canSave = cellsResult.valid && cellsResult.changed;
      break;
    case 'pitch':
      canSave = pitchResult.valid && pitchResult.changed;
      break;
    case 'best_speed':
      canSave = bestSpeedResult.valid && bestSpeedResult.changed;
      break;
    case 'text':
    case 'number':
    case 'integer':
      canSave = fieldResult.valid && fieldResult.changed;
      break;
    default:
      canSave = false;
  }

  const hasStoredValue =
    (stored ?? '').trim() !== '' ||
    (kind === 'best_speed' && (car.values.best_speed_date ?? '').trim() !== '');

  const save = () => {
    if (!canSave) {
      return;
    }

    switch (kind) {
      case 'cells':
        if (cellsResult.value !== null) {
          const value = cellsResult.value;
          mutate((db) => setValue(db, car.id, fieldKey, value));
        }
        break;
      case 'pitch':
        if (pitchResult.value !== null) {
          const value = pitchResult.value;
          mutate((db) => setValue(db, car.id, fieldKey, value));
        }
        break;
      case 'best_speed':
        if (bestSpeedResult.speed !== null && bestSpeedResult.date !== null) {
          const speed = bestSpeedResult.speed;
          const date = bestSpeedResult.date;
          mutate((db) => {
            setValue(db, car.id, 'best_speed_kmh', speed);
            setValue(db, car.id, 'best_speed_date', date);
          });
        }
        break;
      case 'text':
      case 'number':
      case 'integer':
        if (fieldResult.value !== null) {
          const value = fieldResult.value;
          mutate((db) => setValue(db, car.id, fieldKey, value));
        }
        break;
      default:
        return;
    }

    router.back();
  };

  const clear = () => {
    if (!hasStoredValue) {
      return;
    }

    if (kind === 'best_speed') {
      mutate((db) => {
        setValue(db, car.id, 'best_speed_kmh', null);
        setValue(db, car.id, 'best_speed_date', null);
      });
    } else {
      mutate((db) => setValue(db, car.id, fieldKey, null));
    }

    router.back();
  };

  const copyFrom = (source: CopySource) => {
    if (copyFieldKey === 'best_speed_kmh') {
      mutate((db) => {
        setValue(db, car.id, 'best_speed_kmh', source.value);
        setValue(db, car.id, 'best_speed_date', source.date ?? null);
      });
    } else {
      mutate((db) => setValue(db, car.id, copyFieldKey, source.value));
    }

    router.back();
  };

  const renderControl = () => {
    if (kind === 'cells') {
      const formatted = formatCellCount(cells);

      return (
        <Section footer={hintFooter('cells')}>
          <VStack alignment="leading" spacing={4}>
            <Stepper
              label={formatted.label}
              value={cells}
              min={1}
              max={12}
              step={1}
              onValueChange={(value) => setCells(Math.round(value))}
            />
            <Text modifiers={voltageStyle}>{formatted.voltage}</Text>
          </VStack>
        </Section>
      );
    }

    if (kind === 'pitch') {
      return (
        <Section footer={hintFooter('pitch')}>
          <Picker
            label="Pitch"
            selection={pitchOption}
            onSelectionChange={(value) => setPitchOption(String(value))}
            modifiers={[pickerStyle('menu')]}>
            {PITCH_OPTIONS.map((option) => (
              <Text key={option} modifiers={[tag(option)]}>
                {option}
              </Text>
            ))}
            <Text modifiers={[tag(CUSTOM_PITCH)]}>{CUSTOM_PITCH}</Text>
          </Picker>
          {pitchOption === CUSTOM_PITCH ? (
            <TextField
              text={pitchCustomState}
              autoFocus
              placeholder="Custom pitch"
              onTextChange={setPitchCustom}
              modifiers={[autocorrectionDisabled()]}
            />
          ) : null}
        </Section>
      );
    }

    if (kind === 'best_speed') {
      return (
        <>
          <Section footer={hintFooter('best_speed_kmh')}>
            <HStack spacing={8} alignment="center">
              <TextField
                text={textState}
                autoFocus
                placeholder="Value"
                onTextChange={setInput}
                modifiers={[
                  keyboardType('decimal-pad'),
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                ]}
              />
              <Text modifiers={unitStyle}>{unitForField('best_speed_kmh')}</Text>
            </HStack>
          </Section>
          <Section>
            <DatePicker
              title="Date"
              selection={speedDate}
              displayedComponents={['date']}
              onDateChange={setSpeedDate}
              modifiers={[datePickerStyle('compact')]}
            />
          </Section>
        </>
      );
    }

    if (kind === 'text') {
      return (
        <Section footer={hintFooter(fieldKey)}>
          <TextField
            text={textState}
            autoFocus
            placeholder="Value"
            onTextChange={setInput}
          />
        </Section>
      );
    }

    if (kind === 'number' || kind === 'integer') {
      const unit = unitForField(fieldKey);

      return (
        <Section footer={hintFooter(fieldKey)}>
          <HStack spacing={8} alignment="center">
            <TextField
              text={textState}
              autoFocus
              placeholder="Value"
              onTextChange={setInput}
              modifiers={[
                keyboardType(kind === 'integer' ? 'numeric' : 'decimal-pad'),
                frame({ maxWidth: Infinity, alignment: 'leading' }),
              ]}
            />
            {unit ? <Text modifiers={unitStyle}>{unit}</Text> : null}
          </HStack>
        </Section>
      );
    }

    return (
      <Section>
        <Text modifiers={[foregroundStyle(secondary)]}>This field is not editable</Text>
      </Section>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: fieldLabel(fieldKey) }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!canSave} onPress={save}>
          Save
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          {renderControl()}
          {copySourceList.length > 0 ? (
            <Section title="Copy from another car">
              {copySourceList.map((source) => {
                const formatted = formatFieldValue(copyFieldKey, source.value);
                const display = formatted.unit
                  ? `${formatted.value} ${formatted.unit}`
                  : formatted.value;

                return (
                  <Button
                    key={source.carId}
                    onPress={() => copyFrom(source)}
                    modifiers={[buttonStyle('plain')]}>
                    <HStack
                      spacing={8}
                      alignment="center"
                      modifiers={[
                        frame({ maxWidth: Infinity, alignment: 'leading' }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      <Text>{source.carName}</Text>
                      <Spacer />
                      <Text modifiers={[foregroundStyle(secondary)]}>{display}</Text>
                    </HStack>
                  </Button>
                );
              })}
            </Section>
          ) : null}
          {hasStoredValue ? (
            <Section>
              <Button
                role="destructive"
                onPress={clear}
                modifiers={[
                  buttonStyle('plain'),
                  frame({ maxWidth: Infinity, alignment: 'center' }),
                ]}>
                <Text modifiers={[foregroundStyle('#FF453A')]}>Clear</Text>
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

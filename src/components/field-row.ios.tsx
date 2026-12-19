import {
  Button,
  DatePicker,
  HStack,
  Image,
  LabeledContent,
  Picker,
  Spacer,
  Stepper,
  SwipeActions,
  Text,
  TextField,
  VStack,
  type TextFieldRef,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  buttonStyle,
  contentShape,
  datePickerStyle,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  keyboardType,
  labelsHidden,
  layoutPriority,
  lineLimit,
  listRowInsets,
  monospacedDigit,
  multilineTextAlignment,
  onTapGesture,
  padding,
  pickerStyle,
  shapes,
  submitLabel,
  tag,
  tint,
  type ViewModifier,
} from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';

import { setCarField, stepField } from '@/data/car-edit';
import type { CarRow } from '@/data/car-sections';
import {
  emptyValueText,
  fieldHint,
  fieldLabel,
  formatFieldValue,
  type CalculatedRow,
} from '@/data/display';
import {
  CUSTOM_PITCH,
  DEFAULT_CELLS,
  PITCH_OPTIONS,
  formatDateValue,
  initialDateObject,
  initialFieldInput,
  pitchSelection,
  stepFieldInfo,
  unitForField,
} from '@/data/edit';
import { getField, type FieldKey } from '@/data/fields';
import type { CarWithValues } from '@/data/repo';
import { useCopySources, useMutate } from '@/data/store';
import { useTypedValue } from '@/lib/use-typed-value';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const tertiary = { type: 'hierarchical', style: 'tertiary' } as const;
const smallSecondary = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];
const NOT_SET = 'Not set';
/** Kept free for the value, however long the name and hint are. */
const VALUE_WIDTH = 72;

/** Reports the text field being typed in, so Done can close it. */
type Typing = (field: TextFieldRef | null, focused: boolean) => void;

interface FieldRowProps {
  car: CarWithValues;
  fieldKey: Exclude<CarRow, { calculated: CalculatedRow }>['key'];
  filled: boolean;
  /** The name of the ESC or servo this row points at. */
  partName?: string;
  onTyping: Typing;
}

/** A value worked out from the others. */
export function CalculatedFieldRow({ row }: { row: CalculatedRow }) {
  return (
    <LabeledContent label={row.label}>
      <HStack spacing={4} alignment="firstTextBaseline">
        <Text modifiers={[monospacedDigit()]}>{row.value}</Text>
        {row.unit ? <Text modifiers={smallSecondary}>{row.unit}</Text> : null}
        <Text modifiers={smallSecondary}>calculated</Text>
      </HStack>
    </LabeledContent>
  );
}

/**
 * One value on the car screen. Text and numbers are typed right in the row,
 * counts have a stepper, and parts open their picker. The button next to the name
 * copies the value from another car.
 */
export function FieldRow({ car, fieldKey, filled, partName, onTyping }: FieldRowProps) {
  const router = useRouter();
  const mutate = useMutate();
  const [customPitch, setCustomPitch] = useState(false);
  const [field, setField] = useState<TextFieldRef | null>(null);
  const stored = car.values[fieldKey];
  const kind = getField(fieldKey)?.kind;
  const step = stepFieldInfo(fieldKey, stored);

  const save = (value: string | null) =>
    mutate((db) => setCarField(db, car.id, fieldKey, value));

  const stepper = (value: number, min: number, max: number) => (
    <Stepper
      label={fieldLabel(fieldKey)}
      value={value}
      min={min}
      max={max}
      step={1}
      onValueChange={(next) => {
        const delta = Math.sign(Math.round(next) - value);

        if (delta !== 0) {
          mutate((db) => stepField(db, car.id, fieldKey, delta));
        }
      }}
      modifiers={[labelsHidden()]}
    />
  );

  const clearable = (content: ReactNode, modifiers?: ViewModifier[]) => (
    <SwipeActions modifiers={modifiers}>
      {content}
      {filled ? (
        <SwipeActions.Actions edge="trailing">
          <Button label="Clear" modifiers={[tint('red')]} onPress={() => save(null)} />
        </SwipeActions.Actions>
      ) : null}
    </SwipeActions>
  );

  if (kind === 'ref') {
    const open = () => router.push(`/car/${car.id}/pick/${fieldKey === 'esc_id' ? 'esc' : 'servo'}`);

    return clearable(
      <HStack spacing={8} alignment="center">
        <RowLabel car={car} fieldKey={fieldKey} filled={filled} onPress={open} />
        <Button onPress={open} modifiers={[buttonStyle('plain')]}>
          <Text
            modifiers={[
              foregroundStyle(filled ? secondary : tertiary),
              multilineTextAlignment('trailing'),
              lineLimit(2),
              frame({ minWidth: VALUE_WIDTH, maxWidth: Infinity, alignment: 'trailing' }),
              contentShape(shapes.rectangle()),
            ]}>
            {partName ?? NOT_SET}
          </Text>
        </Button>
      </HStack>
    );
  }

  if (kind === 'cells') {
    const shown = formatFieldValue(fieldKey, stored, car.values);

    return clearable(
      <HStack spacing={8} alignment="center">
        <RowLabel car={car} fieldKey={fieldKey} filled={filled} />
        <Spacer />
        <VStack alignment="trailing" spacing={2}>
          <Text
            modifiers={[monospacedDigit(), foregroundStyle(filled ? secondary : tertiary), fixedSize()]}>
            {shown.value || NOT_SET}
          </Text>
          {shown.detail ? <Text modifiers={smallSecondary}>{shown.detail}</Text> : null}
        </VStack>
        {step ? stepper(step.value, step.min, step.max) : stepper(DEFAULT_CELLS, 1, 12)}
      </HStack>
    );
  }

  if (kind === 'pitch') {
    const selection = pitchSelection(stored);
    const custom = customPitch || selection.option === CUSTOM_PITCH;

    return (
      <>
        {clearable(
          <HStack spacing={8} alignment="center">
            <RowLabel car={car} fieldKey={fieldKey} filled={filled} />
            <Spacer />
            <Picker
              label={fieldLabel(fieldKey)}
              selection={custom ? CUSTOM_PITCH : selection.option}
              onSelectionChange={(value) => {
                setCustomPitch(value === CUSTOM_PITCH);

                if (value !== CUSTOM_PITCH) {
                  save(String(value) || null);
                }
              }}
              modifiers={[pickerStyle('menu'), labelsHidden(), tint('secondary')]}>
              <Text modifiers={[tag('')]}>{NOT_SET}</Text>
              {PITCH_OPTIONS.map((option) => (
                <Text key={option} modifiers={[tag(option)]}>
                  {option}
                </Text>
              ))}
              <Text modifiers={[tag(CUSTOM_PITCH)]}>{CUSTOM_PITCH}</Text>
            </Picker>
          </HStack>
        )}
        {custom ? (
          <HStack spacing={8} alignment="center">
            <Text>Custom pitch</Text>
            <ValueField
              car={car}
              fieldKey={fieldKey}
              shown={selection.custom}
              field={field}
              onField={setField}
              onTyping={onTyping}
            />
          </HStack>
        ) : null}
      </>
    );
  }

  const unit = unitForField(fieldKey);

  return (
    <>
      {clearable(
        <HStack
          spacing={8}
          alignment="center"
          // The text field only takes taps on its own line, so the row fills its
          // whole height and passes them on.
          modifiers={[
            padding({ vertical: 8 }),
            frame({ maxWidth: Infinity, minHeight: 52 }),
            contentShape(shapes.rectangle()),
            onTapGesture(() => void field?.focus()),
          ]}>
          <RowLabel car={car} fieldKey={fieldKey} filled={filled} />
          <HStack spacing={4} alignment="firstTextBaseline">
            <ValueField
              car={car}
              fieldKey={fieldKey}
              shown={initialFieldInput(fieldKey, stored)}
              field={field}
              onField={setField}
              onTyping={onTyping}
            />
            {/* Never shrinks, so the name and hint can't take its space and push the row past both edges. */}
            {unit ? <Text modifiers={[...smallSecondary, fixedSize()]}>{unit}</Text> : null}
          </HStack>
          {step ? stepper(step.value, step.min, step.max) : null}
        </HStack>,
        [listRowInsets({ top: 0, leading: 20, bottom: 0, trailing: 20 })]
      )}
      {fieldKey === 'best_speed_kmh' && filled ? (
        <DatePicker
          title={fieldLabel('best_speed_date')}
          selection={initialDateObject(car.values.best_speed_date)}
          displayedComponents={['date']}
          onDateChange={(date) =>
            mutate((db) => setCarField(db, car.id, 'best_speed_date', formatDateValue(date)))
          }
          modifiers={[datePickerStyle('compact')]}
        />
      ) : null}
    </>
  );
}

/** The name, the copy button when another car has a value, and a hint while empty. */
function RowLabel({
  car,
  fieldKey,
  filled,
  onPress,
}: Pick<FieldRowProps, 'car' | 'fieldKey' | 'filled'> & { onPress?: () => void }) {
  const router = useRouter();
  const canCopy = useCopySources(car.id, fieldKey as FieldKey).length > 0;
  const name = fieldLabel(fieldKey);
  const hint = filled ? undefined : fieldHint(fieldKey);

  return (
    <VStack alignment="leading" spacing={2} modifiers={[layoutPriority(1)]}>
      <HStack spacing={0} alignment="center">
        {onPress ? (
          <Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
            <Text>{name}</Text>
          </Button>
        ) : (
          <Text>{name}</Text>
        )}
        {canCopy ? (
          <Button
            onPress={() => router.push(`/car/${car.id}/copy/${fieldKey}`)}
            modifiers={[
              buttonStyle('plain'),
              accessibilityLabel(`Copy ${name} from another car`),
            ]}>
            <Image
              systemName="doc.on.doc"
              size={13}
              modifiers={[
                foregroundStyle(secondary),
                frame({ width: 32, height: 28 }),
                contentShape(shapes.rectangle()),
              ]}
            />
          </Button>
        ) : null}
      </HStack>
      {hint ? (
        <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(secondary)]}>{hint}</Text>
      ) : null}
    </VStack>
  );
}

type ValueFieldProps = Pick<FieldRowProps, 'car' | 'fieldKey' | 'onTyping'> & {
  /** The stored value as it reads in the row. */
  shown: string;
  field: TextFieldRef | null;
  onField: (field: TextFieldRef | null) => void;
};

/**
 * A value typed in place. When the value changes somewhere else, such as on
 * another phone, the field starts over with it, as if the screen was opened
 * again. Not while it's being typed in.
 */
function ValueField(props: ValueFieldProps) {
  const [focused, setFocused] = useState(false);
  const [showing, setShowing] = useState(props.shown);

  if (!focused && showing !== props.shown) {
    setShowing(props.shown);
  }

  return <TypedField key={showing} {...props} onFocused={setFocused} />;
}

/** The text field itself. It saves when the keyboard closes, after 10 seconds without typing, or when the screen goes away. */
function TypedField({
  car,
  fieldKey,
  shown,
  field,
  onField,
  onTyping,
  onFocused,
}: ValueFieldProps & { onFocused: (focused: boolean) => void }) {
  const { text, onTextChange, commit } = useTypedValue(car.id, fieldKey, shown, { live: true });
  const kind = getField(fieldKey)?.kind;

  return (
    <TextField
      ref={onField}
      text={text}
      placeholder={emptyValueText(fieldKey) ?? NOT_SET}
      onTextChange={onTextChange}
      onFocusChange={(focused) => {
        if (!focused) {
          commit();
        }

        onTyping(field, focused);
        onFocused(focused);
      }}
      modifiers={[
        accessibilityLabel(fieldLabel(fieldKey)),
        keyboardType(
          kind === 'integer'
            ? 'numeric'
            : kind === 'number'
              ? 'decimal-pad'
              : kind === 'custom' && unitForField(fieldKey)
                ? 'numbers-and-punctuation'
                : 'default'
        ),
        ...(kind === 'number' || kind === 'integer' ? [monospacedDigit()] : []),
        foregroundStyle(secondary),
        multilineTextAlignment('trailing'),
        autocorrectionDisabled(),
        submitLabel('done'),
        frame({ minWidth: VALUE_WIDTH, maxWidth: Infinity, alignment: 'trailing' }),
      ]}
    />
  );
}

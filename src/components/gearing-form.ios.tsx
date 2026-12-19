import {
  Button,
  Form,
  HStack,
  Host,
  LabeledContent,
  Section,
  Spacer,
  Stepper,
  Text,
  TextField,
  VStack,
  useNativeState,
  type TextFieldRef,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  keyboardType,
  labelsHidden,
  monospacedDigit,
  multilineTextAlignment,
  onTapGesture,
  scrollDismissesKeyboard,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { CarTitle } from '@/components/car-title';
import { calculatedRows, emptyValueText, fieldLabel, formatFieldValue } from '@/data/display';
import { DEFAULT_CELLS, initialFieldInput, stepFieldInfo, unitForField } from '@/data/edit';
import { GEARING_FIELDS, type GearingField } from '@/data/gearing';
import type { CarWithValues } from '@/data/repo';
import { useGearing } from '@/lib/use-gearing';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const small = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];
const footer = [font({ textStyle: 'footnote' }), foregroundStyle(secondary)];

type Gearing = ReturnType<typeof useGearing>;
type Typing = (field: TextFieldRef | null, focused: boolean) => void;

/** Tries other gears, tires and batteries on a car. The car itself stays as it is. */
export function GearingForm({ car }: { car: CarWithValues }) {
  const gearing = useGearing(car);
  /** The value being typed, if any. The number pad has no key to finish with. */
  const [typing, setTyping] = useState<TextFieldRef | null>(null);

  const changeTyping: Typing = (field, focused) => {
    setTyping((current) => (focused ? field : current === field ? null : current));
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button hidden={!typing} onPress={() => void typing?.blur()}>
          Done
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button
          hidden={typing !== null}
          disabled={!gearing.changed}
          onPress={gearing.reset}>
          Reset
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <VStack spacing={0}>
          <CarTitle name={car.name} values={gearing.values} />
          <Form modifiers={[scrollDismissesKeyboard('interactively')]}>
            <Section
              footer={
                <Text modifiers={footer}>
                  {gearing.needs ?? `Nothing here changes ${car.name}.`}
                </Text>
              }>
              {GEARING_FIELDS.map((key) => (
                <GearingRow key={key} fieldKey={key} gearing={gearing} onTyping={changeTyping} />
              ))}
            </Section>
            {calculatedRows(gearing.values).length > 0 ? (
              <Section title="Performance">
                {calculatedRows(gearing.values).map((row) => (
                  <LabeledContent key={row.key} label={row.label}>
                    <Text modifiers={[monospacedDigit()]}>
                      {row.unit ? `${row.value} ${row.unit}` : row.value}
                    </Text>
                  </LabeledContent>
                ))}
              </Section>
            ) : null}
            {gearing.lists.map((list) => (
              <Section key={list.gear} title={list.title}>
                {list.rows.map((row) => (
                  <Button
                    key={row.teeth}
                    onPress={() => gearing.pick(list.gear, row.teeth)}
                    modifiers={[buttonStyle('plain')]}>
                    <HStack
                      spacing={8}
                      alignment="firstTextBaseline"
                      modifiers={[
                        frame({ maxWidth: Infinity, alignment: 'leading' }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      <Text
                        modifiers={[
                          monospacedDigit(),
                          font({ textStyle: 'body', weight: row.tried ? 'semibold' : 'regular' }),
                        ]}>
                        {`${row.teeth}T`}
                      </Text>
                      {row.onCar ? <Text modifiers={small}>On the car</Text> : null}
                      <Spacer />
                      <Text
                        modifiers={[
                          monospacedDigit(),
                          font({ textStyle: 'body', weight: row.tried ? 'semibold' : 'regular' }),
                          ...(row.tried ? [] : [foregroundStyle(secondary)]),
                        ]}>
                        {row.speed}
                      </Text>
                    </HStack>
                  </Button>
                ))}
              </Section>
            ))}
          </Form>
        </VStack>
      </Host>
    </>
  );
}

/** One value to try, typed or stepped as on the car screen. */
function GearingRow({
  fieldKey,
  gearing,
  onTyping,
}: {
  fieldKey: GearingField;
  gearing: Gearing;
  onTyping: Typing;
}) {
  const [field, setField] = useState<TextFieldRef | null>(null);
  const value = gearing.values[fieldKey];
  const step = stepFieldInfo(fieldKey, value);
  const unit = unitForField(fieldKey);
  const cells = fieldKey === 'cells';
  const bounds = step ?? (cells ? { value: DEFAULT_CELLS, min: 1, max: 12 } : null);

  return (
    <HStack
      spacing={8}
      alignment="center"
      modifiers={[
        frame({ maxWidth: Infinity, minHeight: 36 }),
        contentShape(shapes.rectangle()),
        onTapGesture(() => void field?.focus()),
      ]}>
      <Text modifiers={[fixedSize()]}>{fieldLabel(fieldKey)}</Text>
      {cells ? (
        <>
          <Spacer />
          <Text modifiers={[monospacedDigit(), foregroundStyle(secondary)]}>
            {value === '' ? 'Not set' : formatFieldValue(fieldKey, value, gearing.values).value}
          </Text>
        </>
      ) : (
        <HStack spacing={4} alignment="firstTextBaseline">
          <TriedField
            // Starts over when the stepper, a listed gear or Reset changes the value.
            key={gearing.version}
            fieldKey={fieldKey}
            shown={initialFieldInput(fieldKey, value)}
            onField={setField}
            onChange={(input) => gearing.type(fieldKey, input)}
            onFocusChange={(focused) => onTyping(field, focused)}
          />
          {unit ? <Text modifiers={[...small, fixedSize()]}>{unit}</Text> : null}
        </HStack>
      )}
      {bounds ? (
        <Stepper
          label={fieldLabel(fieldKey)}
          value={bounds.value}
          min={bounds.min}
          max={bounds.max}
          step={1}
          onValueChange={(next) => {
            const delta = Math.sign(Math.round(next) - bounds.value);

            if (delta !== 0) {
              gearing.step(fieldKey, delta);
            }
          }}
          modifiers={[labelsHidden()]}
        />
      ) : null}
    </HStack>
  );
}

function TriedField({
  fieldKey,
  shown,
  onField,
  onChange,
  onFocusChange,
}: {
  fieldKey: GearingField;
  shown: string;
  onField: (field: TextFieldRef | null) => void;
  onChange: (input: string) => void;
  onFocusChange: (focused: boolean) => void;
}) {
  const text = useNativeState(shown);

  return (
    <TextField
      ref={onField}
      text={text}
      placeholder={emptyValueText(fieldKey) ?? 'Not set'}
      onTextChange={onChange}
      onFocusChange={onFocusChange}
      modifiers={[
        accessibilityLabel(fieldLabel(fieldKey)),
        keyboardType(fieldKey === 'pinion' || fieldKey === 'spur' ? 'numeric' : 'decimal-pad'),
        monospacedDigit(),
        foregroundStyle(secondary),
        multilineTextAlignment('trailing'),
        frame({ minWidth: 72, maxWidth: Infinity, alignment: 'trailing' }),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

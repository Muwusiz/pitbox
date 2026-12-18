import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { saveFieldInput, setCarField, stepField } from '@/data/car-edit';
import type { CarRow } from '@/data/car-sections';
import {
  emptyValueText,
  fieldHint,
  fieldLabel,
  formatFieldValue,
  type CalculatedRow,
} from '@/data/display';
import { initialFieldInput, stepFieldInfo, unitForField } from '@/data/edit';
import { getField } from '@/data/fields';
import type { CarWithValues } from '@/data/repo';
import { useCopySources, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Web stand-in for a calculated row. */
export function CalculatedFieldRow({ row }: { row: CalculatedRow }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{row.label}</Text>
      <Text style={styles.value}>{[row.value, row.unit, 'calculated'].filter(Boolean).join(' ')}</Text>
    </View>
  );
}

/** Web stand-in for a car's value, typed or stepped in its row. */
export function FieldRow({
  car,
  fieldKey,
  filled,
  partName,
}: {
  car: CarWithValues;
  fieldKey: Exclude<CarRow, { calculated: CalculatedRow }>['key'];
  filled: boolean;
  partName?: string;
  /** Only the phone needs this, for its Done button. */
  onTyping?: unknown;
}) {
  const router = useRouter();
  const mutate = useMutate();
  const canCopy = useCopySources(car.id, fieldKey).length > 0;
  const kind = getField(fieldKey)?.kind;
  const stored = car.values[fieldKey];
  const unit = unitForField(fieldKey);
  const hint = filled ? undefined : fieldHint(fieldKey);
  const name = fieldLabel(fieldKey);

  const button = (title: string, label: string, onPress: () => void): ReactNode => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Text style={styles.buttonLabel}>{title}</Text>
    </Pressable>
  );

  const step = (delta: number) => mutate((db) => stepField(db, car.id, fieldKey, delta));
  const shown = formatFieldValue(fieldKey, stored, car.values);

  return (
    <>
      <View style={styles.row}>
        <View style={styles.name}>
          <View style={styles.nameLine}>
            <Text style={styles.label}>{name}</Text>
            {canCopy
              ? button('Copy', `Copy ${name} from another car`, () =>
                  router.push(`/car/${car.id}/copy/${fieldKey}`)
                )
              : null}
          </View>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
        {kind === 'ref' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push(`/car/${car.id}/pick/${fieldKey === 'esc_id' ? 'esc' : 'servo'}`)
            }>
            <Text style={styles.value}>{partName ?? 'Not set'}</Text>
          </Pressable>
        ) : kind === 'cells' ? (
          <Text style={styles.value}>
            {[shown.value || 'Not set', shown.detail].filter(Boolean).join(' · ')}
          </Text>
        ) : (
          <ValueInput
            label={name}
            placeholder={emptyValueText(fieldKey)}
            shown={initialFieldInput(fieldKey, stored)}
            onSave={(text) => mutate((db) => saveFieldInput(db, car.id, fieldKey, text))}
          />
        )}
        {unit ? <Text style={styles.value}>{unit}</Text> : null}
        {kind === 'cells' || stepFieldInfo(fieldKey, stored) ? (
          <>
            {button('−', `Decrease ${name}`, () => step(-1))}
            {button('+', `Increase ${name}`, () => step(1))}
          </>
        ) : null}
        {filled && (kind === 'cells' || kind === 'ref')
          ? button('Clear', `Clear ${name}`, () =>
              mutate((db) => setCarField(db, car.id, fieldKey, null))
            )
          : null}
      </View>
      {fieldKey === 'best_speed_kmh' && filled ? (
        <View style={styles.row}>
          <Text style={styles.label}>Date</Text>
          <ValueInput
            label="Date"
            shown={car.values.best_speed_date ?? ''}
            onSave={(text) =>
              mutate((db) => saveFieldInput(db, car.id, 'best_speed_date', text))
            }
          />
        </View>
      ) : null}
    </>
  );
}

function ValueInput({
  label,
  placeholder = 'Not set',
  shown,
  onSave,
}: {
  label: string;
  placeholder?: string;
  shown: string;
  onSave: (text: string) => void;
}) {
  /** What's being typed; null shows the stored value. */
  const [text, setText] = useState<string | null>(null);

  return (
    <TextInput
      accessibilityLabel={label}
      value={text ?? shown}
      placeholder={placeholder}
      placeholderTextColor={systemColors.secondaryLabel}
      onChangeText={setText}
      onBlur={() => {
        if (text !== null) {
          onSave(text);
          setText(null);
        }
      }}
      style={styles.input}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  name: {
    flexShrink: 1,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  hint: {
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  value: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    fontVariant: ['tabular-nums'],
  },
  input: {
    flex: 1,
    minWidth: 60,
    minHeight: 28,
    fontSize: 17,
    textAlign: 'right',
    color: systemColors.secondaryLabel,
  },
  button: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  buttonLabel: {
    fontSize: 15,
    color: systemColors.label,
  },
  pressed: {
    opacity: 0.6,
  },
});

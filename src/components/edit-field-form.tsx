import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CopySource } from '@/data/copy';
import { fieldHint, fieldLabel, formatFieldValue } from '@/data/display';
import {
  CELLS_MAX,
  CELLS_MIN,
  CUSTOM_PITCH,
  PITCH_OPTIONS,
  editKindForField,
  editorFieldKey,
  evaluateBestSpeed,
  evaluateCells,
  evaluateFieldInput,
  evaluatePitch,
  formatCellCount,
  initialCells,
  initialDateString,
  initialFieldInput,
  pitchSelection,
  unitForField,
} from '@/data/edit';
import type { FieldKey } from '@/data/fields';
import { setValue, type CarWithValues } from '@/data/repo';
import { useCopySources, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Editing one car field in the web preview. iOS gets the native form instead. */
export function EditFieldForm({ car, fieldKey }: { car: CarWithValues; fieldKey: string }) {
  const router = useRouter();
  const mutate = useMutate();
  const kind = editKindForField(fieldKey);
  const stored = car.values[fieldKey];

  const [input, setInput] = useState(() => initialFieldInput(fieldKey, stored));
  const storedCellsValue = car.values.cells;
  const [cells, setCells] = useState(() => initialCells(storedCellsValue));
  const initialPitch = pitchSelection(stored);
  const [pitchOption, setPitchOption] = useState<string>(initialPitch.option);
  const [pitchCustom, setPitchCustom] = useState(initialPitch.custom);
  const [speedDateText, setSpeedDateText] = useState(() =>
    initialDateString(car.values.best_speed_date)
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
    speedDateText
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

  const hint = fieldHint(fieldKey);

  const renderControl = () => {
    if (kind === 'cells') {
      const formatted = formatCellCount(cells);

      return (
        <View>
          <View style={styles.stepperRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fewer cells"
              disabled={cells <= CELLS_MIN}
              onPress={() => setCells(Math.max(CELLS_MIN, cells - 1))}
              style={({ pressed }) => [
                styles.stepButton,
                cells <= CELLS_MIN && styles.disabled,
                pressed && styles.pressed,
              ]}>
              <Text style={styles.stepLabel}>−</Text>
            </Pressable>
            <View style={styles.cellsValue}>
              <Text style={styles.cellsLabel}>{formatted.label}</Text>
              <Text style={styles.secondary}>{formatted.voltage}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More cells"
              disabled={cells >= CELLS_MAX}
              onPress={() => setCells(Math.min(CELLS_MAX, cells + 1))}
              style={({ pressed }) => [
                styles.stepButton,
                cells >= CELLS_MAX && styles.disabled,
                pressed && styles.pressed,
              ]}>
              <Text style={styles.stepLabel}>+</Text>
            </Pressable>
          </View>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      );
    }

    if (kind === 'pitch') {
      return (
        <View>
          <View style={styles.pitchOptions}>
            {[...PITCH_OPTIONS, CUSTOM_PITCH].map((option) => {
              const selected = pitchOption === option;

              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setPitchOption(option)}
                  style={({ pressed }) => [
                    styles.pitchOption,
                    selected && styles.pitchOptionSelected,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.pitchOptionLabel}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
          {pitchOption === CUSTOM_PITCH ? (
            <TextInput
              accessibilityLabel="Custom pitch"
              autoFocus
              placeholder="Custom pitch"
              placeholderTextColor={systemColors.secondaryLabel}
              value={pitchCustom}
              onChangeText={setPitchCustom}
              style={[styles.input, styles.spacedTop]}
            />
          ) : null}
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      );
    }

    if (kind === 'best_speed') {
      return (
        <View>
          <View style={styles.numberRow}>
            <TextInput
              accessibilityLabel={fieldLabel('best_speed_kmh')}
              autoFocus
              keyboardType="decimal-pad"
              placeholder="Value"
              placeholderTextColor={systemColors.secondaryLabel}
              value={input}
              onChangeText={setInput}
              style={[styles.input, styles.flexInput]}
            />
            <Text style={styles.secondary}>{unitForField('best_speed_kmh')}</Text>
          </View>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          <Text style={styles.fieldLabel}>Date</Text>
          <TextInput
            accessibilityLabel="Date"
            placeholder="YYYY-MM-DD"
            placeholderTextColor={systemColors.secondaryLabel}
            value={speedDateText}
            onChangeText={setSpeedDateText}
            style={styles.input}
          />
        </View>
      );
    }

    if (kind === 'text' || kind === 'number' || kind === 'integer') {
      const unit = unitForField(fieldKey);

      return (
        <View>
          <View style={styles.numberRow}>
            <TextInput
              accessibilityLabel={fieldLabel(fieldKey)}
              autoFocus
              keyboardType={
                kind === 'number'
                  ? 'decimal-pad'
                  : kind === 'integer'
                    ? 'number-pad'
                    : 'default'
              }
              placeholder="Value"
              placeholderTextColor={systemColors.secondaryLabel}
              value={input}
              onChangeText={setInput}
              style={[styles.input, styles.flexInput]}
            />
            {unit ? <Text style={styles.secondary}>{unit}</Text> : null}
          </View>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      );
    }

    return <Text style={styles.secondary}>This field is not editable</Text>;
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: fieldLabel(fieldKey) }} />
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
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
      {renderControl()}
      {copySourceList.length > 0 ? (
        <View style={styles.copySection}>
          <Text style={styles.copyTitle}>Copy from another car</Text>
          <View style={styles.copyGroup}>
            {copySourceList.map((source) => {
              const formatted = formatFieldValue(copyFieldKey, source.value);
              const display = formatted.unit
                ? `${formatted.value} ${formatted.unit}`
                : formatted.value;

              return (
                <Pressable
                  key={source.carId}
                  accessibilityRole="button"
                  onPress={() => copyFrom(source)}
                  style={({ pressed }) => [styles.copyRow, pressed && styles.pressed]}>
                  <Text style={styles.copyCarName} numberOfLines={1}>
                    {source.carName}
                  </Text>
                  <Text style={styles.secondary}>{display}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {hasStoredValue ? (
        <Pressable
          accessibilityRole="button"
          onPress={clear}
          style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}>
          <Text style={styles.clearLabel}>Clear</Text>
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
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  numberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  spacedTop: {
    marginTop: 8,
  },
  hint: {
    marginTop: 8,
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  fieldLabel: {
    marginTop: 16,
    marginBottom: 6,
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  secondary: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
  },
  pressed: {
    opacity: 0.6,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  stepButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(118, 118, 128, 0.32)',
  },
  stepLabel: {
    fontSize: 22,
    color: systemColors.label,
  },
  cellsValue: {
    alignItems: 'center',
  },
  cellsLabel: {
    fontSize: 20,
    fontWeight: '600',
    color: systemColors.label,
    fontVariant: ['tabular-nums'],
  },
  pitchOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pitchOption: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  pitchOptionSelected: {
    backgroundColor: '#0A84FF',
  },
  pitchOptionLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  clearButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  clearLabel: {
    fontSize: 17,
    color: '#FF453A',
  },
  copySection: {
    gap: 8,
  },
  copyTitle: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  copyGroup: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  copyRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: systemColors.systemBackground,
  },
  copyCarName: {
    flexShrink: 1,
    fontSize: 17,
    color: systemColors.label,
  },
});

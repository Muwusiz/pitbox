import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  addEsc,
  deleteEsc,
  evaluateEscInput,
  updateEsc,
  type Esc,
  type EscInput,
} from '@/data/escs';
import { useCars, useEsc, useEscs, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

const RED = '#FF453A';

function previewEsc(
  input: EscInput,
  escs: Esc[],
  editingId?: string
): { ok: true } | { ok: false; error: string } {
  const brand = input.brand.trim();
  const model = input.model.trim();

  if (brand === '' && model === '') {
    return { ok: false, error: 'Add a brand or model.' };
  }

  const key = `${brand}\u0000${model}`.toLowerCase();
  const duplicate = escs.some(
    (esc) =>
      esc.id !== editingId &&
      `${(esc.brand ?? '').trim()}\u0000${(esc.model ?? '').trim()}`.toLowerCase() === key
  );

  if (duplicate) {
    return { ok: false, error: 'That ESC is already in the list.' };
  }

  return { ok: true };
}

/** Adding or editing an ESC in the web preview. iOS gets the native sheet form instead. */
export function EscForm({
  escId,
  onDone,
}: {
  escId?: string;
  onDone: (escId: string | null) => void;
}) {
  const existing = useEsc(escId);
  const escs = useEscs();
  const cars = useCars();
  const mutate = useMutate();
  const [initial] = useState(() => ({
    brand: existing?.brand ?? '',
    model: existing?.model ?? '',
  }));
  const [brand, setBrand] = useState(initial.brand);
  const [model, setModel] = useState(initial.model);
  const [saveError, setSaveError] = useState<string | null>(null);

  const readOnly = existing?.builtin === true;

  const usedBy = escId
    ? cars
        .filter((car) => car.values.esc_id === escId)
        .map((car) => car.name)
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    : [];

  const input: EscInput = { brand: brand.trim(), model: model.trim() };
  const live = readOnly
    ? ({ ok: false, error: "Built-in ESCs can't be edited." } as const)
    : previewEsc(input, escs, escId);
  const changed =
    input.brand !== initial.brand.trim() || input.model !== initial.model.trim();
  const canSave = !readOnly && live.ok && changed;
  const error = live.ok ? saveError : live.error;

  const changeBrand = (value: string) => {
    setBrand(value);
    setSaveError(null);
  };

  const changeModel = (value: string) => {
    setModel(value);
    setSaveError(null);
  };

  const save = () => {
    if (!canSave) {
      return;
    }

    const result = mutate((db) => {
      const check = evaluateEscInput(db, input, escId);

      if (!check.ok) {
        return { ok: false as const, error: check.error };
      }

      const saved = escId ? updateEsc(db, escId, input) : addEsc(db, input);

      return { ok: true as const, id: saved.id };
    });

    if (!result.ok) {
      setSaveError(result.error);
      return;
    }

    onDone(result.id);
  };

  const confirmRemove = () => {
    if (!escId) {
      return;
    }

    mutate((db) => deleteEsc(db, escId));
    onDone(null);
  };

  const remove = () => {
    if (!escId) {
      return;
    }

    const count = usedBy.length;

    if (count > 0) {
      const confirmed = window.confirm(
        `Delete ESC?\n\n${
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
      <Stack.Screen options={{ title: escId ? 'Edit ESC' : 'New ESC' }} />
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
        <Text style={styles.sectionTitle}>ESC</Text>
        <View style={styles.group}>
          <TextInput
            accessibilityLabel="Brand"
            autoFocus={!escId}
            autoCorrect={false}
            editable={!readOnly}
            placeholder="Brand"
            placeholderTextColor={systemColors.secondaryLabel}
            value={brand}
            onChangeText={changeBrand}
            style={[styles.input, readOnly && styles.readOnlyInput]}
          />
          <View style={styles.separator} />
          <TextInput
            accessibilityLabel="Model"
            autoCorrect={false}
            editable={!readOnly}
            placeholder="Model"
            placeholderTextColor={systemColors.secondaryLabel}
            value={model}
            onChangeText={changeModel}
            style={[styles.input, readOnly && styles.readOnlyInput]}
          />
        </View>
      </View>
      {escId && !readOnly && usedBy.length > 0 ? (
        <View style={styles.usedByRow}>
          <Text style={styles.usedByLabel}>Used by</Text>
          <Text style={styles.usedByValue}>{usedBy.join(', ')}</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {escId && !readOnly ? (
        <Pressable
          accessibilityRole="button"
          onPress={remove}
          style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
          <Text style={styles.deleteLabel}>Delete ESC</Text>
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
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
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
  readOnlyInput: {
    opacity: 0.6,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 12,
    backgroundColor: systemColors.separator,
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
  pressed: {
    opacity: 0.6,
  },
});

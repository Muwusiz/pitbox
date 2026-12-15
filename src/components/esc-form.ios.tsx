import {
  Button,
  Form,
  Host,
  LabeledContent,
  Section,
  Text,
  TextField,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  autocorrectionDisabled,
  buttonStyle,
  disabled,
  font,
  foregroundStyle,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import {
  addEsc,
  deleteEsc,
  evaluateEscInput,
  updateEsc,
  type Esc,
  type EscInput,
} from '@/data/escs';
import { useCars, useEsc, useEscs, useMutate } from '@/data/store';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const RED = '#FF453A';
const errorStyle = [font({ textStyle: 'footnote' }), foregroundStyle(RED)];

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

function usedByMessage(count: number): string {
  return count === 1
    ? 'Used by 1 car. It keeps showing it.'
    : `Used by ${count} cars. They keep showing it.`;
}

/** Adding or editing an ESC on the phone. */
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

  const brandState = useNativeState(initial.brand);
  const modelState = useNativeState(initial.model);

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
      Alert.alert('Delete ESC?', usedByMessage(count), [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: confirmRemove },
      ]);
      return;
    }

    confirmRemove();
  };

  return (
    <>
      <Stack.Screen options={{ title: escId ? 'Edit ESC' : 'New ESC' }} />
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
          <Section
            footer={
              error ? <Text modifiers={errorStyle}>{error}</Text> : undefined
            }>
            <TextField
              text={brandState}
              autoFocus={!escId}
              placeholder="Brand"
              onTextChange={changeBrand}
              modifiers={[autocorrectionDisabled(), disabled(readOnly)]}
            />
            <TextField
              text={modelState}
              placeholder="Model"
              onTextChange={changeModel}
              modifiers={[autocorrectionDisabled(), disabled(readOnly)]}
            />
          </Section>
          {escId && !readOnly && usedBy.length > 0 ? (
            <Section>
              <LabeledContent label="Used by">
                <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(secondary)]}>
                  {usedBy.join(', ')}
                </Text>
              </LabeledContent>
            </Section>
          ) : null}
          {escId && !readOnly ? (
            <Section>
              <Button
                role="destructive"
                onPress={remove}
                modifiers={[
                  buttonStyle('plain'),
                  frame({ maxWidth: Infinity, alignment: 'center' }),
                ]}>
                <Text modifiers={[foregroundStyle(RED)]}>Delete ESC</Text>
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

import { Form, HStack, Host, Section, Text, TextField, useNativeState } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  font,
  foregroundStyle,
  frame,
  keyboardType,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { accentHex, parseVoltsPerCellInput, readSettings, writeSetting } from '@/data/settings';
import { useDb, useMutate } from '@/data/store';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const unitStyle = [font({ textStyle: 'body' }), foregroundStyle(secondary)];
const errorStyle = [font({ textStyle: 'footnote' }), foregroundStyle('#FF453A')];

/** Typing any volts-per-cell value from 1 to 10 on the phone. */
export function VoltsForm() {
  const router = useRouter();
  const mutate = useMutate();
  const db = useDb();
  const settings = readSettings(db);
  const initial = String(settings.voltsPerCell);
  const [input, setInput] = useState(initial);
  const textState = useNativeState(initial);
  const parsed = parseVoltsPerCellInput(input);
  const canSave = parsed !== null && parsed !== settings.voltsPerCell;

  const save = () => {
    if (!canSave || parsed === null) {
      return;
    }

    const value = parsed;

    mutate((current) => writeSetting(current, 'volts_per_cell', value));
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Volts per cell' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!canSave} onPress={save}>
          Save
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement seedColor={accentHex()}>
        <Form>
          <Section
            footer={
              // Always here: a footer that comes and goes closes the keyboard.
              <Text modifiers={errorStyle}>
                {parsed === null ? 'Enter a value from 1 to 10.' : ''}
              </Text>
            }>
            <HStack spacing={8} alignment="center">
              <TextField
                text={textState}
                autoFocus
                placeholder="Volts per cell"
                onTextChange={setInput}
                modifiers={[
                  keyboardType('decimal-pad'),
                  autocorrectionDisabled(),
                  accessibilityLabel('Volts per cell'),
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                ]}
              />
              <Text modifiers={unitStyle}>V</Text>
            </HStack>
          </Section>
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

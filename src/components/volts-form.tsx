import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { parseVoltsPerCellInput, readSettings, writeSetting } from '@/data/settings';
import { useDb, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Typing any volts-per-cell value from 1 to 10 in the web preview. */
export function VoltsForm() {
  const router = useRouter();
  const mutate = useMutate();
  const db = useDb();
  const settings = readSettings(db);
  const [input, setInput] = useState(String(settings.voltsPerCell));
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
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Volts per cell' }} />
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
      <TextInput
        accessibilityLabel="Volts per cell"
        autoFocus
        keyboardType="decimal-pad"
        placeholder="Volts per cell"
        placeholderTextColor={systemColors.secondaryLabel}
        value={input}
        onChangeText={setInput}
        style={styles.input}
      />
      {parsed === null ? <Text style={styles.error}>Enter a value from 1 to 10.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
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
  error: {
    marginTop: 8,
    fontSize: 13,
    color: '#FF453A',
  },
});

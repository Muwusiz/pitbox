import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { evaluateRename } from '@/data/edit';
import { renameCar, type CarWithValues } from '@/data/repo';
import { useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Renaming a car in the web preview. iOS gets the native sheet form instead. */
export function RenameCarForm({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const [name, setName] = useState(car.name);

  const evaluation = evaluateRename(car.name, name);
  const canSave = evaluation.valid && evaluation.changed;

  const save = () => {
    if (!canSave || evaluation.value === null) {
      return;
    }

    const value = evaluation.value;
    mutate((db) => renameCar(db, car.id, value));
    router.back();
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Rename' }} />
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
        accessibilityLabel="Name"
        autoFocus
        placeholder="Name"
        placeholderTextColor={systemColors.secondaryLabel}
        value={name}
        onChangeText={setName}
        style={styles.input}
      />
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
});

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { saveFieldInput } from '@/data/car-edit';
import type { CarWithValues } from '@/data/repo';
import { useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** A car's notes in the web preview. iOS gets the native sheet instead. */
export function NotesForm({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const [text, setText] = useState(car.values.notes ?? '');

  return (
    <View style={styles.screen}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.done}>
        <Text style={styles.doneLabel}>Done</Text>
      </Pressable>
      <TextInput
        accessibilityLabel="Notes"
        multiline
        value={text}
        placeholder="Notes"
        placeholderTextColor={systemColors.secondaryLabel}
        onChangeText={setText}
        onBlur={() => mutate((db) => saveFieldInput(db, car.id, 'notes', text))}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    gap: 16,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  done: {
    alignSelf: 'flex-end',
  },
  doneLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  input: {
    minHeight: 200,
    padding: 16,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: systemColors.systemBackground,
  },
});

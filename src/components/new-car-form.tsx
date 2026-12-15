import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { createCar } from '@/data/repo';
import { useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Adding a car in the web preview. iOS gets the native sheet form instead. */
export function NewCarForm() {
  const router = useRouter();
  const mutate = useMutate();
  const [name, setName] = useState('');

  const canAdd = name.trim() !== '';

  const add = () => {
    if (!canAdd) {
      return;
    }

    const car = mutate((db) => createCar(db, name));

    router.back();
    router.push(`/car/${car.id}`);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.action}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canAdd }}
          disabled={!canAdd}
          onPress={add}
          hitSlop={8}>
          <Text style={[styles.action, !canAdd && styles.disabled]}>Add</Text>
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

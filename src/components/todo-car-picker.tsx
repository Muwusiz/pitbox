import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { searchGarage } from '@/data/search';
import { useCars, useDb } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Picking the car a new to-do is for, in the web preview. */
export function TodoCarPicker() {
  const router = useRouter();
  const db = useDb();
  const cars = useCars();
  const [query, setQuery] = useState('');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
        <Text style={styles.label}>Cancel</Text>
      </Pressable>
      <TextInput
        accessibilityLabel="Search cars"
        placeholder="Search"
        placeholderTextColor={systemColors.secondaryLabel}
        value={query}
        onChangeText={setQuery}
        style={styles.input}
      />
      {searchGarage(db, cars, query).cars.map(({ car }) => (
        <Pressable
          key={car.id}
          accessibilityRole="button"
          onPress={() => router.push(`/todo/new?car=${car.id}`)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={styles.label}>{car.name}</Text>
        </Pressable>
      ))}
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
    gap: 12,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  row: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  pressed: {
    opacity: 0.6,
  },
});

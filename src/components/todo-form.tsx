import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { addTodo, deleteTodo, editTodo, type CarWithValues, type Todo } from '@/data/repo';
import { useMutate } from '@/data/store';
import { evaluateTodoText } from '@/data/todos';
import { systemColors } from '@/lib/system-colors';

/** Adding or editing a maintenance to-do item in the web preview. */
export function TodoForm({
  car,
  todo,
  showCar = false,
  onSaved,
}: {
  car: CarWithValues;
  todo?: Todo;
  /** Say which car it's for, when the sheet wasn't opened from the car. */
  showCar?: boolean;
  /** Instead of closing this sheet. */
  onSaved?: () => void;
}) {
  const router = useRouter();
  const mutate = useMutate();
  const [text, setText] = useState(todo?.text ?? '');

  const title = todo ? 'Edit to-do' : 'New to-do';
  const evaluation = evaluateTodoText(todo?.text ?? '', text);
  const canSave = evaluation.valid && evaluation.changed;

  const save = () => {
    if (!canSave || evaluation.value === null) {
      return;
    }

    const value = evaluation.value;

    if (todo) {
      mutate((db) => editTodo(db, todo.id, value));
    } else {
      mutate((db) => addTodo(db, car.id, value));
    }

    if (onSaved) {
      onSaved();
    } else {
      router.back();
    }
  };

  const remove = () => {
    if (!todo) {
      return;
    }

    mutate((db) => deleteTodo(db, todo.id));
    router.back();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title }} />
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
      {showCar ? <Text style={styles.carName}>{car.name}</Text> : null}
      <TextInput
        accessibilityLabel="To-do"
        autoFocus
        multiline
        placeholder="To-do"
        placeholderTextColor={systemColors.secondaryLabel}
        value={text}
        onChangeText={setText}
        style={[styles.input, styles.multiline]}
      />
      {todo ? (
        <Pressable
          accessibilityRole="button"
          onPress={remove}
          style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
          <Text style={styles.deleteLabel}>Delete to-do</Text>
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
  carName: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  disabled: {
    opacity: 0.4,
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
  multiline: {
    minHeight: 88,
    textAlignVertical: 'top',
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
    color: '#FF453A',
  },
  pressed: {
    opacity: 0.6,
  },
});

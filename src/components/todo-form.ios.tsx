import { Button, Form, Host, Section, Text, TextField, useNativeState } from '@expo/ui/swift-ui';
import { buttonStyle, foregroundStyle, frame } from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { addTodo, deleteTodo, editTodo, type CarWithValues, type Todo } from '@/data/repo';
import { useMutate } from '@/data/store';
import { evaluateTodoText } from '@/data/todos';

/** Adding or editing a maintenance to-do item on the phone. */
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
  const textState = useNativeState(todo?.text ?? '');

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
    <>
      <Stack.Screen options={{ title }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!canSave} onPress={save}>
          Save
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section title={showCar ? car.name : undefined}>
            <TextField
              text={textState}
              autoFocus
              axis="vertical"
              placeholder="To-do"
              onTextChange={setText}
            />
          </Section>
          {todo ? (
            <Section>
              <Button
                role="destructive"
                onPress={remove}
                modifiers={[
                  buttonStyle('plain'),
                  frame({ maxWidth: Infinity, alignment: 'center' }),
                ]}>
                <Text modifiers={[foregroundStyle('#FF453A')]}>Delete to-do</Text>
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

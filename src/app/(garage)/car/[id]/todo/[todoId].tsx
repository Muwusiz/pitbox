import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { TodoForm } from '@/components/todo-form';
import { useCar, useTodos } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function EditTodoScreen() {
  const { id, todoId } = useLocalSearchParams<{ id: string; todoId: string }>();
  const car = useCar(id);
  const todos = useTodos(id);

  if (!car) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This car was deleted</Text>
      </View>
    );
  }

  const todo = todos.find((item) => item.id === todoId);

  if (!todo) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This to-do was deleted</Text>
      </View>
    );
  }

  return <TodoForm car={car} todo={todo} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  message: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});

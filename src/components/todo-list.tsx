import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TodoRow } from '@/components/todo-section';
import { systemColors } from '@/lib/system-colors';
import { useOpenTodos } from '@/lib/use-open-todos';

/** Every car's open to-dos in the web preview. */
export function TodoList() {
  const { groups, toggle, edit, remove, openCar } = useOpenTodos();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {groups.length === 0 ? <Text style={styles.title}>No to-dos</Text> : null}
      {groups.map(({ car, todos }) => (
        <View key={car.id} style={styles.section}>
          <Pressable accessibilityRole="button" onPress={() => openCar(car)}>
            <Text style={styles.title}>{`${car.name} ›`}</Text>
          </Pressable>
          <View style={styles.group}>
            {todos.map((todo) => (
              <TodoRow
                key={todo.id}
                todo={todo}
                onToggle={() => toggle(todo)}
                onEdit={() => edit(todo)}
                onDelete={() => remove(todo)}
              />
            ))}
          </View>
        </View>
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
    gap: 24,
  },
  section: {
    gap: 8,
  },
  title: {
    marginLeft: 16,
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
});

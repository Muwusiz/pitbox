import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { deleteTodo, setTodoDone, type CarWithValues, type Todo } from '@/data/repo';
import { useMutate, useTodos } from '@/data/store';
import { doneGroupLabel, groupTodos } from '@/data/todos';
import { systemColors } from '@/lib/system-colors';

export function TodoRow({
  todo,
  onToggle,
  onEdit,
  onDelete,
}: {
  todo: Todo;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={todo.done ? 'Mark as not done' : 'Mark as done'}
        onPress={onToggle}
        style={({ pressed }) => [styles.check, pressed && styles.pressed]}>
        <Text style={[styles.checkMark, todo.done && styles.doneText]}>
          {todo.done ? '✓' : '○'}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={onEdit}
        style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
        <Text style={[styles.text, todo.done && styles.doneText]}>{todo.text}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Delete ${todo.text}`}
        onPress={onDelete}
        hitSlop={8}
        style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
        <Text style={styles.deleteLabel}>Delete</Text>
      </Pressable>
    </View>
  );
}

/** A car's to-dos: open ones first, then a collapsed group of done ones. */
export function TodoRows({
  todos,
  onToggle,
  onEdit,
  onDelete,
}: {
  todos: Todo[];
  onToggle: (todo: Todo) => void;
  onEdit: (todo: Todo) => void;
  onDelete: (todo: Todo) => void;
}) {
  const { open, done } = groupTodos(todos);
  const [doneExpanded, setDoneExpanded] = useState(false);

  const row = (todo: Todo) => (
    <TodoRow
      key={todo.id}
      todo={todo}
      onToggle={() => onToggle(todo)}
      onEdit={() => onEdit(todo)}
      onDelete={() => onDelete(todo)}
    />
  );

  return (
    <>
      {open.map(row)}
      {done.length > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: doneExpanded }}
            onPress={() => setDoneExpanded((expanded) => !expanded)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.secondary}>{doneGroupLabel(done.length)}</Text>
          </Pressable>
          {doneExpanded ? done.map(row) : null}
        </>
      ) : null}
    </>
  );
}

/** The maintenance to-do section of a car in the web preview. */
export function TodoSection({ car, title }: { car: CarWithValues; title: string }) {
  const router = useRouter();
  const mutate = useMutate();
  const todos = useTodos(car.id);

  const toggle = (todo: Todo) => {
    mutate((db) => setTodoDone(db, todo.id, !todo.done));
  };

  const edit = (todo: Todo) => {
    router.push(`/car/${car.id}/todo/${todo.id}`);
  };

  const remove = (todo: Todo) => {
    mutate((db) => deleteTodo(db, todo.id));
  };

  const add = () => {
    router.push(`/car/${car.id}/todo/new`);
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.group}>
        <TodoRows todos={todos} onToggle={toggle} onEdit={edit} onDelete={remove} />
        <Pressable
          accessibilityRole="button"
          onPress={add}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={styles.secondary}>Add to-do</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  sectionTitle: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  check: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 22,
    color: systemColors.secondaryLabel,
  },
  textButton: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  text: {
    fontSize: 17,
    color: systemColors.label,
  },
  doneText: {
    color: systemColors.secondaryLabel,
  },
  secondary: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  deleteButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  deleteLabel: {
    fontSize: 15,
    color: '#FF453A',
  },
  pressed: {
    opacity: 0.6,
  },
});

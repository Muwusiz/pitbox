import {
  Button,
  DisclosureGroup,
  HStack,
  Image,
  List,
  Section,
  SwipeActions,
  Text,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  onTapGesture,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { moveTarget } from '@/data/garage-search';
import { deleteTodo, moveTodo, setTodoDone, type CarWithValues, type Todo } from '@/data/repo';
import { accentHex } from '@/data/settings';
import { useMutate, useTodos } from '@/data/store';
import { doneGroupLabel, groupTodos } from '@/data/todos';

const primary = { type: 'hierarchical', style: 'primary' } as const;
const secondary = { type: 'hierarchical', style: 'secondary' } as const;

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
    <SwipeActions>
      <HStack spacing={12} alignment="center">
        <Button onPress={onToggle} modifiers={[buttonStyle('plain')]}>
          <Image
            systemName={todo.done ? 'checkmark.circle.fill' : 'circle'}
            modifiers={[
              font({ textStyle: 'body' }),
              foregroundStyle(secondary),
              frame({ width: 24, alignment: 'leading' }),
              contentShape(shapes.rectangle()),
              accessibilityLabel(todo.done ? 'Mark as not done' : 'Mark as done'),
            ]}
          />
        </Button>
        {/* Not a button: that would take the long press that drags the row. */}
        <Text
          modifiers={[
            foregroundStyle(todo.done ? secondary : primary),
            frame({ minWidth: 0, maxWidth: Infinity, alignment: 'leading' }),
            contentShape(shapes.rectangle()),
            onTapGesture(onEdit),
            accessibilityAddTraits(['isButton']),
          ]}>
          {todo.text}
        </Text>
      </HStack>
      <SwipeActions.Actions edge="trailing">
        <Button role="destructive" label="Delete" onPress={onDelete} />
      </SwipeActions.Actions>
    </SwipeActions>
  );
}

/**
 * A car's to-dos: open ones first, then a collapsed group of done ones. Hold
 * and drag one to move it within its list.
 */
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
  const mutate = useMutate();
  const { open, done } = groupTodos(todos);
  const [doneExpanded, setDoneExpanded] = useState(false);

  const rows = (list: Todo[]) => (
    <List.ForEach
      data={list}
      keyExtractor={(todo) => todo.id}
      recycling={false}
      onMove={([from], to) => {
        const moved = from === undefined ? undefined : list[from];

        if (from !== undefined && moved) {
          const before = moveTarget(list.map((todo) => todo.id), from, to);

          mutate((db) => moveTodo(db, moved.id, before));
        }
      }}>
      {({ item: todo }) => (
        <TodoRow
          todo={todo}
          onToggle={() => onToggle(todo)}
          onEdit={() => onEdit(todo)}
          onDelete={() => onDelete(todo)}
        />
      )}
    </List.ForEach>
  );

  return (
    <>
      {rows(open)}
      {done.length > 0 ? (
        <DisclosureGroup
          label={doneGroupLabel(done.length)}
          isExpanded={doneExpanded}
          onIsExpandedChange={setDoneExpanded}>
          {rows(done)}
        </DisclosureGroup>
      ) : null}
    </>
  );
}

/**
 * The maintenance to-do section of a car's form. Open items come first and
 * tick off in place; done items sit in a collapsed group below.
 */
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
    <Section title={title}>
      <TodoRows todos={todos} onToggle={toggle} onEdit={edit} onDelete={remove} />
      <Button onPress={add} modifiers={[buttonStyle('plain')]}>
        <Text
          modifiers={[
            foregroundStyle(accentHex()),
            frame({ maxWidth: Infinity, alignment: 'leading' }),
            contentShape(shapes.rectangle()),
          ]}>
          Add to-do
        </Text>
      </Button>
    </Section>
  );
}

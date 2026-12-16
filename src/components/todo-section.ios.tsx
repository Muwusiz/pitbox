import {
  Button,
  DisclosureGroup,
  HStack,
  Image,
  Section,
  SwipeActions,
  Text,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { deleteTodo, setTodoDone, type CarWithValues, type Todo } from '@/data/repo';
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
        <Button onPress={onEdit} modifiers={[buttonStyle('plain')]}>
          <Text
            modifiers={[
              foregroundStyle(todo.done ? secondary : primary),
              frame({ minWidth: 0, maxWidth: Infinity, alignment: 'leading' }),
              contentShape(shapes.rectangle()),
            ]}>
            {todo.text}
          </Text>
        </Button>
      </HStack>
      <SwipeActions.Actions edge="trailing">
        <Button role="destructive" label="Delete" onPress={onDelete} />
      </SwipeActions.Actions>
    </SwipeActions>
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
  const { open, done } = groupTodos(todos);
  const [doneExpanded, setDoneExpanded] = useState(false);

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
      {open.map((todo) => (
        <TodoRow
          key={todo.id}
          todo={todo}
          onToggle={() => toggle(todo)}
          onEdit={() => edit(todo)}
          onDelete={() => remove(todo)}
        />
      ))}
      {done.length > 0 ? (
        <DisclosureGroup
          label={doneGroupLabel(done.length)}
          isExpanded={doneExpanded}
          onIsExpandedChange={setDoneExpanded}>
          {done.map((todo) => (
            <TodoRow
              key={todo.id}
              todo={todo}
              onToggle={() => toggle(todo)}
              onEdit={() => edit(todo)}
              onDelete={() => remove(todo)}
            />
          ))}
        </DisclosureGroup>
      ) : null}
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

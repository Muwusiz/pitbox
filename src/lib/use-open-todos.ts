import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { deleteTodo, listOpenTodos, setTodoDone, type OpenTodos, type Todo } from '@/data/repo';
import { useDataVersion, useDb, useMutate } from '@/data/store';

/** The to-dos of every car with some open, and what can be done with one. */
export function useOpenTodos() {
  useDataVersion();
  const db = useDb();
  const mutate = useMutate();
  const router = useRouter();
  const navigation = useNavigation();
  /** Ticked off here. Their cars stay until the tab is left, so a slip can be unticked. */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());

  useEffect(
    // The tab's own blur: a sheet opening over the list blurs only the screen.
    () => (navigation.getParent() ?? navigation).addListener('blur', () => setTicked(new Set())),
    [navigation]
  );

  return {
    groups: listOpenTodos(db, ticked),
    toggle: (todo: Todo) => {
      setTicked((current) => new Set(current).add(todo.id));
      mutate((current) => setTodoDone(current, todo.id, !todo.done));
    },
    edit: (todo: Todo) => router.push(`/todo/${todo.id}?car=${todo.car_id}`),
    remove: (todo: Todo) => mutate((current) => deleteTodo(current, todo.id)),
    openCar: (car: OpenTodos['car']) => router.push(`/car/${car.id}`, { withAnchor: true }),
  };
}

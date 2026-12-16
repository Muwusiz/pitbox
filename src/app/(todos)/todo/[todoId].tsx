import { useLocalSearchParams } from 'expo-router';

import { TodoForm } from '@/components/todo-form';
import { useCar, useTodos } from '@/data/store';

export default function EditListedTodoScreen() {
  const { todoId, car: carId } = useLocalSearchParams<{ todoId: string; car: string }>();
  const car = useCar(carId);
  const todo = useTodos(carId).find((item) => item.id === todoId);

  return car && todo ? <TodoForm car={car} todo={todo} /> : null;
}

import { TodoList } from '@/components/todo-list';
import { TodosToolbar } from '@/components/todos-toolbar';
import { useCars } from '@/data/store';

export default function TodosScreen() {
  const cars = useCars();

  return (
    <>
      <TodosToolbar canAdd={cars.length > 0} />
      <TodoList />
    </>
  );
}

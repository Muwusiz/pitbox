import { useLocalSearchParams, useRouter } from 'expo-router';

import { TodoForm } from '@/components/todo-form';
import { useCar } from '@/data/store';

/** A to-do for the car just picked. Saving closes both sheets. */
export default function NewListedTodoScreen() {
  const { car: carId } = useLocalSearchParams<{ car: string }>();
  const router = useRouter();
  const car = useCar(carId);

  return car ? <TodoForm car={car} showCar onSaved={() => router.dismiss(2)} /> : null;
}

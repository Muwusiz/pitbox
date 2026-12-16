import { Alert, Platform } from 'react-native';

import { countCarsWithField, deleteCustomField } from '@/data/custom-fields';
import type { Mutate } from '@/data/store';

/** Ask before a value comes off every car. The browser has no native alert. */
export function confirmDeleteValue(mutate: Mutate, id: string, name: string): void {
  const count = mutate((db) => countCarsWithField(db, id));
  const cars = count === 1 ? '1 car has' : `${count} cars have`;
  const message =
    count === 0
      ? 'It goes away on every car.'
      : `${cars} it filled in. To get it back, add a value with the same name and unit.`;
  const remove = () => mutate((db) => deleteCustomField(db, id));

  if (Platform.OS === 'web') {
    if (window.confirm(`Delete ${name}?\n\n${message}`)) {
      remove();
    }
    return;
  }

  Alert.alert(`Delete ${name}?`, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: remove },
  ]);
}

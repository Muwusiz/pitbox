import { Alert } from 'react-native';

/**
 * Ask twice before a car is deleted. iOS gets its own native alert; the web preview
 * resolves `confirm-delete.web.ts` instead.
 */
export function confirmDeleteCar(name: string, onConfirm: () => void): void {
  const askAgain = () => {
    Alert.alert('Are you sure?', `${name} will be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onConfirm },
    ]);
  };

  Alert.alert(`Delete ${name}?`, 'You can restore it from Recently Deleted in Settings.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: askAgain },
  ]);
}

export function confirmDeletePhoto(onConfirm: () => void): void {
  Alert.alert('Delete this photo?', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

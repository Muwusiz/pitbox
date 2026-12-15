import { Alert } from 'react-native';

/**
 * Ask before a car is deleted. iOS gets its own native alert; the web preview
 * resolves `confirm-delete.web.ts` instead.
 */
export function confirmDeleteCar(name: string, onConfirm: () => void): void {
  Alert.alert(`Delete ${name}?`, 'You can restore it from Recently Deleted in Settings.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

export function confirmDeletePhoto(onConfirm: () => void): void {
  Alert.alert('Delete this photo?', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

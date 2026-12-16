import { Alert, Platform } from 'react-native';

/** Ask what to call a copy of a car. The browser has no native alert. */
export function askDuplicateName(name: string, onName: (name: string) => void): void {
  const suggested = `${name} copy`;
  const finish = (text: string | null | undefined) => {
    const typed = (text ?? '').trim();

    if (typed !== '') {
      onName(typed);
    }
  };

  if (Platform.OS === 'web') {
    finish(window.prompt('Duplicate car', suggested));
    return;
  }

  Alert.prompt(
    'Duplicate car',
    "Copies every value except the best measured speed. Photos and to-dos aren't copied.",
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Duplicate', onPress: (text?: string) => finish(text) },
    ],
    'plain-text',
    suggested
  );
}

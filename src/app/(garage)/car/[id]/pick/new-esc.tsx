import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { EscForm } from '@/components/esc-form';
import { setValue } from '@/data/repo';
import { useCar, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function NewEscScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const car = useCar(id);
  const mutate = useMutate();
  const router = useRouter();

  if (!car) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This car was deleted</Text>
      </View>
    );
  }

  const finish = (escId: string | null) => {
    if (escId === null) {
      router.back();
      return;
    }

    mutate((db) => setValue(db, car.id, 'esc_id', escId));
    router.dismiss(2);
  };

  return <EscForm onDone={finish} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  message: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});

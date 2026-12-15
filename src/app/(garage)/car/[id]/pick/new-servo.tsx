import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ServoForm } from '@/components/servo-form';
import { setValue } from '@/data/repo';
import { useCar, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function NewServoScreen() {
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

  const finish = (servoId: string | null) => {
    if (servoId === null) {
      router.back();
      return;
    }

    mutate((db) => setValue(db, car.id, 'servo_id', servoId));
    router.dismiss(2);
  };

  return <ServoForm onDone={finish} />;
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

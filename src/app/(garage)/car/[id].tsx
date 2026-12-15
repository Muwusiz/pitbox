import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CarDetails } from '@/components/car-details';
import { useCar } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function CarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const car = useCar(id);
  const title = car?.name;

  // Stable options so the screen only calls setOptions when the name changes.
  const screenOptions = useMemo(() => ({ title: title ?? '' }), [title]);

  if (!car) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This car was deleted</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={screenOptions} />
      <CarDetails car={car} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  message: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});

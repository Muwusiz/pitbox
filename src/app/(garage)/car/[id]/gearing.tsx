import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { GearingForm } from '@/components/gearing-form';
import { useCar } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function GearingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const car = useCar(id);

  if (!car) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This car was deleted</Text>
      </View>
    );
  }

  return <GearingForm car={car} />;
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

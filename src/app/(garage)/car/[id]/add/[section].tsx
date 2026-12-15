import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AddDetailsList } from '@/components/add-details-list';
import { FIELD_SECTIONS } from '@/data/display';
import { useCar } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function AddDetailsScreen() {
  const { id, section } = useLocalSearchParams<{ id: string; section: string }>();
  const car = useCar(id);
  const info = FIELD_SECTIONS.find((s) => s.key === section);

  if (!car || !info) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This car was deleted</Text>
      </View>
    );
  }

  return <AddDetailsList car={car} section={info.key} title={info.title} />;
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

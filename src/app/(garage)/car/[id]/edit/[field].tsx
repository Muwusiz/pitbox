import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { EditFieldForm } from '@/components/edit-field-form';
import { fieldLabel } from '@/data/display';
import { editKindForField } from '@/data/edit';
import { useCar } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function EditFieldScreen() {
  const { id, field } = useLocalSearchParams<{ id: string; field: string }>();
  const car = useCar(id);
  const editable = editKindForField(field) !== null;

  if (!car) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This car was deleted</Text>
      </View>
    );
  }

  if (!editable) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This field is not editable</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: fieldLabel(field) }} />
      <EditFieldForm car={car} fieldKey={field} />
    </>
  );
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

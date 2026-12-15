import { Stack, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { fieldLabel } from '@/data/display';
import { editorFieldKey, emptyEditableFields } from '@/data/edit';
import type { FieldSection } from '@/data/fields';
import type { CarWithValues } from '@/data/repo';
import { systemColors } from '@/lib/system-colors';

/** Web stand-in for the native list of a section's empty fields. */
export function AddDetailsList({
  car,
  section,
  title,
}: {
  car: CarWithValues;
  section: FieldSection;
  title: string;
}) {
  const router = useRouter();
  const fields = emptyEditableFields(car.values, section);

  return (
    <ScrollView contentContainerStyle={styles.list}>
      <Stack.Screen options={{ title }} />
      {fields.map((field) => (
        <Pressable
          key={field.key}
          accessibilityRole="button"
          style={styles.row}
          onPress={() => {
            if (field.kind === 'ref') {
              const picker = field.key === 'esc_id' ? 'esc' : 'servo';
              router.replace(`/car/${car.id}/pick/${picker}`);
            } else {
              router.replace(`/car/${car.id}/edit/${editorFieldKey(field.key)}`);
            }
          }}>
          <Text style={styles.label}>{fieldLabel(field.key)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: 16,
  },
  row: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: systemColors.separator,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
});

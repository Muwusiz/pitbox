import { Button, Form, Host, Section, Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { fieldLabel } from '@/data/display';
import { editorFieldKey, emptyEditableFields } from '@/data/edit';
import type { FieldSection } from '@/data/fields';
import type { CarWithValues } from '@/data/repo';

const primary = { type: 'hierarchical', style: 'primary' } as const;

/**
 * The empty fields of one section, as a native list in a sheet. Picking one
 * swaps this sheet for that field's editor.
 *
 * This replaced a SwiftUI Menu on the "Add details" row: a Menu inside a Form
 * row did not open on the phone.
 */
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
    <>
      <Stack.Screen options={{ title }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section>
            {fields.map((field) => (
              <Button
                key={field.key}
                onPress={() => {
                  if (field.kind === 'ref') {
                    const picker = field.key === 'esc_id' ? 'esc' : 'servo';
                    router.replace(`/car/${car.id}/pick/${picker}`);
                  } else {
                    router.replace(`/car/${car.id}/edit/${editorFieldKey(field.key)}`);
                  }
                }}>
                <Text modifiers={[foregroundStyle(primary)]}>{fieldLabel(field.key)}</Text>
              </Button>
            ))}
          </Section>
        </Form>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

import {
  Button,
  Form,
  HStack,
  Host,
  LabeledContent,
  Section,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import {
  FIELD_SECTIONS,
  calculatedRows,
  fieldRows,
  sectionHasValues,
} from '@/data/display';
import { editableFieldsInSection, editorFieldKey, emptyEditableFields } from '@/data/edit';
import { deleteCar, type CarWithValues } from '@/data/repo';
import { useMutate } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const smallSecondary = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];

/**
 * One car on the phone: a native form of the values that are filled in,
 * grouped the way PLAN §2 groups the fields.
 */
export function CarDetails({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();

  const requestDelete = () => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
      router.back();
    });
  };

  const requestRename = () => {
    router.push(`/car/${car.id}/rename`);
  };

  const openField = (fieldKey: string) => {
    router.push(`/car/${car.id}/edit/${editorFieldKey(fieldKey)}`);
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Car options">
          <Stack.Toolbar.MenuAction onPress={requestRename}>Rename</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction destructive onPress={requestDelete}>
            Delete car
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          {FIELD_SECTIONS.map((section) => {
            if (section.key === 'servo' && !sectionHasValues(car.values, section.key)) {
              return null;
            }

            const rows = fieldRows(car.values, section.key);
            const calculated = section.key === 'performance' ? calculatedRows(car.values) : [];
            const emptyFields = emptyEditableFields(car.values, section.key);
            const canAddDetails =
              editableFieldsInSection(section.key).length > 0 && emptyFields.length > 0;

            return (
              <Section key={section.key} title={section.title}>
                {rows.map((row) => (
                  <Button
                    key={row.key}
                    onPress={() => openField(row.key)}
                    modifiers={[buttonStyle('plain')]}>
                    <LabeledContent
                      label={row.label}
                      modifiers={[
                        frame({ maxWidth: Infinity }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      <VStack alignment="trailing" spacing={2}>
                        <HStack spacing={6} alignment="firstTextBaseline">
                          <Text modifiers={[monospacedDigit()]}>{row.value}</Text>
                          {row.unit ? <Text modifiers={smallSecondary}>{row.unit}</Text> : null}
                        </HStack>
                        {row.detail ? <Text modifiers={smallSecondary}>{row.detail}</Text> : null}
                      </VStack>
                    </LabeledContent>
                  </Button>
                ))}
                {calculated.map((row) => (
                  <LabeledContent key={row.key} label={row.label}>
                    <HStack spacing={6} alignment="firstTextBaseline">
                      <Text modifiers={[monospacedDigit()]}>{row.value}</Text>
                      {row.unit ? <Text modifiers={smallSecondary}>{row.unit}</Text> : null}
                      <Text modifiers={smallSecondary}>calculated</Text>
                    </HStack>
                  </LabeledContent>
                ))}
                {canAddDetails ? (
                  // A sheet listing the empty fields. A SwiftUI Menu here did
                  // not open on the phone.
                  <Button
                    onPress={() => router.push(`/car/${car.id}/add/${section.key}`)}
                    modifiers={[buttonStyle('plain')]}>
                    <Text
                      modifiers={[
                        foregroundStyle(secondary),
                        frame({ maxWidth: Infinity, alignment: 'leading' }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      Add details
                    </Text>
                  </Button>
                ) : null}
              </Section>
            );
          })}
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

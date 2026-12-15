import {
  Button,
  Form,
  HStack,
  Host,
  LabeledContent,
  Menu,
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
  menuIndicator,
  menuStyle,
  monospacedDigit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import {
  FIELD_SECTIONS,
  calculatedRows,
  fieldLabel,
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
                  <Menu
                    label={<Text modifiers={[foregroundStyle(secondary)]}>Add details</Text>}
                    modifiers={[
                      buttonStyle('plain'),
                      menuStyle('button'),
                      menuIndicator('hidden'),
                      frame({ maxWidth: Infinity, alignment: 'leading' }),
                      contentShape(shapes.rectangle()),
                    ]}>
                    {emptyFields.map((field) => (
                      <Button
                        key={field.key}
                        label={fieldLabel(field.key)}
                        onPress={() => openField(field.key)}
                      />
                    ))}
                  </Menu>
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

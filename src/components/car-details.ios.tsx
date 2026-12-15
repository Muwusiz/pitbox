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
  font,
  foregroundStyle,
  monospacedDigit,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import {
  FIELD_SECTIONS,
  calculatedRows,
  fieldRows,
  sectionHasValues,
} from '@/data/display';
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
    // Renaming arrives with the field editor in M2-2.
    console.log('Rename', car.id);
  };

  const addDetails = (section: string) => {
    // The field picker arrives in M2-2.
    console.log('Add details', car.id, section);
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

            return (
              <Section key={section.key} title={section.title}>
                {rows.map((row) => (
                  <LabeledContent key={row.key} label={row.label}>
                    <VStack alignment="trailing" spacing={2}>
                      <HStack spacing={6} alignment="firstTextBaseline">
                        <Text modifiers={[monospacedDigit()]}>{row.value}</Text>
                        {row.unit ? <Text modifiers={smallSecondary}>{row.unit}</Text> : null}
                      </HStack>
                      {row.detail ? <Text modifiers={smallSecondary}>{row.detail}</Text> : null}
                    </VStack>
                  </LabeledContent>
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
                <Button
                  onPress={() => addDetails(section.key)}
                  modifiers={[buttonStyle('plain')]}>
                  <Text modifiers={[foregroundStyle(secondary)]}>Add details</Text>
                </Button>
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

import { Button, Form, HStack, Host, Section, Spacer, Text } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  foregroundStyle,
  frame,
  lineLimit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { setCarField } from '@/data/car-edit';
import { copyValueText } from '@/data/copy';
import type { FieldKey } from '@/data/fields';
import { useCopySources, useDb, useMutate } from '@/data/store';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

/** The other cars that have a value for this field. Tapping one copies it. */
export function CopyValueList({ carId, fieldKey }: { carId: string; fieldKey: FieldKey }) {
  const db = useDb();
  const router = useRouter();
  const mutate = useMutate();
  const sources = useCopySources(carId, fieldKey);

  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section>
            {sources.map((source) => (
              <Button
                key={source.carId}
                onPress={() => {
                  mutate((current) =>
                    setCarField(current, carId, fieldKey, source.value, source.date)
                  );
                  router.back();
                }}
                modifiers={[buttonStyle('plain')]}>
                <HStack
                  spacing={8}
                  alignment="center"
                  modifiers={[
                    frame({ maxWidth: Infinity, alignment: 'leading' }),
                    contentShape(shapes.rectangle()),
                  ]}>
                  <Text>{source.carName}</Text>
                  <Spacer />
                  <Text modifiers={[foregroundStyle(secondary), lineLimit(1)]}>
                    {copyValueText(db, fieldKey, source.value)}
                  </Text>
                </HStack>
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

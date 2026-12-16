import { Form, Host, Section, TextField } from '@expo/ui/swift-ui';
import { accessibilityLabel, frame } from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import type { CarWithValues } from '@/data/repo';
import { useTypedValue } from '@/lib/use-typed-value';

/** Free text about one car, in its own sheet. It saves however the sheet closes. */
export function NotesForm({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const notes = car.values.notes ?? '';
  const { text, onTextChange, commit } = useTypedValue(car.id, 'notes', notes);

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button onPress={() => router.back()}>Done</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section>
            <TextField
              text={text}
              autoFocus={notes === ''}
              axis="vertical"
              placeholder="Notes"
              onTextChange={onTextChange}
              onFocusChange={(focused) => {
                if (!focused) {
                  commit();
                }
              }}
              modifiers={[
                accessibilityLabel('Notes'),
                frame({ maxWidth: Infinity, alignment: 'leading' }),
              ]}
            />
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

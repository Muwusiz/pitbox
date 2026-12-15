import { Form, Host, Section, TextField, useNativeState } from '@expo/ui/swift-ui';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { evaluateRename } from '@/data/edit';
import { renameCar, type CarWithValues } from '@/data/repo';
import { useMutate } from '@/data/store';

/** Renaming a car on the phone, in the same kind of sheet as New car and Edit field. */
export function RenameCarForm({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const [name, setName] = useState(car.name);
  const nameState = useNativeState(car.name);

  const evaluation = evaluateRename(car.name, name);
  const canSave = evaluation.valid && evaluation.changed;

  const save = () => {
    if (!canSave || evaluation.value === null) {
      return;
    }

    const value = evaluation.value;
    mutate((db) => renameCar(db, car.id, value));
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Rename' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!canSave} onPress={save}>
          Save
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section>
            <TextField
              text={nameState}
              autoFocus
              placeholder="Name"
              onTextChange={setName}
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

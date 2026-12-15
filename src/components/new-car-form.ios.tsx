import { Form, Host, Section, TextField } from '@expo/ui/swift-ui';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { createCar } from '@/data/repo';
import { useMutate } from '@/data/store';

/**
 * Adding a car on the phone: a native sheet with one text field. Cancel and
 * Add live in the sheet's own header.
 */
export function NewCarForm() {
  const router = useRouter();
  const mutate = useMutate();
  const [name, setName] = useState('');

  const canAdd = name.trim() !== '';

  const add = () => {
    if (!canAdd) {
      return;
    }

    const car = mutate((db) => createCar(db, name));

    router.back();
    router.push(`/car/${car.id}`);
  };

  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!canAdd} onPress={add}>
          Add
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section>
            <TextField placeholder="Name" autoFocus onTextChange={setName} />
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

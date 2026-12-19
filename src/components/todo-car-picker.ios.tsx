import { Button, Host, List, Section, Text } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  foregroundStyle,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { searchGarage } from '@/data/search';
import { useCars, useDb } from '@/data/store';

const primary = { type: 'hierarchical', style: 'primary' } as const;

/** Picking the car a new to-do is for, from the To-dos tab. */
export function TodoCarPicker() {
  const router = useRouter();
  const db = useDb();
  const cars = useCars();
  const [query, setQuery] = useState('');

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Search',
            hideWhenScrolling: false,
            onChangeText: (event) => setQuery(event.nativeEvent.text),
          },
        }}
      />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <List>
          <Section>
            {searchGarage(db, cars, query).cars.map(({ car }) => (
              <Button
                key={car.id}
                onPress={() => router.push(`/todo/new?car=${car.id}`)}
                modifiers={[buttonStyle('plain')]}>
                <Text
                  modifiers={[
                    foregroundStyle(primary),
                    frame({ maxWidth: Infinity, alignment: 'leading' }),
                    contentShape(shapes.rectangle()),
                  ]}>
                  {car.name}
                </Text>
              </Button>
            ))}
          </Section>
        </List>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

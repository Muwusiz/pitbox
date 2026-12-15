import {
  Button,
  HStack,
  Host,
  Image,
  List,
  NavigationStack,
  Section,
  Spacer,
  Text,
  VStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  searchable,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { setValue, type CarWithValues } from '@/data/repo';
import { carsUsingServo, servoLabel, type Servo } from '@/data/servos';
import { useMutate, useServos } from '@/data/store';

const primary = { type: 'hierarchical', style: 'primary' } as const;
const secondary = { type: 'hierarchical', style: 'secondary' } as const;
// iOS system blue in dark mode, the app's tint until the accent setting (M7).
const accent = '#0A84FF';
const destructiveRed = '#FF453A';
const secondaryLine = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];

function matchesQuery(servo: Servo, query: string): boolean {
  const needle = query.trim().toLowerCase();

  if (needle === '') {
    return true;
  }

  return (
    (servo.brand ?? '').toLowerCase().includes(needle) ||
    (servo.model ?? '').toLowerCase().includes(needle)
  );
}

/** Picking the car's steering servo from the library on the phone. */
export function ServoPicker({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const servos = useServos();
  const searchState = useNativeState('');
  const [query, setQuery] = useState('');
  const [usedBy, setUsedBy] = useState<Map<string, string[]>>(() => new Map());
  const requested = useRef(new Set<string>());
  const currentId = (car.values.servo_id ?? '').trim();
  const filtered = servos.filter((servo) => matchesQuery(servo, query));

  useEffect(() => {
    const missing = servos.map((servo) => servo.id).filter((id) => !requested.current.has(id));

    if (missing.length === 0) {
      return;
    }

    for (const id of missing) {
      requested.current.add(id);
    }

    let next = new Map<string, string[]>();

    mutate((db) => {
      next = new Map(usedBy);

      for (const id of missing) {
        next.set(
          id,
          carsUsingServo(db, id).map((used) => used.name),
        );
      }
    });

    setUsedBy(next);
  }, [mutate, servos, usedBy]);

  const addNew = () => {
    router.push(`/car/${car.id}/pick/new-servo`);
  };

  const choose = (servo: Servo) => {
    mutate((db) => setValue(db, car.id, 'servo_id', servo.id));
    router.back();
  };

  const remove = () => {
    mutate((db) => setValue(db, car.id, 'servo_id', null));
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Pick servo' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <NavigationStack>
          <List
            modifiers={[
              searchable(searchState, {
                prompt: 'Search',
                onChange: setQuery,
              }),
            ]}>
            <Section
              footer={
                servos.length === 0 ? (
                  <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(secondary)]}>
                    Servos you add are kept for all your cars.
                  </Text>
                ) : undefined
              }>
              <Button onPress={addNew} modifiers={[buttonStyle('plain')]}>
                <HStack
                  spacing={12}
                  alignment="center"
                  modifiers={[
                    frame({ maxWidth: Infinity, alignment: 'leading' }),
                    contentShape(shapes.rectangle()),
                  ]}>
                  <Image systemName="plus" modifiers={[foregroundStyle(accent)]} />
                  <Text modifiers={[foregroundStyle(accent)]}>Add new…</Text>
                </HStack>
              </Button>
              {/* At the top: below a long list it would be out of reach. */}
              {currentId !== '' ? (
                <Button role="destructive" onPress={remove} modifiers={[buttonStyle('plain')]}>
                  <HStack
                    spacing={12}
                    alignment="center"
                    modifiers={[
                      frame({ maxWidth: Infinity, alignment: 'leading' }),
                      contentShape(shapes.rectangle()),
                    ]}>
                    <Image
                      systemName="minus.circle"
                      modifiers={[foregroundStyle(destructiveRed)]}
                    />
                    <Text modifiers={[foregroundStyle(destructiveRed)]}>Remove from car</Text>
                  </HStack>
                </Button>
              ) : null}
            </Section>
            {filtered.length > 0 ? (
              <Section>
                {filtered.map((servo) => {
                  const current = servo.id === currentId;
                  const names = usedBy.get(servo.id) ?? [];

                  return (
                    <Button
                      key={servo.id}
                      onPress={() => choose(servo)}
                      modifiers={[buttonStyle('plain')]}>
                      <HStack
                        spacing={8}
                        alignment="center"
                        modifiers={[
                          frame({ maxWidth: Infinity, alignment: 'leading' }),
                          contentShape(shapes.rectangle()),
                        ]}>
                        <VStack alignment="leading" spacing={2}>
                          <Text modifiers={[foregroundStyle(primary)]}>{servoLabel(servo)}</Text>
                          {names.length > 0 ? (
                            <Text modifiers={secondaryLine}>{`Used by ${names.join(', ')}`}</Text>
                          ) : null}
                        </VStack>
                        <Spacer />
                        {current ? (
                          <Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} />
                        ) : null}
                      </HStack>
                    </Button>
                  );
                })}
              </Section>
            ) : null}
          </List>
        </NavigationStack>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

import {
  Button,
  HStack,
  Host,
  Image,
  List,
  SwipeActions,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { carStats } from '@/data/display';
import { deleteCar, type CarWithValues } from '@/data/repo';
import { useCars, useMutate } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const placeholderFill = { type: 'hierarchical', style: 'quaternary' } as const;

/**
 * The garage on the phone: a native SwiftUI list, so rows swipe and the screen
 * looks like the rest of iOS. Photos replace the placeholder in M2-3.
 */
export function GarageList() {
  const cars = useCars();
  const mutate = useMutate();
  const router = useRouter();

  const openCar = (car: CarWithValues) => {
    router.push(`/car/${car.id}`);
  };

  const requestDelete = (car: CarWithValues) => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
    });
  };

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <List>
        <List.ForEach data={cars} keyExtractor={(car) => car.id} recycling={false}>
          {({ item: car }) => {
            const stats = carStats(car.values).join(' · ');

            return (
              <SwipeActions>
                <Button onPress={() => openCar(car)} modifiers={[buttonStyle('plain')]}>
                  {/* Fill the row and make all of it hit-testable, so a tap
                      anywhere on the row opens the car, not only on the name. */}
                  <HStack
                    spacing={12}
                    alignment="center"
                    modifiers={[
                      frame({ maxWidth: Infinity, alignment: 'leading' }),
                      contentShape(shapes.rectangle()),
                    ]}>
                    <Image
                      systemName="car.fill"
                      size={20}
                      modifiers={[
                        foregroundStyle(secondary),
                        frame({ width: 44, height: 44 }),
                        background(
                          placeholderFill,
                          shapes.roundedRectangle({ cornerRadius: 10 })
                        ),
                      ]}
                    />
                    <VStack alignment="leading" spacing={2}>
                      <Text modifiers={[font({ textStyle: 'headline' })]}>{car.name}</Text>
                      {stats === '' ? null : (
                        <Text
                          modifiers={[
                            font({ textStyle: 'subheadline' }),
                            foregroundStyle(secondary),
                            monospacedDigit(),
                          ]}>
                          {stats}
                        </Text>
                      )}
                    </VStack>
                  </HStack>
                </Button>
                <SwipeActions.Actions edge="trailing">
                  <Button
                    label="Delete"
                    role="destructive"
                    onPress={() => requestDelete(car)}
                  />
                </SwipeActions.Actions>
              </SwipeActions>
            );
          }}
        </List.ForEach>
      </List>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

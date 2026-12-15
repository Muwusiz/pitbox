import {
  Button,
  HStack,
  Host,
  Image as SwiftUIImage,
  List,
  RNHostView,
  SwipeActions,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  contentShape,
  environment,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowInsets,
  listRowSpacing,
  minimumScaleFactor,
  monospacedDigit,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { carStats } from '@/data/display';
import { moveTarget } from '@/data/garage-search';
import { deleteCar, listTodos, moveCar, type CarWithValues } from '@/data/repo';
import { useCoverPhotos, useDb, useMutate } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { hasPhotoFile, photoUri } from '@/lib/photo-files';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const placeholderFill = { type: 'hierarchical', style: 'quaternary' } as const;

const COVER_WIDTH = 152;
const COVER_HEIGHT = 104;
const COVER_RADIUS = 16;

interface GarageListProps {
  cars: CarWithValues[];
  canReorder: boolean;
  /** Shows the drag handles. */
  editing: boolean;
}

/**
 * The garage on the phone: a native SwiftUI list, so rows swipe and the screen
 * looks like the rest of iOS. Each car is a card: photo, name and open to-dos
 * on top, the stats chosen in Settings along the bottom.
 */
export function GarageList({ cars, canReorder, editing }: GarageListProps) {
  const db = useDb();
  const covers = useCoverPhotos();
  const mutate = useMutate();
  const router = useRouter();
  // Rows are buttons, which take the long press, so reordering uses edit mode.
  const reordering = editing && canReorder;

  const openCar = (car: CarWithValues) => {
    router.push(`/car/${car.id}`);
  };

  const requestDelete = (car: CarWithValues) => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
    });
  };

  const handleMove = (sourceIndices: number[], destination: number) => {
    const sourceIndex = sourceIndices[0];

    if (sourceIndex === undefined) {
      return;
    }

    const ids = cars.map((car) => car.id);
    const moved = cars[sourceIndex];

    if (!moved) {
      return;
    }

    const beforeCarId = moveTarget(ids, sourceIndex, destination);

    if (beforeCarId === moved.id) {
      return;
    }

    mutate((db) => moveCar(db, moved.id, beforeCarId));
  };

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <List
        modifiers={[
          environment({ key: 'editMode', value: reordering ? 'active' : 'inactive' }),
          // A gap between rows makes each car its own card.
          listRowSpacing(12),
        ]}>
        <List.ForEach
          data={cars}
          keyExtractor={(car) => car.id}
          recycling={false}
          {...(canReorder ? { onMove: handleMove } : {})}>
          {({ item: car }) => {
            const openTodos = listTodos(db, car.id).filter((todo) => !todo.done).length;
            const stats = carStats(car.values);
            const cover = covers.get(car.id);

            return (
              <SwipeActions
                modifiers={[listRowInsets({ top: 12, leading: 12, bottom: 12, trailing: 12 })]}>
                <Button onPress={() => openCar(car)} modifiers={[buttonStyle('plain')]}>
                  {/* Fill the card and make all of it hit-testable, so a tap
                      anywhere on it opens the car, not only on the name. */}
                  <VStack
                    spacing={12}
                    alignment="leading"
                    modifiers={[
                      frame({ maxWidth: Infinity, alignment: 'leading' }),
                      contentShape(shapes.rectangle()),
                    ]}>
                    <HStack spacing={12} alignment="center">
                      {cover && hasPhotoFile(cover) ? (
                        <RNHostView matchContents>
                          <Image
                            source={photoUri(cover)}
                            style={styles.cover}
                            contentFit="cover"
                            transition={150}
                          />
                        </RNHostView>
                      ) : (
                        <SwiftUIImage
                          systemName="car.fill"
                          size={32}
                          modifiers={[
                            foregroundStyle(secondary),
                            frame({ width: COVER_WIDTH, height: COVER_HEIGHT }),
                            background(
                              placeholderFill,
                              shapes.roundedRectangle({ cornerRadius: COVER_RADIUS })
                            ),
                          ]}
                        />
                      )}
                      <VStack alignment="leading" spacing={4}>
                        <Text
                          modifiers={[
                            font({ textStyle: 'title3', weight: 'semibold' }),
                            lineLimit(2),
                          ]}>
                          {car.name}
                        </Text>
                        {openTodos === 0 ? null : (
                          <HStack spacing={4} alignment="firstTextBaseline">
                            <Text
                              modifiers={[
                                font({ textStyle: 'title3', weight: 'semibold' }),
                                monospacedDigit(),
                              ]}>
                              {String(openTodos)}
                            </Text>
                            <Text
                              modifiers={[
                                font({ textStyle: 'subheadline' }),
                                foregroundStyle(secondary),
                              ]}>
                              pending maintenance
                            </Text>
                          </HStack>
                        )}
                      </VStack>
                    </HStack>
                    {stats.length === 0 ? null : (
                      <HStack spacing={8} alignment="top">
                        {stats.map((stat) => (
                          <VStack
                            key={stat.key}
                            alignment="leading"
                            spacing={0}
                            modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                            <HStack spacing={2} alignment="firstTextBaseline">
                              <Text
                                modifiers={[
                                  font({ textStyle: 'headline' }),
                                  monospacedDigit(),
                                  lineLimit(1),
                                  minimumScaleFactor(0.7),
                                ]}>
                                {stat.value}
                              </Text>
                              {stat.unit ? (
                                <Text
                                  modifiers={[
                                    font({ textStyle: 'caption' }),
                                    foregroundStyle(secondary),
                                    lineLimit(1),
                                    minimumScaleFactor(0.7),
                                  ]}>
                                  {stat.unit}
                                </Text>
                              ) : null}
                            </HStack>
                            <Text
                              modifiers={[
                                font({ textStyle: 'caption' }),
                                foregroundStyle(secondary),
                                lineLimit(1),
                                minimumScaleFactor(0.7),
                              ]}>
                              {stat.label}
                            </Text>
                          </VStack>
                        ))}
                      </HStack>
                    )}
                  </VStack>
                </Button>
                <SwipeActions.Actions edge="trailing">
                  <Button
                    label="Delete"
                    modifiers={[tint('red')]}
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
  cover: {
    width: COVER_WIDTH,
    height: COVER_HEIGHT,
    borderRadius: COVER_RADIUS,
    backgroundColor: 'rgba(118, 118, 128, 0.36)',
  },
});

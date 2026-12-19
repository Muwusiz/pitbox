import {
  Button,
  HStack,
  Host,
  Image as SwiftUIImage,
  List,
  Menu,
  RNHostView,
  Section,
  Spacer,
  SwipeActions,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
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
  padding,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { carStats, type CarStat } from '@/data/display';
import { moveTarget } from '@/data/move-target';
import type { PartMatch, SearchResults } from '@/data/search';
import { deleteCar, listTodos, moveCar, type CarWithValues } from '@/data/repo';
import { useCoverPhotos, useDb, useMutate } from '@/data/store';
import { todoCount } from '@/data/todos';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { hasPhotoFile, photoUri } from '@/lib/photo-files';
import { addPhotoFromCamera, addPhotosFromLibrary } from '@/lib/photo-picker';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const tertiary = { type: 'hierarchical', style: 'tertiary' } as const;
const placeholderFill = { type: 'hierarchical', style: 'quaternary' } as const;

const COVER_WIDTH = 144;
const COVER_HEIGHT = 128;
const COVER_RADIUS = 16;
const COVER_GAP = 14;

interface GarageListProps {
  /** The cars to show, and the library parts a search found. */
  found: SearchResults;
  canReorder: boolean;
  /** Shows the drag handles. */
  editing: boolean;
}

/**
 * The garage on the phone: a native SwiftUI list, so rows swipe and the screen
 * looks like the rest of iOS. Each car is a card: the photo, then the name, the
 * stats chosen in Settings and the open to-dos beside it.
 */
export function GarageList({ found, canReorder, editing }: GarageListProps) {
  const db = useDb();
  const covers = useCoverPhotos();
  const mutate = useMutate();
  const router = useRouter();
  // Rows are buttons, which take the long press, so reordering uses edit mode.
  const reordering = editing && canReorder;

  const openCar = (car: CarWithValues) => {
    router.push(`/car/${car.id}`);
  };

  const openPart = ({ kind, id }: PartMatch) => {
    router.push(`/part/${kind}/${id}`, { withAnchor: true });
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

    const ids = found.cars.map(({ car }) => car.id);
    const moved = found.cars[sourceIndex]?.car;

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
          data={found.cars}
          keyExtractor={({ car }) => car.id}
          recycling={false}
          {...(canReorder ? { onMove: handleMove } : {})}>
          {({ item: { car, reasons } }) => {
            const openTodos = listTodos(db, car.id).filter((todo) => !todo.done).length;
            const stats = carStats(car.values);
            const cover = covers.get(car.id);
            const hasCover = cover !== undefined && hasPhotoFile(cover);

            return (
              <SwipeActions
                modifiers={[listRowInsets({ top: 12, leading: 12, bottom: 12, trailing: 12 })]}>
                <HStack spacing={0} alignment="center">
                  {hasCover ? null : <AddPhoto car={car} />}
                  <Button onPress={() => openCar(car)} modifiers={[buttonStyle('plain')]}>
                    {/* Fill the card and make all of it hit-testable, so a tap
                        anywhere on it opens the car, not only on the name. */}
                    <HStack
                      spacing={COVER_GAP}
                      alignment="center"
                      modifiers={[
                        ...(hasCover ? [] : [padding({ leading: COVER_GAP })]),
                        frame({ maxWidth: Infinity, minHeight: COVER_HEIGHT, alignment: 'leading' }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      {hasCover ? (
                        <RNHostView matchContents>
                          <Image
                            source={photoUri(cover)}
                            style={styles.cover}
                            contentFit="cover"
                            transition={150}
                          />
                        </RNHostView>
                      ) : null}
                      <VStack
                        alignment="leading"
                        spacing={8}
                        modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                        <Text
                          modifiers={[
                            font({ textStyle: 'title3', weight: 'semibold' }),
                            lineLimit(2),
                          ]}>
                          {car.name}
                        </Text>
                        {/* What a search found, in place of the usual figures. */}
                        {reasons.length > 0 ? (
                          <VStack alignment="leading" spacing={4}>
                            {reasons.slice(0, 3).map((reason) => (
                              <Text
                                key={reason}
                                modifiers={[
                                  font({ textStyle: 'subheadline' }),
                                  foregroundStyle(secondary),
                                  lineLimit(reasons.length > 1 ? 2 : 3),
                                ]}>
                                {reason}
                              </Text>
                            ))}
                          </VStack>
                        ) : (
                          // Two to a row, so the card is filled next to the photo.
                          [stats.slice(0, 2), stats.slice(2, 4)].map((pair) =>
                            pair.length === 0 ? null : (
                              <HStack key={pair[0].key} spacing={8} alignment="top">
                                {pair.map((stat) => (
                                  <Stat key={stat.key} stat={stat} />
                                ))}
                              </HStack>
                            )
                          )
                        )}
                        {openTodos === 0 || reasons.length > 0 ? null : (
                          <HStack spacing={4} alignment="firstTextBaseline">
                            <SwiftUIImage
                              systemName="checklist"
                              size={12}
                              modifiers={[foregroundStyle(secondary)]}
                            />
                            <Text
                              modifiers={[
                                font({ textStyle: 'subheadline' }),
                                foregroundStyle(secondary),
                                monospacedDigit(),
                                lineLimit(1),
                                minimumScaleFactor(0.8),
                              ]}>
                              {todoCount(openTodos)}
                            </Text>
                          </HStack>
                        )}
                      </VStack>
                    </HStack>
                  </Button>
                </HStack>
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
        {found.parts.length > 0 ? (
          <Section title="Library">
            {found.parts.map((part) => (
              <Button
                key={part.id}
                onPress={() => openPart(part)}
                modifiers={[buttonStyle('plain')]}>
                <HStack
                  spacing={8}
                  alignment="center"
                  modifiers={[
                    frame({ maxWidth: Infinity, alignment: 'leading' }),
                    contentShape(shapes.rectangle()),
                  ]}>
                  <Text>{part.label}</Text>
                  <Spacer />
                  <Text modifiers={[foregroundStyle(secondary)]}>
                    {part.kind === 'esc' ? 'ESC' : 'Servo'}
                  </Text>
                  <SwiftUIImage
                    systemName="chevron.right"
                    size={13}
                    modifiers={[foregroundStyle(tertiary)]}
                  />
                </HStack>
              </Button>
            ))}
          </Section>
        ) : null}
      </List>
    </Host>
  );
}

/** In place of a car's photo until it has one. Tapping it adds one. */
function AddPhoto({ car }: { car: CarWithValues }) {
  const mutate = useMutate();

  return (
    <Menu
      label={
        <VStack
          spacing={8}
          modifiers={[
            foregroundStyle(secondary),
            frame({ width: COVER_WIDTH, height: COVER_HEIGHT }),
            background(placeholderFill, shapes.roundedRectangle({ cornerRadius: COVER_RADIUS })),
            contentShape(shapes.rectangle()),
          ]}>
          <SwiftUIImage systemName="photo.badge.plus" size={30} />
          <Text modifiers={[font({ textStyle: 'footnote' })]}>Add photo</Text>
        </VStack>
      }
      modifiers={[accessibilityLabel(`Add a photo of ${car.name}`)]}>
      <Button
        label="Choose photo"
        systemImage="photo"
        onPress={() => void addPhotosFromLibrary(mutate, car.id)}
      />
      <Button
        label="Take photo"
        systemImage="camera"
        onPress={() => void addPhotoFromCamera(mutate, car.id)}
      />
    </Menu>
  );
}

/** One figure with its label under it. */
function Stat({ stat }: { stat: CarStat }) {
  return (
    <VStack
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

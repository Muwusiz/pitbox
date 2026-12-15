import {
  Button,
  Form,
  HStack,
  Host,
  LabeledContent,
  RNHostView,
  Section,
  Spacer,
  Stepper,
  TabView,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  clipShape,
  contentShape,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  listRowInsets,
  monospacedDigit,
  shapes,
  tabViewStyle,
} from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';

import { TodoSection } from '@/components/todo-section';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import {
  orderedSections,
  calculatedRows,
  fieldRows,
  sectionHasValues,
  servoRatingRows,
} from '@/data/display';
import {
  editableFieldsInSection,
  editorFieldKey,
  emptyEditableFields,
  stepFieldInfo,
  stepFieldValue,
} from '@/data/edit';
import { escLabel } from '@/data/escs';
import { deleteCar, getCar, setValue, type CarWithValues } from '@/data/repo';
import { servoLabel } from '@/data/servos';
import { useEsc, useMutate, usePhotos, useServo } from '@/data/store';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { addPhotoFromCamera, addPhotosFromLibrary } from '@/lib/photo-picker';
import { photoSource } from '@/lib/photo-files';
import { systemColors } from '@/lib/system-colors';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const smallSecondary = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];

/**
 * One car on the phone: a native form of the values that are filled in,
 * grouped the way PLAN §2 groups the fields.
 */
export function CarDetails({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const photos = usePhotos(car.id);
  const esc = useEsc(car.values.esc_id);
  const servo = useServo(car.values.servo_id);
  const escName = esc ? escLabel(esc) : (car.values.esc_id ?? '').trim() || undefined;
  const servoName = servo ? servoLabel(servo) : (car.values.servo_id ?? '').trim() || undefined;
  const { width: windowWidth } = useWindowDimensions();
  const galleryWidth = Math.max(1, windowWidth - 32);
  const galleryHeight = Math.round((galleryWidth * 3) / 4);

  const requestDelete = () => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
      router.back();
    });
  };

  const requestRename = () => {
    router.push(`/car/${car.id}/rename`);
  };

  const openHistory = () => {
    router.push(`/car/${car.id}/history`);
  };

  const openField = (fieldKey: string) => {
    if (fieldKey === 'esc_id') {
      router.push(`/car/${car.id}/pick/esc`);
      return;
    }

    if (fieldKey === 'servo_id') {
      router.push(`/car/${car.id}/pick/servo`);
      return;
    }

    router.push(`/car/${car.id}/edit/${editorFieldKey(fieldKey)}`);
  };

  // Read the stored value inside the mutation, not from this render: quick taps
  // can arrive before the screen re-renders, and each one must count.
  const stepField = (fieldKey: string, delta: number) => {
    if (delta === 0) {
      return;
    }

    mutate((db) => {
      const stored = getCar(db, car.id)?.values[fieldKey];
      const next = stepFieldValue(fieldKey, stored, Math.sign(delta));

      if (next !== null) {
        setValue(db, car.id, fieldKey, next);
      }
    });
  };

  const openPhoto = (photoId: string) => {
    router.push(`/car/${car.id}/photo/${photoId}`);
  };

  const requestAddPhoto = () => {
    void addPhotosFromLibrary(mutate, car.id);
  };

  const requestTakePhoto = () => {
    void addPhotoFromCamera(mutate, car.id);
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Car options">
          <Stack.Toolbar.MenuAction icon="photo.badge.plus" onPress={requestAddPhoto}>
            Add photo
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="camera" onPress={requestTakePhoto}>
            Take photo
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction onPress={requestRename}>Rename</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="clock.arrow.circlepath" onPress={openHistory}>
            History
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction destructive onPress={requestDelete}>
            Delete car
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          {photos.length > 0 ? (
            <Section
              modifiers={[
                listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
              ]}>
              <TabView
                modifiers={[
                  tabViewStyle({
                    type: 'page',
                    indexDisplayMode: photos.length > 1 ? 'always' : 'never',
                  }),
                  frame({ maxWidth: Infinity }),
                  frame({ height: galleryHeight }),
                  clipShape('roundedRectangle', 10),
                ]}>
                {photos.map((photo) => (
                  <TabView.Tab key={photo.id} value={photo.id}>
                    <RNHostView matchContents>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Open photo"
                        onPress={() => openPhoto(photo.id)}
                        style={{
                          width: galleryWidth,
                          height: galleryHeight,
                        }}>
                        <Image
                          source={photoSource(photo.file_path)}
                          style={{
                            width: galleryWidth,
                            height: galleryHeight,
                            borderRadius: 10,
                            backgroundColor: systemColors.photoPlaceholder,
                          }}
                          contentFit="cover"
                          transition={150}
                        />
                      </Pressable>
                    </RNHostView>
                  </TabView.Tab>
                ))}
              </TabView>
            </Section>
          ) : null}
          {orderedSections().map((section) => {
            if (section.key === 'servo' && !sectionHasValues(car.values, section.key)) {
              return null;
            }

            const rows = fieldRows(car.values, section.key, {
              esc_id: escName,
              servo_id: servoName,
            });
            const ratingRows =
              section.key === 'servo' ? servoRatingRows(servo?.ratings ?? []) : [];
            const calculated = section.key === 'performance' ? calculatedRows(car.values) : [];
            const emptyFields = emptyEditableFields(car.values, section.key);
            const canAddDetails =
              editableFieldsInSection(section.key).length > 0 && emptyFields.length > 0;

            return (
              <Section key={section.key} title={section.title}>
                {rows.map((row) => {
                  const stepInfo = stepFieldInfo(row.key, car.values[row.key]);

                  if (stepInfo !== null) {
                    return (
                      <HStack key={row.key} spacing={8} alignment="center">
                        <Button
                          onPress={() => openField(row.key)}
                          modifiers={[buttonStyle('plain')]}>
                          <Text>{row.label}</Text>
                        </Button>
                        <Spacer />
                        <VStack alignment="trailing" spacing={2}>
                          <HStack spacing={6} alignment="firstTextBaseline">
                            <Text modifiers={[monospacedDigit()]}>{row.value}</Text>
                            {row.unit ? (
                              <Text modifiers={smallSecondary}>{row.unit}</Text>
                            ) : null}
                          </HStack>
                          {row.detail ? (
                            <Text modifiers={smallSecondary}>{row.detail}</Text>
                          ) : null}
                        </VStack>
                        <Stepper
                          label={row.label}
                          value={stepInfo.value}
                          min={stepInfo.min}
                          max={stepInfo.max}
                          step={1}
                          onValueChange={(value) =>
                            stepField(row.key, Math.round(value) - stepInfo.value)
                          }
                          modifiers={[labelsHidden()]}
                        />
                      </HStack>
                    );
                  }

                  return (
                    <Button
                      key={row.key}
                      onPress={() => openField(row.key)}
                      modifiers={[buttonStyle('plain')]}>
                      <LabeledContent
                        label={row.label}
                        modifiers={[
                          frame({ maxWidth: Infinity }),
                          contentShape(shapes.rectangle()),
                        ]}>
                        <VStack alignment="trailing" spacing={2}>
                          <HStack spacing={6} alignment="firstTextBaseline">
                            <Text modifiers={[monospacedDigit()]}>{row.value}</Text>
                            {row.unit ? <Text modifiers={smallSecondary}>{row.unit}</Text> : null}
                          </HStack>
                          {row.detail ? <Text modifiers={smallSecondary}>{row.detail}</Text> : null}
                        </VStack>
                      </LabeledContent>
                    </Button>
                  );
                })}
                {ratingRows.map((row) => (
                  <LabeledContent key={row.key} label={row.label}>
                    <Text modifiers={[monospacedDigit()]}>{row.value}</Text>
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
                {canAddDetails ? (
                  // A sheet listing the empty fields. A SwiftUI Menu here did
                  // not open on the phone.
                  <Button
                    onPress={() => router.push(`/car/${car.id}/add/${section.key}`)}
                    modifiers={[buttonStyle('plain')]}>
                    <Text
                      modifiers={[
                        foregroundStyle(secondary),
                        frame({ maxWidth: Infinity, alignment: 'leading' }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      Add details
                    </Text>
                  </Button>
                ) : null}
              </Section>
            );
          })}
          <TodoSection car={car} />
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

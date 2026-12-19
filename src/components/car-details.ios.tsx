import {
  Button,
  Form,
  Host,
  LabeledContent,
  RNHostView,
  Section,
  Spacer,
  TabView,
  Text,
  type TextFieldRef,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  clipShape,
  contentShape,
  controlSize,
  font,
  foregroundStyle,
  frame,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  monospacedDigit,
  padding,
  scrollDismissesKeyboard,
  shapes,
  tabViewStyle,
} from '@expo/ui/swift-ui/modifiers';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

import { CarTitle } from '@/components/car-title';
import { CalculatedFieldRow, FieldRow } from '@/components/field-row';
import { TodoSection } from '@/components/todo-section';
import { carSections, hasDetails } from '@/data/car-sections';
import { servoSpecs } from '@/data/display';
import { escLabel } from '@/data/escs';
import { deleteCar, duplicateCar, type CarWithValues } from '@/data/repo';
import { servoLabel } from '@/data/servos';
import { accentHex } from '@/data/settings';
import { useEsc, useMutate, usePhotos, useServo } from '@/data/store';
import { askDuplicateName } from '@/lib/ask-duplicate-name';
import { confirmDeleteCar } from '@/lib/confirm-delete';
import { addPhotoFromCamera, addPhotosFromLibrary } from '@/lib/photo-picker';
import { photoSource } from '@/lib/photo-files';
import { systemColors } from '@/lib/system-colors';


// The name is drawn above the form, so the speed can sit next to it and both stay
// in view while scrolling. The bar keeps the title, hidden: the screens above this
// one use it for their back button.
const noBarTitle = { headerLargeTitle: false, headerTitleStyle: { color: 'transparent' } };

/**
 * One car on the phone: a native form of the values that are filled in,
 * arranged by the layout in Settings. Values are edited right in their rows.
 */
export function CarDetails({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const photos = usePhotos(car.id);
  const esc = useEsc(car.values.esc_id);
  const servo = useServo(car.values.servo_id);
  const specs = servoSpecs(servo?.ratings ?? []);
  const escName = esc ? escLabel(esc) : (car.values.esc_id ?? '').trim() || undefined;
  const servoName = servo ? servoLabel(servo) : (car.values.servo_id ?? '').trim() || undefined;
  const partNames: Partial<Record<string, string>> = { esc_id: escName, servo_id: servoName };
  /** Whether the empty rows show too, so they can be filled in. */
  // Kept with the screen, so it's still being edited when Pitbox opens where it was.
  const params = useLocalSearchParams<{ editing?: string }>();
  const [startEditing] = useState(() => !hasDetails(car));
  const editing = params.editing === undefined ? startEditing : params.editing === '1';
  const setEditing = (next: boolean) => router.setParams({ editing: next ? '1' : '0' });
  /** The value being typed, if any. The number pad has no key to finish with. */
  const [typing, setTyping] = useState<TextFieldRef | null>(null);
  const { width: windowWidth } = useWindowDimensions();
  const galleryWidth = Math.max(1, windowWidth - 32);
  const galleryHeight = Math.round(galleryWidth / 2);

  const requestDelete = () => {
    confirmDeleteCar(car.name, () => {
      mutate((db) => deleteCar(db, car.id));
      router.back();
    });
  };

  const requestRename = () => {
    router.push(`/car/${car.id}/rename`);
  };

  const requestDuplicate = () => {
    askDuplicateName(car.name, (name) => {
      const copy = mutate((db) => duplicateCar(db, car.id, name));

      router.push(`/car/${copy.id}`);
    });
  };

  const openHistory = () => {
    router.push(`/car/${car.id}/history`);
  };

  const changeTyping = (field: TextFieldRef | null, focused: boolean) => {
    // Moving to another row can focus it before the first one reports leaving.
    setTyping((current) => (focused ? field : current === field ? null : current));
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
      <Stack.Screen options={noBarTitle} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button hidden={!typing} onPress={() => void typing?.blur()}>
          Done
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button
          icon={car.values.notes ? 'note.text' : 'note.text.badge.plus'}
          // White when the car has notes, gray when it has none.
          tintColor={car.values.notes ? systemColors.label : systemColors.secondaryLabel}
          accessibilityLabel={car.values.notes ? 'Notes' : 'Add notes'}
          hidden={typing !== null}
          onPress={() => router.push(`/car/${car.id}/notes`)}
        />
        <Stack.Toolbar.Menu
          icon="ellipsis.circle"
          accessibilityLabel="Car options"
          hidden={typing !== null}>
          <Stack.Toolbar.MenuAction icon="photo.badge.plus" onPress={requestAddPhoto}>
            Add photo
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="camera" onPress={requestTakePhoto}>
            Take photo
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="pencil" onPress={requestRename}>
            Rename
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="plus.square.on.square" onPress={requestDuplicate}>
            Duplicate
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="gauge.with.dots.needle.67percent"
            onPress={() => router.push(`/car/${car.id}/gearing`)}>
            Gearing calculator
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="clock.arrow.circlepath" onPress={openHistory}>
            History
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="trash" destructive onPress={requestDelete}>
            Delete car
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <ZStack alignment="bottomTrailing">
          <VStack spacing={0}>
            <CarTitle name={car.name} values={car.values} />
            <Form modifiers={[scrollDismissesKeyboard('interactively')]}>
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
                        {/* A native button, so a swipe to the next photo isn't also a tap. */}
                        <Button
                          onPress={() => openPhoto(photo.id)}
                          modifiers={[buttonStyle('plain'), accessibilityLabel('Open photo')]}>
                          <RNHostView matchContents>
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
                          </RNHostView>
                        </Button>
                      </TabView.Tab>
                    ))}
                  </TabView>
                </Section>
              ) : null}
              {carSections(car, editing).map((section) => {
                if (section.key === 'maintenance') {
                  return <TodoSection key={section.key} car={car} title={section.title} />;
                }

                return (
                  <Section key={section.key} title={section.title}>
                    {section.rows.map((row) => {
                      if ('calculated' in row) {
                        return <CalculatedFieldRow key={row.key} row={row.calculated} />;
                      }

                      return (
                        <Fragment key={row.key}>
                          <FieldRow
                            car={car}
                            fieldKey={row.key}
                            filled={row.filled}
                            partName={partNames[row.key]}
                            onTyping={changeTyping}
                          />
                          {row.key === 'servo_id' && row.filled && specs ? (
                            <LabeledContent label={specs.label}>
                              <Text modifiers={[monospacedDigit()]}>{specs.value}</Text>
                            </LabeledContent>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </Section>
                );
              })}
              {editing ? (
                <Section>
                  <Button
                    onPress={() => router.push(`/car/${car.id}/value/new`)}
                    modifiers={[buttonStyle('plain')]}>
                    <Text
                      modifiers={[
                        foregroundStyle(accentHex()),
                        frame({ maxWidth: Infinity, alignment: 'leading' }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      New value
                    </Text>
                  </Button>
                </Section>
              ) : null}
              {/* Room to scroll the last row clear of the button. */}
              <Section modifiers={[listRowBackground('clear'), listRowSeparator('hidden')]}>
                <Spacer modifiers={[frame({ height: 44 })]} />
              </Section>
            </Form>
          </VStack>
          {/* While typing, the bar's own Done is the only one. */}
          {typing ? null : (
            <Button
              onPress={() => setEditing(!editing)}
              modifiers={[
                buttonStyle('glass'),
                controlSize('large'),
                padding({ trailing: 20, bottom: 12 }),
              ]}>
              <Text modifiers={[font({ textStyle: 'body', weight: 'medium' })]}>
                {editing ? 'Done' : 'Edit'}
              </Text>
            </Button>
          )}
        </ZStack>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

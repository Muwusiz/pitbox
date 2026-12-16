import {
  Background,
  Button,
  Divider,
  HStack,
  Host,
  Image,
  List,
  Menu,
  Spacer,
  Text,
  UnevenRoundedRectangle,
  VStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listStyle,
  monospacedDigit,
  moveDisabled,
  onLongPressGesture,
  padding,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { customId, isCustomKey, type CustomKey } from '@/data/fields';
import {
  addSection,
  cleanTitle,
  dropSnapped,
  holdsValues,
  layoutRows,
  moveLayoutRow,
  moveSection,
  removeSection,
  renameSection,
  sectionTakingOver,
  sectionTitle,
  type LayoutRow,
  type LayoutSection,
} from '@/data/layout';
import { sampleRow } from '@/data/layout-sample';
import { setPref } from '@/data/prefs';
import { getRepoDeps } from '@/data/repo';
import { accentHex, activeSettings } from '@/data/settings';
import { useDataVersion, useMutate } from '@/data/store';
import { confirmDeleteValue } from '@/lib/confirm-delete-value';
import { removeSectionMessage } from '@/lib/layout-sections';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const tertiary = { type: 'hierarchical', style: 'tertiary' } as const;
const smallSecondary = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];
/** The group color and corner of a form on the car screen. */
const GROUP = '#1C1C1E';
const CORNER = 26;
const MARGIN = 20;

/** Shorter than the hold that lifts a row, so the rows have changed by then. */
const HOLD_SECONDS = 0.1;

const plainRow = [listRowBackground('clear'), listRowSeparator('hidden')];

/**
 * Arranging the car screen on a made-up car. Every row is one native list, so a
 * value can be dragged into another section. The list lifts one row at a time, so
 * holding a title first joins each section and its values into one row, and
 * holding a value splits them again. Both look the same.
 */
export function CarLayoutForm() {
  useDataVersion();
  const mutate = useMutate();
  const [joined, setJoined] = useState(false);
  const allRows = layoutRows(activeSettings.carLayout);
  const rows = joined ? allRows.filter((row) => row.type === 'section') : allRows;
  const [redraws, setRedraws] = useState(0);

  const save = (next: LayoutSection[]) => {
    mutate((db) => setPref(db, 'car_layout', JSON.stringify(next)));
  };

  const addNew = () => {
    askName('New section', 'Add', '', (title) =>
      save(addSection(activeSettings.carLayout, `custom-${getRepoDeps().uuid()}`, title))
    );
  };

  const rename = (section: LayoutSection) => {
    askName('Rename section', 'Rename', sectionTitle(section), (title) =>
      save(renameSection(activeSettings.carLayout, section.key, title))
    );
  };

  const remove = (section: LayoutSection) => {
    const message = removeSectionMessage(activeSettings.carLayout, section);
    const removeNow = () => save(removeSection(activeSettings.carLayout, section.key));

    if (message === null) {
      removeNow();
      return;
    }

    Alert.alert(`Remove ${sectionTitle(section)}?`, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: removeNow },
    ]);
  };

  const reset = () => {
    Alert.alert('Reset the layout?', 'The sections and values go back to how they started. Sections you added are removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: () =>
          mutate((db) => {
            setPref(db, 'car_layout', null);
            setPref(db, 'section_order', null);
          }),
      },
    ]);
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button onPress={reset}>Reset</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <List modifiers={[listStyle('plain')]}>
          <Text
            modifiers={[
              ...smallSecondary,
              ...plainRow,
              listRowInsets({ top: 8, leading: 2 * MARGIN, bottom: 0, trailing: 2 * MARGIN }),
            ]}>
            Hold a value or a section title, then drag it. This applies to every car.
          </Text>
          <List.ForEach
            key={redraws}
            data={rows}
            keyExtractor={(row) => row.id}
            recycling={false}
            onMove={([from], to) => {
              if (from !== undefined && joined) {
                save(moveSection(activeSettings.carLayout, from, to));
              } else if (from !== undefined) {
                const before = activeSettings.carLayout;
                const next = moveLayoutRow(before, from, to);

                save(next);

                // The list keeps showing a row where it was let go.
                if (dropSnapped(before, next, from, to)) {
                  setRedraws((count) => count + 1);
                }
              }
            }}>
            {({ item }) =>
              item.type === 'section' ? (
                <SectionRow
                  section={item.section}
                  joined={joined}
                  onHold={setJoined}
                  onRename={rename}
                  onRemove={remove}
                />
              ) : (
                <ValueRow row={item} />
              )
            }
          </List.ForEach>
          <HStack
            modifiers={[
              ...plainRow,
              listRowInsets({ top: 20, leading: 2 * MARGIN, bottom: 20, trailing: 2 * MARGIN }),
            ]}>
            <Button onPress={addNew} modifiers={[buttonStyle('plain')]}>
              <Text modifiers={[foregroundStyle(accentHex())]}>Add section</Text>
            </Button>
            <Spacer />
          </HStack>
        </List>
      </Host>
    </>
  );
}

/** Ask for a section's name in a native alert. */
function askName(title: string, action: string, name: string, onName: (name: string) => void) {
  Alert.prompt(
    title,
    undefined,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: action,
        onPress: (text?: string) => {
          const typed = cleanTitle(text);

          if (typed !== null) {
            onName(typed);
          }
        },
      },
    ],
    'plain-text',
    name
  );
}

type ValueLayoutRow = Exclude<LayoutRow, { type: 'section' }>;

function SectionRow({
  section,
  joined,
  onHold,
  onRename,
  onRemove,
}: {
  section: LayoutSection;
  joined: boolean;
  /** A title (true) or a value (false) is being held. */
  onHold: (title: boolean) => void;
  onRename: (section: LayoutSection) => void;
  onRemove: (section: LayoutSection) => void;
}) {
  const values = layoutRows([section]).filter((row) => row.type !== 'section');

  return (
    <VStack
      spacing={0}
      modifiers={[
        ...plainRow,
        listRowInsets({ top: 0, leading: MARGIN, bottom: 0, trailing: MARGIN }),
      ]}>
      <HStack
        spacing={8}
        alignment="center"
        modifiers={[
          padding({ top: 20, leading: MARGIN, bottom: 8, trailing: MARGIN }),
          contentShape(shapes.rectangle()),
          onLongPressGesture(() => onHold(true), HOLD_SECONDS),
        ]}>
        <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(secondary)]}>
          {sectionTitle(section)}
        </Text>
        <Spacer />
        <SectionMenu section={section} onRename={onRename} onRemove={onRemove} />
        <Handle />
      </HStack>
      {joined ? (
        <VStack
          spacing={0}
          modifiers={[
            contentShape(shapes.rectangle()),
            onLongPressGesture(() => onHold(false), HOLD_SECONDS),
          ]}>
          {values.map((row) => (
            <ValueContent key={row.id} row={row} />
          ))}
        </VStack>
      ) : null}
    </VStack>
  );
}

function ValueRow({ row }: { row: ValueLayoutRow }) {
  return (
    // A stack around the background, because `Background` as a row's own root
    // makes the list ignore the drop.
    <HStack
      spacing={0}
      modifiers={[
        listRowBackground('clear'),
        listRowInsets({ top: 0, leading: MARGIN, bottom: 0, trailing: MARGIN }),
        listRowSeparator('hidden'),
        ...(row.type === 'fixed' ? [moveDisabled()] : []),
      ]}>
      <ValueContent row={row} />
    </HStack>
  );
}

function ValueContent({ row }: { row: ValueLayoutRow }) {
  const first = row.type === 'fixed' || row.first;
  const last = row.type === 'fixed' || row.last;

  return (
    <Background>
      <VStack spacing={0} modifiers={[padding({ horizontal: MARGIN })]}>
        <HStack
          spacing={8}
          alignment="center"
          modifiers={[frame({ maxWidth: Infinity, minHeight: 52, alignment: 'leading' })]}>
          {row.type === 'item' ? (
            <ItemContent row={row} />
          ) : (
            <Text modifiers={[foregroundStyle(secondary)]}>
              {row.section === 'maintenance' ? 'Your to-dos' : 'Nothing here. Drag a value in.'}
            </Text>
          )}
        </HStack>
        {last ? null : <Divider />}
      </VStack>
      <Background.Content>
        <UnevenRoundedRectangle
          topLeadingRadius={first ? CORNER : 0}
          topTrailingRadius={first ? CORNER : 0}
          bottomLeadingRadius={last ? CORNER : 0}
          bottomTrailingRadius={last ? CORNER : 0}
          modifiers={[foregroundStyle(GROUP)]}
        />
      </Background.Content>
    </Background>
  );
}

function SectionMenu({
  section,
  onRename,
  onRemove,
}: {
  section: LayoutSection;
  onRename: (section: LayoutSection) => void;
  onRemove: (section: LayoutSection) => void;
}) {
  const router = useRouter();
  // Values need somewhere to go, so the last section for them stays.
  const canRemove = sectionTakingOver(activeSettings.carLayout, section.key) !== undefined;

  return (
    <Menu
      label={<MenuDots />}
      modifiers={[accessibilityLabel(`${sectionTitle(section)} options`)]}>
      <Button label="Rename" systemImage="pencil" onPress={() => onRename(section)} />
      {holdsValues(section) ? (
        <Button
          label="Add value"
          systemImage="plus"
          onPress={() => router.push(`/value/new?section=${encodeURIComponent(section.key)}`)}
        />
      ) : null}
      {canRemove ? (
        <Button
          label="Remove"
          systemImage="trash"
          role="destructive"
          onPress={() => onRemove(section)}
        />
      ) : null}
    </Menu>
  );
}

function ItemContent({ row }: { row: Extract<LayoutRow, { type: 'item' }> }) {
  const { label, value, unit } = sampleRow(row.item);

  return (
    <>
      <Text modifiers={[lineLimit(1)]}>{label}</Text>
      <Spacer />
      <HStack spacing={4} alignment="firstTextBaseline">
        <Text modifiers={[monospacedDigit(), foregroundStyle(secondary), lineLimit(1)]}>{value}</Text>
        {unit ? <Text modifiers={[...smallSecondary, lineLimit(1)]}>{unit}</Text> : null}
      </HStack>
      {isCustomKey(row.item) ? <ValueMenu item={row.item} name={label} /> : null}
      <Handle />
    </>
  );
}

/** For a value people added: its name and unit can change, and it can go. */
function ValueMenu({ item, name }: { item: CustomKey; name: string }) {
  const router = useRouter();
  const mutate = useMutate();
  const id = customId(item);

  return (
    <Menu label={<MenuDots />} modifiers={[accessibilityLabel(`${name} options`)]}>
      <Button label="Edit" systemImage="pencil" onPress={() => router.push(`/value/${id}`)} />
      <Button
        label="Delete"
        systemImage="trash"
        role="destructive"
        onPress={() => confirmDeleteValue(mutate, id, name)}
      />
    </Menu>
  );
}

function MenuDots() {
  return (
    <Image
      systemName="ellipsis"
      size={17}
      modifiers={[
        foregroundStyle(accentHex()),
        frame({ width: 44, height: 32 }),
        contentShape(shapes.rectangle()),
      ]}
    />
  );
}

function Handle() {
  return (
    <Image systemName="line.3.horizontal" size={15} modifiers={[foregroundStyle(tertiary)]} />
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

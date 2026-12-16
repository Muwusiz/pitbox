import {
  Background,
  Button,
  Divider,
  HStack,
  Host,
  Image,
  List,
  Menu,
  Section,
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
  padding,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { SECTION_TITLES, sectionTitle } from '@/data/display';
import {
  addSection,
  cleanTitle,
  dropSnapped,
  layoutRows,
  moveLayoutRow,
  removedSections,
  removeSection,
  renameSection,
  sectionTakingOver,
  type LayoutRow,
  type LayoutSection,
} from '@/data/layout';
import { sampleRow } from '@/data/layout-sample';
import { setPref } from '@/data/prefs';
import { getRepoDeps } from '@/data/repo';
import { accentHex, activeSettings } from '@/data/settings';
import { useDataVersion, useMutate } from '@/data/store';
import { removeSectionMessage } from '@/lib/layout-sections';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const tertiary = { type: 'hierarchical', style: 'tertiary' } as const;
const smallSecondary = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];
/** The group color and corner of a form on the car screen. */
const GROUP = '#1C1C1E';
const CORNER = 26;
const MARGIN = 20;

const plainRow = [listRowBackground('clear'), listRowSeparator('hidden')];

/**
 * Arranging the car screen on a made-up car. Every row is one native list, so a
 * value can be dragged into another section, and a title takes its section along.
 */
export function CarLayoutForm() {
  useDataVersion();
  const mutate = useMutate();
  const rows = layoutRows(activeSettings.carLayout);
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
    Alert.alert('Reset the layout?', 'Every section and value goes back to its usual place. Sections you added are removed.', [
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
              if (from !== undefined) {
                const before = activeSettings.carLayout;
                const next = moveLayoutRow(before, from, to);

                save(next);

                // The list keeps showing a row where it was let go.
                if (dropSnapped(before, next, from, to)) {
                  setRedraws((count) => count + 1);
                }
              }
            }}>
            {({ item }) => <Row row={item} onRename={rename} onRemove={remove} />}
          </List.ForEach>
          <HStack
            modifiers={[
              ...plainRow,
              listRowInsets({ top: 20, leading: 2 * MARGIN, bottom: 20, trailing: 2 * MARGIN }),
            ]}>
            <AddSection
              onNew={addNew}
              onPutBack={(key) => save(addSection(activeSettings.carLayout, key))}
            />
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

/** Adds a section. Built-in ones that were removed can be put back. */
function AddSection({
  onNew,
  onPutBack,
}: {
  onNew: () => void;
  onPutBack: (key: LayoutSection['key']) => void;
}) {
  const removed = removedSections(activeSettings.carLayout);
  const label = <Text modifiers={[foregroundStyle(accentHex())]}>Add section</Text>;

  if (removed.length === 0) {
    return (
      <Button onPress={onNew} modifiers={[buttonStyle('plain')]}>
        {label}
      </Button>
    );
  }

  return (
    <Menu label={label}>
      <Button label="New section" systemImage="plus" onPress={onNew} />
      <Section title="Put back">
        {removed.map((key) => (
          <Button key={key} label={SECTION_TITLES[key]} onPress={() => onPutBack(key)} />
        ))}
      </Section>
    </Menu>
  );
}

function Row({
  row,
  onRename,
  onRemove,
}: {
  row: LayoutRow;
  onRename: (section: LayoutSection) => void;
  onRemove: (section: LayoutSection) => void;
}) {
  if (row.type === 'section') {
    return (
      <HStack
        spacing={8}
        alignment="center"
        modifiers={[
          ...plainRow,
          listRowInsets({ top: 20, leading: 2 * MARGIN, bottom: 8, trailing: 2 * MARGIN }),
        ]}>
        <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle(secondary)]}>
          {sectionTitle(row.section)}
        </Text>
        <Spacer />
        <SectionMenu section={row.section} onRename={onRename} onRemove={onRemove} />
        <Handle />
      </HStack>
    );
  }

  const first = row.type === 'fixed' || row.first;
  const last = row.type === 'fixed' || row.last;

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
    </HStack>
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
  const canRename = section.key !== 'maintenance';
  // Values need somewhere to go, so the last section for them stays.
  const canRemove = sectionTakingOver(activeSettings.carLayout, section.key) !== undefined;

  return (
    <Menu
      label={
        <Image
          systemName="ellipsis"
          size={17}
          modifiers={[
            foregroundStyle(accentHex()),
            frame({ width: 44, height: 32 }),
            contentShape(shapes.rectangle()),
          ]}
        />
      }
      modifiers={[accessibilityLabel(`${sectionTitle(section)} options`)]}>
      {canRename ? (
        <Button label="Rename" systemImage="pencil" onPress={() => onRename(section)} />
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
      <Handle />
    </>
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

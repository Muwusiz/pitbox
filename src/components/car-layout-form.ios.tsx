import {
  Background,
  Divider,
  HStack,
  Host,
  Image,
  List,
  Spacer,
  Text,
  UnevenRoundedRectangle,
  VStack,
} from '@expo/ui/swift-ui';
import {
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
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { SECTION_TITLES } from '@/data/display';
import { dropSnapped, layoutRows, moveLayoutRow, type LayoutRow } from '@/data/layout';
import { sampleRow } from '@/data/layout-sample';
import { setPref } from '@/data/prefs';
import { activeSettings } from '@/data/settings';
import { useDataVersion, useMutate } from '@/data/store';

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

  const reset = () => {
    Alert.alert('Reset the layout?', 'Every section and value goes back to its usual place.', [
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

                mutate((db) => setPref(db, 'car_layout', JSON.stringify(next)));

                // The list keeps showing a row where it was let go.
                if (dropSnapped(before, next, from, to)) {
                  setRedraws((count) => count + 1);
                }
              }
            }}>
            {({ item }) => <Row row={item} />}
          </List.ForEach>
        </List>
      </Host>
    </>
  );
}

function Row({ row }: { row: LayoutRow }) {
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
          {SECTION_TITLES[row.section]}
        </Text>
        <Spacer />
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

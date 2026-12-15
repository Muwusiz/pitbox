import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SECTION_TITLES } from '@/data/display';
import { layoutRows, moveLayoutRow } from '@/data/layout';
import { sampleRow } from '@/data/layout-sample';
import { setPref } from '@/data/prefs';
import { activeSettings } from '@/data/settings';
import { useDataVersion, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Arranging the car screen in the web preview, with up and down buttons. */
export function CarLayoutForm() {
  useDataVersion();
  const mutate = useMutate();
  const rows = layoutRows(activeSettings.carLayout);

  const move = (from: number, to: number) =>
    mutate((db) =>
      setPref(
        db,
        'car_layout',
        JSON.stringify(moveLayoutRow(activeSettings.carLayout, from, to))
      )
    );

  const moveUp = (index: number) => {
    const row = rows[index];
    // A section has to pass the whole section above it.
    const target =
      row.type === 'section'
        ? rows.findLastIndex((other, at) => at < index && other.type === 'section')
        : index - 1;

    move(index, Math.max(0, target));
  };

  const moveDown = (index: number) => {
    if (rows[index].type !== 'section') {
      move(index, index + 2);
      return;
    }

    const next = rows.findIndex((other, at) => at > index && other.type === 'section');
    const after = rows.findIndex((other, at) => at > next && other.type === 'section');

    if (next !== -1) {
      move(index, after === -1 ? rows.length : after);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {rows.map((row, index) => {
        const isSection = row.type === 'section';
        const sample = row.type === 'item' ? sampleRow(row.item) : undefined;
        const name =
          row.type === 'section'
            ? SECTION_TITLES[row.section]
            : (sample?.label ?? (row.id === 'fixed-maintenance' ? 'Your to-dos' : 'Nothing here'));

        return (
          <View key={row.id} style={[styles.row, isSection ? styles.section : styles.item]}>
            <Text style={isSection ? styles.title : styles.label}>{name}</Text>
            <Text style={styles.value}>
              {[sample?.value, sample?.unit].filter(Boolean).join(' ')}
            </Text>
            {row.type === 'fixed' ? null : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${name} up`}
                  onPress={() => moveUp(index)}
                  style={styles.button}>
                  <Text style={styles.label}>↑</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${name} down`}
                  onPress={() => moveDown(index)}
                  style={styles.button}>
                  <Text style={styles.label}>↓</Text>
                </Pressable>
              </>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  content: {
    padding: 16,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  section: {
    marginTop: 16,
  },
  item: {
    backgroundColor: systemColors.systemBackground,
  },
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: systemColors.secondaryLabel,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  value: {
    flex: 1,
    fontSize: 17,
    textAlign: 'right',
    color: systemColors.secondaryLabel,
  },
  button: {
    minWidth: 32,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

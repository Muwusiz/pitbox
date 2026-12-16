import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { customId, isCustomKey } from '@/data/fields';
import {
  addSection,
  cleanTitle,
  holdsValues,
  layoutRows,
  moveLayoutRow,
  removeSection,
  renameSection,
  sectionTakingOver,
  sectionTitle,
  type LayoutSection,
} from '@/data/layout';
import { sampleRow } from '@/data/layout-sample';
import { setPref } from '@/data/prefs';
import { getRepoDeps } from '@/data/repo';
import { activeSettings } from '@/data/settings';
import { useDataVersion, useMutate } from '@/data/store';
import { confirmDeleteValue } from '@/lib/confirm-delete-value';
import { removeSectionMessage } from '@/lib/layout-sections';
import { systemColors } from '@/lib/system-colors';

/** Arranging the car screen in the web preview, with up and down buttons. */
export function CarLayoutForm() {
  useDataVersion();
  const mutate = useMutate();
  const rows = layoutRows(activeSettings.carLayout);

  const router = useRouter();
  const layout = activeSettings.carLayout;

  const save = (next: LayoutSection[]) =>
    mutate((db) => setPref(db, 'car_layout', JSON.stringify(next)));

  const move = (from: number, to: number) => save(moveLayoutRow(layout, from, to));

  const addNew = () => {
    const title = cleanTitle(window.prompt('New section'));

    if (title !== null) {
      save(addSection(layout, `custom-${getRepoDeps().uuid()}`, title));
    }
  };

  const rename = (section: LayoutSection) => {
    const title = cleanTitle(window.prompt('Rename section', sectionTitle(section)));

    if (title !== null) {
      save(renameSection(layout, section.key, title));
    }
  };

  const remove = (section: LayoutSection) => {
    const message = removeSectionMessage(layout, section);

    if (message === null || window.confirm(`Remove ${sectionTitle(section)}?\n\n${message}`)) {
      save(removeSection(layout, section.key));
    }
  };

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
        const custom =
          row.type === 'item' && isCustomKey(row.item) ? customId(row.item) : undefined;
        const isSection = row.type === 'section';
        const sample = row.type === 'item' ? sampleRow(row.item) : undefined;
        const name =
          row.type === 'section'
            ? sectionTitle(row.section)
            : (sample?.label ?? (row.id === 'fixed-maintenance' ? 'Your to-dos' : 'Nothing here'));

        return (
          <View key={row.id} style={[styles.row, isSection ? styles.section : styles.item]}>
            <Text style={isSection ? styles.title : styles.label}>{name}</Text>
            <Text style={styles.value}>
              {[sample?.value, sample?.unit].filter(Boolean).join(' ')}
            </Text>
            {row.type === 'section' && holdsValues(row.section)
              ? action('Add value', name, () =>
                  router.push(`/value/new?section=${encodeURIComponent(row.section.key)}`)
                )
              : null}
            {custom ? (
              <>
                {action('Edit', name, () => router.push(`/value/${custom}`))}
                {action('Delete', name, () => confirmDeleteValue(mutate, custom, name))}
              </>
            ) : null}
            {row.type === 'section' ? (
              <Pressable accessibilityRole="button" onPress={() => rename(row.section)}>
                <Text style={styles.label}>Rename</Text>
              </Pressable>
            ) : null}
            {row.type === 'section' && sectionTakingOver(layout, row.section.key) ? (
              <Pressable accessibilityRole="button" onPress={() => remove(row.section)}>
                <Text style={styles.label}>Remove</Text>
              </Pressable>
            ) : null}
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
      <Pressable accessibilityRole="button" onPress={addNew} style={[styles.row, styles.section]}>
        <Text style={styles.label}>Add section</Text>
      </Pressable>
    </ScrollView>
  );
}

function action(title: string, name: string, onPress: () => void) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title} ${name}`} onPress={onPress}>
      <Text style={styles.label}>{title}</Text>
    </Pressable>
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

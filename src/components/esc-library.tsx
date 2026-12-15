import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { carsUsingEsc, deleteEsc, escLabel, type Esc } from '@/data/escs';
import { useEscs, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

import { LibrarySwitch, type LibraryProps } from './library-switch';

const BRAND_ORDER = ['Castle Creations', 'Hobbywing'];

interface EscSection {
  title: string;
  items: Esc[];
}

function sectionTitleFor(esc: Esc): string {
  const brand = (esc.brand ?? '').trim();

  if (brand === '') {
    return 'Other';
  }

  return BRAND_ORDER.find((name) => name.toLowerCase() === brand.toLowerCase()) ?? brand;
}

function brandPriority(title: string): number {
  const index = BRAND_ORDER.findIndex((name) => name.toLowerCase() === title.toLowerCase());

  return index === -1 ? BRAND_ORDER.length : index;
}

function rowLabel(esc: Esc): string {
  const brand = (esc.brand ?? '').trim();
  const model = (esc.model ?? '').trim();

  if (model !== '') {
    return model;
  }

  return brand || escLabel(esc);
}

function groupEscs(escs: Esc[]): EscSection[] {
  const groups = new Map<string, EscSection>();

  for (const esc of escs) {
    const title = sectionTitleFor(esc);
    const key = title.toLowerCase();
    const existing = groups.get(key);

    if (existing) {
      existing.items.push(esc);
    } else {
      groups.set(key, { title, items: [esc] });
    }
  }

  const sections = Array.from(groups.values());

  // Items keep listEscs order: featured ESCs first, then alphabetical.

  sections.sort((a, b) => {
    const priority = brandPriority(a.title) - brandPriority(b.title);

    return priority !== 0
      ? priority
      : a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  });

  return sections;
}

function usedByMessage(count: number): string {
  return count === 1
    ? 'Used by 1 car. It keeps showing it.'
    : `Used by ${count} cars. They keep showing it.`;
}

/** The ESC library in the web preview. iOS gets the native SwiftUI list instead. */
export function EscLibrary({ onSwitch }: LibraryProps) {
  const escs = useEscs();
  const mutate = useMutate();
  const router = useRouter();
  const [query, setQuery] = useState('');

  const text = query.trim().toLowerCase();
  const visible =
    text === ''
      ? escs
      : escs.filter(
          (esc) =>
            (esc.brand ?? '').toLowerCase().includes(text) ||
            (esc.model ?? '').toLowerCase().includes(text)
        );
  const sections = groupEscs(visible);

  const remove = (esc: Esc) => {
    if (esc.builtin) {
      return;
    }

    const count = mutate((db) => carsUsingEsc(db, esc.id).length);

    if (count > 0) {
      const confirmed = window.confirm(
        `Delete ${escLabel(esc)}?\n\n${usedByMessage(count)}`
      );

      if (!confirmed) {
        return;
      }
    }

    mutate((db) => deleteEsc(db, esc.id));
  };

  if (escs.length === 0) {
    return (
      <View style={[styles.screen, styles.emptyScreen]}>
        <LibrarySwitch kind="escs" onSwitch={onSwitch} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/esc/new')}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
          <Text style={styles.addLabel}>Add ESC</Text>
        </Pressable>
        <View style={styles.emptyContent}>
          <Text style={styles.emptyText}>No ESCs yet. Add the ones your cars use.</Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      <LibrarySwitch kind="escs" onSwitch={onSwitch} />
      <View style={styles.headerRow}>
        <TextInput
          accessibilityLabel="Search"
          placeholder="Search"
          placeholderTextColor={systemColors.secondaryLabel}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.search}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/esc/new')}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
          <Text style={styles.addLabel}>Add ESC</Text>
        </Pressable>
      </View>
      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <View style={styles.group}>
            {section.items.map((esc) => {
              const label = rowLabel(esc);

              if (esc.builtin) {
                return (
                  <View key={esc.id} style={styles.row}>
                    <View style={styles.open}>
                      <Text style={styles.rowLabel}>{label}</Text>
                    </View>
                  </View>
                );
              }

              return (
                <View key={esc.id} style={styles.row}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(`/esc/${esc.id}`)}
                    style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
                    <Text style={styles.rowLabel}>{label}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${escLabel(esc)}`}
                    onPress={() => remove(esc)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
                    <Text style={styles.deleteLabel}>Delete</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      ))}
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
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  search: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  addButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  pressed: {
    opacity: 0.6,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  open: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  rowLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  deleteButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  deleteLabel: {
    fontSize: 15,
    color: '#FF453A',
  },
  emptyScreen: {
    padding: 16,
  },
  emptyContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});

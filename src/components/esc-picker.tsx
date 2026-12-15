import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { carsUsingEsc, escLabel, type Esc } from '@/data/escs';
import { setValue, type CarWithValues } from '@/data/repo';
import { useEscs, useMutate, useRecentEscs } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

const PRIORITY_BRANDS = ['castle creations', 'hobbywing'];

interface BrandGroup {
  brand: string;
  escs: Esc[];
}

function groupEscs(escs: Esc[], query: string): BrandGroup[] {
  const needle = query.trim().toLowerCase();
  const filtered = escs.filter((esc) => {
    if (needle === '') {
      return true;
    }

    return (
      (esc.brand ?? '').toLowerCase().includes(needle) ||
      (esc.model ?? '').toLowerCase().includes(needle)
    );
  });
  const groups = new Map<string, Esc[]>();

  for (const esc of filtered) {
    const brand = (esc.brand ?? '').trim() || 'Other';
    const list = groups.get(brand) ?? [];

    list.push(esc);
    groups.set(brand, list);
  }

  const brands = [...groups.keys()].sort((a, b) => {
    const rank = (brand: string) => {
      const index = PRIORITY_BRANDS.indexOf(brand.toLowerCase());

      return index === -1 ? PRIORITY_BRANDS.length : index;
    };
    const difference = rank(a) - rank(b);

    return difference !== 0 ? difference : a.localeCompare(b, undefined, { sensitivity: 'base' });
  });

  return brands.map((brand) => ({ brand, escs: groups.get(brand) ?? [] }));
}

/** Picking the car's ESC from the library in the web preview. */
export function EscPicker({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const escs = useEscs();
  // Picked most recently on any car, so the usual ESCs are one tap away.
  const recent = useRecentEscs(5);
  const [query, setQuery] = useState('');
  const [usedBy, setUsedBy] = useState<Map<string, string[]>>(() => new Map());
  const requested = useRef(new Set<string>());
  const currentId = (car.values.esc_id ?? '').trim();
  const groups = groupEscs(escs, query);

  useEffect(() => {
    const missing = escs.map((esc) => esc.id).filter((id) => !requested.current.has(id));

    if (missing.length === 0) {
      return;
    }

    for (const id of missing) {
      requested.current.add(id);
    }

    let next = new Map<string, string[]>();

    mutate((db) => {
      next = new Map(usedBy);

      for (const id of missing) {
        next.set(
          id,
          carsUsingEsc(db, id)
            .filter((used) => used.id !== car.id)
            .map((used) => used.name),
        );
      }
    });

    setUsedBy(next);
  }, [mutate, escs, usedBy, car.id]);

  const addNew = () => {
    router.push(`/car/${car.id}/pick/new-esc`);
  };

  const choose = (esc: Esc) => {
    mutate((db) => setValue(db, car.id, 'esc_id', esc.id));
    router.back();
  };

  const remove = () => {
    mutate((db) => setValue(db, car.id, 'esc_id', null));
    router.back();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Pick ESC' }} />
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.action}>Cancel</Text>
        </Pressable>
      </View>
      <TextInput
        accessibilityLabel="Search ESCs"
        placeholder="Search"
        placeholderTextColor={systemColors.secondaryLabel}
        value={query}
        onChangeText={setQuery}
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        onPress={addNew}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Text style={styles.addLabel}>+ Add new…</Text>
      </Pressable>
      {/* At the top: below a long list it would be out of reach. */}
      {currentId !== '' ? (
        <Pressable
          accessibilityRole="button"
          onPress={remove}
          style={({ pressed }) => [styles.removeRow, pressed && styles.pressed]}>
          <Text style={styles.destructive}>Remove from car</Text>
        </Pressable>
      ) : null}
      {query.trim() === '' && recent.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent</Text>
          <View style={styles.group}>
            {recent.map((esc) => {
              const names = usedBy.get(esc.id) ?? [];

              return (
                <Pressable
                  key={esc.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: esc.id === currentId }}
                  onPress={() => choose(esc)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <View style={styles.rowText}>
                    <Text style={styles.label}>{escLabel(esc)}</Text>
                    {names.length > 0 ? (
                      <Text style={styles.secondary}>{`Used by ${names.join(', ')}`}</Text>
                    ) : null}
                  </View>
                  {esc.id === currentId ? <Text style={styles.action}>✓</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {groups.map((group) => (
        <View key={group.brand} style={styles.section}>
          <Text style={styles.sectionTitle}>{group.brand}</Text>
          <View style={styles.group}>
            {group.escs.map((esc) => {
              const current = esc.id === currentId;
              const names = usedBy.get(esc.id) ?? [];

              return (
                <Pressable
                  key={esc.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: current }}
                  onPress={() => choose(esc)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <View style={styles.rowText}>
                    <Text style={styles.label}>{escLabel(esc)}</Text>
                    {names.length > 0 ? (
                      <Text style={styles.secondary}>{`Used by ${names.join(', ')}`}</Text>
                    ) : null}
                  </View>
                  {current ? <Text style={styles.action}>✓</Text> : null}
                </Pressable>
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
    gap: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  action: {
    fontSize: 17,
    color: systemColors.label,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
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
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  label: {
    flexShrink: 1,
    fontSize: 17,
    color: systemColors.label,
  },
  secondary: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  addLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  removeRow: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  destructive: {
    fontSize: 17,
    color: '#FF453A',
  },
  pressed: {
    opacity: 0.6,
  },
});

import {
  Button,
  HStack,
  Host,
  Image,
  List,
  NavigationStack,
  Section,
  Spacer,
  Text,
  VStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  searchable,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { carsUsingEsc, escLabel, type Esc } from '@/data/escs';
import { setValue, type CarWithValues } from '@/data/repo';
import { accentHex } from '@/data/settings';
import { useEscs, useMutate, useRecentEscs } from '@/data/store';

const primary = { type: 'hierarchical', style: 'primary' } as const;
const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const destructiveRed = '#FF453A';
const secondaryLine = [font({ textStyle: 'subheadline' }), foregroundStyle(secondary)];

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

/** Picking the car's ESC from the library on the phone. */
export function EscPicker({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const accent = accentHex();
  const escs = useEscs();
  // Picked most recently on any car, so the usual ESCs are one tap away.
  const recent = useRecentEscs(5);
  const searchState = useNativeState('');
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

  const renderRow = (esc: Esc, label: string) => {
    const names = usedBy.get(esc.id) ?? [];

    return (
      <Button key={esc.id} onPress={() => choose(esc)} modifiers={[buttonStyle('plain')]}>
        <HStack
          spacing={8}
          alignment="center"
          modifiers={[
            frame({ maxWidth: Infinity, alignment: 'leading' }),
            contentShape(shapes.rectangle()),
          ]}>
          <VStack alignment="leading" spacing={2}>
            <Text modifiers={[foregroundStyle(primary)]}>{label}</Text>
            {names.length > 0 ? (
              <Text modifiers={secondaryLine}>{`Used by ${names.join(', ')}`}</Text>
            ) : null}
          </VStack>
          <Spacer />
          {esc.id === currentId ? (
            <Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} />
          ) : null}
        </HStack>
      </Button>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Pick ESC' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <NavigationStack>
          <List
            modifiers={[
              searchable(searchState, {
                prompt: 'Search',
                onChange: setQuery,
              }),
            ]}>
            <Section>
              <Button onPress={addNew} modifiers={[buttonStyle('plain')]}>
                <HStack
                  spacing={12}
                  alignment="center"
                  modifiers={[
                    frame({ maxWidth: Infinity, alignment: 'leading' }),
                    contentShape(shapes.rectangle()),
                  ]}>
                  <Image systemName="plus" modifiers={[foregroundStyle(accent)]} />
                  <Text modifiers={[foregroundStyle(accent)]}>Add new…</Text>
                </HStack>
              </Button>
              {/* At the top: below a long list it would be out of reach. */}
              {currentId !== '' ? (
                <Button role="destructive" onPress={remove} modifiers={[buttonStyle('plain')]}>
                  <HStack
                    spacing={12}
                    alignment="center"
                    modifiers={[
                      frame({ maxWidth: Infinity, alignment: 'leading' }),
                      contentShape(shapes.rectangle()),
                    ]}>
                    <Image
                      systemName="minus.circle"
                      modifiers={[foregroundStyle(destructiveRed)]}
                    />
                    <Text modifiers={[foregroundStyle(destructiveRed)]}>Remove from car</Text>
                  </HStack>
                </Button>
              ) : null}
            </Section>
            {query.trim() === '' && recent.length > 0 ? (
              <Section title="Recent">{recent.map((esc) => renderRow(esc, escLabel(esc)))}</Section>
            ) : null}
            {groups.map((group) => (
              <Section key={group.brand} title={group.brand}>
                {group.escs.map((esc) => renderRow(esc, esc.model ?? escLabel(esc)))}
              </Section>
            ))}
          </List>
        </NavigationStack>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

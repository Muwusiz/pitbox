import { Button, HStack, Host, List, Section, SwipeActions, Text } from '@expo/ui/swift-ui';
import { buttonStyle, contentShape, font, frame, shapes, tint } from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';

import { carsUsingEsc, deleteEsc, escLabel, type Esc } from '@/data/escs';
import { useEscs, useMutate } from '@/data/store';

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

/** The ESC library on the phone: grouped by brand, with native search. */
export function EscLibrary({ query, onSwitch }: LibraryProps) {
  const escs = useEscs();
  const mutate = useMutate();
  const router = useRouter();

  const text = query.trim().toLowerCase();
  const visible =
    text === ''
      ? escs
      : escs.filter(
          (esc) =>
            (esc.brand ?? '').toLowerCase().includes(text) ||
            (esc.model ?? '').toLowerCase().includes(text),
        );
  const sections = groupEscs(visible);

  const add = () => {
    router.push('/esc/new');
  };

  const remove = (esc: Esc) => {
    if (esc.builtin) {
      return;
    }

    const count = mutate((db) => carsUsingEsc(db, esc.id).length);

    if (count > 0) {
      Alert.alert(`Delete ${escLabel(esc)}?`, usedByMessage(count), [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            mutate((db) => deleteEsc(db, esc.id));
          },
        },
      ]);
      return;
    }

    mutate((db) => deleteEsc(db, esc.id));
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon="plus" accessibilityLabel="Add ESC" onPress={add}>
          Add ESC
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <List>
          <LibrarySwitch kind="escs" onSwitch={onSwitch} />
          {sections.map((section) => (
            <Section key={section.title} title={section.title}>
              {section.items.map((esc) => {
                const label = rowLabel(esc);

                if (esc.builtin) {
                  return (
                    <HStack
                      key={esc.id}
                      spacing={8}
                      alignment="center"
                      modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                      <Text modifiers={[font({ textStyle: 'body' })]}>{label}</Text>
                    </HStack>
                  );
                }

                return (
                  <SwipeActions key={esc.id}>
                    <Button
                      onPress={() => router.push(`/esc/${esc.id}`)}
                      modifiers={[buttonStyle('plain')]}>
                      <HStack
                        spacing={8}
                        alignment="center"
                        modifiers={[
                          frame({ maxWidth: Infinity, alignment: 'leading' }),
                          contentShape(shapes.rectangle()),
                        ]}>
                        <Text modifiers={[font({ textStyle: 'body' })]}>{label}</Text>
                      </HStack>
                    </Button>
                    <SwipeActions.Actions edge="trailing">
                      <Button label="Delete" modifiers={[tint('red')]} onPress={() => remove(esc)} />
                    </SwipeActions.Actions>
                  </SwipeActions>
                );
              })}
            </Section>
          ))}
        </List>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

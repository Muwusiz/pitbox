import {
  Button,
  Host,
  HStack,
  List,
  Section,
  SwipeActions,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  font,
  foregroundStyle,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import { Alert, ScrollView, StyleSheet, Text as RNText } from 'react-native';

import { carTimeline, describeEntry, entryDetail, groupHistoryByDay } from '@/data/history';
import { undo, type HistoryEntry } from '@/data/repo';
import { useDataVersion, useDb, useMutate } from '@/data/store';
import { useEmptyStatePadding } from '@/lib/empty-state-padding';
import { systemColors } from '@/lib/system-colors';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

/** One car's revision history on the phone, grouped by day with swipe undo. */
export function HistoryList({ carId }: { carId: string }) {
  const emptyPadding = useEmptyStatePadding();
  useDataVersion();
  const db = useDb();
  const mutate = useMutate();
  const entries = carTimeline(db, carId);
  const groups = groupHistoryByDay(entries);

  const handleUndo = (entry: HistoryEntry) => {
    try {
      mutate((current) => undo(current, entry.id));
    } catch {
      // The errors name internal ids, so they aren't shown.
      Alert.alert("Can't undo this change");
    }
  };

  if (entries.length === 0) {
    return (
      <ScrollView
        style={styles.emptyScreen}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.emptyContent, emptyPadding]}>
        <RNText style={styles.emptyText}>No changes yet</RNText>
      </ScrollView>
    );
  }

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <List>
        {groups.map((group) => (
          <Section key={group.key} title={group.title}>
            {group.entries.map((entry) => {
              const description = describeEntry(db, entry);
              const detail = entryDetail(entry, description.detail);

              return (
                <SwipeActions key={entry.id}>
                  <HStack
                    spacing={12}
                    alignment="center"
                    modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                    <VStack
                      alignment="leading"
                      spacing={2}
                      modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                      <Text modifiers={[font({ textStyle: 'body' })]}>
                        {description.title}
                      </Text>
                      {detail ? (
                        <Text
                          modifiers={[
                            font({ textStyle: 'subheadline' }),
                            foregroundStyle(secondary),
                          ]}>
                          {detail}
                        </Text>
                      ) : null}
                    </VStack>
                    <Text
                      date={new Date(entry.changed_at)}
                      dateStyle="time"
                      modifiers={[
                        font({ textStyle: 'subheadline' }),
                        foregroundStyle(secondary),
                      ]}
                    />
                  </HStack>
                  <SwipeActions.Actions edge="trailing">
                    <Button label="Undo" onPress={() => handleUndo(entry)} />
                  </SwipeActions.Actions>
                </SwipeActions>
              );
            })}
          </Section>
        ))}
      </List>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  emptyScreen: {
    flex: 1,
  },
  emptyContent: {
    flexGrow: 1,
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

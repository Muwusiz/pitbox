import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { carTimeline, describeEntry, entryDetail, groupHistoryByDay } from '@/data/history';
import { undo, type HistoryEntry } from '@/data/repo';
import { useDataVersion, useDb, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);

  if (!Number.isFinite(date.getTime())) {
    return '';
  }

  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** One car's revision history in the web preview. */
export function HistoryList({ carId }: { carId: string }) {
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
      window.alert("Can't undo this change");
    }
  };

  if (entries.length === 0) {
    return (
      <View style={[styles.screen, styles.emptyScreen]}>
        <Text style={styles.emptyText}>No changes yet</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      {groups.map((group) => (
        <View key={group.key} style={styles.section}>
          <Text style={styles.sectionTitle}>{group.title}</Text>
          <View style={styles.group}>
            {group.entries.map((entry) => {
              const description = describeEntry(db, entry);
              const detail = entryDetail(entry, description.detail);

              return (
                <View key={entry.id} style={styles.row}>
                  <View style={styles.main}>
                    <Text style={styles.title}>{description.title}</Text>
                    {detail ? (
                      <Text style={styles.detail}>{detail}</Text>
                    ) : null}
                  </View>
                  <Text style={styles.time}>{formatTime(entry.changed_at)}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Undo ${description.title}`}
                    onPress={() => handleUndo(entry)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.undoButton, pressed && styles.pressed]}>
                    <Text style={styles.undoLabel}>Undo</Text>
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
  emptyScreen: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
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
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  main: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 17,
    color: systemColors.label,
  },
  detail: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  time: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
    fontVariant: ['tabular-nums'],
  },
  undoButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  undoLabel: {
    fontSize: 15,
    color: systemColors.label,
  },
  pressed: {
    opacity: 0.6,
  },
});

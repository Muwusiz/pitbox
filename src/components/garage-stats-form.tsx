import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  GARAGE_STAT_LABELS,
  GARAGE_STATS,
  MAX_GARAGE_STATS,
  accentHex,
  readSettings,
  writeSetting,
  type GarageStat,
} from '@/data/settings';
import { useDb, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

/** Choosing which stats appear on each car in the garage list, in the web preview. */
export function GarageStatsForm() {
  const db = useDb();
  const mutate = useMutate();
  const selected = readSettings(db).garageStats;
  const accent = accentHex();

  const toggle = (stat: GarageStat) => {
    if (selected.includes(stat)) {
      const next = selected.filter((item) => item !== stat);

      mutate((current) => writeSetting(current, 'garage_stats', next));
      return;
    }

    if (selected.length >= MAX_GARAGE_STATS) {
      return;
    }

    const next = [...selected, stat];

    mutate((current) => writeSetting(current, 'garage_stats', next));
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.group}>
        {GARAGE_STATS.map((stat, index) => {
          const checked = selected.includes(stat);

          return (
            <View key={stat}>
              {index > 0 ? <View style={styles.separator} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: checked }}
                onPress={() => toggle(stat)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Text style={styles.label}>{GARAGE_STAT_LABELS[stat]}</Text>
                <Text style={[styles.check, { color: accent }]}>{checked ? '✓' : ''}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      <Text style={styles.footer}>Pick up to {MAX_GARAGE_STATS}.</Text>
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
    gap: 8,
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
    paddingHorizontal: 16,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  check: {
    fontSize: 17,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
    backgroundColor: systemColors.separator,
  },
  footer: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
});

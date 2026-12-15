import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FIELD_SECTIONS } from '@/data/display';
import { readSettings, writeSetting } from '@/data/settings';
import { useDb, useMutate } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

function sectionTitle(key: string): string {
  return FIELD_SECTIONS.find((section) => section.key === key)?.title ?? key;
}

/** Reordering the car screen's sections in the web preview, with up/down buttons. */
export function SectionOrderForm() {
  const db = useDb();
  const mutate = useMutate();
  const order = readSettings(db).sectionOrder;

  const move = (index: number, delta: number) => {
    const target = index + delta;

    if (target < 0 || target >= order.length) {
      return;
    }

    const next = [...order];

    [next[index], next[target]] = [next[target], next[index]];
    mutate((current) => writeSetting(current, 'section_order', next));
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.group}>
        {order.map((key, index) => {
          const title = sectionTitle(key);
          const canMoveUp = index > 0;
          const canMoveDown = index < order.length - 1;

          return (
            <View key={key}>
              {index > 0 ? <View style={styles.separator} /> : null}
              <View style={styles.row}>
                <Text style={styles.label}>{title}</Text>
                <View style={styles.buttons}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${title} up`}
                    accessibilityState={{ disabled: !canMoveUp }}
                    disabled={!canMoveUp}
                    onPress={() => move(index, -1)}
                    style={({ pressed }) => [
                      styles.button,
                      !canMoveUp && styles.disabled,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.buttonLabel}>Up</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${title} down`}
                    accessibilityState={{ disabled: !canMoveDown }}
                    disabled={!canMoveDown}
                    onPress={() => move(index, 1)}
                    style={({ pressed }) => [
                      styles.button,
                      !canMoveDown && styles.disabled,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.buttonLabel}>Down</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </View>
      <Text style={styles.footer}>Applies to every car.</Text>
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
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  buttonLabel: {
    fontSize: 15,
    color: systemColors.label,
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.6,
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

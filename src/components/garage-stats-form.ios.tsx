import {
  Button,
  Form,
  HStack,
  Host,
  Image,
  Section,
  Spacer,
  Text,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { StyleSheet } from 'react-native';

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

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const footerStyle = [font({ textStyle: 'footnote' }), foregroundStyle(secondary)];

/** Choosing which stats appear on each car in the garage list. */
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
    <Host style={styles.host} useViewportSizeMeasurement seedColor={accent}>
      <Form>
        <Section footer={<Text modifiers={footerStyle}>Pick up to {MAX_GARAGE_STATS}.</Text>}>
          {GARAGE_STATS.map((stat) => {
            const checked = selected.includes(stat);

            return (
              <Button
                key={stat}
                onPress={() => toggle(stat)}
                modifiers={[buttonStyle('plain')]}>
                <HStack
                  spacing={8}
                  alignment="center"
                  modifiers={[
                    frame({ maxWidth: Infinity, alignment: 'leading' }),
                    contentShape(shapes.rectangle()),
                  ]}>
                  <Text modifiers={[font({ textStyle: 'body' })]}>
                    {GARAGE_STAT_LABELS[stat]}
                  </Text>
                  <Spacer />
                  {checked ? (
                    <Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} />
                  ) : null}
                </HStack>
              </Button>
            );
          })}
        </Section>
      </Form>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

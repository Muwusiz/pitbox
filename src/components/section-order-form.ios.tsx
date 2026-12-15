import { Host, List, Section, Text } from '@expo/ui/swift-ui';
import { environment, font, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet } from 'react-native';

import { FIELD_SECTIONS } from '@/data/display';
import { accentHex, readSettings, writeSetting } from '@/data/settings';
import { useDb, useMutate } from '@/data/store';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const footerStyle = [font({ textStyle: 'footnote' }), foregroundStyle(secondary)];

function sectionTitle(key: string): string {
  return FIELD_SECTIONS.find((section) => section.key === key)?.title ?? key;
}

/** Reordering the car screen's sections on the phone. */
export function SectionOrderForm() {
  const db = useDb();
  const mutate = useMutate();
  const order = readSettings(db).sectionOrder;
  const accent = accentHex();

  const handleMove = (sourceIndices: number[], destination: number) => {
    const sourceIndex = sourceIndices[0];

    if (sourceIndex === undefined) {
      return;
    }

    const moved = order[sourceIndex];

    if (moved === undefined) {
      return;
    }

    const rest = order.filter((_, index) => index !== sourceIndex);
    const insertAt = destination > sourceIndex ? destination - 1 : destination;
    const clamped = Math.max(0, Math.min(rest.length, insertAt));
    const next = [...rest.slice(0, clamped), moved, ...rest.slice(clamped)];

    if (next.every((key, index) => key === order[index])) {
      return;
    }

    mutate((current) => writeSetting(current, 'section_order', next));
  };

  return (
    <Host style={styles.host} useViewportSizeMeasurement seedColor={accent}>
      <List
        modifiers={[environment({ key: 'editMode', value: 'active' })]}>
        <Section footer={<Text modifiers={footerStyle}>Applies to every car.</Text>}>
          <List.ForEach
            data={order}
            keyExtractor={(key) => key}
            recycling={false}
            onMove={handleMove}>
            {({ item }) => (
              <Text modifiers={[font({ textStyle: 'body' })]}>{sectionTitle(item)}</Text>
            )}
          </List.ForEach>
        </Section>
      </List>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

import { HStack, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
} from '@expo/ui/swift-ui/modifiers';

import { topSpeedStat } from '@/data/display';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

/** The name in the large title style, with the calculated speed beside it. It stays put while the values scroll. */
export function CarTitle({
  name,
  values,
}: {
  name: string;
  values: Record<string, string | undefined>;
}) {
  const speed = topSpeedStat(values);

  return (
    <HStack
      spacing={12}
      alignment="firstTextBaseline"
      modifiers={[padding({ top: 2, leading: 20, bottom: 10, trailing: 20 })]}>
      <Text
        modifiers={[
          font({ textStyle: 'largeTitle', weight: 'bold' }),
          lineLimit(2),
          minimumScaleFactor(0.7),
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          accessibilityAddTraits(['isHeader']),
        ]}>
        {name}
      </Text>
      {speed ? (
        <VStack alignment="trailing" spacing={0} modifiers={[fixedSize()]}>
          <HStack spacing={3} alignment="firstTextBaseline">
            <Text modifiers={[font({ textStyle: 'title2', weight: 'semibold' }), monospacedDigit()]}>
              {speed.value}
            </Text>
            <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>
              {speed.unit ?? ''}
            </Text>
          </HStack>
          <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}>
            {speed.label}
          </Text>
        </VStack>
      ) : null}
    </HStack>
  );
}

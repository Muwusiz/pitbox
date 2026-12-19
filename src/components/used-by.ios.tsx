import { Button, HStack, Image, Section, Spacer, Text } from '@expo/ui/swift-ui';
import { buttonStyle, contentShape, foregroundStyle, frame, shapes } from '@expo/ui/swift-ui/modifiers';

import type { CarRef } from '@/data/servos';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const tertiary = { type: 'hierarchical', style: 'tertiary' } as const;

/** The cars with a library part. Tapping one opens it. */
export function UsedBy({ cars, onOpen }: { cars: CarRef[]; onOpen: (carId: string) => void }) {
  return (
    <Section title="Used by">
      {cars.length === 0 ? (
        <Text modifiers={[foregroundStyle(secondary)]}>No cars</Text>
      ) : (
        cars.map((car) => (
          <Button key={car.id} onPress={() => onOpen(car.id)} modifiers={[buttonStyle('plain')]}>
            <HStack
              spacing={8}
              alignment="center"
              modifiers={[
                frame({ maxWidth: Infinity, alignment: 'leading' }),
                contentShape(shapes.rectangle()),
              ]}>
              <Text>{car.name}</Text>
              <Spacer />
              <Image
                systemName="chevron.right"
                size={13}
                modifiers={[foregroundStyle(tertiary)]}
              />
            </HStack>
          </Button>
        ))
      )}
    </Section>
  );
}

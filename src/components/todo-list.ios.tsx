import { Button, HStack, Host, Image, List, Section, Spacer, Text } from '@expo/ui/swift-ui';
import {
  accessibilityHint,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { ScrollView, Text as RNText, StyleSheet } from 'react-native';

import { TodoRow } from '@/components/todo-section';
import { useEmptyStatePadding } from '@/lib/empty-state-padding';
import { systemColors } from '@/lib/system-colors';
import { useOpenTodos } from '@/lib/use-open-todos';

// Section headers are dimmed already, and this dims them once more.
const secondary = { type: 'hierarchical', style: 'secondary' } as const;

/** What still needs doing on every car. A car's name opens it in the Garage tab. */
export function TodoList() {
  const emptyPadding = useEmptyStatePadding();
  const { groups, toggle, edit, remove, openCar } = useOpenTodos();

  if (groups.length === 0) {
    return (
      <ScrollView
        style={styles.host}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.emptyContent, emptyPadding]}>
        <RNText style={styles.emptyTitle}>No to-dos</RNText>
        <RNText style={styles.emptyText}>To-dos you add to a car show up here.</RNText>
      </ScrollView>
    );
  }

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <List>
        {groups.map(({ car, todos }) => (
          <Section
            key={car.id}
            header={
              <Button onPress={() => openCar(car)} modifiers={[buttonStyle('plain')]}>
                <HStack
                  spacing={4}
                  alignment="center"
                  modifiers={[
                    frame({ maxWidth: Infinity, minHeight: 32, alignment: 'leading' }),
                    contentShape(shapes.rectangle()),
                    accessibilityHint('Opens the car'),
                  ]}>
                  <Text modifiers={[font({ textStyle: 'headline' })]}>{car.name}</Text>
                  <Image
                    systemName="chevron.right"
                    size={12}
                    modifiers={[foregroundStyle(secondary)]}
                  />
                  <Spacer />
                </HStack>
              </Button>
            }>
            {todos.map((todo) => (
              <TodoRow
                key={todo.id}
                todo={todo}
                onToggle={() => toggle(todo)}
                onEdit={() => edit(todo)}
                onDelete={() => remove(todo)}
              />
            ))}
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
  emptyContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: systemColors.label,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});

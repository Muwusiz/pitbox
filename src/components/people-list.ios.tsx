import { Button, Host, HStack, List, Section, Spacer, SwipeActions, Text } from '@expo/ui/swift-ui';
import { font, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { Alert, StyleSheet } from 'react-native';

import type { Person } from '@/sync/protocol';
import { useSync } from '@/sync/sync-provider';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

/** Everyone in the shared garage. The owner can remove people. */
export function PeopleList() {
  const { garage, status, remove } = useSync();

  const askRemove = (person: Person) => {
    Alert.alert(`Remove ${person.name}?`, 'They keep the cars that are already on their phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          remove(person.id).catch((error: Error) => Alert.alert('Could not remove', error.message));
        },
      },
    ]);
  };

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <List>
        <Section
          footer={
            garage?.role === 'owner' ? (
              <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(secondary)]}>
                Swipe left on a person to remove them.
              </Text>
            ) : undefined
          }>
          {status.people.map((person) => {
            const me = person.id === garage?.member_id;
            const row = (
              <HStack spacing={8}>
                <Text>{person.name}</Text>
                <Spacer />
                <Text modifiers={[foregroundStyle(secondary)]}>
                  {[me ? 'You' : '', person.role === 'owner' ? 'Owner' : '']
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </HStack>
            );

            return garage?.role === 'owner' && !me ? (
              <SwipeActions key={person.id}>
                {row}
                <SwipeActions.Actions edge="trailing">
                  <Button label="Remove" role="destructive" onPress={() => askRemove(person)} />
                </SwipeActions.Actions>
              </SwipeActions>
            ) : (
              <HStack key={person.id}>{row}</HStack>
            );
          })}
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

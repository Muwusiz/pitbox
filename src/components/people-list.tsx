import { Pressable, StyleSheet, Text, View } from 'react-native';

import { systemColors } from '@/lib/system-colors';
import { useRequest } from '@/lib/use-request';
import { useSync } from '@/sync/sync-provider';

/** Everyone in the shared garage, in the web preview. */
export function PeopleList() {
  const { garage, status, remove } = useSync();
  const { error, run } = useRequest();

  return (
    <View style={styles.screen}>
      {status.people.map((person) => (
        <View key={person.id} style={styles.row}>
          <Text style={styles.text}>
            {person.name}
            {person.role === 'owner' ? ' (owner)' : ''}
          </Text>
          {garage?.role === 'owner' && person.id !== garage.member_id ? (
            <Pressable accessibilityRole="button" onPress={() => run(() => remove(person.id))}>
              <Text style={styles.text}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      {error ? <Text style={styles.text}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    gap: 16,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  text: {
    fontSize: 17,
    color: systemColors.label,
  },
});

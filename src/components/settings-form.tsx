import Constants from 'expo-constants';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { systemColors } from '@/lib/system-colors';
import { formatVersion } from '@/lib/version';

export function SettingsForm() {
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build = Constants.expoConfig?.ios?.buildNumber ?? '';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>About</Text>
      <View style={styles.group}>
        <View style={styles.row}>
          <Text style={styles.label}>Version</Text>
          <Text style={styles.value}>{formatVersion(version, build)}</Text>
        </View>
      </View>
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
  },
  sectionTitle: {
    marginBottom: 8,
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  value: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
  },
});

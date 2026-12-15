import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useEscs, useServos } from '@/data/store';
import { systemColors } from '@/lib/system-colors';
import { formatVersion } from '@/lib/version';

export function SettingsForm() {
  const router = useRouter();
  const servos = useServos();
  const escs = useEscs();
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build = Constants.expoConfig?.ios?.buildNumber ?? '';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Libraries</Text>
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/servos')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Servos</Text>
            <View style={styles.trailing}>
              <Text style={styles.value}>{String(servos.length)}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
          <View style={styles.separator} />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/escs')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>ESCs</Text>
            <View style={styles.trailing}>
              <Text style={styles.value}>{String(escs.length)}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
        </View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <View style={styles.group}>
          <View style={styles.row}>
            <Text style={styles.label}>Version</Text>
            <Text style={styles.value}>{formatVersion(version, build)}</Text>
          </View>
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
    gap: 24,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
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
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  value: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    fontVariant: ['tabular-nums'],
  },
  chevron: {
    fontSize: 20,
    color: systemColors.secondaryLabel,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
    backgroundColor: systemColors.separator,
  },
});

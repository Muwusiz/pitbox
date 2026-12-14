import { Form, Host, LabeledContent, Section, Text } from '@expo/ui/swift-ui';
import Constants from 'expo-constants';
import { StyleSheet } from 'react-native';

import { formatVersion } from '@/lib/version';

export function SettingsForm() {
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build = Constants.expoConfig?.ios?.buildNumber ?? '';

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <Form>
        <Section title="About">
          <LabeledContent label="Version">
            <Text>{formatVersion(version, build)}</Text>
          </LabeledContent>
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

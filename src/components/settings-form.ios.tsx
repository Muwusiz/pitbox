import {
  Button,
  Form,
  HStack,
  Host,
  Image,
  LabeledContent,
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
  monospacedDigit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { useEscs, useServos } from '@/data/store';
import { formatVersion } from '@/lib/version';

const primary = { type: 'hierarchical', style: 'primary' } as const;
const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const tertiary = { type: 'hierarchical', style: 'tertiary' } as const;

function LibraryRow({
  label,
  count,
  onPress,
}: {
  label: string;
  count: number;
  onPress: () => void;
}) {
  return (
    <Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
      <HStack
        spacing={8}
        alignment="center"
        modifiers={[
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          contentShape(shapes.rectangle()),
        ]}>
        <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(primary)]}>{label}</Text>
        <Spacer />
        <Text
          modifiers={[
            font({ textStyle: 'body' }),
            foregroundStyle(secondary),
            monospacedDigit(),
          ]}>
          {String(count)}
        </Text>
        <Image systemName="chevron.right" size={13} modifiers={[foregroundStyle(tertiary)]} />
      </HStack>
    </Button>
  );
}

export function SettingsForm() {
  const router = useRouter();
  const servos = useServos();
  const escs = useEscs();
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build = Constants.expoConfig?.ios?.buildNumber ?? '';

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <Form>
        <Section title="Libraries">
          <LibraryRow
            label="Servos"
            count={servos.length}
            onPress={() => router.push('/servos')}
          />
          <LibraryRow
            label="ESCs"
            count={escs.length}
            onPress={() => router.push('/escs')}
          />
        </Section>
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

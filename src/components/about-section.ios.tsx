import { Button, LabeledContent, Section, Text } from '@expo/ui/swift-ui';
import { contentShape, onTapGesture, shapes } from '@expo/ui/swift-ui/modifiers';
import Constants from 'expo-constants';
import { useState } from 'react';
import { Alert } from 'react-native';

import {
  IS_TEST_VERSION,
  canUseTestVersions,
  startTestVersion,
  stopTestVersion,
  testVersionDate,
  updateTestVersion,
} from '@/lib/test-version';
import { formatVersion } from '@/lib/version';
import { useSync } from '@/sync/sync-provider';

const TAPS = 5;
const TAPS_WITHIN_MS = 3000;

function withTap(taps: number[]): number[] {
  const now = Date.now();

  return [...taps.filter((tap) => now - tap < TAPS_WITHIN_MS), now];
}

/** Settings > About. Tapping the version five times offers the test version. */
export function AboutSection() {
  const { testPass } = useSync();
  const [taps, setTaps] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build = Constants.expoConfig?.ios?.buildNumber ?? '';
  const date = testVersionDate();

  const run = (work: () => Promise<void>) => {
    setBusy(true);
    work()
      .catch((error: Error) => Alert.alert('Could not change version', error.message))
      .finally(() => setBusy(false));
  };

  const offer = async () => {
    const pass = await testPass();

    if (pass === null) {
      return;
    }

    Alert.alert(
      'Use the test version?',
      'Pitbox restarts with separate test cars. Your garage stays as it is.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Use it', onPress: () => run(() => startTestVersion(pass)) },
      ]
    );
  };

  const tapped = () => {
    if (busy || IS_TEST_VERSION || !canUseTestVersions()) {
      return;
    }

    const recent = withTap(taps);

    if (recent.length < TAPS) {
      setTaps(recent);
      return;
    }

    setTaps([]);
    run(offer);
  };

  return (
    <Section title="About">
      <LabeledContent
        label="Version"
        modifiers={[contentShape(shapes.rectangle()), onTapGesture(tapped)]}>
        <Text>{busy && !IS_TEST_VERSION ? 'Checking…' : formatVersion(version, build)}</Text>
      </LabeledContent>
      {IS_TEST_VERSION ? (
        <>
          <LabeledContent label="Test version">
            <Text>{busy ? 'Checking…' : (date?.toLocaleString() ?? 'On')}</Text>
          </LabeledContent>
          <Button
            label="Get the newest test version"
            onPress={() =>
              run(async () => {
                if (!(await updateTestVersion())) {
                  Alert.alert('This is the newest test version');
                }
              })
            }
          />
          <Button label="Use the normal version" onPress={() => run(stopTestVersion)} />
        </>
      ) : null}
    </Section>
  );
}

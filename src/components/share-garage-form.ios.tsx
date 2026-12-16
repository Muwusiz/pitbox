import { Form, Host, Section, SecureField, Text, TextField, useNativeState } from '@expo/ui/swift-ui';
import {
  autocorrectionDisabled,
  font,
  foregroundStyle,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { useRequest } from '@/lib/use-request';
import { useSync } from '@/sync/sync-provider';
import { MAX_NAME_LENGTH } from '@/sync/text';

const footer = [
  font({ textStyle: 'footnote' }),
  foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
];
const errorFooter = [font({ textStyle: 'footnote' }), foregroundStyle('#FF453A')];

/** Starting a shared garage from the cars on this phone. */
export function ShareGarageForm() {
  const router = useRouter();
  const { share } = useSync();
  const [name, setName] = useState('');
  const [serverPassword, setServerPassword] = useState('');
  const nameState = useNativeState('');
  const codeState = useNativeState('');
  const { busy, error, run } = useRequest();
  const ready = !busy && name.trim() !== '' && serverPassword.trim() !== '';

  const submit = () =>
    run(async () => {
      await share(name, serverPassword);
      // The sheet closes, and the code to save opens in its place.
      router.replace('/recovery-code');
    });

  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!ready} onPress={submit}>
          {busy ? 'Sharing' : 'Share'}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section
            footer={<Text modifiers={footer}>Shown next to your changes in History.</Text>}>
            <TextField
              text={nameState}
              autoFocus
              maxLength={MAX_NAME_LENGTH}
              placeholder="Your name"
              onTextChange={setName}
              modifiers={[autocorrectionDisabled(), textInputAutocapitalization('words')]}
            />
          </Section>
          <Section
            footer={
              <Text modifiers={error ? errorFooter : footer}>
                {error ?? "From whoever runs the sync server. People you invite don't need it."}
              </Text>
            }>
            <SecureField text={codeState} placeholder="Server password" onTextChange={setServerPassword} />
          </Section>
        </Form>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});

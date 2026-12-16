import { Form, Host, Section, Text, TextField, Toggle, useNativeState } from '@expo/ui/swift-ui';
import {
  autocorrectionDisabled,
  font,
  foregroundStyle,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { accentHex } from '@/data/settings';
import { useRecover } from '@/sync/use-recover';

const footer = [
  font({ textStyle: 'footnote' }),
  foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
];
const errorFooter = [font({ textStyle: 'footnote' }), foregroundStyle('#FF453A')];

/** The owner getting back into their shared garage after a reinstall or on a new iPhone. */
export function RecoverGarageForm() {
  const router = useRouter();
  const codeState = useNativeState('');
  const { setCode, cars, addMine, setAddMine, error, action, ready, submit } = useRecover();

  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!ready} onPress={submit}>
          {action}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement seedColor={accentHex()}>
        <Form>
          <Section
            footer={
              <Text modifiers={error ? errorFooter : footer}>
                {error ??
                  "You become the garage's owner on this phone, and the owner's old phone stops syncing. If you don't have the code, ask someone in the garage for an invite."}
              </Text>
            }>
            <TextField
              text={codeState}
              autoFocus
              placeholder="Recovery code"
              onTextChange={setCode}
              modifiers={[autocorrectionDisabled(), textInputAutocapitalization('characters')]}
            />
          </Section>
          {cars > 0 ? (
            <Section
              footer={
                <Text modifiers={footer}>
                  The shared garage replaces the one on this phone. Yours is saved first, and you can
                  restore it after leaving.
                </Text>
              }>
              <Toggle
                label={cars === 1 ? 'Add my car to it' : `Add my ${cars} cars to it`}
                isOn={addMine}
                onIsOnChange={setAddMine}
              />
            </Section>
          ) : null}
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

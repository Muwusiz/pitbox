import { Form, Host, Section, Text, TextField, Toggle, useNativeState } from '@expo/ui/swift-ui';
import {
  autocorrectionDisabled,
  font,
  foregroundStyle,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { useCars } from '@/data/store';
import { useRequest } from '@/lib/use-request';
import { findInviteCode } from '@/sync/api';
import { useSync } from '@/sync/sync-provider';
import { MAX_NAME_LENGTH } from '@/sync/text';

const footer = [
  font({ textStyle: 'footnote' }),
  foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
];
const errorFooter = [font({ textStyle: 'footnote' }), foregroundStyle('#FF453A')];

/** Joining someone's garage with an invite, scanned or pasted. */
export function JoinGarageForm({ code }: { code?: string }) {
  const router = useRouter();
  const { garage, join } = useSync();
  const cars = useCars().length;
  const [name, setName] = useState('');
  const [invite, setInvite] = useState(code ?? '');
  const [addMine, setAddMine] = useState(true);
  const nameState = useNativeState('');
  const inviteState = useNativeState(code ?? '');
  const { busy, error, run } = useRequest();
  const ready = !busy && !garage && name.trim() !== '' && findInviteCode(invite) !== null;

  const submit = () =>
    run(async () => {
      await join(invite, name, cars > 0 && addMine);
      router.back();
    });

  const problem = garage
    ? "You're already in a shared garage. Leave it first."
    : (error ?? (invite.trim() !== '' && !findInviteCode(invite) ? "That isn't an invite code." : null));

  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!ready} onPress={submit}>
          {busy ? 'Joining' : 'Join'}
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
              <Text modifiers={problem ? errorFooter : footer}>
                {problem ?? 'Anyone in the garage can make one in Settings. It works once.'}
              </Text>
            }>
            <TextField
              text={inviteState}
              placeholder="Invite code"
              onTextChange={setInvite}
              modifiers={[autocorrectionDisabled(), textInputAutocapitalization('never')]}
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

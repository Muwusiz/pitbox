import {
  Button,
  Form,
  HStack,
  Host,
  Image,
  Section,
  SecureField,
  Spacer,
  Text,
  Toggle,
  VStack,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { accentHex } from '@/data/settings';
import { changedText, useRecover } from '@/sync/use-recover';

const primary = { type: 'hierarchical', style: 'primary' } as const;
const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const footer = [font({ textStyle: 'footnote' }), foregroundStyle(secondary)];
const errorFooter = [font({ textStyle: 'footnote' }), foregroundStyle('#FF453A')];

/** The owner getting back into their shared garage after a reinstall or on a new iPhone. */
export function RecoverGarageForm() {
  const router = useRouter();
  const codeState = useNativeState('');
  const {
    setSetupCode,
    garages,
    chosenId,
    setChosenId,
    cars,
    addMine,
    setAddMine,
    error,
    action,
    ready,
    submit,
  } = useRecover();
  const accent = accentHex();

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
      <Host style={styles.host} useViewportSizeMeasurement seedColor={accent}>
        <Form>
          <Section
            footer={
              <Text modifiers={error ? errorFooter : footer}>
                {error ?? 'The code you used to start the garage. If you joined one, ask for a new invite.'}
              </Text>
            }>
            <SecureField
              text={codeState}
              autoFocus
              placeholder="Setup code"
              onTextChange={setSetupCode}
            />
          </Section>
          {garages.length > 0 ? (
            <Section
              title={garages.length === 1 ? 'Your garage' : 'Pick your garage'}
              footer={
                <Text modifiers={footer}>
                  You become its owner on this phone. The phone you used before stops syncing.
                </Text>
              }>
              {garages.map((garage) => (
                <Button
                  key={garage.id}
                  onPress={() => setChosenId(garage.id)}
                  modifiers={[
                    buttonStyle('plain'),
                    ...(garage.id === chosenId ? [accessibilityAddTraits(['isSelected'])] : []),
                  ]}>
                  <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
                    <VStack alignment="leading" spacing={2}>
                      <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(primary)]}>
                        {garage.people.join(', ')}
                      </Text>
                      <Text modifiers={footer}>{changedText(garage)}</Text>
                    </VStack>
                    <Spacer />
                    {garage.id === chosenId ? (
                      <Image systemName="checkmark" size={17} color={accent} />
                    ) : null}
                  </HStack>
                </Button>
              ))}
            </Section>
          ) : null}
          {garages.length > 0 && cars > 0 ? (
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

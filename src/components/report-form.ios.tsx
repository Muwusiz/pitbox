import { Form, Host, Section, Text, TextField, useNativeState } from '@expo/ui/swift-ui';
import { accessibilityLabel, frame } from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';

import { REPORT_FOOTER, REPORT_TEXT, useReport } from '@/lib/use-report';
import type { Report } from '@/sync/protocol';

/** Writing to whoever makes Pitbox, in a sheet. */
export function ReportForm({ kind }: { kind: Report['kind'] }) {
  const router = useRouter();
  const text = useNativeState('');
  const { title, placeholder } = REPORT_TEXT[kind];
  const { setText, canSend, sending, send, tooLong } = useReport(
    kind,
    () => {
      router.back();
      Alert.alert('Sent', 'Thanks for writing.');
    },
    (why) => Alert.alert("Couldn't send", why)
  );

  return (
    <>
      <Stack.Screen options={{ title }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!canSend} onPress={() => void send()}>
          {sending ? 'Sending…' : 'Send'}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section
            footer={<Text>{tooLong ? 'This is too long to send. Shorten it.' : REPORT_FOOTER}</Text>}>
            <TextField
              text={text}
              autoFocus
              axis="vertical"
              placeholder={placeholder}
              onTextChange={setText}
              modifiers={[
                accessibilityLabel(title),
                frame({ maxWidth: Infinity, minHeight: 96, alignment: 'topLeading' }),
              ]}
            />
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

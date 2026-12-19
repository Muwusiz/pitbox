import { Stack, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { REPORT_FOOTER, REPORT_TEXT, useReport } from '@/lib/use-report';
import { systemColors } from '@/lib/system-colors';
import type { Report } from '@/sync/protocol';

/** Web stand-in for writing to whoever makes Pitbox. */
export function ReportForm({ kind }: { kind: Report['kind'] }) {
  const router = useRouter();
  const { title, placeholder } = REPORT_TEXT[kind];
  const { setText, canSend, sending, send, tooLong } = useReport(
    kind,
    () => {
      router.back();
      window.alert('Sent');
    },
    (why) => window.alert(why)
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title }} />
      <TextInput
        accessibilityLabel={title}
        multiline
        autoFocus
        placeholder={placeholder}
        placeholderTextColor={systemColors.secondaryLabel}
        onChangeText={setText}
        style={styles.input}
      />
      <Text style={styles.footer}>
        {tooLong ? 'This is too long to send. Shorten it.' : REPORT_FOOTER}
      </Text>
      <Pressable accessibilityRole="button" disabled={!canSend} onPress={() => void send()}>
        <Text style={[styles.send, !canSend && styles.disabled]}>
          {sending ? 'Sending…' : 'Send'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    gap: 16,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  input: {
    minHeight: 120,
    fontSize: 17,
    color: systemColors.label,
  },
  footer: {
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  send: {
    fontSize: 17,
    color: systemColors.label,
  },
  disabled: {
    opacity: 0.4,
  },
});

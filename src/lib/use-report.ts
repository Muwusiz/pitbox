import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import { useState } from 'react';
import { Platform } from 'react-native';

import { formatVersion } from '@/lib/version';
import { sendReport } from '@/sync/api';
import type { Report } from '@/sync/protocol';

/** What the server takes. */
const MAX_TEXT = 4000;

export const REPORT_FOOTER =
  'This goes to the people who make Pitbox, with the Pitbox and iOS versions. Your name and cars are not sent, and nobody can write back.';

/** A problem or an idea being written. */
export function useReport(kind: Report['kind'], onSent: () => void, onError: (why: string) => void) {
  // The same one for every try, so it isn't kept twice.
  const [id] = useState(() => randomUUID());
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const canSend = !sending && text.trim() !== '' && text.trim().length <= MAX_TEXT;

  const send = async () => {
    if (!canSend) {
      return;
    }

    setSending(true);

    try {
      await sendReport({
        id,
        kind,
        text: text.trim(),
        app: formatVersion(
          Constants.expoConfig?.version ?? '',
          Constants.expoConfig?.ios?.buildNumber ?? ''
        ),
        system: Platform.OS === 'ios' ? `iOS ${Platform.Version}` : Platform.OS,
      });
      onSent();
    } catch (error) {
      setSending(false);
      onError(error instanceof Error ? error.message : 'Try again.');
    }
  };

  return { setText, canSend, sending, send, tooLong: text.trim().length > MAX_TEXT };
}

export const REPORT_TEXT = {
  problem: {
    title: 'Report a problem',
    placeholder: 'What went wrong, and what were you doing?',
  },
  idea: { title: 'Suggest a change', placeholder: 'What should Pitbox do?' },
} as const;

import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { accentHex } from '@/data/settings';
import { qrSvg } from '@/lib/qr';
import { systemColors } from '@/lib/system-colors';
import { useRequest } from '@/lib/use-request';
import { inviteLink, inviteWebLink } from '@/sync/api';
import type { InviteResponse } from '@/sync/protocol';
import { useSync } from '@/sync/sync-provider';

/** A new invite each time the sheet opens: a QR code, and a link to send. */
export function InviteView() {
  const { invite } = useSync();
  const [made, setMade] = useState<InviteResponse | null>(null);
  const { error, run } = useRequest();

  useEffect(() => {
    void run(async () => setMade(await invite()));
    // One invite for each time the sheet opens, not for every status change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!made) {
    return (
      <View style={styles.waiting}>
        {error ? <Text style={styles.text}>{error}</Text> : <ActivityIndicator />}
      </View>
    );
  }

  const link = inviteLink(made.code);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}>
      <View style={styles.paper}>
        <Image
          accessibilityLabel="Invite QR code"
          source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg(link))}` }}
          style={styles.code}
        />
      </View>
      <Text style={styles.text}>
        Scan this with the Camera app on an iPhone that has Pitbox. It works once, for 24 hours.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void Share.share({ url: inviteWebLink(made.code) })}
        hitSlop={12}>
        <Text style={[styles.action, { color: accentHex() }]}>Send invite link</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  waiting: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  content: {
    alignItems: 'center',
    gap: 24,
    padding: 24,
  },
  // Cameras need dark squares on white, with a white edge.
  paper: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  code: {
    width: 240,
    height: 240,
  },
  text: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
  action: {
    fontSize: 17,
  },
});

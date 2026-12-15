/**
 * The web preview's database.
 *
 * expo-sqlite's web build runs SQLite in a worker and needs cross-origin
 * isolation (see `metro.config.js`). The first synchronous call fails until the
 * worker has finished loading the wasm module, so the provider opens one
 * database through the async API first, closes it, and only then opens the
 * app's synchronous database.
 *
 * If the worker cannot start, for example because the page is served without
 * the cross-origin headers, the app says so instead of pretending to have a
 * garage.
 */
import * as SQLite from 'expo-sqlite';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { systemColors } from '@/lib/system-colors';
import { prepareDb } from './app-db';
import type { Db } from './db';
import { openAppDb } from './db.expo';
import { seedBuiltinEscs } from './escs';
import { StoreProvider } from './store';

// Must match the file `db.expo.ts` opens; the preload has to warm up the same
// database the synchronous API will then use.
const DATABASE_NAME = __DEV__ ? 'pitbox-dev.db' : 'pitbox.db';

export function DataProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const open = async () => {
      try {
        const warmUp = await SQLite.openDatabaseAsync(DATABASE_NAME);

        await warmUp.closeAsync();

        const opened = prepareDb(openAppDb);

        seedBuiltinEscs(opened);

        if (!cancelled) {
          setDb(opened);
        }
      } catch {
        if (!cancelled) {
          setUnavailable(true);
        }
      }
    };

    void open();

    return () => {
      cancelled = true;
    };
  }, []);

  if (unavailable) {
    return (
      <View style={styles.screen}>
        <Text style={styles.title}>Not available on web</Text>
        <Text style={styles.body}>
          The web preview could not open its database. The iPhone app is unaffected.
        </Text>
      </View>
    );
  }

  // The worker is still loading. Rendering nothing avoids a flash of the
  // garage's empty state before the first read.
  if (db === null) {
    return null;
  }

  return <StoreProvider db={db}>{children}</StoreProvider>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: systemColors.systemBackground,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: systemColors.label,
    textAlign: 'center',
  },
  body: {
    marginTop: 4,
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});

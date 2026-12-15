/**
 * Opens the app database for iOS and Android. The browser resolves
 * `data-provider.web.tsx` instead, because expo-sqlite's web build has to load
 * its worker before the first synchronous call.
 */
import { useState, type ReactNode } from 'react';

import { prepareDb } from './app-db';
import type { Db } from './db';
import { openAppDb } from './db.expo';
import { StoreProvider } from './store';

export function DataProvider({ children }: { children: ReactNode }) {
  const [db] = useState<Db>(() => prepareDb(openAppDb));

  return <StoreProvider db={db}>{children}</StoreProvider>;
}

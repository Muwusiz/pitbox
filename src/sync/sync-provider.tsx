/**
 * Keeps the shared garage in sync while the app is open, and holds what the
 * Settings screens need to share, join, invite and leave.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert, AppState } from 'react-native';

import { getRepoDeps } from '@/data/repo';
import {
  becomeOwner,
  buildBase,
  joinGarage,
  leaveGarage,
  resumeSharing,
  startSharing,
} from '@/data/shared-garage';
import { useDataVersion, useDb, useMutate } from '@/data/store';
import { getSharedGarage, type NumberedChange, type SharedGarage } from '@/data/sync';
import { deletePhotoFile } from '@/lib/photo-files';
import {
  alreadyOut,
  createGarage,
  findInviteCode,
  findRecoveryCode,
  garageEnded,
  getTestPass,
  joinWithInvite,
  makeInvite,
  makeRecoveryCode,
  recoverGarage,
  removePerson,
  socketUrl,
  stopSharing,
  SyncError,
  type Credentials,
} from './api';
import { SyncClient, type SyncStatus } from './client';
import { forgetKey, readKey, saveKey, saveRecoveryCode } from './key-store';
import { photoTransfer } from './photo-transfer';
import type { InviteResponse, NewMember } from './protocol';

interface SyncContextValue {
  /** Undefined while the garage is only on this phone. */
  garage: SharedGarage | undefined;
  status: SyncStatus;
  share(name: string, serverPassword: string): Promise<void>;
  join(code: string, name: string, addMine: boolean): Promise<void>;
  /** True when this phone has the garage but not its key, so it can't sync. */
  lostKey: boolean;
  /** Become the garage's owner with its recovery code. */
  recover(text: string, addMine: boolean): Promise<void>;
  /** Earlier recovery codes stop working. Only for the owner. */
  newRecoveryCode(): Promise<string>;
  invite(): Promise<InviteResponse>;
  /** For lib/test-version.ts. Null in every garage but the one that's allowed. */
  testPass(): Promise<string | null>;
  remove(memberId: string): Promise<void>;
  /** Leave, or stop sharing for everyone when this is the owner's phone. */
  leave(): Promise<void>;
}

const OFFLINE: SyncStatus = {
  connection: 'offline',
  waiting: 0,
  photos: 0,
  failedPhotos: 0,
  people: [],
  backup: null,
};

/** Can happen after restoring an iPhone backup: the Keychain key didn't come along. */
const NO_KEY: SyncStatus = { ...OFFLINE, connection: 'refused' };

const SyncContext = createContext<SyncContextValue | null>(null);

export function useSync(): SyncContextValue {
  const value = useContext(SyncContext);

  if (value === null) {
    throw new Error('SyncProvider is missing above this screen.');
  }

  return value;
}

function newKey(): string {
  const { uuid } = getRepoDeps();

  // Two random ids: 244 random bits.
  return `${uuid()}${uuid()}`.replaceAll('-', '');
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const mutate = useMutate();
  const version = useDataVersion();
  const garage = getSharedGarage(db);
  const garageId = garage?.garage_id;
  const memberId = garage?.member_id;
  const key = useMemo(
    // Recovering keeps the garage but makes a new member with a new key.
    () => (garageId === undefined || memberId === undefined ? null : readKey()),
    [garageId, memberId]
  );
  const [status, setStatus] = useState<SyncStatus>(OFFLINE);
  const client = useRef<SyncClient | null>(null);
  // Kept between tries, so a lost answer doesn't make a second garage or person.
  const attempt = useRef<{ garageId: string; memberId: string; key: string } | null>(null);

  useEffect(() => {
    const me = getSharedGarage(db);

    if (garageId === undefined || key === null || !me) {
      return;
    }

    const credentials = { garageId, memberId: me.member_id, key };

    mutate((current) => resumeSharing(current)).forEach(deletePhotoFile);

    const next = new SyncClient({
      db,
      memberKey: key,
      openSocket: () => new WebSocket(socketUrl(garageId)) as never,
      hasEnded: () => garageEnded(garageId),
      files: photoTransfer(credentials),
      mutate,
      onStatus: setStatus,
      onEnded: (why) => {
        forgetKey();
        Alert.alert(
          why === 'stopped' ? 'This garage is no longer shared' : "You're no longer in the shared garage",
          'Its cars stay on this phone as your own garage.'
        );
      },
    });

    client.current = next;
    next.setActive(AppState.currentState !== 'background');

    const listener = AppState.addEventListener('change', (state) => {
      // "inactive" is brief, for example while Control Center is open.
      if (state !== 'inactive') {
        next.setActive(state === 'active');
      }
    });

    return () => {
      listener.remove();
      next.setActive(false);
      client.current = null;
    };
  }, [db, garageId, key, mutate]);

  useEffect(() => {
    client.current?.changed();
  }, [version]);

  const credentials = useCallback((): Credentials => {
    const me = getSharedGarage(db);
    const key = readKey();

    if (!me || key === null) {
      throw new SyncError("You're not in this garage any more.");
    }

    return { garageId: me.garage_id, memberId: me.member_id, key };
  }, [db]);

  const newMember = useCallback((name: string): NewMember => {
    const { uuid } = getRepoDeps();

    attempt.current ??= { garageId: uuid(), memberId: uuid(), key: newKey() };

    return { id: attempt.current.memberId, name: name.trim(), key: attempt.current.key };
  }, []);

  const share = useCallback(
    async (name: string, serverPassword: string) => {
      const member = newMember(name);
      const id = attempt.current?.garageId ?? '';
      const base = buildBase(db);

      await createGarage(id, serverPassword.trim(), member, base);
      saveKey(member.key);
      mutate((current) =>
        startSharing(
          current,
          { garage_id: id, member_id: member.id, member_name: member.name, role: 'owner' },
          base
        )
      );
      attempt.current = null;

      try {
        saveRecoveryCode(id, await makeRecoveryCode({ garageId: id, memberId: member.id, key: member.key }));
      } catch {
        // The garage is shared all the same. Its Recovery code screen can make one.
      }
    },
    [db, mutate, newMember]
  );

  const join = useCallback(
    async (text: string, name: string, addMine: boolean) => {
      const code = findInviteCode(text);

      if (code === null) {
        throw new SyncError("That isn't an invite code.");
      }

      const member = newMember(name);
      const { base, changes } = await joinWithInvite(code, member);

      saveKey(member.key);
      mutate((current) =>
        joinGarage(
          current,
          {
            garage_id: code.split('.')[0],
            member_id: member.id,
            member_name: member.name,
            role: 'member',
          },
          base,
          changes as NumberedChange[],
          addMine
        )
      );
      attempt.current = null;
    },
    [mutate, newMember]
  );

  const newRecoveryCode = useCallback(async () => {
    const who = credentials();
    const code = await makeRecoveryCode(who);

    saveRecoveryCode(who.garageId, code);

    return code;
  }, [credentials]);

  const recover = useCallback(
    async (text: string, addMine: boolean) => {
      const code = findRecoveryCode(text);

      if (code === null) {
        throw new SyncError("That isn't a recovery code.");
      }

      const me = getSharedGarage(db);

      if (me && readKey() !== null) {
        await recoverGarage(code, { who: credentials() });
        saveRecoveryCode(me.garage_id, code);
        mutate((current) => becomeOwner(current));
        return;
      }

      const member = newMember('');
      const found = await recoverGarage(code, { member });

      if (found.promoted) {
        throw new SyncError('Something went wrong on the server. Try again later.');
      }

      saveKey(member.key);
      saveRecoveryCode(found.garageId, code);
      mutate((current) =>
        joinGarage(
          current,
          {
            garage_id: found.garageId,
            member_id: member.id,
            member_name: found.name,
            role: 'owner',
          },
          found.base,
          found.changes as NumberedChange[],
          addMine
        )
      );
      attempt.current = null;
    },
    [credentials, db, mutate, newMember]
  );

  const leave = useCallback(async () => {
    // Without a key the server can't be told, and there's nothing to disconnect.
    if (readKey() === null) {
      mutate((current) => leaveGarage(current));
      return;
    }

    const who = credentials();
    const me = getSharedGarage(db);

    // The server cuts the connection too, which would look like being removed.
    client.current?.setActive(false);

    try {
      await (me?.role === 'owner' ? stopSharing(who) : removePerson(who, who.memberId));
    } catch (error) {
      if (!alreadyOut(error)) {
        client.current?.setActive(true);
        throw error;
      }
    }

    mutate((current) => leaveGarage(current));
    forgetKey();
  }, [credentials, db, mutate]);

  const value = useMemo(
    () => ({
      garage,
      status: garage ? (key === null ? NO_KEY : status) : OFFLINE,
      share,
      join,
      lostKey: garage !== undefined && key === null,
      recover,
      newRecoveryCode,
      invite: async () => makeInvite(credentials()),
      testPass: async () => (garage && key !== null ? getTestPass(credentials()) : null),
      remove: async (memberId: string) => removePerson(credentials(), memberId),
      leave,
    }),
    [credentials, garage, join, key, leave, newRecoveryCode, recover, share, status]
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

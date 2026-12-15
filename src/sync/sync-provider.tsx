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
import { buildBase, joinGarage, leaveGarage, resumeSharing, startSharing } from '@/data/shared-garage';
import { useDataVersion, useDb, useMutate } from '@/data/store';
import { getSharedGarage, type NumberedChange, type SharedGarage } from '@/data/sync';
import { deletePhotoFile } from '@/lib/photo-files';
import {
  createGarage,
  findInviteCode,
  joinWithInvite,
  listGarages,
  makeInvite,
  removePerson,
  replaceOwner,
  socketUrl,
  stopSharing,
  SyncError,
  type Credentials,
} from './api';
import { SyncClient, type SyncStatus } from './client';
import { forgetKey, readKey, saveKey } from './key-store';
import { photoTransfer } from './photo-transfer';
import type { GarageSummary, InviteResponse, NewMember } from './protocol';

interface SyncContextValue {
  /** Undefined while the garage is only on this phone. */
  garage: SharedGarage | undefined;
  status: SyncStatus;
  share(name: string, setupCode: string): Promise<void>;
  join(code: string, name: string, addMine: boolean): Promise<void>;
  /** The garages this setup code can recover. */
  findGarages(setupCode: string): Promise<GarageSummary[]>;
  /** Get the owner back in after the phone lost its key. */
  recover(garage: GarageSummary, setupCode: string, addMine: boolean): Promise<void>;
  invite(): Promise<InviteResponse>;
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
    async (name: string, setupCode: string) => {
      const member = newMember(name);
      const id = attempt.current?.garageId ?? '';
      const base = buildBase(db);

      await createGarage(id, setupCode.trim(), member, base);
      saveKey(member.key);
      mutate((current) =>
        startSharing(
          current,
          { garage_id: id, member_id: member.id, member_name: member.name, role: 'owner' },
          base
        )
      );
      attempt.current = null;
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

  const recover = useCallback(
    async ({ id, people }: GarageSummary, setupCode: string, addMine: boolean) => {
      const member = newMember(people[0] ?? '');
      const { base, changes } = await replaceOwner(id, setupCode.trim(), member);

      saveKey(member.key);
      mutate((current) =>
        joinGarage(
          current,
          { garage_id: id, member_id: member.id, member_name: member.name, role: 'owner' },
          base,
          changes as NumberedChange[],
          addMine
        )
      );
      attempt.current = null;
    },
    [mutate, newMember]
  );

  const leave = useCallback(async () => {
    const who = credentials();
    const me = getSharedGarage(db);

    // The server cuts the connection too, which would look like being removed.
    client.current?.setActive(false);

    try {
      await (me?.role === 'owner' ? stopSharing(who) : removePerson(who, who.memberId));
    } catch (error) {
      client.current?.setActive(true);
      throw error;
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
      findGarages: (setupCode: string) => listGarages(setupCode.trim()),
      recover,
      invite: async () => makeInvite(credentials()),
      remove: async (memberId: string) => removePerson(credentials(), memberId),
      leave,
    }),
    [credentials, garage, join, key, leave, recover, share, status]
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

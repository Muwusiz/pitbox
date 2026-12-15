/**
 * The React side of the data layer.
 *
 * `StoreProvider` receives an open, migrated database and shares it through
 * context. Alongside it the provider keeps the garage it has read: `mutate` runs
 * a repository function, re-reads the cars and stores the new list, so screens
 * always show what SQLite holds instead of a copy that could drift.
 *
 * The database itself is opened by `data-provider` (`.tsx` on the phone,
 * `.web.tsx` in the browser), which keeps this file platform neutral.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { copySources, type CopySource } from './copy';
import type { Db } from './db';
import { getEsc, listEscs, recentEscIds, type Esc } from './escs';
import type { FieldKey } from './fields';
import { coverPhotos, listPhotos, type Photo } from './photos';
import { getPref, type PrefKey } from './prefs';
import { getServo, listServos, type Servo } from './servos';
import { activeSettings, applySettings, readSettings } from './settings';
import { listCars, listTodos, type CarWithValues, type Todo } from './repo';

export type Mutate = <T>(fn: (db: Db) => T) => T;

interface StoreContextValue {
  db: Db;
  /** Bumps after every mutation. */
  revision: number;
  /** Every car in the garage, newest first. */
  cars: CarWithValues[];
  mutate: Mutate;
}

const StoreContext = createContext<StoreContextValue | null>(null);

interface GarageSnapshot {
  revision: number;
  cars: CarWithValues[];
}

export function StoreProvider({ db, children }: { db: Db; children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<GarageSnapshot>(() => {
    // Settings first: display code reads them while the first screen renders.
    applySettings(readSettings(db));

    return { revision: 0, cars: listCars(db) };
  });

  const mutate = useCallback<Mutate>(
    (fn) => {
      const result = fn(db);

      applySettings(readSettings(db));

      setSnapshot((current) => ({ revision: current.revision + 1, cars: listCars(db) }));

      return result;
    },
    [db]
  );

  const value = useMemo(
    () => ({ db, revision: snapshot.revision, cars: snapshot.cars, mutate }),
    [db, snapshot, mutate]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

function useStore(): StoreContextValue {
  const value = useContext(StoreContext);

  if (value === null) {
    throw new Error('DataProvider is missing above this screen.');
  }

  return value;
}

/** Bumps every time something in the database changed. */
export function useDataVersion(): number {
  return useStore().revision;
}

/**
 * The database, for read-only queries during render. The component re-renders
 * after every mutation, so reads stay current. Writes go through `useMutate`.
 */
export function useDb(): Db {
  return useStore().db;
}

/** Run a repository function and refresh the screens that read the data. */
export function useMutate(): Mutate {
  return useStore().mutate;
}

/** Every car in the garage, newest first. */
export function useCars(): CarWithValues[] {
  return useStore().cars;
}

/** One car, or undefined when it does not exist or was deleted. */
export function useCar(id: string): CarWithValues | undefined {
  return useStore().cars.find((car) => car.id === id);
}

/** One car's photos, in order, re-read after every mutation. */
export function usePhotos(carId: string): Photo[] {
  const { db } = useStore();

  return listPhotos(db, carId);
}

/** Every car's cover photo path, keyed by car id. */
export function useCoverPhotos(): Map<string, string> {
  const { db } = useStore();

  return coverPhotos(db, activeSettings.coverPhoto);
}

/** One car's maintenance to-dos, open first then done, re-read after every mutation. */
export function useTodos(carId: string): Todo[] {
  const { db } = useStore();

  return listTodos(db, carId);
}

/** The servo library, re-read after every mutation. */
export function useServos(): Servo[] {
  const { db } = useStore();

  return listServos(db);
}

/** One servo by id (deleted ones included), or undefined. */
export function useServo(id: string | null | undefined): Servo | undefined {
  const { db } = useStore();

  return id ? getServo(db, id) : undefined;
}

/** The ESC library, re-read after every mutation. */
export function useEscs(): Esc[] {
  const { db } = useStore();

  return listEscs(db);
}

/** The ESCs most recently picked for a car, newest first. */
export function useRecentEscs(limit: number): Esc[] {
  const { db } = useStore();

  return recentEscIds(db, limit)
    .map((id) => getEsc(db, id))
    .filter((esc): esc is Esc => esc !== undefined);
}

/** One ESC by id (deleted ones included), or undefined. */
export function useEsc(id: string | null | undefined): Esc | undefined {
  const { db } = useStore();

  return id ? getEsc(db, id) : undefined;
}

/** Other cars with a value for one field, re-read after every mutation. */
export function useCopySources(carId: string, fieldKey: FieldKey): CopySource[] {
  const { db } = useStore();

  return copySources(db, carId, fieldKey);
}

/** A preference's stored text, or null when unset. Change it with `mutate` + `setPref`. */
export function usePref(key: PrefKey): string | null {
  const { db } = useStore();

  return getPref(db, key);
}

/**
 * ESC library: brand + model. Built-in Castle Creations and Hobbywing models
 * are seeded on startup; the user can add their own.
 * Cars point at an ESC through the `esc_id` car value.
 *
 * CONTRACT (fixed by the reviewer; other code is written against these
 * signatures, so don't change them): the M3 data worker fills in the bodies.
 */
import type { Db } from './db';
import type { CarRef } from './servos';

export interface Esc {
  id: string;
  brand: string | null;
  model: string | null;
  builtin: boolean;
  created_at: string;
  deleted_at: string | null;
}

export interface EscInput {
  brand: string;
  model: string;
}

/** Brand or model needed; no duplicate brand + model among non-deleted ESCs. */
export function evaluateEscInput(
  db: Db,
  input: EscInput,
  editingId?: string
): { ok: true } | { ok: false; error: string } {
  void db;
  void input;
  void editingId;
  throw new Error('evaluateEscInput: not implemented yet');
}

export function addEsc(db: Db, input: EscInput): Esc {
  void db;
  void input;
  throw new Error('addEsc: not implemented yet');
}

/** Only for the user's own ESCs; throws for built-in ones. */
export function updateEsc(db: Db, escId: string, input: EscInput): Esc {
  void db;
  void escId;
  void input;
  throw new Error('updateEsc: not implemented yet');
}

/** Soft delete, only for the user's own ESCs; throws for built-in ones. */
export function deleteEsc(db: Db, escId: string): Esc {
  void db;
  void escId;
  throw new Error('deleteEsc: not implemented yet');
}

/** Non-deleted ESCs, sorted by brand then model (case-insensitive). */
export function listEscs(db: Db): Esc[] {
  void db;
  return [];
}

/** Any ESC by id, deleted ones included. */
export function getEsc(db: Db, escId: string): Esc | undefined {
  void db;
  void escId;
  return undefined;
}

/** Non-deleted cars whose `esc_id` is this ESC, sorted by name. */
export function carsUsingEsc(db: Db, escId: string): CarRef[] {
  void db;
  void escId;
  return [];
}

/**
 * Insert any built-in ESC from the catalog that isn't in the table yet
 * (matched on brand + model, builtin = 1). Safe to run on every start.
 */
export function seedBuiltinEscs(db: Db): void {
  void db;
}

/** "Castle Creations Mamba X", or just the brand or model when one is missing. */
export function escLabel(esc: Pick<Esc, 'brand' | 'model'>): string {
  return [esc.brand, esc.model].filter((part) => part && part.trim() !== '').join(' ');
}

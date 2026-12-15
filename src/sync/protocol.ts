/**
 * What the app and the sync server say to each other. The server imports the
 * types from here, so this file can't import anything that only runs in the app.
 */

/** A history row as it travels between phones. */
export interface WireChange {
  id: string;
  car_id: string | null;
  kind: string;
  target: string;
  target_id: string | null;
  field_key: string | null;
  old_value: string | null;
  new_value: string | null;
  undoes_id: string | null;
  changed_at: string;
  author: string | null;
  detail: string | null;
}

export interface WireNumberedChange {
  seq: number;
  change: WireChange;
}

export type Role = 'owner' | 'member';

export interface Person {
  id: string;
  name: string;
  role: Role;
}

export interface BackupStatus {
  /** When the last backup to GitHub finished, or null if there hasn't been one. */
  at: string | null;
  /** True when the newest try failed. */
  failed: boolean;
}

export type ClientMessage =
  | { type: 'hello'; member: string; key: string; after: number }
  | { type: 'push'; changes: WireChange[] };

export type ServerMessage =
  | {
      type: 'welcome';
      /** The server's clock, in milliseconds. */
      now: number;
      /** The newest change the server has. */
      latest: number;
      people: Person[];
      /** Ids of the photos the server has the file for. */
      photos: string[];
      /** Null when backups aren't set up. */
      backup: BackupStatus | null;
    }
  | { type: 'changes'; changes: WireNumberedChange[] }
  | { type: 'people'; people: Person[] }
  | { type: 'photo'; id: string };

export interface NewMember {
  id: string;
  name: string;
  key: string;
}

export interface CreateRequest {
  member: NewMember;
  /** The garage as an export without photo files. */
  base: unknown;
}

export interface JoinRequest {
  member: NewMember;
  invite: string;
}

export interface JoinResponse {
  base: unknown;
  changes: WireNumberedChange[];
}

/** An owner taking their place again on a phone that lost its key. */
export interface RecoverRequest {
  /** With the old owner's name. */
  member: NewMember;
}

/** One garage in the list that the setup code opens. */
export interface GarageSummary {
  id: string;
  /** Everyone's name, the owner first. */
  people: string[];
  changedAt: string;
}

export interface GarageList {
  garages: GarageSummary[];
}

export interface InviteResponse {
  code: string;
  expiresAt: string;
}

/** Sent as text to keep the connection open; the server answers without waking up. */
export const PING = 'ping';
export const PONG = 'pong';

export const MAX_PUSH = 100;

/** Why the server closed the connection. */
export const CLOSE = {
  badMessage: 4000,
  /** Removed from the garage, or the key was never right. */
  notMember: 4001,
  /** The owner stopped sharing. */
  ended: 4004,
  tooFast: 4008,
} as const;

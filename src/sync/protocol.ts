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

/**
 * Sent with a recovery code. With a key of someone in the garage they become the
 * owner; without one, `member` takes the owner's place and gets the garage.
 */
export interface RecoverRequest {
  code: string;
  /** Without a name, because a new phone doesn't know it. */
  member?: Omit<NewMember, 'name'>;
}

export type RecoverResponse =
  | { promoted: true }
  | (JoinResponse & { promoted?: undefined; garageId: string; name: string });

export interface RecoveryCodeResponse {
  code: string;
}

/** One garage in the list that the server password opens. Only Pitbox 0.2.1 asks for it. */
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

/** Sent from Settings. It doesn't say who sent it or what garage they're in. */
export interface Report {
  /** Made by the phone, so sending again after a lost answer doesn't repeat it. */
  id: string;
  kind: 'problem' | 'idea';
  text: string;
  /** The Pitbox version, such as "0.2.8 (11)". */
  app: string;
  /** Such as "iOS 26.1". */
  system: string;
}

/** For whoever runs the server. */
export interface ReportList {
  reports: (Report & { number: number; sent_at: string })[];
}

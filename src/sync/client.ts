/**
 * The live connection to a shared garage. Sends this phone's changes, takes in
 * everyone else's and moves photo files, and starts over whenever the
 * connection drops. Everything it needs to remember is in the database, so it
 * can stop at any moment.
 */
import type { Db } from '../data/db';
import { leaveGarage } from '../data/shared-garage';
import { changeClock } from '../data/repo';
import {
  countPendingChanges,
  getSharedGarage,
  pendingChanges,
  receiveChanges,
  type NumberedChange,
} from '../data/sync';
import {
  CLOSE,
  MAX_PUSH,
  PING,
  PONG,
  type BackupStatus,
  type ClientMessage,
  type Person,
  type ServerMessage,
} from './protocol';

export interface Socket {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: (() => void) | null;
  send(text: string): void;
  close(): void;
}

export interface PhotoFiles {
  has(path: string): boolean;
  upload(photoId: string, path: string): Promise<void>;
  download(photoId: string, path: string): Promise<void>;
  remove(path: string): void;
}

export interface SyncStatus {
  /** `refused` means the server didn't understand this app, so it stopped trying. */
  connection: 'connecting' | 'online' | 'offline' | 'refused';
  /** Changes the server doesn't have yet. */
  waiting: number;
  /** Photos still to send or fetch, the failed ones included. */
  photos: number;
  /** Photos that failed and will be tried again. */
  failedPhotos: number;
  people: Person[];
  backup: BackupStatus | null;
}

export interface SyncClientOptions {
  db: Db;
  memberKey: string;
  openSocket: () => Socket;
  /** Ask whether sharing has stopped, when the connection won't open. */
  hasEnded: () => Promise<boolean>;
  files: PhotoFiles;
  /** Write to the database and refresh the screens. */
  mutate: <T>(fn: (db: Db) => T) => T;
  onStatus: (status: SyncStatus) => void;
  /** The garage is this phone's own again. */
  onEnded: (why: 'removed' | 'stopped') => void;
}

const PING_MS = 25_000;
const ANSWER_MS = 10_000;
const MAX_RETRY_MS = 30_000;
const PHOTO_RETRY_MS = 30_000;
const MAX_PHOTO_RETRY_MS = 300_000;

export class SyncClient {
  private socket: Socket | null = null;
  private status: SyncStatus = {
    connection: 'offline',
    waiting: 0,
    photos: 0,
    failedPhotos: 0,
    people: [],
    backup: null,
  };
  private active = false;
  /** Whether the current connection got as far as opening. */
  private opened = false;
  private attempts = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setTimeout> | undefined;
  private photoTimer: ReturnType<typeof setTimeout> | undefined;
  private photoAttempts = 0;
  private sent = new Set<string>();
  private onServer = new Set<string>();
  private failedPhotos = new Set<string>();
  private movingPhotos = false;

  constructor(private readonly options: SyncClientOptions) {}

  /** Connect while the app is open, and stop when it goes to the background. */
  setActive(active: boolean): void {
    if (active === this.active) {
      return;
    }

    this.active = active;
    this.attempts = 0;

    if (active) {
      this.connect();
    } else {
      this.drop();
      this.report({ connection: 'offline' });
    }
  }

  /** Something on this phone changed. */
  changed(): void {
    this.report({});
    this.push();
    void this.movePhotos();
  }

  private connect(): void {
    this.drop();
    this.opened = false;
    this.report({ connection: 'connecting' });

    const socket = this.options.openSocket();

    this.socket = socket;
    this.expectAnswer();

    socket.onopen = () => {
      if (this.socket === socket) {
        this.opened = true;
      }

      const garage = getSharedGarage(this.options.db);

      if (garage && this.socket === socket) {
        this.send({
          type: 'hello',
          member: garage.member_id,
          key: this.options.memberKey,
          after: garage.last_seq,
        });
      }
    };
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket) {
        return;
      }

      this.waitToPing();

      if (typeof data === 'string' && data !== PONG) {
        try {
          this.receive(JSON.parse(data) as ServerMessage);
        } catch (error) {
          // Trying again would fail the same way. Nothing was saved or lost.
          console.warn('Sync stopped', error);
          this.closed(CLOSE.badMessage);
        }
      }
    };
    // A close always follows an error.
    socket.onerror = () => {};
    socket.onclose = ({ code }) => {
      if (this.socket === socket) {
        this.closed(code);
      }
    };
  }

  private receive(message: ServerMessage): void {
    const { db, mutate, files } = this.options;

    switch (message.type) {
      case 'welcome':
        changeClock().follow(message.now);
        this.attempts = 0;
        this.sent.clear();
        this.failedPhotos.clear();
        this.photoAttempts = 0;
        this.onServer = new Set(message.photos);
        this.report({ connection: 'online', people: message.people, backup: message.backup });
        this.push();
        void this.movePhotos();
        break;
      case 'changes': {
        const removed = mutate(() => receiveChanges(db, message.changes as NumberedChange[]));

        removed.forEach((path) => files.remove(path));
        message.changes.forEach(({ change }) => this.sent.delete(change.id));
        this.report({});
        this.push();
        void this.movePhotos();
        break;
      }
      case 'people':
        this.report({ people: message.people });
        break;
      case 'photo':
        this.onServer.add(message.id);
        void this.movePhotos();
        break;
    }
  }

  /** One batch at a time: the next one goes when the server has numbered this one. */
  private push(): void {
    if (this.status.connection !== 'online' || this.sent.size > 0) {
      return;
    }

    const changes = pendingChanges(this.options.db, MAX_PUSH);

    if (changes.length > 0) {
      this.sent = new Set(changes.map((change) => change.id));
      this.send({ type: 'push', changes });
    }
  }

  private send(message: ClientMessage): void {
    this.socket?.send(JSON.stringify(message));
  }

  private closed(code: number): void {
    this.drop();

    if (code === CLOSE.notMember || code === CLOSE.ended) {
      this.end(code === CLOSE.ended ? 'stopped' : 'removed');
      return;
    }

    if (code === CLOSE.badMessage) {
      this.active = false;
      this.report({ connection: 'refused' });
      return;
    }

    this.report({ connection: 'offline' });

    if (this.active) {
      const wait = Math.min(MAX_RETRY_MS, 1000 * 2 ** this.attempts);

      this.attempts += 1;
      this.retryTimer = setTimeout(() => this.connect(), wait);

      if (!this.opened) {
        void this.checkEnded();
      }
    }
  }

  private async checkEnded(): Promise<void> {
    const ended = await this.options.hasEnded();

    if (ended && this.active) {
      this.drop();
      this.end('stopped');
    }
  }

  private end(why: 'removed' | 'stopped'): void {
    this.active = false;
    this.options.mutate((db) => leaveGarage(db));
    this.options.onEnded(why);
  }

  private drop(): void {
    const socket = this.socket;

    clearTimeout(this.retryTimer);
    clearTimeout(this.pingTimer);
    clearTimeout(this.photoTimer);
    this.photoTimer = undefined;
    this.socket = null;
    this.sent.clear();
    socket?.close();
  }

  /** A connection can die without closing, for example when leaving Wi-Fi. */
  private expectAnswer(): void {
    clearTimeout(this.pingTimer);
    this.pingTimer = setTimeout(() => this.closed(0), ANSWER_MS);
  }

  private waitToPing(): void {
    clearTimeout(this.pingTimer);
    this.pingTimer = setTimeout(() => {
      this.socket?.send(PING);
      this.expectAnswer();
    }, PING_MS);
  }

  private report(change: Partial<SyncStatus>): void {
    const photos = this.photosToMove();

    this.status = {
      ...this.status,
      ...change,
      waiting: countPendingChanges(this.options.db),
      photos: photos.length,
      failedPhotos: photos.filter((photo) => this.failedPhotos.has(photo.id)).length,
    };
    this.options.onStatus(this.status);
  }

  /* ------------------------------------- Photos ------------------------------------- */

  /** Files the server is missing and files this phone is missing. */
  private photosToMove(): { id: string; file_path: string; up: boolean }[] {
    return this.options.db
      .all<{ id: string; file_path: string }>(
        'SELECT id, file_path FROM photos WHERE deleted_at IS NULL ORDER BY created_at ASC, id ASC'
      )
      .map((photo) => ({ ...photo, up: this.options.files.has(photo.file_path) }))
      .filter((photo) => photo.up !== this.onServer.has(photo.id));
  }

  private async movePhotos(): Promise<void> {
    if (this.movingPhotos) {
      return;
    }

    this.movingPhotos = true;

    try {
      while (this.status.connection === 'online') {
        const photo = this.photosToMove().find(({ id }) => !this.failedPhotos.has(id));

        if (!photo) {
          break;
        }

        try {
          if (photo.up) {
            await this.options.files.upload(photo.id, photo.file_path);
            this.onServer.add(photo.id);
          } else {
            await this.options.files.download(photo.id, photo.file_path);
            // Nothing changed in the database, but screens can show the file now.
            this.options.mutate(() => undefined);
          }
        } catch {
          this.failedPhotos.add(photo.id);
        }

        this.report({});
      }
    } finally {
      this.movingPhotos = false;
    }

    this.retryPhotosLater();
  }

  /** A photo can fail while the connection stays up, so waiting for a new one isn't enough. */
  private retryPhotosLater(): void {
    if (
      this.photoTimer !== undefined ||
      this.status.connection !== 'online' ||
      this.status.failedPhotos === 0
    ) {
      return;
    }

    const wait = Math.min(MAX_PHOTO_RETRY_MS, PHOTO_RETRY_MS * 2 ** this.photoAttempts);

    this.photoAttempts += 1;
    this.photoTimer = setTimeout(() => {
      this.photoTimer = undefined;
      this.failedPhotos.clear();
      void this.movePhotos();
    }, wait);
  }
}

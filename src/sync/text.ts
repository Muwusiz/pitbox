import { formatHistoryDate } from '../data/history';
import type { SyncStatus } from './client';

export const MAX_NAME_LENGTH = 40;

function count(number: number, one: string, many: string): string {
  return `${number} ${number === 1 ? one : many}`;
}

/** The Status row in Settings. */
export function statusText({ connection, waiting, photos }: SyncStatus): string {
  const changes = count(waiting, 'change', 'changes');

  switch (connection) {
    case 'refused':
      return 'Not syncing';
    case 'connecting':
      return 'Connecting';
    case 'offline':
      return waiting > 0 ? `Offline, ${changes} waiting` : 'Offline';
    case 'online':
      if (waiting > 0) {
        return `${changes} waiting`;
      }

      return photos > 0 ? `${count(photos, 'photo', 'photos')} to go` : 'Up to date';
  }
}

/** Below the shared garage rows in Settings. */
export function garageFooter({ connection, backup }: SyncStatus): string {
  if (connection === 'refused') {
    return "Update Pitbox if you can. If that doesn't help, leave the garage and join again.";
  }

  if (backup?.failed) {
    return 'The last backup to GitHub failed. The GitHub key may have expired.';
  }

  if (backup?.at) {
    return `Last backup ${formatHistoryDate(backup.at)}`;
  }

  return 'Changes sync while Pitbox is open.';
}

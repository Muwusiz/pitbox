import { formatHistoryDate } from '../data/history';
import type { SyncStatus } from './client';

export const MAX_NAME_LENGTH = 40;

function count(number: number, one: string, many: string): string {
  return `${number} ${number === 1 ? one : many}`;
}

/** The Status row in Settings. */
export function statusText({ connection, waiting, photos, failedPhotos }: SyncStatus): string {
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

      if (failedPhotos > 0) {
        return `${count(failedPhotos, 'photo', 'photos')} not synced`;
      }

      return photos > 0 ? `${count(photos, 'photo', 'photos')} to go` : 'Up to date';
  }
}

/** Below the shared garage rows in Settings. */
export function garageFooter({ connection, failedPhotos, backup }: SyncStatus, isOwner: boolean): string {
  if (connection === 'refused') {
    if (isOwner) {
      return "Update Pitbox if you can. If that doesn't help, use your recovery code, or leave the garage and ask for an invite.";
    }

    return "Update Pitbox if you can. If that doesn't help, leave the garage and join again.";
  }

  if (connection === 'online' && failedPhotos > 0) {
    return 'Pitbox keeps trying while it\'s open. If this stays, the garage may be out of room for photos.';
  }

  if (backup?.failed) {
    return 'The last backup to GitHub failed. The GitHub key may have expired.';
  }

  if (backup?.at) {
    return `Last backup ${formatHistoryDate(backup.at)}`;
  }

  return 'Changes sync while Pitbox is open.';
}

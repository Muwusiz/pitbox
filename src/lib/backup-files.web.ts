/** File name for an export: Pitbox YYYY-MM-DD.json, on the browser's local day. */
function backupFileName(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `Pitbox ${year}-${month}-${day}.json`;
}

/** Download the backup JSON through a temporary blob link. */
export async function exportBackup(json: string): Promise<boolean> {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = backupFileName(new Date());
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 0);

  return true;
}

/** Open a file input and return the chosen file's text, or null when cancelled. */
export function pickBackup(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    let settled = false;

    const finish = (value: string | null) => {
      if (settled) {
        return;
      }

      settled = true;
      input.remove();
      resolve(value);
    };

    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files?.[0];

      if (!file) {
        finish(null);
        return;
      }

      file.text().then(
        (text) => finish(text),
        () => finish(null)
      );
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Photos are kept in memory on web, not as files. */
export function readPhotoBase64(_relativePath: string): string | null {
  return null;
}

/** Photos are kept in memory on web, not as files. */
export function writePhotoBase64(_relativePath: string, _base64: string): void {}

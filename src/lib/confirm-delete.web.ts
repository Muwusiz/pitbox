/**
 * Ask twice before a car is deleted. The browser has no native alert with buttons, so
 * this uses the browser's own confirmation dialog.
 */
export function confirmDeleteCar(name: string, onConfirm: () => void): void {
  const confirmed =
    window.confirm(`Delete ${name}?\n\nYou can restore it from Recently Deleted in Settings.`) &&
    window.confirm(`Are you sure? ${name} will be deleted.`);

  if (confirmed) {
    onConfirm();
  }
}

export function confirmDeletePhoto(onConfirm: () => void): void {
  if (window.confirm('Delete this photo?')) {
    onConfirm();
  }
}

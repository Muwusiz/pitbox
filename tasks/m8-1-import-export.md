# M8-1: Export and import

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 "Import and export", "Settings", §4 "Data and durability"), all of `planning/STYLE.md` (§6 for any text), `src/data/schema.ts` (every table; `prefs` is never exported), `src/data/db.ts`, `src/data/migrate.ts`, `src/data/prefs.ts`, `src/data/escs.ts` (`seedBuiltinEscs`; built-in ESC ids are random per phone), `src/data/photos.ts`, `src/lib/photo-files.ts` / `.web.ts`, `src/data/store.tsx` (`useMutate`, `usePref`), `src/components/settings-form.ios.tsx` / `.tsx`, and the `File` API in `node_modules/expo-file-system/build/File.d.ts` (`File.pickFileAsync`, `base64()`, `write`, `text()`).

**Two other workers run at the same time** on "Copy from…" (edit sheet, ESC picker) and the garage list (search, reorder). Don't touch `edit-field-form*`, `esc-picker*`, `garage-list*`, `src/app/(garage)/index.tsx`, `copy*` or `garage-search*`.

## Goal
Settings can export everything into one file and share it, and import that file back, choosing each time to **replace** what's on the phone or **merge** with it. Deleting the app, reinstalling and importing brings everything back, photos included.

## Do
1. **Data, pure and tested:** new `src/data/backup.ts`.
   - `buildBackup(db, readPhoto: (relativePath) => string | null): Backup` returns a JSON-serialisable object:
     `{ format: 'pitbox-backup', version: 1, schemaVersion, exportedAt, tables: { cars, photos, car_values, maintenance, servos, servo_ratings, escs, history }, photoFiles: { [relativePath]: base64 } }`.
     Include every row, soft-deleted ones and history too. `readPhoto` returns base64, or null when a file is missing (skip it).
   - `parseBackup(text: string): Backup` validates the shape and throws `Error` with a plain message for bad files: "This isn't a Pitbox backup." and, when `schemaVersion` is newer than this app's `latestVersion`, "This backup is from a newer version of Pitbox. Update the app first."
   - `applyBackup(db, backup, mode: 'replace' | 'merge', writePhoto: (relativePath, base64) => void): ImportSummary`, where `ImportSummary = { cars: number; photos: number }` counts what was added. It runs in one transaction.
     - **replace:** delete every row in the 8 tables (not `prefs`), insert the backup's rows, write every photo file.
     - **merge:** insert rows whose primary key isn't on the phone yet (`INSERT OR IGNORE`). Existing rows win.
     - **Built-in ESCs** match by brand + model, not id. An imported built-in that matches a local one maps to the local id, and every imported `car_values` row with `field_key = 'esc_id'` that points at it is rewritten to the local id. History rows keep their text as they are.
     - Photo files are written only for photo rows that were inserted.
   - Write `src/data/backup.test.ts` (Node SQLite test db, like the other tests):
     - a round trip into an empty db;
     - replace wipes old data;
     - merge keeps existing rows and adds new ones;
     - built-in ESC id remapping;
     - a bad file and a too-new file are rejected;
     - `prefs` is untouched.
2. **Files:** new `src/lib/backup-files.ts` (phone) and `.web.ts`.
   - Phone:
     - `exportBackup(json: string): Promise<void>` writes `Pitbox YYYY-MM-DD.json` to `Paths.cache` and opens the share sheet with React Native's `Share.share({ url: file.uri })`. No new packages.
     - `pickBackup(): Promise<string | null>` uses `File.pickFileAsync` with JSON mime types and returns the text, or null if cancelled.
     - Photo helpers `readPhotoBase64(relativePath)` and `writePhotoBase64(relativePath, base64)` read and write under the app's documents folder, the same place `photo-files.ts` uses.
   - Web: download through a Blob link, pick through an `<input type="file">`. Photos aren't real files on web: `readPhotoBase64` returns null, and writing does nothing.
3. **Settings screen** (`settings-form.ios.tsx` and `.tsx`): a new "Data" section above About, with two rows, "Export data" and "Import data", and a footer: "Last exported 15 Dec 2026", or "Not exported yet. Deleting the app deletes its data, so export now and then."
   - **Export:** builds the backup, shares it, then sets the `last_export_at` pref (ISO time) through `mutate`. If the share sheet is cancelled, still count it as exported; the file was made.
   - **Import:** picks a file, parses it (on error: an alert with the message), then a native action sheet/alert: title "Import backup?", message "From [date]: N cars.", buttons "Merge", "Replace…", "Cancel".
     - "Replace…" asks again (destructive): "Replace everything on this phone? Cars, photos and history on this phone are deleted and replaced by the backup."
     - After applying, run `seedBuiltinEscs`, refresh the store (the apply runs inside `mutate`) and show "Imported N cars."
   - Phone UI: SwiftUI `Button` rows in the existing `Form`, like the Libraries rows. No `Menu` in rows.

## Don't
- Don't change `schema.ts`, `repo.ts`, `escs.ts` or `photos.ts`. Read their tables with SQL in `backup.ts`.
- Don't add packages.
- Don't export `prefs`.
- Keep the Libraries and About sections as they are.

## Checks
`npm test`, `npx tsc --noEmit`, `npm run lint`. Don't run `expo export`.

## Report
End with:
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: one line per file — path — what changed.
COMMANDS RUN: each command — exit code — key output.
DEVIATIONS: or "none".
OPEN ISSUES: or "none".

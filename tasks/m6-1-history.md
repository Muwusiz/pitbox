# M6-1: Revision history, undo and restoring deleted cars

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 "Revision history"), all of `planning/STYLE.md` (§6 for every string), `src/data/repo.ts` (`HistoryEntry`, `carHistory`, `undo`, `restoreCar`, `listDeletedCars`, `writeHistory`), `src/data/servos.ts` and `src/data/escs.ts` (how they serialize history values), `src/data/photos.ts`, `src/data/display.ts` (`fieldLabel`, `formatFieldValue`), `src/data/store.tsx`, `src/components/car-details.ios.tsx` / `.tsx` (the car's toolbar menu), `src/app/(garage)/_layout.tsx` and `src/app/(settings)/_layout.tsx`.

**Other workers may still be running** on the edit sheet, the ESC picker, the garage list and the Settings screen. Don't touch `edit-field-form*`, `esc-picker*`, `garage-list*`, `src/app/(garage)/index.tsx`, `settings-form*`, `copy*`, `garage-search*` or `backup*`.

## Goal
Each car has a History screen listing every change, newest first, and any change can be undone. Deleted cars can be found and restored.

## Do
1. **Undo for library changes** (`repo.ts`): `undo` throws for `servo` and `esc` targets today. Make undo work for create, edit and delete of servos and ESCs, using the values their history rows store.
   - Undoing a create soft-deletes the item.
   - Undoing a delete clears `deleted_at`.
   - Undoing an edit puts back the old brand, model and ratings.
   - It writes an `undo` entry like the other targets. Read `servos.ts`/`escs.ts` for the serialized JSON. If they don't store enough to restore servo ratings, change what `servos.ts` writes; that's allowed for this one purpose.
   - Add tests in `repo.test.ts` (or the servo/ESC test files).
2. **Timeline data:** new `src/data/history.ts`.
   - `carTimeline(db, carId): HistoryEntry[]` returns the car's own entries plus library entries (`target` `servo`/`esc`, `car_id` null) for the servo and ESC this car uses now, newest first.
   - `describeEntry(db, entry): { title: string; detail: string | null }` gives plain, specific text. Examples:
     - "Pinion" / "16 → 17 T"
     - "Cell count" / "4S → 6S"
     - "ESC" / "Hobbywing EzRun MAX10 G2" (resolve ids to labels)
     - "Added photo"
     - "Deleted photo"
     - "Added to-do" / the text
     - "Ticked off to-do" / the text
     - "Renamed" / "Talion → talion"
     - "Created car"
     - "Deleted car"
     - "Restored car"
     - "Moved in garage"
     - "Edited servo" / "Savox SB-2290SG"
     - "Undid: Pinion" / "17 → 16 T"
   - Values use `formatFieldValue` with display units. An empty side shows "none", e.g. "none → 2050 kV".
   - Write `src/data/history.test.ts`.
3. **History screen:** route `src/app/(garage)/car/[id]/history.tsx`, a pushed screen titled "History" and registered in `(garage)/_layout.tsx`. Components `history-list.ios.tsx` / `.tsx`.
   - On the phone it's a SwiftUI `List`, grouped in Sections by day ("Today", "Yesterday", "12 Dec 2026"). Each row shows the title, the detail in secondary text and the time on the trailing side.
   - Swipe a row (trailing) for "Undo". It runs `undo` inside `mutate`. If undo throws, show an alert with the message.
   - Empty state: "No changes yet."
   - Open it from the car screen: add "History" (SF Symbol `clock.arrow.circlepath`) to the car's existing toolbar menu in `car-details.ios.tsx` / `.tsx`, above the destructive item.
4. **Recently deleted cars:** route `src/app/(settings)/deleted.tsx`, a pushed screen titled "Recently Deleted" and registered in `(settings)/_layout.tsx`. Components `deleted-cars.ios.tsx` / `.tsx` list `listDeletedCars` with the name and "Deleted 12 Dec 2026". Each row has a "Restore" swipe action and a tap that asks "Restore [name]?". Empty state: "No deleted cars."
   - Don't add the Settings row that opens it; the reviewer wires that in `settings-form`.
   - Don't edit `store.tsx` (another worker may be in it). Read through `useMutate()`: run the read function inside `mutate`, which is fine for reads. Re-reads on changes happen because `useDataVersion()` changes; call it in the component so it re-renders.

## Don't
- Don't change `schema.ts`.
- Don't add packages.
- No SwiftUI `Menu` inside List rows.
- Keep the photo gallery, steppers, Maintenance section and pickers on the car screen as they are.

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

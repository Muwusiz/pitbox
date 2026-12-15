# M7-1: Garage search and drag to reorder

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 "Garage list"), all of `planning/STYLE.md`, `src/data/repo.ts` (`listCars`, `moveCar`, `CarWithValues`), `src/data/escs.ts` (`escLabel`, `getEsc`), `src/data/store.tsx`, `src/app/(garage)/index.tsx`, `src/app/(garage)/_layout.tsx`, `src/components/garage-list.ios.tsx` / `.tsx`, and `src/components/esc-library.ios.tsx` (it already uses the native header search bar: copy that pattern).

**Two other workers run at the same time** on "Copy from…" (edit sheet, ESC picker, new `copy.ts`) and import/export (Settings files, `backup*`). Don't touch `edit-field-form*`, `esc-picker*`, `settings-form*`, `copy*` or `backup*`.

## Goal
On the garage screen you can find a car by name, motor or ESC, and drag cars to arrange the list. The order is kept.

## Do
1. **Data:** new `src/data/garage-search.ts` with
   `filterCars(cars: CarWithValues[], query: string, escLabelFor: (escId: string) => string | null): CarWithValues[]`.
   - It matches case-insensitively and ignores surrounding spaces. A car matches when its name, its `motor` value, its `motor_size` value or its ESC's label contains the query. An empty query returns every car, in order.
   - Write `src/data/garage-search.test.ts`.
2. **Search** (phone and web): the garage screen gets the native header search field through `headerSearchBarOptions` (placeholder "Search", `hideWhenScrolling: false`), set with `<Stack.Screen options={...} />` from the garage screen. It filters the list with `filterCars`.
   - When nothing matches, show "No cars match" in secondary text in place of the list.
   - Don't show the search field while the garage is empty.
3. **Reorder** (phone): `List.ForEach` takes `onMove(sourceIndices, destination)`. Use it to call `moveCar(db, carId, beforeCarId)` inside `mutate`:
   - `beforeCarId` is the car that ends up right after the moved one, or null at the end.
   - Moving works only when the search is empty; while searching, don't pass `onMove`.
   - Keep the existing swipe-to-delete.
   - Check `node_modules/@expo/ui` for the exact `onMove` semantics (SwiftUI's `destination` is the index before the move). Write a small pure helper for the index-to-`beforeCarId` mapping in `garage-search.ts` (`moveTarget(ids, sourceIndex, destination)`) with tests.
4. **Web:** search only. No drag on web.

## Don't
- Don't change `repo.ts`, `schema.ts` or `store.tsx`.
- Don't add packages.
- Keep the floating Add car button, the cover thumbnails and the row stats as they are.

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

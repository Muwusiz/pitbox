# M4-1: "Copy from…" another car

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 "Copy from another car"), all of `planning/STYLE.md`, `src/data/fields.ts`, `src/data/repo.ts` (`listCars`, `setValue`, `CarWithValues`), `src/data/display.ts` (`formatFieldValue`, `fieldLabel`), `src/data/edit.ts` (`editorFieldKey`, `editKindForField`), `src/data/escs.ts` (`carsUsingEsc`, `escLabel`), `src/data/store.tsx`, `src/components/edit-field-form.ios.tsx` / `.tsx`, `src/components/esc-picker.ios.tsx` / `.tsx`, and `src/app/(garage)/car/[id]/edit/[field].tsx`.

**Two other workers run at the same time** on garage search (garage list files) and import/export (Settings files, a new `backup` module). Don't touch their files: `garage-list*`, `src/app/(garage)/index.tsx`, `settings-form*`, anything named `backup*`.

## Goal
When you edit a field on one car, you can copy that field's value from another car instead of retyping it.

## Do
1. **Data:** new `src/data/copy.ts` with
   `copySources(db: Db, carId: string, fieldKey: FieldKey): CopySource[]`, where
   `CopySource = { carId: string; carName: string; value: string }`.
   - It lists the other non-deleted cars that have a non-empty stored value for `fieldKey`, sorted by name (case-insensitive), excluding `carId`.
   - It returns nothing for calculated fields and for `best_speed_date`.
   - For `best_speed_kmh`, it also returns the date: use `CopySource & { date?: string }` and fill `date` from `best_speed_date`.

   Write `src/data/copy.test.ts`, covering ordering, excluded deleted cars, excluding the car itself, empty values and best speed with a date.
2. **Edit sheet** (`edit-field-form.ios.tsx` and `.tsx`): under the editor's section(s), add a Section titled "Copy from another car" when `copySources` returns anything.
   - Each row shows the car name and, in secondary text on the trailing side, the value formatted with `formatFieldValue` (value + unit). Example: "talion" … "2050 kV".
   - Tapping a row sets the value through `setValue` inside `mutate` (best speed sets both `best_speed_kmh` and `best_speed_date`) and closes the sheet, the same way Save does.
   - Phone: a plain SwiftUI `Button` per row with an `HStack` (`Text`, `Spacer`, secondary `Text`), `buttonStyle('plain')`, full-row `contentShape`. No `Menu`.
   - Use the store to read: `useStore` isn't exported, so call `useMutate()` and run `copySources` inside `mutate`. That doesn't write anything; it's fine for a read. Or add a `useCopySources(carId, fieldKey)` hook to `store.tsx`; that's the only change allowed there.
3. **ESC picker** (`esc-picker.ios.tsx` and `.tsx`): rows of ESCs that other cars use get a secondary line, "Used by talion, limitless", like the servo picker already has. Use `carsUsingEsc`, excluding this car. This is "take the one another car uses" for ESCs.

## Don't
- Don't change `setValue`, `fields.ts`, `schema.ts`, `escs.ts` or `servos.ts`.
- Don't add packages.
- Keep the edit sheet's existing editors, Save, Clear and hint footers working as they are.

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

# M3-3: Pick a servo and an ESC for a car

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 the ESC and Servo rows of the car screen table, "Servo library", "ESC library", §3 screen 4 "Pick servo / Pick ESC"), all of `planning/STYLE.md`, `src/data/fields.ts` (`esc_id` and `servo_id` are `kind: 'ref'` car values), `src/data/servos.ts`, `src/data/escs.ts`, `src/data/store.tsx` (`useServos`, `useServo`, `useEscs`, `useEsc`), `src/data/repo.ts` (`setValue`), `src/data/display.ts`, `src/data/edit.ts` (ref fields are excluded from the normal editor), `src/components/car-details.ios.tsx` / `.tsx`, `src/components/add-details-list.ios.tsx`, and `src/app/(garage)/_layout.tsx`.

**Two other workers run at the same time.**
- One implements the data functions in `servos.ts` / `escs.ts`. Until it's done they return empty lists or throw. Build against the signatures; don't edit them.
- The other builds the Settings library screens and these components, which you import and don't write:
  - `ServoForm({ servoId?, onDone(servoId | null) })` from `@/components/servo-form`;
  - `EscForm({ escId?, onDone(escId | null) })` from `@/components/esc-form`.

  If they don't exist yet when you run `tsc`, that import is the one allowed failure: say so in the report.

## Goal
On the car screen you can set the car's ESC and steering servo from the libraries, see them, change them and clear them.

## Do
1. **Car screen display** (`car-details.ios.tsx` and `.tsx`):
   - **Electronics:** when `esc_id` is set, an "ESC" row shows `escLabel(esc)`. If that ESC was deleted from the library, it still shows its label.
   - **Servo:** when `servo_id` is set, the section shows a "Steering servo" row with `servoLabel`, then one row per rating, label "6.0 V" and value "0.10 s · 278 oz-in", using the display helpers.
   - Tapping either row opens its picker.
   - "Add details" must offer "ESC" (Electronics) and "Steering servo" (Servo section) while they're empty; picking one opens the picker instead of the number editor. Find where `add-details-list` and `emptyEditableFields` decide this. You may change `src/data/edit.ts` only to include ref fields in the "empty fields" list (keep them out of the number editor), and update `edit.test.ts` to match.
   - Today the Servo section is hidden while empty (`section.key === 'servo' && !sectionHasValues`). Keep it hidden, but make the Electronics "Add details" list also offer "Steering servo", so there's a way in.
2. **Pickers.** Routes `src/app/(garage)/car/[id]/pick/esc.tsx` and `pick/servo.tsx`, formSheets with detents `[0.5, 1.0]`, registered in `(garage)/_layout.tsx`. Components `esc-picker.ios.tsx` / `.tsx` and `servo-picker.ios.tsx` / `.tsx`:
   - A SwiftUI List with the native `searchable` field (check `@expo/ui` for the modifier), filtering by brand or model.
   - First row: "Add new…" (with `plus`). It pushes `car/[id]/pick/new-esc` or `new-servo`, routes that render `EscForm` / `ServoForm`. On `onDone(id)` with an id, set the car's value to it and close both sheets.
   - Tapping an entry sets the car's `esc_id` / `servo_id` through `setValue` in `mutate` (so history records it) and closes the sheet. The current one shows a `checkmark`.
   - ESC picker: sections by brand, Castle Creations and Hobbywing first.
   - Servo picker: each row shows a secondary "Used by talion, limitless" line from `carsUsingServo`, which covers "take the one another car uses".
   - When the car has one set, a destructive "Remove from car" row at the bottom clears it (`setValue(..., null)`).
   - Cancel in `Stack.Toolbar` on the left.
   - Empty servo library: the list shows only "Add new…" and a secondary line, "Servos you add are kept for all your cars."
3. **Garage search.** PLAN says search finds a car by "name, motor or ESC". If the garage list has a search filter today, make it also match the ESC label; if it has none, skip this and say so.

## Don't
- Don't touch `src/data/servos.ts`, `escs.ts`, `store.tsx`, `repo.ts`, `schema.ts` or `src/app/(settings)/*`.
- Don't write `servo-form*` or `esc-form*` (the other worker owns them).
- Don't add packages.
- No SwiftUI `Menu` inside Form rows.
- Leave the photo gallery, the steppers and the Maintenance section in `car-details*` as they are.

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

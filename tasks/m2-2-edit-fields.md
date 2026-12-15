# M2-2: Edit car fields and rename

Repo: `D:/source/code/RCGarage` (the app is Pitbox). Read `AGENTS.md`, `planning/PLAN.md` §2 (the Fields table and the notes under it) and §7 (screen 3, "Edit field"), all of `planning/STYLE.md`, and the code from M2-1: `src/data/display.ts`, `src/data/store.tsx`, `src/components/car-details*.tsx`, `src/components/new-car-form*.tsx`, `src/app/(garage)/`.

## Goal
On the car screen you can fill in, change and clear every v1 field except ESC and servo (those are pickers from libraries in M3), and rename the car.

## Do

### 1. Field picker ("Add details")
- Tapping a section's "Add details" row opens a native menu or sheet listing that section's **empty** fields by label (skip `esc_id` and `servo_id`). Picking one opens the editor for it.
- Use a native control: `@expo/ui` `Menu` on the row, or a small `formSheet`. Check the real API in `node_modules/@expo/ui`.
- If a section has no empty fields left, hide its "Add details" row.

### 2. Edit sheet (`src/app/(garage)/car/[id]/edit/[field].tsx` or similar, a `formSheet` stack screen)
- Opens from "Add details" and from tapping any filled-in row on the car screen (make each `LabeledContent` row a full-width tappable row, like the garage list rows: `frame({ maxWidth: Infinity })` + `contentShape(shapes.rectangle())`).
- Header: title = field label, "Cancel" left, "Save" right (disabled when the input is invalid or unchanged). Same header style as the New car sheet (`Stack.Toolbar` there; reuse that pattern).
- Under the control, the field's hint from `fieldHint()` in secondary text, when it has one.
- The right control per field kind:
  - **text** (motor, motor size, receiver): SwiftUI `TextField`, focused on open.
  - **number / integer** (weight, kV, mAh, pinion, spur, transmission ratio, tire diameter, best speed): `TextField` with a numeric keyboard (`keyboardType` modifier: decimal pad for numbers, number pad for integers), focused on open, the unit shown as a trailing secondary label. Input is in the **display unit** from `DISPLAY_UNITS` (lb, mm, mph) and converted to the canonical unit with `units.ts` before saving. Prefill with the current value in display units. Reject zero, negatives and non-numbers (Save disabled).
  - **cells**: a SwiftUI `Stepper` 1–12, label "6S", voltage under it in secondary text ("22.2 V"). New value starts at 3S.
  - **pitch**: a native `Picker` (menu or inline list) with 32P, 48P, 64P, Mod 0.5, Mod 0.8, Mod 1, Mod 1.5 and "Custom", which shows a `TextField` for any other value.
  - **best_speed_kmh**: the number as above plus a `DatePicker` (date only, compact style) for `best_speed_date`, defaulting to today for a new value. Saving writes both fields in one `mutate` call. Check how `best_speed_date` is stored in `fields.ts`/`repo.ts`/tests and keep to that format.
- Save → `mutate((db) => setValue(db, carId, key, canonicalValue))`, then close.
- A filled-in field's sheet also has a destructive "Clear" button at the bottom (`role="destructive"`), which sets the value to `null` and closes. No confirmation (undo arrives in M6 history).
- All parsing and conversion logic (display text → canonical stored string, stored → prefilled display text, validation) goes in a plain module, e.g. `src/data/edit.ts`, with tests. Screens only call it.

### 3. Rename
- "Rename" in the car screen's ⋯ menu opens the same kind of sheet with a `TextField` prefilled with the name. Save calls `renameCar`. Empty or whitespace-only names can't be saved. The large title updates.

### 4. Two fixes from phone testing
- **New car sheet:** it should open at half height. On the phone it opens full height, probably because the keyboard opens with it. Check react-native-screens' `formSheet` options in `node_modules` (`sheetAllowedDetents`, `sheetLargestUndimmedDetentIndex`, keyboard handling) and use what keeps the sheet at the medium detent with the keyboard up, if the API has it. If not, leave it and say so in OPEN ISSUES. Use the same settings for the edit sheets.
- **Garage empty state:** "No cars yet" sits well below the middle of the screen. Centre it in the visible area below the large title. Keep the `ScrollView` with `contentInsetAdjustmentBehavior="automatic"` (the large title needs it). A SwiftUI `ContentUnavailableView` from `@expo/ui` is an option if the large title still shows with it; otherwise fix the layout of the current views.

### 5. Web fallbacks
Every new iOS view needs a working plain web version (same `.ios.tsx` / `.tsx` split as M2-1): pick a field, edit it, save, clear, rename.

### 6. Tests
- `src/data/edit.test.ts` (or whatever you name it): every field kind's parse/format round trip, unit conversion on save (5.0 lb → 2268 g stored, 54.2 mph → km/h stored), validation (empty, zero, negative, letters, "3,5"), cells range, pitch values, best speed + date.
- Repo tests already cover `setValue`; don't duplicate them.

## Don't
- Don't change `src/data/repo.ts`, `schema.ts`, `migrate.ts`, `db*.ts` except to fix a real bug; if you do, add a test and list it in DEVIATIONS.
- Don't add packages. Don't touch `app.json`, `.github/`, `planning/`, `tasks/`, `scripts/`, `AGENTS.md`, `assets/`, `metro.config.js`.
- Don't change `src/app/_layout.tsx`, `src/lib/stack-options.ts` or `src/components/add-car-button*.tsx` (they were fixed on device).
- No JS-drawn imitations of native controls on iOS (STYLE.md §11).
- Text follows STYLE.md §6: short, plain, sentence case, no exclamation marks, no trailing periods on labels and buttons.
- Don't start servers, run `expo prebuild`, or touch git. No inline `node -e`; scratch scripts go in visible files in `%TEMP%`. Don't write your own database or SQL engine.

## Done when
- `npm test`, `npx tsc --noEmit` and `npm run lint` pass with 0 errors.
- `npx expo export --platform web` and `npx expo export --platform ios` succeed (use `--output-dir` in `%TEMP%` and delete it afterwards).

## Report
End with exactly:
```
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: path — what changed (one per line)
COMMANDS RUN: command — exit code — key output (errors verbatim)
API NOTES: components/options used for the field picker, edit sheet, number keyboard, stepper, picker, date picker, and where you confirmed each in node_modules
DEVIATIONS: or "none"
OPEN ISSUES: or "none"
```
Never claim a command passed unless you ran it.

# M3-2: Servo and ESC library screens in Settings

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 "Servo library", "ESC library", §3 screens 5 and 7), all of `planning/STYLE.md` (§6 Copy, §7 Edit in place, §11 Liquid Glass), `src/data/servos.ts`, `src/data/escs.ts`, `src/data/units.ts` and `src/data/display.ts` (unit conversion and display), `src/data/store.tsx` (`useServos`, `useServo`, `useEscs`, `useEsc`, `useMutate`), and the existing screens to copy their patterns:
- `src/components/settings-form*.tsx`, `src/app/(settings)/*`;
- `src/components/garage-list.ios.tsx` (SwiftUI List, swipe delete);
- `src/components/rename-car-form.ios.tsx` and `src/components/todo-form.ios.tsx` (sheet forms with Cancel / Save in `Stack.Toolbar`).

**Two other workers run at the same time.** One implements the data functions in `src/data/servos.ts` / `escs.ts`; until it's done they return empty lists or throw "not implemented". Build against the signatures, and don't edit those files. The other worker builds the car-screen pickers and will import your form components (see "Shared components").

## Goal
Settings gets a "Libraries" section with "Servos" and "ESCs" rows. Each opens a list where you can add, edit and delete entries.

## Do
1. **Settings.** In `settings-form.ios.tsx` / `.tsx`, add a "Libraries" section above "About", with two rows: "Servos" and "ESCs", each with a trailing count in secondary text and a chevron like a navigation row. They push `/servos` and `/escs` in the settings stack.
2. **Routes** in `src/app/(settings)/`:
   - `servos.tsx` (title "Servos") and `escs.tsx` (title "ESCs"): native large-title list screens.
   - `servo/new.tsx` and `servo/[id].tsx`: formSheets, detents `[0.5, 1.0]` because the ratings need room.
   - `esc/new.tsx` and `esc/[id].tsx`: formSheet, detent 0.5.
   - Register them in `src/app/(settings)/_layout.tsx`, copying the sheet options of the garage stack's rename sheet.
3. **Servo list** (`src/components/servo-library.ios.tsx` + web `.tsx`):
   - A SwiftUI List of servos. Each row shows the label (`servoLabel`) and a secondary line summarising the highest-voltage rating, e.g. "0.08 s · 486 oz-in at 8.4 V". Use the display helpers for oz-in.
   - Tap a row to edit it. Swipe to delete: a native confirmation when cars use it, "Used by 2 cars. They keep showing it." with Delete / Cancel; otherwise delete straight away.
   - An "Add servo" toolbar button (`plus`) at the top right.
   - Empty state: centred secondary text, "No servos yet. Add the ones your cars use."
4. **Servo form** (`src/components/servo-form.ios.tsx` + web `.tsx`):
   - A Brand text field and a Model text field.
   - A "Ratings" section with one row per voltage: voltage, speed (s/60°) and torque, the torque in the user's unit (oz-in now; units settings come in M7, so use what `display.ts` does). Add a row with "Add voltage"; swipe a rating row to delete it.
   - Inputs use the number pad (`keyboardType`). Validate with `evaluateServoInput` and show its error in secondary red text under the form. Save is disabled while invalid or unchanged. Cancel and Save are in `Stack.Toolbar`.
   - In edit mode, a destructive "Delete servo" button at the bottom.
   - Also in edit mode, a "Used by" line listing `carsUsingServo` names when any.
5. **ESC list and form** (`esc-library*.tsx`, `esc-form*.tsx`):
   - Group the list by brand in sections: "Castle Creations", "Hobbywing", then other brands A–Z.
   - Built-in ESCs can't be edited or deleted: no swipe action, and tapping one does nothing. Your own ESCs open the form.
   - The form has Brand and Model fields; validate with `evaluateEscInput`.
   - Add the native SwiftUI search field (`searchable` modifier, check `@expo/ui`) to filter by brand or model, since the list is long.
6. **Shared components** (the picker worker imports these; keep these exact exports):
   - `src/components/servo-form.tsx` / `.ios.tsx`: `export function ServoForm(props: { servoId?: string; onDone: (servoId: string | null) => void })`. It calls `onDone(id)` after Save and `onDone(null)` on Cancel. Your routes pass `onDone={() => router.back()}`.
   - `src/components/esc-form.tsx` / `.ios.tsx`: `export function EscForm(props: { escId?: string; onDone: (escId: string | null) => void })`, the same way.

## Don't
- Don't touch `src/data/*`, `src/app/(garage)/*` or `src/components/car-details*`. Don't add packages.
- No SwiftUI `Menu` inside Form rows: it doesn't open on the phone.
- Copy follows STYLE §6: short, plain, no exclamation marks.
- If a check fails only in files you didn't touch, another worker is mid-change: say so, don't fix it.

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

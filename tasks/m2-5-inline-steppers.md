# M2-5: − / + in the row for cell count, pinion and spur

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/STYLE.md` (especially §7 "Edit in place"), `src/data/edit.ts` (`CELLS_MIN`, `CELLS_MAX`, `parseCellsValue`, `storedCells`, `formatCellCount`, and how pinion/spur are parsed and validated), `src/data/repo.ts` (the function the edit sheets use to save a value), `src/components/car-details.ios.tsx`, `src/components/car-details.tsx` and `src/components/edit-field-form.ios.tsx`.

## Goal
On the car screen, the cell count, pinion and spur rows get − / + controls next to their value, so the common small changes need no sheet. Tapping the row's label still opens the full editor (typing a number, Clear).

## Do
- In `car-details.ios.tsx`, for the fields `cells`, `pinion` and `spur` **when they have a value**, draw the row as: the label (a plain button that opens the existing editor, like now) · spacer · the value (and its secondary line, e.g. "22.2 V" under "6S", exactly as now) · a SwiftUI `Stepper` from `@expo/ui/swift-ui` with the `labelsHidden()` modifier (check both in `node_modules/@expo/ui`).
- Steps of 1. Cells within `CELLS_MIN`…`CELLS_MAX`. Pinion and spur: minimum 1, maximum whatever the existing editor validation allows (read it from `edit.ts`; if there's no maximum, use 200). Save through the same repo function and the same validation the editor uses, inside `mutate`, so history records each change.
- Empty fields keep working as now (they're added through "Add details"); no stepper on an empty row.
- Calculated rows (gear ratio, top speed, voltage) update straight away, because they're derived from the stored values.
- The value text must not jump around while stepping: use `monospacedDigit()` as the existing rows do.
- `car-details.tsx` (web): add simple "−" / "+" buttons in the same rows so the web preview can show it.
- Any pure helper (e.g. `stepFieldValue(fieldKey, stored, delta)` returning the new stored string or null when out of range) goes in `src/data/edit.ts` with tests in `src/data/edit.test.ts`.

## Don't
- Don't add packages. Only touch `src/components/car-details.ios.tsx`, `src/components/car-details.tsx`, `src/data/edit.ts`, `src/data/edit.test.ts`.
- Leave the photo gallery and the Maintenance section in those files exactly as they are.
- No SwiftUI `Menu` inside Form rows.

## Checks
`npm test`, `npx tsc --noEmit`, `npm run lint`. If a check fails only in files you didn't touch, another worker is mid-change: say so, don't fix it.

## Report
End with:
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: one line per file — path — what changed.
COMMANDS RUN: each command — exit code — key output.
DEVIATIONS: or "none".
OPEN ISSUES: or "none".

# M2-4: Maintenance to-do list

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 Car screen, the Maintenance row: "List of items, each with text, done/not done, date added. Ticked items move to a collapsed 'Done' group."), all of `planning/STYLE.md` (especially §6 Copy and §7 "Edit in place"), `src/data/repo.ts` (`Todo`, `addTodo`, `editTodo`, `setTodoDone`, `deleteTodo`, `listTodos` already exist and are tested), `src/data/store.tsx`, and the M2 screens in `src/components/` and `src/app/(garage)/` (how `car-details.ios.tsx`, `edit-field-form.ios.tsx` and `rename-car-form.ios.tsx` are built).

**Another worker is editing the car screen at the same time.** You build the to-do pieces as separate files; the reviewer wires them into the car screen and the stack layout afterwards. Do not edit `src/components/car-details*.tsx` or `src/app/(garage)/_layout.tsx`.

## Goal
Each car has a maintenance to-do list on its car screen: add an item, tick it off, edit its text, delete it.

## Do

### 1. Hook
- Append `useTodos(carId): Todo[]` to the end of `src/data/store.tsx`, built the same way as `usePhotos` (re-read after every mutation). Change nothing else in that file.

### 2. Car screen section (`src/components/todo-section.ios.tsx` + `todo-section.tsx` for web)
- Export `TodoSection({ car })`, a SwiftUI `Section` (from `@expo/ui/swift-ui`) meant to be placed inside the car screen's existing `Form`. Section title "Maintenance".
- Open items first, oldest first (what `listTodos` returns). Each row: a check button at the leading edge (SF Symbol `circle`, tinted secondary) and the text. Tapping the check button ticks it straight away, in the row, no sheet (STYLE §7). Tapping the text opens the edit sheet.
- Done items go into a collapsed group below, labelled "Done (N)", closed by default. Use a SwiftUI `DisclosureGroup` if `@expo/ui` has one (check `node_modules/@expo/ui`), otherwise a row that toggles with local state. Done rows show `checkmark.circle.fill` and secondary-coloured text; tapping the check un-ticks it.
- Swipe left on any row: "Delete" (destructive), no confirmation (it can be undone through history in M6).
- Last row of the section: "Add to-do" (secondary text, like "Add details"), opens the add sheet.
- No items at all: the section shows only the "Add to-do" row.
- Do not put a SwiftUI `Menu` in a Form row: it doesn't open on the phone.
- The web version can be plain React Native, like the other `.tsx` web fallbacks; it just has to work in the web preview.

### 3. Sheets (routes + forms)
- `src/app/(garage)/car/[id]/todo/new.tsx` and `src/app/(garage)/car/[id]/todo/[todoId].tsx`, with form components `src/components/todo-form.ios.tsx` / `todo-form.tsx`. Build them like the rename sheet: a native text field focused on open, Cancel (left) and Save (right) in `Stack.Toolbar`, Save disabled while the trimmed text is empty or unchanged. Title "New to-do" / "Edit to-do". The edit sheet also has a destructive "Delete to-do" button at the bottom of its form.
- Multi-line text is fine if the text field supports it (check the `TextField` props); otherwise single line.
- In your report, give the exact `Stack.Screen` entries the reviewer must add to `src/app/(garage)/_layout.tsx` (copy the options of the rename sheet: formSheet, detent 0.5). Also give the one line to add in `car-details.ios.tsx` and `car-details.tsx`.

### 4. Tests
- If you add any pure logic (grouping, counts, labels), put it in `src/data/todos.ts` with `src/data/todos.test.ts`.

## Don't
- Don't add packages. Don't touch `app.json`, `.github/`, `planning/`, `tasks/`, `scripts/`, `AGENTS.md`, `assets/`, `metro.config.js`, `src/app/_layout.tsx`, `src/app/(garage)/_layout.tsx`, `src/components/car-details*`, `src/components/garage-list*`, photo files (`src/data/photos*`, `src/lib/photo-*`, `src/components/photo-*`), `src/data/repo.ts`, `schema.ts`, `migrate.ts`.
- If `npm test`, `tsc` or lint fail **only** in files you didn't touch, the other worker is mid-change: say so in the report, don't fix them.
- Copy follows STYLE §6: short, plain, no exclamation marks.

## Checks
`npm test`, `npx tsc --noEmit`, `npm run lint`. Don't run `expo export` (the reviewer does it once both tasks are in).

## Report
End with:
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: one line per file — path — what changed.
COMMANDS RUN: each command — exit code — key output.
WIRING FOR THE REVIEWER: the exact lines to add to `_layout.tsx` and `car-details*.tsx`.
DEVIATIONS: or "none".
OPEN ISSUES: or "none".

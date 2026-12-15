# M2-1: Garage list, add car, car screen

Repo: `D:/source/code/RCGarage` (the app is Pitbox). Read `AGENTS.md`, `planning/PLAN.md` §2 (Garage list, Car screen, Fields) and §7 (Screens), all of `planning/STYLE.md`, and the code in `src/data/` (M1's data layer: `repo.ts`, `fields.ts`, `calc.ts`, `units.ts`).

## Goal
Real cars in the app. You can add a car by name, see the garage list, open a car, see its filled-in fields grouped by section, and delete a car. Editing field values comes in the next task (M2-2); photos in M2-3.

## Do

### 1. Data store for React (`src/data/store.tsx`)
- A `DataProvider` mounted in `src/app/_layout.tsx` around `NativeTabs`. It opens the database once (`openAppDb()` from `db.expo.ts`), runs `migrate()`, and provides the `Db` through context.
- A change counter in the provider. Export `useDataVersion()` and `useMutate()`: `mutate(fn: (db) => T): T` runs a repo function and bumps the counter so screens re-read.
- Read hooks built on that: `useCars()`, `useCar(id)`, both from `repo.ts`.
- **Web:** expo-sqlite has web support that needs extra setup (check `node_modules/expo-sqlite/README.md` and its types). Try it. If it can't work without server headers or other setup outside `app.json`/`metro.config.js`, give the web build an in-memory `Db` instead (a small JS implementation is fine only if it is test-covered; better: use expo-sqlite's own web build if it works). Say which you did in the report. The iOS build must use `db.expo.ts`.

### 2. Display formatting (`src/data/display.ts` + tests)
- `DISPLAY_UNITS` constant until Settings exist (M7): speed mph, weight lb, torque oz-in, length mm. `DEFAULT_VOLTS_PER_CELL` = 3.7 (reuse the one in `calc.ts` if it exists).
- `formatFieldValue(fieldKey, storedValue)` → `{ value: string; unit?: string; detail?: string }` using `units.ts`. Examples: `motor_kv` "2050" → `{ value: "2050", unit: "kV" }`; `cells` "6" → `{ value: "6S", detail: "22.2 V" }`; `weight_g` "2268" → `{ value: "5.0", unit: "lb" }`; `pinion` → unit "T"; `trans_ratio` plain number; `tire_od_mm` → unit "mm"; `best_speed_kmh` → mph; `pitch` as stored ("32P", "Mod 1").
- Numbers use sensible rounding (weight 1 decimal, speed 1 decimal, ratios up to 3 decimals, no trailing zeros beyond that). Use tabular digits in the UI (`fontVariant: ['tabular-nums']`) where RN text shows numbers.
- `fieldLabel(fieldKey)` and `fieldHint(fieldKey)` (PLAN §2 hints, e.g. transmission ratio: "Internal gear ratio of the transmission, listed in the car's manual."). Labels in sentence case: "Motor kV", "Cell count", "Transmission ratio", "Tire diameter", "Best measured speed".
- `calculatedRows(values)` → the Performance rows that can be shown: "Final drive ratio" and "Top speed" (calculated, mph) only when `calcForCar` returns them.

### 3. Garage list (`src/app/(garage)/index.tsx`)
- Native list: `@expo/ui/swift-ui` `Host` + `List` (or `Form`) on iOS, like Settings does, so it looks like an Apple list and keeps the large title working (the Settings screen proves a SwiftUI list keeps the large title). If you embed it, keep the screen's root free of opaque backgrounds (see the comment in the current file: an opaque view hides the iOS 26 header).
- Each row: a 44 pt rounded placeholder square with the SF Symbol `car.fill` in secondary color (real photos come in M2-3), the car name (headline), and one secondary line with up to two stats: calculated top speed ("54.2 mph calc") and pack voltage ("6S · 22.2 V"), only those that exist. No chevrons drawn by hand; use the list's native navigation row style if available.
- Tapping a row pushes the car screen.
- Swipe a row to delete (`SwipeActions`, destructive role, label "Delete"). Deleting asks first with a native confirmation (`ConfirmationDialog` or `Alert`): title "Delete [name]?", message "You can restore it from history later.", buttons "Delete" (destructive) and "Cancel". Calls `deleteCar`.
- Empty state stays as it is now ("No cars yet" / "Cars you add will show up here.") when there are no cars.
- The floating glass "Add car" button stays.

### 4. Add car
- "Add car" opens a native sheet: a stack screen `src/app/(garage)/new-car.tsx` with `presentation: 'formSheet'` and a medium detent (check the real option names in `node_modules/expo-router` / react-native-screens types).
- Content: one SwiftUI `TextField` "Name", focused on open. Header: "Cancel" on the left, "Add" on the right, disabled while the name is empty. Title "New car".
- Add → `createCar(name)` (new cars go at the top), close the sheet, push the new car's screen.

### 5. Car screen (`src/app/(garage)/car/[id].tsx`)
- Native stack screen, title = car name (large title).
- Body: SwiftUI `Form` with one `Section` per field section in this order: Car, Electronics, Servo, Gearing, Performance. Section headers in sentence case.
- In each section, one `LabeledContent` row per **filled-in** field (label left, value right with its unit in secondary color, `detail` as a second secondary line where given). Empty fields are hidden.
- Performance also shows the calculated rows from `calculatedRows`, with a small secondary "calculated" next to the value.
- Each section ends with one quiet row "Add details" (secondary/tint text, no icon) that will open the field picker in M2-2. For now it does nothing except `console.log`. Hide a section entirely only if it has no filled fields **and** it's the Servo section (servos come with the library in M3). ESC and servo (`esc_id`, `servo_id`) rows are not shown in M2.
- Header menu (native, via the expo-router stack toolbar / header items API or `@expo/ui` `Menu`, whichever is native in SDK 58; SF Symbol `ellipsis.circle`): "Rename" (does nothing yet, M2-2) and "Delete car" (destructive) → same confirmation as the list → `deleteCar`, then go back.
- If the car doesn't exist or is deleted, show "This car was deleted" as a plain centered message.

### 6. Web fallbacks
Every iOS-only view (`@expo/ui`, `GlassView`) needs a plain web version (`.ios.tsx` / `.tsx` split, like `settings-form`). The web version can be basic but must work: add a car, see it listed, open it, delete it.

### 7. Tests
- `src/data/display.test.ts`: every field kind's formatting, rounding, cells label and voltage, calculated rows present/absent.
- `src/data/store` logic that isn't React (if any) gets tests too. Don't try to render SwiftUI in Jest.

## Don't
- Don't change `src/data/repo.ts`, `schema.ts`, `migrate.ts`, `db*.ts` except to fix a real bug, and if you do, add a test for it and list it in DEVIATIONS.
- Don't add packages. Everything needed is installed (`@expo/ui`, `expo-router`, `expo-glass-effect`, `expo-symbols`, `expo-sqlite`, `expo-image`).
- Don't touch `app.json`, `.github/`, `planning/`, `tasks/`, `scripts/`, `AGENTS.md`, `assets/`.
- No JS-drawn imitations of native controls (STYLE.md §11): no custom sheets, fake list rows on iOS, blur views or hand-made menus.
- Public-facing text follows STYLE.md §6: short, plain, sentence case, no exclamation marks, no trailing periods on labels and buttons.
- Don't start servers, run `expo prebuild`, or touch git. No inline `node -e`; scratch scripts go in visible files in `%TEMP%`.

## Done when
- `npm test`, `npx tsc --noEmit` and `npm run lint` pass with 0 errors.
- `npx expo export --platform web` succeeds.
- `npx expo export --platform ios` succeeds (proves the iOS bundle builds; it doesn't need a Mac).

## Report
End with exactly:
```
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: path — what changed (one per line)
COMMANDS RUN: command — exit code — key output (errors verbatim)
API NOTES: the exact components/options used for the list, swipe actions, confirmation, form sheet, header menu, and where you confirmed each in node_modules
WEB DB: what the web build uses for the database and why
DEVIATIONS: or "none"
OPEN ISSUES: or "none"
```
Never claim a command passed unless you ran it.

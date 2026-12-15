# M7-2: The Settings screen

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 "Settings", "Garage list"), all of `planning/STYLE.md` (especially §7 "Edit in place" and §6 for text), `src/data/settings.ts` (the settings model: `readSettings`, `writeSetting`, `activeSettings`, `ACCENT_COLORS`, `GARAGE_STATS`, `SECTION_KEYS`, `PHOTO_QUALITY_PX`), `src/data/prefs.ts`, `src/data/store.tsx` (`useMutate`, `useDb`, `useDataVersion`), `src/data/display.ts` (`carStats`, `FIELD_SECTIONS`), `src/data/photos.ts`, `src/lib/photo-picker.ts`, `src/lib/photo-files.ts`, `src/components/settings-form.ios.tsx` / `.tsx`, `src/app/(settings)/_layout.tsx`, `src/app/_layout.tsx`, and the picker and stepper components in `node_modules/@expo/ui/build/swift-ui`.

The settings model already exists. The store re-reads it after every `mutate`, and display code already uses its units and volts per cell. Your job is the screens to change settings, plus the parts of the app that don't read them yet.

**Another worker may still be running** on revision history (car screen menu, history screens). Don't touch `car-details*`, `history*`, `deleted-cars*` or `src/data/repo.ts`.

## Do
1. **Settings screen** (`settings-form.ios.tsx` / `.tsx`). Keep the existing Libraries, Data and About sections. Add these sections, in this order, above Libraries:
   - **Units:** four rows, Speed (mph / km/h), Weight (lb / oz / g / kg), Torque (oz-in / kg-cm) and Length (mm / in). Each is an inline SwiftUI `Picker` in the row (`pickerStyle('menu')`); no extra screen.
   - **Battery:** "Volts per cell", with the value and a − / + `Stepper` in the row that steps by 0.05 V between 3.0 and 4.35. Tapping the label opens a small sheet to type any value from 1 to 10 (route `(settings)/volts.tsx`, formSheet `[0.5]`). Footer: "Used for pack voltage and calculated top speed. 3.7 V is nominal; 4.2 V is a full charge."
   - **Garage:** a "Stats on each car" row showing the chosen stats ("Top speed, Voltage"). It pushes `(settings)/garage-stats.tsx`: a checklist of `GARAGE_STATS` with labels "Calculated top speed", "Voltage", "Best measured speed", "Motor kV" and "To-dos", with checkmarks.
     - At most 3 can be checked: tapping a fourth does nothing and the footer says "Pick up to 3."
     - Order follows the order you check them.
   - **Car screen:** a "Section order" row that pushes `(settings)/section-order.tsx`, a SwiftUI `List` with `ForEach onMove` that drags to reorder the five sections ("Car", "Electronics", "Servo", "Gearing", "Performance"). The footer says "Applies to every car."
   - **Appearance:** "Accent color", with an inline `Picker` (`menu` style) of the `ACCENT_COLORS` labels.
   - **Photos:**
     - "Cover photo", an inline picker: "First photo" / "A different one each day".
     - "Photo quality", an inline picker: "Smaller" / "Standard" / "Best", with the footer "Applies to new photos. Originals stay in your Photos library."
     - A "Free up space" button row that permanently removes photos deleted more than 30 days ago. Confirm first ("Remove N deleted photos? This can't be undone."), then show "Removed N photos." When there are none, show "Nothing to remove." as an alert.

   Every change is `mutate((db) => writeSetting(db, key, value))`.
2. **Make the app follow them:**
   - **Garage stats:** `carStats(values)` in `display.ts` should return the chosen `activeSettings.garageStats`, formatted: "91.1 mph calc", "22.2 V", "54.2 mph best", "2050 kV", "3 to do". Skip stats a car has no value for. `carStats` takes the car's open to-do count as a new optional second argument. Update its callers in `garage-list*` (count with `listTodos`; read with `useDb`) and `display.test.ts`.
   - **Accent color:** apply `accentHex()` as the tint for the native tabs and stacks (check `NativeTabs` and the stack screen options for a tint prop) and the floating Add car button. Replace the hard-coded `#0A84FF` in `esc-picker.ios.tsx` and `servo-picker.ios.tsx` with `accentHex()`.
   - **Photo quality:** `photo-picker.ts` passes `PHOTO_QUALITY_PX[activeSettings.photoQuality]` to `importPhoto`.
   - **Cover photo "daily":** `coverPhotos` in `photos.ts` picks, for each car, photo number `dayIndex % count`, where `dayIndex` is the number of whole days since 1970 in local time, when the setting is `daily`. Add a `mode` parameter defaulting to `'first'`, plus tests. Pass the setting in from `useCoverPhotos` in `store.tsx`.
   - **Free up space:** add `purgeDeletedPhotos(db, olderThanDays, deleteFile)` to `photos.ts`. It hard-deletes rows whose `deleted_at` is older than the cutoff and calls `deleteFile(relativePath)` for each. Also add `countPurgeablePhotos`. Write tests.
   - **Section order on the car screen:** don't change `car-details*` (another worker is in it). The reviewer wires that.
3. **Web:** the same settings as plain RN rows. A `<select>`-like set of pressable options is fine. No drag on web: up/down buttons for section order.

## Don't
- Don't change `settings.ts`'s exported types or names. You may add helpers there.
- Don't change `schema.ts`. Don't add packages. No SwiftUI `Menu` inside rows other than `Picker` with `menu` style.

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

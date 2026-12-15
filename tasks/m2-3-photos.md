# M2-3: Car photos

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 Garage list and Car screen, the photo lines in Settings, §4 storage: "Photos are saved as files in the app's storage, referenced from the database"), all of `planning/STYLE.md`, `src/data/schema.ts` (the `photos` table already exists), `src/data/repo.ts` (how history rows and undo work), and the M2 screens in `src/components/` and `src/app/(garage)/`.

## Goal
A car can have any number of photos, or none. They show at the top of the car screen, and the first photo is the car's thumbnail in the garage list.

## Do

### 1. Data (`src/data/photos.ts` + tests, using the existing `photos` table)
- `addPhoto(db, carId, filePath)` → appends (sort_order after the last), writes a history row (`kind: 'create'`, `target: 'photo'`, `target_id` = photo id). Use the repo's id/clock deps (`setRepoDeps`), like `repo.ts` does.
- `deletePhoto(db, photoId)` → soft delete (sets `deleted_at`), history row `kind: 'delete'`, `target: 'photo'`. The file stays on disk (PLAN: deleted photos are kept 30 days so the delete can be undone; cleanup is M7).
- `movePhoto(db, photoId, beforePhotoId | null)` → reorder, history `kind: 'reorder'`, `target: 'photo'`.
- `listPhotos(db, carId)` → non-deleted, in order. `coverPhoto(db, carId)` → first one or undefined. A cheap way for the garage list to get every car's cover in one query (`coverPhotos(db): Map<carId, filePath>`).
- Make `undo` in `repo.ts` handle the new photo history rows (undo create = soft delete, undo delete = restore, undo reorder = old order). This is the one allowed change to `repo.ts`; keep it small and add tests.
- Store **relative** paths in `file_path` (e.g. `photos/<uuid>.jpg`), never absolute ones: the app's container path changes between installs and updates.

### 2. Files (`src/lib/photo-files.ts` / `.web.ts`)
- iOS: use `expo-file-system` (check its current API in `node_modules/expo-file-system`: SDK 58 has the `File` / `Directory` / `Paths` classes). Photos live in `Paths.document/photos/`.
- Import a picked image: resize with `expo-image-manipulator` so the longest side is at most 2048 px (PLAN "Standard" quality; the setting comes in M7, so make the size a parameter with 2048 default), JPEG quality 0.85, copy into the photos folder under a new uuid name, return the relative path.
- `photoUri(relativePath)` → full `file://` URI for display.
- Web: keep it working without the file system. Store the resized image as a data URL or object URL in memory, or skip resizing; the web preview only has to show that the flow works. Say what you did in the report.

### 3. Adding photos
- Car screen ⋯ menu gets "Add photo" (SF Symbol `photo.badge.plus`) above Rename, and "Take photo" (`camera`). Both use `expo-image-picker` (check its API: `launchImageLibraryAsync` with multiple selection allowed, `launchCameraAsync`). Ask for permission the way the library expects; if denied, show a native alert "Photo access is off" / "Turn it on in Settings to add photos." with an "Open Settings" button (`Linking.openSettings()`) and "Cancel".
- Library picks: allow several at once (`allowsMultipleSelection`), no editing/cropping.
- Camera is not available on web: hide "Take photo" there.

### 4. Showing photos
- Car screen: photos at the very top, above the first section, as a horizontal paging gallery (full width, 4:3, rounded corners like the sections, page dots only when more than one photo). Use `expo-image` for display (`contentFit="cover"`, a short `transition`). No photos → show nothing there (no placeholder box).
- Tap a photo → full screen viewer: a native stack screen with a black background, the photo `contentFit="contain"`, swipe between photos, header "Done" and a ⋯ menu with "Make cover photo" (moves it to first) and "Delete photo" (destructive, with a native confirmation "Delete this photo?").
- Garage list rows: the 44 pt placeholder square shows the cover photo (cropped to fill, same rounded corners) when there is one. Keep the `car.fill` placeholder otherwise.
- Keep the iOS 26 rules from earlier tasks: no opaque view at the screen root (it hides the large title), SwiftUI `Host`/`Form` stays the scrolling container on the car screen. If the gallery has to live inside the SwiftUI Form, use `RNHostView` from `@expo/ui/swift-ui` (check its docs) or put the gallery in a `Section` without insets; check what actually works in `node_modules/@expo/ui` and explain your choice.

### 5. Deleting a car
- Deleting a car leaves its photos in place (the car is soft-deleted and can be restored in M6). Don't delete files.

## Don't
- Don't add packages (`expo-image-picker`, `expo-image-manipulator`, `expo-image`, `expo-file-system` are installed and in the dev build). Don't touch `app.json` (permission text is already set), `.github/`, `planning/`, `tasks/`, `scripts/`, `AGENTS.md`, `assets/`, `metro.config.js`, `src/app/_layout.tsx`, `src/lib/stack-options.ts`, `src/components/add-car-button*`.
- Don't change `schema.ts` or `migrate.ts`. Only the photo-undo change in `repo.ts`.
- No JS-drawn imitations of native controls on iOS (STYLE.md §11). No SwiftUI `Menu` inside a Form row: it does not open on the phone (use the header `Stack.Toolbar.Menu` or a sheet).
- Text follows STYLE.md §6: short, plain, sentence case, no exclamation marks, no trailing periods on labels and buttons.
- Don't start servers, run `expo prebuild`, or touch git. No inline `node -e`; scratch scripts in visible files in `%TEMP%`.

## Done when
- `npm test`, `npx tsc --noEmit`, `npm run lint` pass with 0 errors.
- `npx expo export --platform web` and `--platform ios` succeed (output in `%TEMP%`, deleted after).

## Report
End with exactly:
```
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: path — what changed (one per line)
COMMANDS RUN: command — exit code — key output (errors verbatim)
API NOTES: file system, image manipulator, image picker, gallery and viewer APIs used, and where you confirmed each in node_modules
WEB: how photos work in the web preview
DEVIATIONS: or "none"
OPEN ISSUES: or "none"
```
Never claim a command passed unless you ran it.

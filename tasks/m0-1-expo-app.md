# M0-1: Expo app skeleton with native tabs and a glass button

Repo: `D:/source/code/RCGarage` (the app is called Pitbox). Read `AGENTS.md`, then `planning/PLAN.md` §1 and §8 (M0) and `planning/STYLE.md` §1 and §11.

## Goal
A minimal Pitbox app that proves the native iOS 26 look works: two native tabs, a native stack header with a large title, and one floating Liquid Glass button. No real features yet.

## Do
1. Create an Expo SDK 58 TypeScript app with Expo Router **in this folder** (the folder already has `planning/`, `tasks/`, `AGENTS.md`, `.gitignore`, `.gitattributes`, `.claude/`, `skills-lock.json` — keep all of them unchanged). Use the default Expo template's structure where sensible but remove its demo screens and assets you don't need.
2. `app.json`:
   - name `Pitbox`, slug `pitbox`, scheme `pitbox`, version `0.1.0`
   - `ios.bundleIdentifier` `com.muwusiz.pitbox`, `ios.buildNumber` `1`, `ios.supportsTablet` false
   - iOS deployment target 26.0 (via `expo-build-properties`)
   - `userInterfaceStyle` `automatic` (light and dark)
   - no Android-specific work beyond what the template needs
3. Navigation with **Expo Router native tabs** (the `NativeTabs` API that renders a real `UITabBarController`; find the correct import for SDK 58 in `node_modules/expo-router`). Two tabs:
   - **Garage** (SF Symbol `car.fill` or similar) — a native stack screen with large title "Garage". Body: the empty state from STYLE.md §6: "No cars yet" and one line of secondary text. Floating at the bottom right above the tab bar: an "Add car" button built with `expo-glass-effect` (`GlassView`, interactive if the API supports it), containing an SF Symbol `plus` (via `expo-symbols`) and the label "Add car". Tapping it does nothing yet except log.
   - **Settings** (SF Symbol `gearshape`) — native stack, large title "Settings". Body: a native grouped list built with `@expo/ui` SwiftUI components (`Host` + `Form`/`List` + sections) showing one section "About" with a row "Version" and the app version from `expo-constants`. If `@expo/ui` can't render this in SDK 58, report it and use React Native `ScrollView` + plain rows instead.
4. Use system colors via `PlatformColor` (e.g. `label`, `secondaryLabel`, `systemBackground`, `systemGroupedBackground`). No hard-coded colors, no gradients, no emoji. System font only.
5. Web must still load (`npx expo start --web`): wrap iOS-only components so web shows a plain fallback (`Platform.OS === 'ios'` or `.ios.tsx`/`.web.tsx` files) instead of crashing.
6. Jest: set up `jest-expo` and add `src/lib/version.ts` exporting `formatVersion(version: string, build: string): string` returning e.g. `"0.1.0 (1)"`, with `src/lib/version.test.ts` covering normal and missing-build cases. Use it in Settings.
7. `package.json` scripts: `start`, `ios`, `web`, `test` (jest), `lint` (expo lint), `typecheck` (`tsc --noEmit`).
8. TypeScript `strict: true`.

## Don't
- Don't run `expo prebuild`, don't create `ios/` or `android/`, don't run EAS commands or log in anywhere.
- Don't touch `planning/`, `tasks/`, `AGENTS.md`, `.gitignore`, `.gitattributes`, `.claude/`, `skills-lock.json`, `.github/`, `.maestro/`, `scripts/`.
- Don't commit, push or change git config.
- No `@react-navigation/bottom-tabs` JS tab bar, no `expo-blur`.

## Done when
- `npm test` passes.
- `npx tsc --noEmit` has 0 errors.
- `npm run lint` has 0 errors.
- `npx expo export --platform web` succeeds (proves the bundle builds; iOS can't be built on Windows).
- `npx expo config --type public` shows the bundle ID, scheme, version and deployment target above.

## Report
End with exactly:
```
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: path — what changed (one per line; group template files)
PACKAGES: each package added with its version
COMMANDS RUN: command — exit code — key output (errors verbatim)
API NOTES: the exact imports/components you used for native tabs, GlassView and @expo/ui, and where you confirmed them in node_modules
DEVIATIONS: or "none"
OPEN ISSUES: or "none"
```
Never claim a command passed unless you ran it.

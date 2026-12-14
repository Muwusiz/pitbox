# M0-2: GitHub Actions — release build, SideStore source, simulator smoke test

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, then `planning/PLAN.md` §1, "Updates through SideStore" (§7), §9 Testing and M0 in §8.

Another worker is building the Expo app itself in parallel. **You only create the files listed below.** The app will be an Expo SDK 58 project with `app.json` containing name `Pitbox`, `ios.bundleIdentifier` `com.muwusiz.pitbox`, `version` (e.g. `0.1.0`), `ios.buildNumber`, and an icon at `assets/images/icon.png` (read the path from `app.json` at run time rather than hard-coding it). The native `ios/` folder does not exist in git; CI generates it with `npx expo prebuild --platform ios --no-install`, then `pod install`.

Repos:
- Code (private): `Muwusiz/pitbox` — these workflows live here.
- Releases (public): `Muwusiz/pitbox-releases` — holds only `.ipa` release files, `source.json` and `icon.png`. Written with the secret `RELEASES_TOKEN` (a fine-grained token with Contents read/write on that repo only; the owner will add it).

## Files to create (and nothing else)
1. `.github/workflows/release.yml`
2. `.github/workflows/simulator.yml`
3. `.github/scripts/select-xcode.sh`
4. `.github/scripts/boot-simulator.sh`
5. `.maestro/smoke.yaml`
6. `scripts/release/update-source.mjs`
7. `scripts/release/update-source.test.mjs`

## release.yml
- Triggers: push of tags `v*`, and `workflow_dispatch`.
- `runs-on: macos-26` (add a comment that `macos-latest` is the fallback if that label isn't available).
- Steps:
  1. Checkout; `actions/setup-node` with Node 22 and npm cache; `npm ci`.
  2. `.github/scripts/select-xcode.sh`: select the newest installed `/Applications/Xcode_26*.app` with `sudo xcode-select -s`, print `xcodebuild -version`, fail clearly if no Xcode 26 exists.
  3. Read version and build number from `app.json` with `node -p`. On a tag build, fail if the tag (minus `v`) doesn't equal `app.json` version.
  4. `npx expo prebuild --platform ios --no-install --clean`, then `pod install` in `ios/`.
  5. Find the `.xcworkspace` and scheme (don't hard-code `Pitbox` blindly; derive from the workspace name). Build unsigned for device: `xcodebuild -workspace … -scheme … -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath build CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build`. Pipe through `xcbeautify` if available, keeping the real exit code (`set -o pipefail`).
  6. Package: `Payload/<App>.app` zipped as `Pitbox-<version>.ipa`. Print its size.
  7. Upload the `.ipa` as a workflow artifact (always, also on manual runs).
  8. Only on tag builds: create release `v<version>` in `Muwusiz/pitbox-releases` with the `.ipa` attached, using `gh release create … --repo Muwusiz/pitbox-releases` with `GH_TOKEN: ${{ secrets.RELEASES_TOKEN }}`. Then check out the releases repo with the same token, copy the app icon to `icon.png` there if missing, run `node scripts/release/update-source.mjs` to update its `source.json`, commit as `github-actions[bot]` and push.
- Fail early with a clear message if `RELEASES_TOKEN` is missing on a tag build.
- `permissions: contents: read` for the code repo.

## simulator.yml
- Triggers: `workflow_dispatch` and push of tags `v*`.
- Same setup, Xcode selection and prebuild as release.yml.
- Build for the simulator: `-configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator'` (Release so the JS bundle is embedded; no Metro).
- `.github/scripts/boot-simulator.sh`: find an available iOS 26.x runtime and an iPhone device type for it (prefer the newest "Pro"), create and boot a simulator, wait until booted (`xcrun simctl bootstatus -b`), print its name and runtime. Fail clearly if there's no iOS 26 runtime.
- Install the `.app`, install Maestro (`curl -fsSL "https://get.maestro.mobile.dev" | bash`, add `$HOME/.maestro/bin` to PATH).
- Run `.maestro/smoke.yaml` twice: first with `xcrun simctl ui booted appearance light`, then `dark`, writing screenshots to `artifacts/screenshots/light/` and `artifacts/screenshots/dark/` (use Maestro's `--test-output-dir` or the flow's screenshot paths plus an env var for the folder).
- Always upload `artifacts/` (screenshots, Maestro output, and the simulator system log for the app collected with `xcrun simctl spawn booted log show --last 10m --predicate 'process == "Pitbox"'`) as a workflow artifact named `simulator-results`, even on failure.

## .maestro/smoke.yaml
`appId: com.muwusiz.pitbox`. Flow: `launchApp` (clearState) → assert "Garage" visible → assert "No cars yet" visible → assert "Add car" visible → screenshot `01-garage` → tap "Settings" → assert "Version" visible → screenshot `02-settings` → tap "Garage" → screenshot `03-garage-again`. Screenshot paths must go under the folder passed in from the workflow (`${SHOTS_DIR}` env var).

## scripts/release/update-source.mjs
Node 22, stdlib only, ES module. CLI:
```
node scripts/release/update-source.mjs --source <path to source.json> --version 0.1.0 --build 1 --ipa <path> --url <download URL> --icon-url <URL> --min-os 26.0 [--date <ISO>] [--notes "text"]
```
- If `source.json` doesn't exist, create it in AltStore source format: top-level `name` "Pitbox", `identifier` "com.muwusiz.pitbox.source", `apps` with one app: `name` "Pitbox", `bundleIdentifier` "com.muwusiz.pitbox", `developerName` "Muwusiz", `localizedDescription` "Track your RC cars: electronics, gearing, top speed and maintenance.", `iconURL`, `appPermissions` `{ "entitlements": [], "privacy": {} }`, and `versions` [].
- Prepend the new version object (newest first): `version`, `buildVersion`, `date` (ISO 8601, default now), `downloadURL`, `size` (bytes of the `.ipa` file), `minOSVersion`, `localizedDescription` (notes or "Pitbox <version>").
- If that exact version+build already exists, replace it instead of duplicating.
- Write pretty JSON with a trailing newline. Exit non-zero with a clear message on bad arguments.
- Export the pure update function so it can be tested.

## scripts/release/update-source.test.mjs
`node:test` tests: creates a new source; prepends a newer version; replaces a duplicate version; computes size from a temp file; rejects missing arguments.

## Don't
- Don't touch any app files (`app/`, `src/`, `package.json`, `app.json`, etc.), `planning/`, `tasks/`, `AGENTS.md`.
- Don't run `gh`, push, tag, commit, or call GitHub's API. Workflows can't be run locally; the reviewer will run them.
- Don't add other third-party GitHub Actions beyond `actions/checkout`, `actions/setup-node`, `actions/upload-artifact` (pin each to a major version).

## Done when
- `node --test scripts/release/` passes.
- Both workflow files are valid YAML (check with `node -e` + a YAML parse if a parser is available in `node_modules`, otherwise `npx --yes yaml-lint` or similar; say what you used).
- Shell scripts use `set -euo pipefail`.

## Report
End with exactly:
```
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: path — what changed
COMMANDS RUN: command — exit code — key output
ASSUMPTIONS: anything about runner images, Xcode paths, Maestro or the releases repo you couldn't verify
DEVIATIONS: or "none"
OPEN ISSUES: or "none"
```
Never claim a command passed unless you ran it.

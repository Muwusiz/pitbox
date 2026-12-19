# Pitbox plan

An iPhone app for keeping track of a large collection of RC cars: what's in each car, how it's geared, how fast it is, and what maintenance it needs. It's about maintenance and performance, not purchase records.

UI rules live in [STYLE.md](STYLE.md): minimal, native, real iOS 26 Liquid Glass, no slop.

## 1. Decisions so far

| Topic | Decision |
|---|---|
| Users | You, your dad and a couple of friends, each on their own iPhone. Maybe the App Store later, so it's built to App Store polish: anyone must understand it without help. |
| Platform | iPhone, iOS 26 minimum |
| Appearance | Dark mode only. No light mode. |
| Framework | Expo + TypeScript + Expo Router, using native iOS components for everything visible (see STYLE.md §11) |
| Development machine | Windows PC. No Mac. |
| Builds | GitHub Actions macOS runner builds an unsigned `.ipa` |
| Install | SideStore with a free Apple ID on each phone, with auto refresh for the 7-day expiry. No $99 account. |
| Updates | A Pitbox **source** for SideStore: GitHub Actions builds the `.ipa`, publishes it as a release, and updates a source file listing the new version. Everyone taps Update in SideStore. (See "Updates through SideStore" below the screens list.) |
| Storage | On the phone only (SQLite). No accounts, no cloud. |
| Who builds it | Claude plans, reviews and verifies; DeepSeek workers write the code (§9) |

## 2. Version 1 features

### Garage list (home screen)
- Scrolling list of cards, one per car: a large photo, with the name, up to 4 key stats (two to a row) and the number of open to-dos beside it. A car without a photo has an Add photo button in its place. An empty garage has an Add car button.
- New cars go at the top by default. Drag and drop to arrange the list however you like; the order is kept.
- **Search:** one native search field (Liquid Glass) for everything. Words are found in a car's name, motor, ESC, servo, receiver, pitch, notes, to-dos and added values, and each card says what matched. ESCs and servos in the library are listed below the cars. Values work too, alone or together: "6S", "2400 kV", "17T", "pinion 17", "over 60 mph", "50-70 mph", "mod 1", "no photo", "has notes".
- **Sort:** My order (hold and drag), name, calculated speed, measured speed or number of to-dos. Kept on this phone.
- Cover photo: the car's first photo, or a different one of its photos each day (a Settings choice).
- The number of open to-dos always shows when there are any.
- Which stats show on the cards is chosen in Settings (calculated top speed, voltage, best measured speed, kV, final drive ratio, rollout, motor RPM, weight).
- A plus button in the accent color at the top right adds a car, beside Edit.

### Car screen
- The car's name at the top, then its photos (none, one or many), half as tall as they are wide.
- Sections in the order set in Settings (same order for every car). Maintenance is first until you move it.
- Every field is optional. Empty fields, and sections with nothing filled in, are hidden. One Edit button at the bottom right shows every field under its own section, ready to fill in, and a New value row at the end that asks which section it goes in. Done hides the empty ones again. Filled values can be changed without it. A car with nothing filled in opens with everything showing.

### Fields

| Section | Field | Type |
|---|---|---|
| Car | Name | Text (the only thing needed to create a car) |
| Car | Photos | Any number of photos, or none |
| Car | Weight | Number (g or lb, per units setting) |
| Electronics | Motor | Text (model name) |
| Electronics | Motor kV | Number |
| Electronics | Peak motor power | Number (W) |
| Electronics | Continuous motor power | Number (W) |
| Electronics | ESC | Picked from the ESC library |
| Electronics | Battery capacity | Number (mAh) |
| Electronics | Cell count | − / + buttons (1S–12S, LiPo only). Shown as "6S", with the voltage under it in secondary text ("22.5 V") |
| Electronics | Volts per cell | Typed, or − / + in 0.05 V steps (3.00–4.35 V). Always on the car screen; empty means 3.75 V |
| Electronics | Receiver | Text |
| Servo | Steering servo | Picked from the servo library, or from another car's servo |
| Gearing | Pinion | Number (teeth) |
| Gearing | Spur | Number (teeth) |
| Gearing | Transmission ratio | Number (for example 2.85) |
| Gearing | Pitch / mod | Pick: common pitches (32P, 48P, 64P) and mods (Mod 0.5, Mod 0.8, Mod 1, Mod 1.5), or custom |
| Gearing | Tire outer diameter | Number (mm) |
| Performance | Final drive ratio | Calculated |
| Performance | Rollout | Calculated, in the tire diameter's unit |
| Performance | Motor RPM | Calculated from kV, cell count and volts per cell |
| Performance | Calculated top speed | Calculated |
| Performance | Power to weight | Calculated from the peak motor power, or the continuous one when there's no peak, and the weight. W/lb, or W/kg when weight is in kg or g |
| Performance | Best measured top speed | Number plus the date it was set (date filled in automatically, editable) |
| (top right) | Notes | Free text, as long as you like, separate from the to-dos. A button beside the … menu opens it in a sheet; its icon shows whether there are any. |
| Maintenance | To-do list | List of items, each with text, done/not done, date added. Ticked items move to a collapsed "Done" group. Hold and drag to rearrange; new items go last. |

**Battery:** one battery spec per car: total cell count and mAh. When two packs run in series (2×3S), you enter the combined total (6S). Voltage is always cell count × the car's volts per cell (3.75 V unless the car has its own).

**One motor, one ESC and one steering servo** per car. (Dual-motor builds just record one.)

**Hints:** fields that aren't obvious get a short hint line, for example under Transmission ratio: "Internal gear ratio of the transmission, listed in the car's manual."

### Servo library
- A separate list of servo models: brand, model number, size (Micro, Mini, Shorty, Standard, Tall boy or 1/5th, optional), and for each voltage rating its speed (s/60°) and torque (oz-in or kg-cm, per units setting).
- On a car you pick a servo from the library, or take the one another car uses. You never retype specs. The car doesn't record which voltage the servo runs at; the car screen shows its speed and torque at the highest voltage listed, without the voltage.
- Starts empty; you add servos as you go.
- Typing a brand (for a servo or an ESC) offers matching names: the common RC brands and the ones already in the library. Tapping one fills it in and moves on to the model.

### ESC library
- Pre-filled with Castle Creations and Hobbywing surface ESCs (brand + model). You can add your own.
- Opening an ESC or a servo lists the cars that use it. Tapping one opens the car. The ESCs that come with Pitbox open too, but can't be changed.
- Building this list is a research task (M3). It will be close to complete but needs occasional updates; models we miss can be added by hand.

### Copy from another car
- Every field except the cell count has a small copy icon next to its name when another car has a value for it. It shows which other cars have a value for that field (for example "Talion: 2050 kV") and copies the one you tap.

### Gearing calculator
- In a car's … menu. It starts with the car's pinion, spur, transmission ratio, tire diameter, kV, cell count and volts per cell. Changing them shows the new speed and leaves the car as it is.
- Below the results, lists the speed with each pinion and each spur near the car's own. Tapping one tries it.

### Revision history
- Everything in the app's data is covered: car fields, photos, maintenance items, garage order, and the servo and ESC libraries. A library edit shows in the history of every car that uses that part.
- Git-style history for each car: every change is recorded (field, old value, new value, time).
- You can view a car's history and undo any change.
- Deleting a car can be undone too: deleted cars stay in history and can be restored.

### Settings
- **Custom values:** people can add their own, with a name and an optional unit, from a section on the car screen or in Car screen layout. Each one is on every car and shared with the garage; each car has its own value. Changing the unit doesn't convert numbers. Deleting one keeps the cars' values, and adding it again with the same name and unit brings them back.
- **Duplicate a car:** copies every value except the best measured speed, under a new name. Photos, to-dos and notes aren't copied.
- **To-dos tab:** the to-dos of every car with some open, between Garage and Library. Ticked ones move to the car's collapsed "Done" group, and a car with nothing left open stays until you leave the tab. The plus button adds a to-do to any car. Hold and drag a to-do to rearrange it within its car, the same order as on the car screen. A car's name opens the car.
- **Car screen layout:** looks like the car screen, filled with a made-up car. Hold and drag a value to anywhere, or a section title to move the whole section (Maintenance too). Sections can be added, renamed and removed. Maintenance holds the to-dos, so it can't be removed. A removed section's values move to the one above. Applies to every car. Stored as a personal device preference, not in the car database. An export includes it.
- **Garage list stats:** pick which 2–3 stats show on each car in the list.
- **Units:** every unit is set on its own, so any mix of imperial and metric works. Defaults: mph, lb, oz-in.
- **Accent color:** the tint used across the whole app (buttons, links, the Add car button). A short list of system colors; system blue by default.
- **Cover photo:** first photo, or a different photo each day.
- **Photo quality:** Smaller (1280 px), Standard (2048 px, default) or Best (4096 px). Applies to new photos. Originals stay in the Photos library.
- **Free up space:** permanently removes deleted photos older than 30 days. Until then, deleted photos stay so their deletion can be undone.
- Settings are personal preferences for that phone and are not part of revision history.
- **Report a problem / Suggest a change:** a short text sent to the sync server, with the Pitbox and iOS versions and nothing about who sent it. `npm run reports` in `server` prints them.
- **Export data / Import data** (below).

### Import and export
- Export writes one file with every car, the libraries, history, photos and this phone's settings, and saves or shares it through the iOS share sheet (Files, AirDrop, etc.).
- Import reads that file back and asks each time: **replace** everything on the phone, or **merge** with it. Replacing also brings back the settings; merging keeps the phone's own.
- This matters with sideloading: if the app gets deleted, its data goes with it. Settings shows when you last exported.

## 3. Calculations

```
Final drive ratio (FDR) = (spur ÷ pinion) × transmission ratio
Rollout                 = π × tire OD ÷ FDR (distance per motor turn)
Voltage                 = cell count × volts per cell (set on each car; 3.75 V when empty)
Motor rpm               = kV × voltage
Wheel rpm               = motor rpm ÷ FDR
Top speed (mph)         = wheel rpm × π × tire OD (mm) × 60 ÷ 1,609,344
Top speed (km/h)        = wheel rpm × π × tire OD (mm) × 60 ÷ 1,000,000
```
- It's a theoretical no-load figure, labelled "calculated", shown next to your best measured speed.
- Motor RPM needs only kV and cell count. Top speed is shown only when kV, cell count, pinion, spur, transmission ratio and tire OD are all filled in.
- Calculations get unit tests with worked examples.

## 4. Data and durability

- **SQLite** on the phone (`expo-sqlite`).
- **Dev builds use their own database file** (`pitbox-dev.db`, chosen when `__DEV__` is true or the code was published as a test version). The dev build shares the release app's bundle ID, so this keeps experiments from ever touching the real garage.
- **Migrations:** the database has a version number. Each app update brings numbered migrations that only add tables or columns; nothing is dropped or renamed in a way that loses data. A test opens every older database version and checks that it upgrades cleanly with nothing lost.
- **Export format** has its own version number, so files from older app versions always import.
- **Values are stored per field** (car, field key, value) rather than one column per field. Adding a field later needs no table changes, and history and "copy from" work the same way for every field.
- **History is append-only.** Undo writes a new change instead of erasing an old one.
- **Photos** are saved as files in the app's storage, referenced from the database, and included in exports.

Draft tables:
```
cars            id, name, sort_order, created_at, deleted_at
photos          id, car_id, file_path, sort_order, created_at, deleted_at
car_values      car_id, field_key, value, updated_at
history         id, car_id, field_key, old_value, new_value, changed_at, kind (edit / create / delete / restore / undo)
maintenance     id, car_id, text, done, position, created_at, done_at
servos          id, brand, model, size, created_at
servo_ratings   servo_id, voltage, speed_s60, torque_oz_in
escs            id, brand, model, builtin, created_at
meta            schema_version, last_export_at
```
Device preferences (not in the database): car screen layout, list stats, units.
The garage list order is part of the car data (`sort_order`), so it survives export and import.

## 5. Later versions

- **Voice notes into the maintenance list.** First as a link the Action Button opens through a Shortcut (`pitbox://voice-note`), recording straight into the car's maintenance list. Later as a native App Intent, so it can record from the lock screen.
- **Battery library**, like the servo library.
- **Li-ion support** (maybe): a battery chemistry choice with its own volts per cell.
- **Shared garage** that syncs between phones almost instantly, through Cloudflare, with nightly backups to a private GitHub repo. Plan: [SHARED-GARAGE.md](SHARED-GARAGE.md). Version 1 prepares for it: every car, photo, item and change has a unique ID (UUID), so merging and syncing never duplicate anything.

## 6. Decided against (for now)

Dual motors / second ESC, tutorial or walkthrough screens, backup reminders, purchase price and date, suspension settings (too different between cars), tire library (OD is enough), setup snapshots (history covers it), run log, maintenance reminders, archive of sold or retired cars, brand / model / scale, diff oils, transmitter, connector type, ESC firmware, motor timing, ESC amp rating, battery C rating, 2WD / 4WD, sensored / sensorless.

## 7. Screens

1. **Garage** — list of cars, with a plus button and Edit in the nav bar.
2. **Car** — name with the calculated top speed beside it, photos, sections in your order, values edited in their rows, history in the nav bar menu.
3. **Copy value** — native sheet with the other cars that have a value for a field.
4. **Pick servo / Pick ESC** — searchable native list, "Add new" at the top.
5. **Library** — its own tab between To-dos and Settings, with a switch between ESCs and servos.
6. **History** — a car's changes, newest first, each with Undo. Deleted cars are listed in a "Recently deleted" area to restore.
7. **Settings** — in this order: appearance (accent color, list stats, car screen layout), units, photos (cover photo mode, quality, free up space), data (export, import, Recently Deleted), shared garage, feedback, version.

First launch shows an empty garage ("No cars yet" + "Add car"). No tutorial screens: clear empty states, plain labels and field hints do the explaining.

### Updates through SideStore
1. A version tag pushed to GitHub (for example `v0.3.0`) starts the build workflow.
2. The workflow in the private code repo builds the unsigned `.ipa`, publishes it as a release in the public `pitbox-releases` repo, and updates `source.json` there: the newest version first, with its download link, size and date. (It needs a token with write access to the releases repo only, stored as a secret.)
3. SideStore on each phone has the Pitbox source added once. When the source lists a newer version, SideStore shows Update; tapping it downloads the `.ipa` and re-signs it with that person's own Apple ID. Data stays because the app keeps the same bundle ID.

Things to know:
- **SideStore's docs confirm one-tap updates but don't document adding custom sources.** SideStore is an AltStore fork and the AltStore source format is well documented, so it should work; M0 proves it. Fallback: the workflow publishes the `.ipa` link, and people install updates by opening it in SideStore.
- **The `.ipa` link must be downloadable without a login.** A private GitHub repo's release files aren't, so either the repo is public, or releases go to a separate public releases-only repo (or your server later).
- **One-time setup on each phone** (you'll do this for your dad and friends): iloader on a computer once (on Windows it needs iTunes), the LocalDevVPN app, then SideStore with their Apple ID. Installs, updates and refreshes need Wi-Fi and LocalDevVPN switched on.
- **Free Apple ID limits:** 3 sideloaded apps at once including SideStore itself, and 10 new app IDs a week. Future add-ons like an Action Button extension may count against these; we'll check when we get there.
- **Keep the bundle ID the same forever** (`com.muwusiz.pitbox`), or updates become a separate app and data doesn't carry over.

## 8. Milestones

Each milestone ends with something you can try on your phone.

| # | Milestone | Done when |
|---|---|---|
| M0 | **Pipeline proof** — git repo, Expo project, Jest, GitHub Actions unsigned `.ipa`, simulator run with Maestro screenshots, GitHub Release, SideStore source. A two-tab app with native tabs and one `GlassView` button. | It installs on your iPhone through the Pitbox source with real Liquid Glass, and a second tagged version arrives as an update with data kept. This proves the riskiest parts first. |
| M1 | **Data layer** — SQLite schema, migrations, history log, calculations, unit tests | Tests pass, including the migration test |
| M2 | **Garage and car screens** — add, edit, delete cars; photo; all v1 fields; hidden empty fields | You can enter one of your real cars |
| M3 | **Libraries** — servo library, ESC library with the Castle + Hobbywing list | You can pick a servo and ESC for a car |
| M4 | **Performance** — FDR and top speed, best measured speed, "Copy from…" on every field | The numbers match a hand calculation |
| M5 | **Maintenance list** | Add, tick off and delete to-dos |
| M6 | **Revision history** — history screen, undo, restore deleted cars | Undo works for edits and deletes |
| M7 | **Settings** — section order, list stats, units, volts per cell, accent color; drag to reorder the garage list | Reordering applies to every car |
| M8 | **Import and export** | Export, delete the app, reinstall, import: everything is back |
| M9 | **Polish** — every screen against the STYLE.md checklist, side by side with Apple's apps | Passes the checklist on device |

## 9. Testing

Four layers, each closer to the real phone:

| Layer | Where | When | What it catches |
|---|---|---|---|
| Unit tests (Jest) | Windows PC | Every task | Calculations, database migrations, revision history and undo, import/export |
| Web preview | Expo web in Claude's built-in browser | During UI tasks | Flows and logic: does adding, editing, reordering work. Native parts show plain stand-ins, so not the look. |
| iOS Simulator | GitHub Actions macOS runner, iOS 26 simulator, Maestro flows | Before every install on your phone | Real rendering (Liquid Glass, fonts, lists), crashes, launch. Dark-mode screenshots are checked against STYLE.md. |
| Your iPhone | SideStore install | End of each milestone | Touch feel, real photos, performance with 50+ cars |

- Mac minutes are limited on a private repo (about 200 a month on the free plan), so the simulator job runs only on demand (when screens change), not on every push or tag. Builds run on Apple Silicon runners (about 4x faster than Intel) with ccache and the CocoaPods cache.
- **Dev build loop:** the `Dev build` workflow makes a Debug build with `expo-dev-client` under the same bundle ID, published to the `dev` release of `pitbox-releases` (never in `source.json`). Installed through SideStore it replaces Pitbox on your phone, so it uses no extra app slot. It loads code from `npm run dev` on the PC over Wi-Fi, so changes show up in seconds. A new dev build is only needed when native packages or `app.json` change. Installing a release (SideStore Update) swaps back to the normal app.
- **Test versions:** the installed release can download newer code and restart into it, so most phone tests need no reinstall. `node scripts/release/publish-test.mjs` publishes one to the sync server. Only people in the server's `DEV_GARAGE` can get it, by tapping the version in Settings five times; for everyone else those taps do nothing. A test version is signed with a key that only the PC has, uses `pitbox-dev.db` like a dev build, and only runs on the release it was made for. Changes to native packages or `app.json` still need a dev build or a release. Setup is in `server/README.md`.

## 10. How we work

- **Planning first.** No code until this plan is agreed. Changes to the plan are made here.
- **Claude** splits each milestone into small task files (in `tasks/`): goal, the files it may touch, what done looks like, and how to check it.
- **DeepSeek workers** (via `deepseek-agent.cmd`) write the code, one task at a time per set of files. Two workers never edit the same files.
- **Claude reviews** each worker's permission requests one at a time against the task, and asks you only when something goes beyond what you've approved.
- **Claude verifies** every finished task itself (type check, tests, reading the diff) before calling it done.
- **You test** on your iPhone at the end of each milestone. A milestone is only done when you've tried it.

## 11. Open questions

None. The plan is complete.

Answered:
- Both repos are on the **Muwusiz** GitHub account: private `Muwusiz/pitbox` and public `Muwusiz/pitbox-releases`. Bundle ID: `com.muwusiz.pitbox`, never changed.
- The app is called **Pitbox**.
- Code lives in a **private** repo. Builds are published to a separate **public releases-only repo** (`pitbox-releases`) that holds the `.ipa` files and `source.json`, nothing else.
- Top speed uses 3.75 V per cell by default, adjustable on each car.
- LiPo only for now; maybe Li-ion later.
- A car doesn't record its servo's operating voltage.
- Import asks each time whether to replace or merge.
- Garage list: newest at top by default, drag and drop to rearrange.

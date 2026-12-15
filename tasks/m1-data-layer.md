# M1: Data layer (SQLite, history, undo, calculations, units)

Repo: `D:/source/code/RCGarage` (the app is Pitbox). Read `AGENTS.md`, then `planning/PLAN.md` §2 (Fields, Revision history), §3 (Calculations) and §4 (Data and durability). This task has **no UI work**: it builds the data layer the screens in M2 will use.

## Goal
A tested data layer under `src/data/`:
- SQLite schema with numbered, additive-only migrations.
- Repository functions for cars, per-field values, garage order and maintenance items, all recording append-only history.
- Undo of any history entry, done by writing a new change (never by erasing history).
- Pure calculation and unit-conversion modules.
- Everything covered by Jest tests that run on Windows.

## Packages
Install with `npx expo install expo-sqlite expo-crypto` (no other packages). Check the real APIs in `node_modules/expo-sqlite` (types) before using them; don't guess. Use the **synchronous** expo-sqlite API (`openDatabaseSync`, `execSync`, `runSync`, `getAllSync`, `getFirstSync`, `withTransactionSync`, or whatever the SDK 58 types actually name them).

## Design

### 1. Database interface (`src/data/db.ts`)
A small synchronous interface the rest of the layer uses, so tests can run without a phone:
```ts
export interface Db {
  exec(sql: string): void;                       // multiple statements, no params
  run(sql: string, params?: SqlValue[]): void;
  all<T>(sql: string, params?: SqlValue[]): T[];
  get<T>(sql: string, params?: SqlValue[]): T | undefined;
  transaction<T>(fn: () => T): T;
}
export type SqlValue = string | number | null;
```
- `src/data/db.expo.ts`: `openAppDb(): Db` backed by expo-sqlite. The file name is `pitbox-dev.db` when `__DEV__` is true, otherwise `pitbox.db` (PLAN §4: dev builds share the app's bundle ID and must never touch the real garage). Enable `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`.
- `src/data/test-db.ts`: `openTestDb(): Db` backed by Node's built-in `node:sqlite` (`DatabaseSync`, in-memory). No npm package for this. It is only imported from tests.
- Data tests must run under Jest's **node** environment. Use a `/** @jest-environment node */` docblock at the top of each data test file, or a second Jest project in `package.json` for `src/data/**`; pick whichever actually works and say which in the report. Keep the existing `src/lib/version.test.ts` passing.

### 2. Schema and migrations (`src/data/schema.ts`, `src/data/migrate.ts`)
- `migrations: { version: number; sql: string }[]`, starting at version 1. `migrate(db)` reads `PRAGMA user_version`, applies each newer migration inside a transaction, and sets `user_version`. Running it twice is a no-op.
- Rule, written as a comment above the list: migrations only add tables, columns or indexes; never drop, rename or rewrite data.
- Version 1 tables (all ids are UUID text from `expo-crypto`'s `randomUUID()`; times are ISO-8601 UTC text):
  ```
  cars          id PK, name TEXT NOT NULL, sort_order REAL NOT NULL, created_at, deleted_at NULL
  photos        id PK, car_id → cars, file_path TEXT NOT NULL, sort_order REAL NOT NULL, created_at, deleted_at NULL
  car_values    car_id → cars, field_key TEXT, value TEXT NOT NULL, updated_at, PRIMARY KEY (car_id, field_key)
  maintenance   id PK, car_id → cars, text TEXT NOT NULL, done INTEGER 0/1, created_at, done_at NULL, deleted_at NULL
  servos        id PK, brand TEXT, model TEXT, created_at, deleted_at NULL
  servo_ratings servo_id → servos, voltage REAL, speed_s60 REAL NULL, torque_kgcm REAL NULL, PRIMARY KEY (servo_id, voltage)
  escs          id PK, brand TEXT, model TEXT, builtin INTEGER 0/1, created_at, deleted_at NULL
  history       id PK, car_id NULL → cars, kind TEXT, target TEXT, target_id TEXT NULL, field_key TEXT NULL,
                old_value TEXT NULL, new_value TEXT NULL, undoes_id TEXT NULL, changed_at
  ```
  Add indexes on `history(car_id, changed_at)`, `car_values(car_id)`, `maintenance(car_id)`, `photos(car_id)`.
- `history.kind`: `create | edit | delete | restore | reorder | undo`. `history.target`: `car | value | maintenance` for now (photos and libraries come later; the columns already allow them).
- Servo/ESC tables are created now but get no repository functions in M1.

### 3. Field registry (`src/data/fields.ts`)
One list describing every car field from PLAN §2 "Fields" (except Name, Photos, the to-do list and the calculated values): `key`, `section` (`car | electronics | servo | gearing | performance`), `kind` (`text | number | integer | cells | pitch | ref | date-number`), and for numbers the canonical unit. Canonical storage units: weight **g**, tire OD **mm**, speeds **km/h**, torque **kg-cm**. Keys, for example: `weight_g`, `motor`, `motor_size`, `motor_kv`, `esc_id`, `battery_mah`, `cells`, `receiver`, `servo_id`, `pinion`, `spur`, `trans_ratio`, `pitch`, `tire_od_mm`, `best_speed_kmh`, `best_speed_date`. Values are stored as text; export a `parseNumber(value)` helper that returns `number | null`.

### 4. Repository (`src/data/repo.ts`)
Functions take a `Db` as the first argument (no global state) and run each change plus its history row in **one transaction**:
- `createCar(db, name)` → new car **at the top** of the garage (smallest `sort_order` minus 1). History: `create`.
- `renameCar(db, carId, name)` → history `edit` with `field_key = 'name'`.
- `setValue(db, carId, fieldKey, value | null)` → upsert, or delete the row when `null`/empty. History: `edit` with old and new value. No history row if the value didn't change. Reject unknown field keys.
- `deleteCar` / `restoreCar` → set/clear `deleted_at`. History: `delete` / `restore`.
- `moveCar(db, carId, beforeCarId | null)` → change `sort_order` so the car sits before the given car (or at the end). History: `reorder` with old and new `sort_order`.
- `listCars(db)` → non-deleted cars ordered by `sort_order`, each with its values as a `Record<string, string>`. `getCar(db, id)`. `listDeletedCars(db)`.
- Maintenance: `addTodo(db, carId, text)`, `editTodo`, `setTodoDone(db, id, done)` (sets/clears `done_at`), `deleteTodo` (soft), `listTodos(db, carId)` (open first by `created_at`, then done). Each writes history with `target = 'maintenance'`.
- `carHistory(db, carId)` → newest first.
- `undo(db, historyId)` → applies the inverse of that entry as a **new** change with `kind = 'undo'` and `undoes_id` set, and returns it. Cases: edit → restore old value; create → delete the car; delete → restore; restore → delete; reorder → old `sort_order`; maintenance edits likewise. Undoing an `undo` entry re-applies the original (redo). Throws a clear error if the target no longer exists.
- `now()` and the UUID function must be injectable (a parameter or module-level setter) so tests are deterministic.

### 5. Calculations (`src/data/calc.ts`)
Pure functions from PLAN §3, each returning `null` when an input is missing, zero or negative:
- `finalDriveRatio(spur, pinion, transRatio)`
- `packVoltage(cells, voltsPerCell)`
- `topSpeedKmh({ kv, cells, voltsPerCell, spur, pinion, transRatio, tireOdMm })` and `topSpeedMph(...)`
- `calcForCar(values: Record<string,string>, voltsPerCell)` → `{ fdr, voltage, topSpeedKmh }` using the field keys above.

### 6. Units (`src/data/units.ts`)
Conversions to and from the canonical units for every unit the Settings will offer: weight g/oz/lb/kg, speed km/h/mph, torque kg-cm/oz-in, length mm/in. Plus a `formatCells(cells, voltsPerCell)` returning `{ label: "6S", voltage: "22.2 V" }`.

## Tests (all under `src/data/`)
- `migrate.test.ts`: a fresh DB migrates to the latest version with every table present; migrating twice changes nothing; a DB stuck at version 1 **with data in it** still has all its data after `migrate` (this is the pattern every future migration test follows).
- `repo.test.ts`: create puts new cars at the top; setValue writes history only on real changes; unknown field key throws; delete/restore; moveCar; todos; undo for every kind, including undo of undo; history newest first; each change and its history row commit together.
- `calc.test.ts`: worked examples, written out in comments. Required case: kV 2050, 6S at 3.7 V, pinion 16, spur 46, trans ratio 2.85, tire OD 140 mm → FDR 8.194 (46/16 × 2.85), 22.2 V, motor 45,510 rpm, wheel ≈ 5,554 rpm, top speed ≈ 91.1 mph / 146.6 km/h. Check the arithmetic yourself and show it in CALC CHECK. Plus missing-input and zero cases.
- `units.test.ts`: round trips and known values (1 lb = 453.59237 g, 1 mph = 1.609344 km/h, 1 kg-cm = 13.8874 oz-in).

## Don't
- Don't change any screen, `src/app/`, `src/components/`, `app.json`, `.github/`, `planning/`, `tasks/`, `scripts/`, `AGENTS.md`.
- Don't add packages other than `expo-sqlite` and `expo-crypto`. No ORMs, no `better-sqlite3`.
- Don't start servers, don't run `expo prebuild`, don't commit or touch git.
- Don't run inline `node -e` code; if you need a scratch script, write it to a visible file in `%TEMP%` and run that.

## Done when
- `npm test` passes (old and new tests).
- `npx tsc --noEmit` has 0 errors.
- `npm run lint` has 0 errors.
- `npx expo export --platform web` still succeeds. If expo-sqlite breaks the web bundle, make `db.expo.ts` iOS-only (`db.expo.ios.ts` plus a web stub that throws a clear "not supported on web" error) and say so in the report.

## Report
End with exactly:
```
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: path — what changed (one per line)
PACKAGES: each package added with its version
COMMANDS RUN: command — exit code — key output (errors verbatim)
API NOTES: the exact expo-sqlite and expo-crypto functions used, and where you confirmed them in node_modules; how Jest runs the data tests
CALC CHECK: your hand arithmetic for the required calc example
DEVIATIONS: or "none"
OPEN ISSUES: or "none"
```
Never claim a command passed unless you ran it.

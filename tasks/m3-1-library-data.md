# M3-1: Servo and ESC library data

Repo: `D:/source/code/RCGarage` (Pitbox). Read `AGENTS.md`, `planning/PLAN.md` (§2 "Servo library", "ESC library", §4 storage), `src/data/schema.ts` (the `servos`, `servo_ratings` and `escs` tables already exist), `src/data/repo.ts` and `src/data/photos.ts` (how history rows are written with `getRepoDeps()`), `src/data/data-provider.tsx` / `data-provider.web.tsx`, `src/data/test-db.ts` and an existing test such as `src/data/photos.test.ts`.

**Two other workers run at the same time** and build screens against `src/data/servos.ts` and `src/data/escs.ts`. Those files hold a fixed contract: keep every exported name, signature and type exactly as it is and fill in the bodies. Remove the "not implemented" stubs and the `void` lines.

## Do
1. **`src/data/servos.ts`.** Implement everything.
   - `ratings` are stored in `servo_ratings`; `updateServo` replaces the whole set.
   - Trim brand and model; store an empty one as null.
   - Each add, update and delete writes one history row: `target: 'servo'`, `target_id` = servo id, `car_id` null, `kind` 'create' / 'edit' / 'delete', and old_value / new_value as a JSON string of `{ brand, model, ratings }` (null for create's old and delete's new).
   - `evaluateServoInput` error texts, short and plain: "Add a brand or model.", "Voltages must be above 0.", "Each voltage can only be listed once.", "Speed and torque must be above 0."
   - Undo for these rows is M6; don't touch `repo.ts`.
2. **`src/data/escs.ts`.** Implement everything, same rules and history (`target: 'esc'`).
   - `updateEsc` and `deleteEsc` throw for built-in ESCs.
   - `evaluateEscInput` errors: "Add a brand or model.", "That ESC is already in the list." Compare case-insensitively and with trimmed text.
3. **`src/data/esc-catalog.ts`.** Export `BUILTIN_ESCS: readonly { brand: string; model: string }[]` with exactly this list. Brands are "Castle Creations" and "Hobbywing".
   - Castle Creations: Mamba X, Mamba X Pro, Mamba Micro X2, Mamba Monster X, Mamba Monster X 8S, Mamba XLX2, Mamba Max Pro, Copperhead 10, Sidewinder 4, Sidewinder 8th.
   - Hobbywing: EzRun MAX4, EzRun MAX5 G2, EzRun MAX6 G2, EzRun MAX8 G2, EzRun MAX10 G2, EzRun MAX10 SCT, EzRun Mini28, QuicRun 10BL60, QuicRun 10BL120, QuicRun 16BL30, QuicRun 8BL150, QuicRun WP 1060, QuicRun WP 880, XeRun XR8 Plus, XeRun XR10 Pro G2.
   - `seedBuiltinEscs` inserts missing ones with `builtin = 1`, no history rows, and never touches existing rows, including deleted or edited ones.
4. **Seeding.** Call `seedBuiltinEscs(db)` once after migrations, where the database is opened (`data-provider.tsx`, and the web provider too if it opens a db). Change nothing else in those files.
5. **Tests.** Write `src/data/servos.test.ts` and `src/data/escs.test.ts` covering:
   - add, update, delete and list order;
   - ratings replaced on update and sorted by voltage;
   - `carsUsingServo` / `carsUsingEsc`, using `setValue(db, carId, 'servo_id' | 'esc_id', id)`;
   - history rows;
   - validation errors;
   - built-ins can't be edited or deleted;
   - the seed is idempotent (run twice, same count) and fills in a missing built-in.

## Don't
- Don't change `schema.ts`, `migrate.ts` or `repo.ts`, or any file under `src/components` or `src/app`.
- Don't change `src/data/store.tsx`: the reviewer already added `useServos`, `useServo`, `useEscs` and `useEsc`.
- Don't add packages.
- If a check fails only in files you didn't touch, another worker is mid-change: say so, don't fix it.

## Checks
`npm test`, `npx tsc --noEmit`, `npm run lint`.

## Report
End with:
STATUS: DONE | PARTIAL | BLOCKED
SUMMARY: 2-4 sentences.
FILES CHANGED: one line per file — path — what changed.
COMMANDS RUN: each command — exit code — key output.
DEVIATIONS: or "none".
OPEN ISSUES: or "none".

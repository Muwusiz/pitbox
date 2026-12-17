/**
 * Export and import for the whole garage.
 *
 * The backup is a plain JSON document with every row from the nine data
 * tables (soft-deleted rows and history included) plus the photo files as
 * base64. An exported file also holds the phone's settings, but a shared garage
 * and its backups never do.
 *
 * Import can replace the phone's data or merge the backup into it. Merging
 * keeps existing rows (same primary key) and adds only what is missing.
 * Built-in ESCs are seeded with random ids on each phone, so in a merge they
 * match by brand + model instead of id and imported car values are pointed at
 * the local ESC id.
 */
import { matchCustomFields } from './custom-fields';
import { formatDay } from './dates';
import type { Db, SqlValue } from './db';
import { latestVersion } from './migrate';
import { MOTOR_SIZE_MERGED, mergeMotorSize } from './motor-size';
import { FILL_SERVO_SIZES_SQL, SERVO_SIZE_ADDED } from './servo-size';
import { exportSettings, importSettings } from './prefs';
import { getRepoDeps } from './repo';

export const BACKUP_FORMAT = 'pitbox-backup';
export const BACKUP_VERSION = 1;

export interface BackupCarRow {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  deleted_at: string | null;
}

export interface BackupPhotoRow {
  id: string;
  car_id: string;
  file_path: string;
  sort_order: number;
  created_at: string;
  deleted_at: string | null;
}

export interface BackupCarValueRow {
  car_id: string;
  field_key: string;
  value: string;
  updated_at: string;
}

export interface BackupMaintenanceRow {
  id: string;
  car_id: string;
  text: string;
  done: number;
  position?: number | null;
  created_at: string;
  done_at: string | null;
  deleted_at: string | null;
}

export interface BackupServoRow {
  id: string;
  brand: string | null;
  model: string | null;
  size?: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface BackupServoRatingRow {
  servo_id: string;
  voltage: number;
  speed_s60: number | null;
  torque_kgcm: number | null;
}

export interface BackupEscRow {
  id: string;
  brand: string | null;
  model: string | null;
  builtin: number;
  created_at: string;
  deleted_at: string | null;
}

export interface BackupCustomFieldRow {
  id: string;
  name: string;
  unit: string | null;
  section: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface BackupHistoryRow {
  id: string;
  car_id: string | null;
  kind: string;
  target: string;
  target_id: string | null;
  field_key: string | null;
  old_value: string | null;
  new_value: string | null;
  undoes_id: string | null;
  changed_at: string;
  /** Missing in exports from before shared garages. */
  author?: string | null;
  detail?: string | null;
}

export interface BackupTables {
  cars: BackupCarRow[];
  photos: BackupPhotoRow[];
  car_values: BackupCarValueRow[];
  maintenance: BackupMaintenanceRow[];
  servos: BackupServoRow[];
  servo_ratings: BackupServoRatingRow[];
  escs: BackupEscRow[];
  /** Empty for files from before 0.2.3, which don't have it. */
  custom_fields: BackupCustomFieldRow[];
  history: BackupHistoryRow[];
}

export interface Backup {
  format: 'pitbox-backup';
  version: 1;
  schemaVersion: number;
  exportedAt: string;
  tables: BackupTables;
  photoFiles: Record<string, string>;
  /** Only in files from Export data, since 0.2.2. */
  settings?: Record<string, string>;
}

export interface ImportSummary {
  cars: number;
  photos: number;
}

export type ImportMode = 'replace' | 'merge';

const TABLE_ORDER = [
  'cars',
  'photos',
  'car_values',
  'maintenance',
  'servos',
  'servo_ratings',
  'escs',
  'custom_fields',
  'history',
] as const;

type TableName = (typeof TABLE_ORDER)[number];

type BackupRow = Record<string, SqlValue>;

interface ColumnSpec {
  name: string;
  type: 'string' | 'number';
  nullable?: boolean;
  /** Older exports don't have this column. */
  optional?: boolean;
}

const TABLE_COLUMNS: Record<TableName, readonly ColumnSpec[]> = {
  cars: [
    { name: 'id', type: 'string' },
    { name: 'name', type: 'string' },
    { name: 'sort_order', type: 'number' },
    { name: 'created_at', type: 'string' },
    { name: 'deleted_at', type: 'string', nullable: true },
  ],
  photos: [
    { name: 'id', type: 'string' },
    { name: 'car_id', type: 'string' },
    { name: 'file_path', type: 'string' },
    { name: 'sort_order', type: 'number' },
    { name: 'created_at', type: 'string' },
    { name: 'deleted_at', type: 'string', nullable: true },
  ],
  car_values: [
    { name: 'car_id', type: 'string' },
    { name: 'field_key', type: 'string' },
    { name: 'value', type: 'string' },
    { name: 'updated_at', type: 'string' },
  ],
  maintenance: [
    { name: 'id', type: 'string' },
    { name: 'car_id', type: 'string' },
    { name: 'text', type: 'string' },
    { name: 'done', type: 'number' },
    { name: 'position', type: 'number', nullable: true, optional: true },
    { name: 'created_at', type: 'string' },
    { name: 'done_at', type: 'string', nullable: true },
    { name: 'deleted_at', type: 'string', nullable: true },
  ],
  servos: [
    { name: 'id', type: 'string' },
    { name: 'brand', type: 'string', nullable: true },
    { name: 'model', type: 'string', nullable: true },
    { name: 'size', type: 'string', nullable: true, optional: true },
    { name: 'created_at', type: 'string' },
    { name: 'deleted_at', type: 'string', nullable: true },
  ],
  servo_ratings: [
    { name: 'servo_id', type: 'string' },
    { name: 'voltage', type: 'number' },
    { name: 'speed_s60', type: 'number', nullable: true },
    { name: 'torque_kgcm', type: 'number', nullable: true },
  ],
  escs: [
    { name: 'id', type: 'string' },
    { name: 'brand', type: 'string', nullable: true },
    { name: 'model', type: 'string', nullable: true },
    { name: 'builtin', type: 'number' },
    { name: 'created_at', type: 'string' },
    { name: 'deleted_at', type: 'string', nullable: true },
  ],
  custom_fields: [
    { name: 'id', type: 'string' },
    { name: 'name', type: 'string' },
    { name: 'unit', type: 'string', nullable: true },
    { name: 'section', type: 'string', nullable: true },
    { name: 'created_at', type: 'string' },
    { name: 'deleted_at', type: 'string', nullable: true },
  ],
  history: [
    { name: 'id', type: 'string' },
    { name: 'car_id', type: 'string', nullable: true },
    { name: 'kind', type: 'string' },
    { name: 'target', type: 'string' },
    { name: 'target_id', type: 'string', nullable: true },
    { name: 'field_key', type: 'string', nullable: true },
    { name: 'old_value', type: 'string', nullable: true },
    { name: 'new_value', type: 'string', nullable: true },
    { name: 'undoes_id', type: 'string', nullable: true },
    { name: 'changed_at', type: 'string' },
    { name: 'author', type: 'string', nullable: true, optional: true },
    { name: 'detail', type: 'string', nullable: true, optional: true },
  ],
};

const INSERT_ORDER: readonly TableName[] = [
  'cars',
  'escs',
  'servos',
  'custom_fields',
  'photos',
  'car_values',
  'maintenance',
  'servo_ratings',
  'history',
];

const DELETE_ORDER: readonly TableName[] = [
  'history',
  'servo_ratings',
  'maintenance',
  'photos',
  'car_values',
  'cars',
  'servos',
  'escs',
  'custom_fields',
];

const BAD_BACKUP = "This isn't a Pitbox backup.";
const NEWER_BACKUP = 'This backup is from a newer version of Pitbox. Update the app first.';

/** The day in the phone's time zone, or the raw text when it isn't a date. */
export function formatBackupDate(raw: string): string {
  const time = Date.parse(raw);

  if (!Number.isFinite(time)) {
    return raw;
  }

  const date = new Date(time);

  return formatDay(date);
}

/** Every row from the nine data tables, plus any photo file `readPhoto` can find. */
export function buildBackup(
  db: Db,
  readPhoto: (relativePath: string) => string | null
): Backup {
  const tables = {} as BackupTables;

  for (const table of TABLE_ORDER) {
    const columns = TABLE_COLUMNS[table].map((column) => column.name).join(', ');

    tables[table] = db.all<BackupRow>(
      `SELECT ${columns} FROM ${table} ORDER BY rowid ASC`
    ) as unknown as never;
  }

  const photoFiles: Record<string, string> = {};
  const seenPaths = new Set<string>();

  for (const photo of tables.photos) {
    const path = photo.file_path;

    if (seenPaths.has(path)) {
      continue;
    }

    seenPaths.add(path);

    const base64 = readPhoto(path);

    if (base64 !== null) {
      photoFiles[path] = base64;
    }
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: latestVersion,
    exportedAt: getRepoDeps().now(),
    tables,
    photoFiles,
  };
}

/** The file Export data writes: the garage and this phone's settings. */
export function buildExport(
  db: Db,
  readPhoto: (relativePath: string) => string | null
): Backup {
  return { ...buildBackup(db, readPhoto), settings: exportSettings(db) };
}

/** Validate the JSON text of a backup file and return it. */
export function parseBackup(text: string): Backup {
  let data: unknown;

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(BAD_BACKUP);
  }

  if (!isRecord(data) || data.format !== BACKUP_FORMAT) {
    throw new Error(BAD_BACKUP);
  }

  const schemaVersion = data.schemaVersion;

  if (
    typeof schemaVersion !== 'number' ||
    !Number.isInteger(schemaVersion) ||
    schemaVersion < 1
  ) {
    throw new Error(BAD_BACKUP);
  }

  if (schemaVersion > latestVersion) {
    throw new Error(NEWER_BACKUP);
  }

  if (data.version !== BACKUP_VERSION) {
    throw new Error(BAD_BACKUP);
  }

  if (typeof data.exportedAt !== 'string' || data.exportedAt === '') {
    throw new Error(BAD_BACKUP);
  }

  if (!isRecord(data.tables)) {
    throw new Error(BAD_BACKUP);
  }

  const rawTables = data.tables;

  rawTables.custom_fields ??= [];

  for (const table of TABLE_ORDER) {
    const rows = rawTables[table];

    if (!Array.isArray(rows)) {
      throw new Error(BAD_BACKUP);
    }

    for (const row of rows) {
      if (!isValidRow(row, TABLE_COLUMNS[table])) {
        throw new Error(BAD_BACKUP);
      }
    }
  }

  if (!isRecord(data.photoFiles)) {
    throw new Error(BAD_BACKUP);
  }

  for (const value of Object.values(data.photoFiles)) {
    if (typeof value !== 'string') {
      throw new Error(BAD_BACKUP);
    }
  }

  if (
    data.settings !== undefined &&
    (!isRecord(data.settings) ||
      Object.values(data.settings).some((value) => typeof value !== 'string'))
  ) {
    throw new Error(BAD_BACKUP);
  }

  return data as unknown as Backup;
}

/**
 * Write a backup into `db` in one transaction: replace wipes the nine tables
 * first; merge keeps rows whose primary key already exists. `writePhoto` is
 * called for every file on replace, and only for inserted photo rows on merge.
 * Settings in the file are used on replace; a merge keeps the phone's own.
 */
export function applyBackup(
  db: Db,
  backup: Backup,
  mode: ImportMode,
  writePhoto: (relativePath: string, base64: string) => void
): ImportSummary {
  return db.transaction(() => {
    if (mode === 'replace') {
      for (const table of DELETE_ORDER) {
        db.run(`DELETE FROM ${table}`);
      }
    }

    const localEscIds = mode === 'merge' ? buildLocalEscIds(db) : new Map<string, string>();
    const importedEscIds = new Map<string, string>();
    const tables = mode === 'merge' ? matchCustomFields(db, backup.tables) : backup.tables;
    let cars = 0;
    let photos = 0;

    for (const table of INSERT_ORDER) {
      let rows = tables[table] as unknown as BackupRow[];

      if (table === 'car_values' && backup.schemaVersion < MOTOR_SIZE_MERGED) {
        rows = mergeMotorSize(rows);
      }

      for (const originalRow of rows) {
        let row = originalRow;

        if (table === 'escs' && mode === 'merge' && row.builtin === 1) {
          const localId = localEscIds.get(escPairKey(row.brand, row.model));

          if (localId !== undefined) {
            if (localId !== row.id) {
              importedEscIds.set(String(row.id), localId);
            }

            // The local built-in wins; don't insert a duplicate.
            continue;
          }
        }

        if (mode === 'merge' && row.field_key === 'esc_id') {
          const local = (id: SqlValue) => importedEscIds.get(String(id)) ?? id;

          if (table === 'car_values') {
            row = { ...row, value: local(row.value) };
          } else if (table === 'history') {
            row = { ...row, old_value: local(row.old_value), new_value: local(row.new_value) };
          }
        }

        const inserted = insertRow(db, table, row, mode);

        if (!inserted) {
          continue;
        }

        if (table === 'cars') {
          cars += 1;
        } else if (table === 'photos') {
          photos += 1;

          if (mode === 'merge') {
            const path = String(row.file_path);
            const base64 = backup.photoFiles[path];

            if (typeof base64 === 'string') {
              writePhoto(path, base64);
            }
          }
        }
      }
    }

    if (backup.schemaVersion < SERVO_SIZE_ADDED) {
      db.exec(FILL_SERVO_SIZES_SQL);
    }

    if (mode === 'replace') {
      for (const [path, base64] of Object.entries(backup.photoFiles)) {
        writePhoto(path, base64);
      }

      if (backup.settings) {
        importSettings(db, backup.settings);
      }
    }

    return { cars, photos };
  });
}

function insertRow(db: Db, table: TableName, row: BackupRow, mode: ImportMode): boolean {
  const columns = TABLE_COLUMNS[table].map((column) => column.name);
  const placeholders = columns.map(() => '?').join(', ');
  const conflict = mode === 'merge' ? ' OR IGNORE' : '';

  db.run(
    `INSERT${conflict} INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
    columns.map((name) => row[name] ?? null)
  );

  const changed = db.get<{ changes: number }>('SELECT changes() AS changes');

  return (changed?.changes ?? 0) > 0;
}

function buildLocalEscIds(db: Db): Map<string, string> {
  const rows = db.all<{
    id: string;
    brand: string | null;
    model: string | null;
    deleted_at: string | null;
  }>('SELECT id, brand, model, deleted_at FROM escs');
  const map = new Map<string, string>();

  for (const row of rows) {
    if (row.deleted_at === null) {
      map.set(escPairKey(row.brand, row.model), row.id);
    }
  }

  for (const row of rows) {
    const key = escPairKey(row.brand, row.model);

    if (!map.has(key)) {
      map.set(key, row.id);
    }
  }

  return map;
}

function escPairKey(brand: SqlValue, model: SqlValue): string {
  const brandText = typeof brand === 'string' ? brand.trim().toLowerCase() : '';
  const modelText = typeof model === 'string' ? model.trim().toLowerCase() : '';

  return `${brandText}\u0000${modelText}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidRow(value: unknown, columns: readonly ColumnSpec[]): value is BackupRow {
  if (!isRecord(value)) {
    return false;
  }

  const known = new Set(columns.map((column) => column.name));

  if (Object.keys(value).some((key) => !known.has(key))) {
    return false;
  }

  for (const column of columns) {
    if (!Object.prototype.hasOwnProperty.call(value, column.name)) {
      if (column.optional) {
        continue;
      }

      return false;
    }

    const cell = value[column.name];

    if (cell === null) {
      if (!column.nullable) {
        return false;
      }

      continue;
    }

    if (column.type === 'string') {
      if (typeof cell !== 'string') {
        return false;
      }
    } else if (typeof cell !== 'number' || !Number.isFinite(cell)) {
      return false;
    }
  }

  return true;
}

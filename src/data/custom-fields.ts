/**
 * Values people add themselves, such as Shock oil in wt. Each one is defined
 * once for the whole garage, so it's on every car and on every phone that shares
 * the garage. What a car has for it is a normal row in `car_values`.
 */
import type { BackupTables } from './backup';
import type { Db, SqlValue } from './db';
import { customKey, type CustomKey } from './fields';
import { addItem, type LayoutSection, type LayoutSectionKey } from './layout';
import { setPref } from './prefs';
import { getRepoDeps, recordHistory } from './repo';

export interface CustomField {
  id: string;
  name: string;
  unit: string | null;
  /** The title of the section it was added to, for phones with another layout. */
  section: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface CustomFieldInput {
  name: string;
  unit: string;
}

export const MAX_FIELD_NAME = 40;
export const MAX_FIELD_UNIT = 12;

/** Offered next to the unit field. Any other unit can be typed. */
export const COMMON_UNITS = ['mm', 'in', 'g', 'oz', 'wt', 'cSt', '°', '°F', '°C', 'psi', 'V', 'A', '%'];

const COLUMNS = 'id, name, unit, section, created_at, deleted_at';

/** Deleted ones too, because a car's history still names them. */
export function allCustomFields(db: Db): CustomField[] {
  return db.all<CustomField>(`SELECT ${COLUMNS} FROM custom_fields ORDER BY created_at ASC, id ASC`);
}

export function getCustomField(db: Db, id: string): CustomField | undefined {
  return db.get<CustomField>(`SELECT ${COLUMNS} FROM custom_fields WHERE id = ?`, [id]);
}

function clean({ name, unit }: CustomFieldInput): { name: string; unit: string | null } {
  return {
    name: name.trim().slice(0, MAX_FIELD_NAME).trim(),
    unit: unit.trim().slice(0, MAX_FIELD_UNIT).trim() || null,
  };
}

function same(a: string | null, b: string | null): boolean {
  return (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
}

/** Why this can't be saved, or null when it can. An empty name has no message. */
export function customFieldProblem(db: Db, input: CustomFieldInput, id?: string): string | null {
  const { name } = clean(input);
  const taken = allCustomFields(db).some(
    (field) => field.id !== id && field.deleted_at === null && same(field.name, name)
  );

  return taken ? `${name} is already a value.` : null;
}

function serialize({ name, unit, section }: Pick<CustomField, 'name' | 'unit' | 'section'>): string {
  return JSON.stringify({ name, unit, section });
}

function check(db: Db, input: CustomFieldInput, id?: string): { name: string; unit: string | null } {
  const next = clean(input);

  if (next.name === '') {
    throw new Error('A value needs a name.');
  }

  const problem = customFieldProblem(db, input, id);

  if (problem !== null) {
    throw new Error(problem);
  }

  return next;
}

/**
 * Add a value to every car. One that was deleted with the same name and unit
 * comes back, with what the cars had for it.
 */
export function createCustomField(
  db: Db,
  input: CustomFieldInput,
  section: string | null
): CustomKey {
  return db.transaction(() => {
    const next = check(db, input);
    const at = getRepoDeps().now();
    const deleted = allCustomFields(db).findLast(
      (field) => same(field.name, next.name) && same(field.unit, next.unit)
    );

    if (deleted) {
      db.run('UPDATE custom_fields SET deleted_at = NULL WHERE id = ?', [deleted.id]);
      recordHistory(db, {
        car_id: null,
        kind: 'restore',
        target: 'field',
        target_id: deleted.id,
        field_key: null,
        old_value: deleted.deleted_at,
        new_value: null,
        changed_at: at,
      });

      return customKey(deleted.id);
    }

    const id = getRepoDeps().uuid();

    db.run(
      'INSERT INTO custom_fields (id, name, unit, section, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, next.name, next.unit, section, at]
    );
    recordHistory(db, {
      car_id: null,
      kind: 'create',
      target: 'field',
      target_id: id,
      field_key: null,
      old_value: null,
      new_value: serialize({ ...next, section }),
      changed_at: at,
    });

    return customKey(id);
  });
}

/** Add a value and put it at the end of a section on this phone. */
export function addCustomField(
  db: Db,
  input: CustomFieldInput,
  layout: readonly LayoutSection[],
  section: LayoutSectionKey,
  title: string
): CustomKey {
  return db.transaction(() => {
    const key = createCustomField(db, input, title);

    setPref(db, 'car_layout', JSON.stringify(addItem(layout, section, key)));

    return key;
  });
}

export function editCustomField(db: Db, id: string, input: CustomFieldInput): void {
  db.transaction(() => {
    const field = getCustomField(db, id);

    if (!field) {
      return;
    }

    const next = check(db, input, id);

    if (next.name === field.name && next.unit === field.unit) {
      return;
    }

    db.run('UPDATE custom_fields SET name = ?, unit = ? WHERE id = ?', [next.name, next.unit, id]);
    recordHistory(db, {
      car_id: null,
      kind: 'edit',
      target: 'field',
      target_id: id,
      field_key: null,
      old_value: serialize(field),
      new_value: serialize({ ...field, ...next }),
      changed_at: getRepoDeps().now(),
    });
  });
}

/** Take a value off every car. What the cars had for it is kept, but not shown. */
export function deleteCustomField(db: Db, id: string): void {
  db.transaction(() => {
    const field = getCustomField(db, id);

    if (!field || field.deleted_at !== null) {
      return;
    }

    const at = getRepoDeps().now();

    db.run('UPDATE custom_fields SET deleted_at = ? WHERE id = ?', [at, id]);
    recordHistory(db, {
      car_id: null,
      kind: 'delete',
      target: 'field',
      target_id: id,
      field_key: null,
      old_value: serialize(field),
      new_value: at,
      changed_at: at,
    });
  });
}

export function countCarsWithField(db: Db, id: string): number {
  return (
    db.get<{ count: number }>(
      `SELECT COUNT(*) AS count FROM car_values
       WHERE field_key = ? AND car_id IN (SELECT id FROM cars WHERE deleted_at IS NULL)`,
      [customKey(id)]
    )?.count ?? 0
  );
}

/**
 * Before another garage's data is added to this one: values with the same name
 * and unit become this garage's, so Shock oil isn't there twice.
 */
export function matchCustomFields(db: Db, tables: BackupTables): BackupTables {
  const mine = allCustomFields(db);
  const keys = new Map<SqlValue, string>();
  const ids = new Set<string>();

  for (const field of tables.custom_fields) {
    const twin = mine.find(
      (other) =>
        other.deleted_at === null && same(other.name, field.name) && same(other.unit, field.unit)
    );

    if (field.deleted_at === null && twin && !mine.some((other) => other.id === field.id)) {
      keys.set(customKey(field.id), customKey(twin.id));
      ids.add(field.id);
    }
  }

  if (ids.size === 0) {
    return tables;
  }

  const rename = <T extends { field_key: string | null }>(row: T): T => ({
    ...row,
    field_key: keys.get(row.field_key) ?? row.field_key,
  });

  return {
    ...tables,
    custom_fields: tables.custom_fields.filter((field) => !ids.has(field.id)),
    car_values: tables.car_values.map(rename),
    history: tables.history
      .filter((row) => row.target !== 'field' || !ids.has(String(row.target_id)))
      .map(rename),
  };
}

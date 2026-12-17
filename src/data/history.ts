/**
 * What a car's revision history shows: the car's own entries plus the library
 * entries for the servo and ESC it uses now, and the text for each change.
 */
import { formatDay } from './dates';
import type { Db } from './db';
import { fieldLabel, formatFieldValue } from './display';
import { escLabel, getEsc } from './escs';
import { getHistoryEntry, HISTORY_COLUMNS, type HistoryEntry } from './repo';
import { getServo, servoLabel } from './servos';

const DAY_MS = 24 * 60 * 60 * 1000;

function parseTime(value: string): Date | null {
  const time = Date.parse(value);

  return Number.isFinite(time) ? new Date(time) : null;
}

/** The day in the phone's time zone. */
export function formatHistoryDate(value: string): string {
  const date = parseTime(value);

  if (!date) {
    return value;
  }

  return formatDay(date);
}

function localDayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

function dayTitle(value: string, now: Date): string {
  const date = parseTime(value);

  if (!date) {
    return value;
  }

  const difference = localDayNumber(now) - localDayNumber(date);

  if (difference === 0) {
    return 'Today';
  }

  if (difference === 1) {
    return 'Yesterday';
  }

  return formatDay(date);
}

function dayKey(value: string): string {
  const date = parseTime(value);

  if (!date) {
    return value;
  }

  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export interface HistoryDay {
  key: string;
  title: string;
  entries: HistoryEntry[];
}

/** Split a newest-first timeline into day groups for the History screen. */
export function groupHistoryByDay(
  entries: readonly HistoryEntry[],
  now: Date = new Date()
): HistoryDay[] {
  const groups: HistoryDay[] = [];
  const byKey = new Map<string, HistoryDay>();

  for (const entry of entries) {
    const key = dayKey(entry.changed_at);
    let group = byKey.get(key);

    if (!group) {
      group = { key, title: dayTitle(entry.changed_at, now), entries: [] };
      byKey.set(key, group);
      groups.push(group);
    }

    group.entries.push(entry);
  }

  return groups;
}

/**
 * A car's own history plus library changes for the servo and ESC it currently
 * uses, newest first.
 */
export function carTimeline(db: Db, carId: string): HistoryEntry[] {
  const values = db.get<{ servo_id: string | null; esc_id: string | null }>(
    `SELECT
       (SELECT value FROM car_values WHERE car_id = ? AND field_key = 'servo_id') AS servo_id,
       (SELECT value FROM car_values WHERE car_id = ? AND field_key = 'esc_id') AS esc_id`,
    [carId, carId]
  );
  const servoId = values?.servo_id ?? null;
  const escId = values?.esc_id ?? null;

  return db.all<HistoryEntry>(
    `SELECT ${HISTORY_COLUMNS} FROM history
     WHERE car_id = ?
        OR (car_id IS NULL AND target = 'servo' AND target_id = ?)
        OR (car_id IS NULL AND target = 'esc' AND target_id = ?)
     ORDER BY changed_at DESC, rowid DESC`,
    [carId, servoId, escId]
  );
}

interface ValuePart {
  text: string;
  unit?: string;
  empty: boolean;
}

function emptyPart(): ValuePart {
  return { text: 'none', empty: true };
}

function withUnit(part: ValuePart): string {
  if (part.empty) {
    return 'none';
  }

  return part.unit ? `${part.text} ${part.unit}` : part.text;
}

function refPart(db: Db, fieldKey: string, raw: string | null): ValuePart {
  const text = (raw ?? '').trim();

  if (text === '') {
    return emptyPart();
  }

  if (fieldKey === 'esc_id') {
    const esc = getEsc(db, text);

    return { text: esc ? escLabel(esc) : text, empty: false };
  }

  const servo = getServo(db, text);

  return { text: servo ? servoLabel(servo) : text, empty: false };
}

function valuePart(db: Db, fieldKey: string, raw: string | null): ValuePart {
  if (fieldKey === 'esc_id' || fieldKey === 'servo_id') {
    return refPart(db, fieldKey, raw);
  }

  const text = (raw ?? '').trim();

  if (text === '') {
    return emptyPart();
  }

  const formatted = formatFieldValue(fieldKey, text);

  if (formatted.value === '') {
    return emptyPart();
  }

  return { text: formatted.value, unit: formatted.unit, empty: false };
}

function formatValueChange(
  db: Db,
  fieldKey: string,
  oldValue: string | null,
  newValue: string | null
): string {
  const previous = valuePart(db, fieldKey, oldValue);
  const next = valuePart(db, fieldKey, newValue);

  if (fieldKey === 'notes') {
    return next.empty ? `${shortNotes(previous.text)} → none` : shortNotes(next.text);
  }

  if (fieldKey === 'esc_id' || fieldKey === 'servo_id') {
    if (previous.empty && next.empty) {
      return 'none';
    }

    if (previous.empty) {
      return next.text;
    }

    if (next.empty) {
      return `${previous.text} → none`;
    }

    return `${previous.text} → ${next.text}`;
  }

  if (previous.empty && next.empty) {
    return 'none → none';
  }

  if (!previous.empty && !next.empty && previous.unit && previous.unit === next.unit) {
    return `${previous.text} → ${next.text} ${previous.unit}`;
  }

  return `${withUnit(previous)} → ${withUnit(next)}`;
}

/** The start of the notes on one line, because they can be long. */
function shortNotes(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ');

  return line.length > 80 ? `${line.slice(0, 80).trim()}…` : line;
}

function formatTextChange(oldValue: string | null, newValue: string | null): string {
  const previous = (oldValue ?? '').trim();
  const next = (newValue ?? '').trim();

  return `${previous === '' ? 'none' : previous} → ${next === '' ? 'none' : next}`;
}

function serializedLabel(raw: string | null): string | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const source = parsed as Record<string, unknown>;
    const brand = typeof source.brand === 'string' ? source.brand.trim() : '';
    const model = typeof source.model === 'string' ? source.model.trim() : '';
    const label = [brand, model].filter((part) => part !== '').join(' ');

    return label === '' ? null : label;
  } catch {
    return null;
  }
}

function todoText(db: Db, entry: HistoryEntry): string | null {
  if (entry.target_id) {
    const row = db.get<{ text: string }>('SELECT text FROM maintenance WHERE id = ?', [
      entry.target_id,
    ]);

    if (row) {
      return row.text;
    }
  }

  if (entry.kind === 'create' && entry.new_value) {
    return entry.new_value;
  }

  return null;
}

function describeLibrary(
  entry: HistoryEntry,
  noun: 'servo' | 'ESC'
): { title: string; detail: string | null } {
  const label = serializedLabel(
    entry.kind === 'delete'
      ? entry.old_value
      : entry.kind === 'restore'
        ? (entry.new_value ?? entry.old_value)
        : (entry.new_value ?? entry.old_value)
  );

  switch (entry.kind) {
    case 'create':
      return { title: `Added ${noun}`, detail: label };
    case 'edit':
      return { title: `Edited ${noun}`, detail: label };
    case 'delete':
      return { title: `Deleted ${noun}`, detail: label };
    case 'restore':
      return { title: `Restored ${noun}`, detail: label };
    default:
      return { title: `Changed ${noun}`, detail: label };
  }
}

function describeDirect(
  db: Db,
  entry: HistoryEntry
): { title: string; detail: string | null } {
  switch (entry.target) {
    case 'car':
      switch (entry.kind) {
        case 'create':
          return { title: 'Created car', detail: null };
        case 'delete':
          return { title: 'Deleted car', detail: null };
        case 'restore':
          return { title: 'Restored car', detail: null };
        case 'reorder':
          return { title: 'Moved in garage', detail: null };
        case 'edit':
          if (entry.field_key === 'name') {
            return {
              title: 'Renamed',
              detail: formatTextChange(entry.old_value, entry.new_value),
            };
          }

          return { title: 'Edited car', detail: null };
        default:
          return { title: 'Changed car', detail: null };
      }
    case 'value':
      return {
        title: fieldLabel(entry.field_key ?? ''),
        detail: entry.field_key
          ? formatValueChange(db, entry.field_key, entry.old_value, entry.new_value)
          : null,
      };
    case 'maintenance': {
      const text = todoText(db, entry);

      switch (entry.kind) {
        case 'create':
          return { title: 'Added to-do', detail: text };
        case 'delete':
          return { title: 'Deleted to-do', detail: text };
        case 'restore':
          return { title: 'Restored to-do', detail: text };
        case 'reorder':
          return { title: 'Moved to-do', detail: text };
        case 'edit':
          if (entry.field_key === 'done') {
            return {
              title: entry.new_value === '1' ? 'Ticked off to-do' : 'Unticked to-do',
              detail: text,
            };
          }

          if (entry.field_key === 'text') {
            return {
              title: 'Edited to-do',
              detail: formatTextChange(entry.old_value, entry.new_value),
            };
          }

          return { title: 'Edited to-do', detail: text };
        default:
          return { title: 'Changed to-do', detail: text };
      }
    }
    case 'photo':
      switch (entry.kind) {
        case 'create':
          return { title: 'Added photo', detail: null };
        case 'delete':
          return { title: 'Deleted photo', detail: null };
        case 'restore':
          return { title: 'Restored photo', detail: null };
        case 'reorder':
          return { title: 'Moved photo', detail: null };
        case 'purge':
          return { title: 'Removed deleted photo', detail: null };
        default:
          return { title: 'Changed photo', detail: null };
      }
    case 'servo':
      return describeLibrary(entry, 'servo');
    case 'esc':
      return describeLibrary(entry, 'ESC');
    default:
      return { title: 'Changed car', detail: null };
  }
}

function describeUndoDetail(
  db: Db,
  entry: HistoryEntry,
  original: HistoryEntry | undefined
): string | null {
  switch (entry.target) {
    case 'value':
      return entry.field_key
        ? formatValueChange(db, entry.field_key, entry.old_value, entry.new_value)
        : null;
    case 'car':
      if (entry.field_key === 'name') {
        return formatTextChange(entry.old_value, entry.new_value);
      }

      return null;
    case 'maintenance':
      if (entry.field_key === 'text') {
        return formatTextChange(entry.old_value, entry.new_value);
      }

      return todoText(db, entry) ?? (original ? describeDirect(db, original).detail : null);
    case 'photo':
      return null;
    case 'servo':
    case 'esc': {
      const label = serializedLabel(entry.new_value);

      if (label) {
        return label;
      }

      return original ? describeDirect(db, original).detail : null;
    }
    default:
      return null;
  }
}

/** Who made the change, in a shared garage, and the detail line: "Dad · 22T → 24T". */
export function entryDetail(entry: HistoryEntry, detail: string | null): string | null {
  return [entry.author, detail].filter(Boolean).join(' · ') || null;
}

/** Plain wording for one history entry: a title and an optional detail line. */
export function describeEntry(
  db: Db,
  entry: HistoryEntry
): { title: string; detail: string | null } {
  if (entry.kind !== 'undo') {
    return describeDirect(db, entry);
  }

  const original = entry.undoes_id ? getHistoryEntry(db, entry.undoes_id) : undefined;
  const originalDescription = original ? describeEntry(db, original) : undefined;

  let title = originalDescription ? `Undid: ${originalDescription.title}` : 'Undid change';

  if (original?.kind === 'undo' && originalDescription) {
    const prior = originalDescription.title.replace(/^(Undid|Redid): /, '');

    title = `Redid: ${prior}`;
  }

  return { title, detail: describeUndoDetail(db, entry, original) };
}

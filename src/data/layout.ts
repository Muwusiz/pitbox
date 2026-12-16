/**
 * How the car screen is arranged: the order of the sections, and which rows sit
 * in each one. A preference for this phone, stored as JSON in `car_layout`.
 */
import { FIELDS, type FieldKey, type FieldSection } from './fields';

export type CalculatedKey = 'fdr' | 'rollout' | 'motor_rpm' | 'top_speed';

/** A row that can be moved. The best speed's date always sits under the speed. */
export type LayoutItem = Exclude<FieldKey, 'best_speed_date'> | CalculatedKey;

export type LayoutSectionKey = FieldSection | 'maintenance';

export interface LayoutSection {
  key: LayoutSectionKey;
  items: LayoutItem[];
}

const CALCULATED: readonly CalculatedKey[] = ['fdr', 'rollout', 'motor_rpm', 'top_speed'];

function itemsFor(section: FieldSection): LayoutItem[] {
  const fields = FIELDS.filter((field) => field.section === section).flatMap((field) =>
    field.key === 'best_speed_date' ? [] : [field.key]
  );

  return section === 'performance' ? [...fields, ...CALCULATED] : fields;
}

export const DEFAULT_LAYOUT: readonly LayoutSection[] = [
  { key: 'car', items: itemsFor('car') },
  { key: 'electronics', items: itemsFor('electronics') },
  { key: 'servo', items: itemsFor('servo') },
  { key: 'gearing', items: itemsFor('gearing') },
  { key: 'performance', items: itemsFor('performance') },
  { key: 'maintenance', items: [] },
];

export function isCalculated(item: LayoutItem): item is CalculatedKey {
  return (CALCULATED as readonly string[]).includes(item);
}

/**
 * Build a whole layout from whatever was stored: unknown and repeated keys are
 * dropped, and anything missing goes to the end of its usual section.
 */
export function completeLayout(stored: unknown): LayoutSection[] {
  const layout: LayoutSection[] = [];
  const placed = new Set<string>();
  const allItems = DEFAULT_LAYOUT.flatMap((section) => section.items);

  for (const entry of Array.isArray(stored) ? (stored as unknown[]) : []) {
    const { key, items } = (entry ?? {}) as { key?: unknown; items?: unknown };
    const known = DEFAULT_LAYOUT.find((section) => section.key === key);

    if (!known || layout.some((section) => section.key === key)) {
      continue;
    }

    layout.push({
      key: known.key,
      items: (Array.isArray(items) && known.key !== 'maintenance' ? items : []).filter(
        (item: unknown): item is LayoutItem => {
          const valid =
            (allItems as unknown[]).includes(item) && !placed.has(item as string);

          if (valid) {
            placed.add(item as string);
          }

          return valid;
        }
      ),
    });
  }

  for (const section of DEFAULT_LAYOUT) {
    const missing = section.items.filter((item) => !placed.has(item));
    const existing = layout.find((entry) => entry.key === section.key);

    if (existing) {
      existing.items.push(...missing);
    } else {
      layout.push({ key: section.key, items: missing });
    }
  }

  return layout;
}

/** Read the stored layout, or the section order that versions up to 0.2.0 stored. */
export function parseLayout(stored: string | null, sectionOrder: string | null): LayoutSection[] {
  try {
    if (stored !== null) {
      return completeLayout(JSON.parse(stored));
    }

    if (sectionOrder !== null) {
      const order: unknown = JSON.parse(sectionOrder);

      if (Array.isArray(order)) {
        return completeLayout(
          order.map((key) => DEFAULT_LAYOUT.find((section) => section.key === key))
        );
      }
    }
  } catch {
    // Not readable: use the usual layout.
  }

  return completeLayout(null);
}

/** The layout as one list, the way the editor shows it. */
export type LayoutRow =
  | { id: string; type: 'section'; section: LayoutSectionKey }
  | { id: string; type: 'item'; item: LayoutItem; first: boolean; last: boolean }
  /** Stands in for the to-dos, or for a section with nothing in it. */
  | { id: string; type: 'fixed'; section: LayoutSectionKey };

export function layoutRows(layout: readonly LayoutSection[]): LayoutRow[] {
  return layout.flatMap((section): LayoutRow[] => [
    { id: `section-${section.key}`, type: 'section', section: section.key },
    ...(section.items.length === 0
      ? [{ id: `fixed-${section.key}`, type: 'fixed', section: section.key } as const]
      : section.items.map(
          (item, index) =>
            ({
              id: item,
              type: 'item',
              item,
              first: index === 0,
              last: index === section.items.length - 1,
            }) as const
        )),
  ]);
}

/**
 * Move the row at `from` in front of the row at `to` (SwiftUI's `onMove`
 * indexes, so `to` can be one past the end). A section takes its rows along.
 */
export function moveLayoutRow(
  layout: readonly LayoutSection[],
  from: number,
  to: number
): LayoutSection[] {
  const next = layout.map((section) => ({ ...section, items: [...section.items] }));
  const rows = layoutRows(layout);
  const moved = rows[from];

  if (!moved || moved.type === 'fixed' || to === from || to === from + 1) {
    return next;
  }

  const above = rows.slice(0, to).filter((row) => row.id !== moved.id);

  if (moved.type === 'section') {
    const index = next.findIndex((section) => section.key === moved.section);
    // Let go among its own rows: it hasn't passed another section.
    const own = next[index].items.length || 1;

    if (to > from && to <= from + own + 1) {
      return next;
    }

    const [section] = next.splice(index, 1);
    // Let go inside another section: it counts as moved past that one.
    const inside = to < from && rows[to].type !== 'section' ? 1 : 0;
    const passed = above.filter((row) => row.type === 'section').length - inside;

    next.splice(Math.max(0, passed), 0, section);

    return next;
  }

  let target = -1;
  let position = 0;

  for (const row of above) {
    if (row.type === 'section') {
      target += 1;
      position = 0;
    } else if (row.type === 'item') {
      position += 1;
    }
  }

  // The to-do section only holds to-dos, so use the section next to it.
  if (target >= 0 && next[target].key === 'maintenance') {
    target += target === 0 ? 1 : -1;
    position = target === 1 && next[0].key === 'maintenance' ? 0 : Infinity;
  }

  for (const section of next) {
    section.items = section.items.filter((item) => item !== moved.item);
  }

  next[Math.max(0, target)].items.splice(target < 0 ? 0 : position, 0, moved.item);

  return next;
}

/** Whether a drop ended up somewhere else than where the list now shows it. */
export function dropSnapped(
  before: readonly LayoutSection[],
  after: readonly LayoutSection[],
  from: number,
  to: number
): boolean {
  const shown = layoutRows(before).map((row) => row.id);
  const [moved] = shown.splice(from, 1);

  shown.splice(to > from ? to - 1 : to, 0, moved);

  return shown.join() !== layoutRows(after).map((row) => row.id).join();
}

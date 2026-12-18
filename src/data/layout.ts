/**
 * How the car screen is arranged: which sections there are, their order, and
 * which rows sit in each one. A preference for this phone, stored as JSON in `car_layout`.
 */
import { FIELDS, type CustomKey, type FieldKey, type FieldSection } from './fields';

export type CalculatedKey = 'fdr' | 'rollout' | 'motor_rpm' | 'top_speed' | 'power_to_weight';

/** A row that can be moved. The best speed's date always sits under the speed, and notes have their own sheet. */
export type LayoutItem = Exclude<FieldKey, 'best_speed_date' | 'notes'> | CalculatedKey;

/** A section Pitbox comes with. */
export type BuiltInSectionKey = FieldSection | 'maintenance';

/** One that was added gets a random id. */
export type LayoutSectionKey = BuiltInSectionKey | `custom-${string}`;

export interface LayoutSection {
  key: LayoutSectionKey;
  /** The name it was given. Built-in sections have one only after renaming. */
  title?: string;
  items: LayoutItem[];
}

const CALCULATED: readonly CalculatedKey[] = [
  'fdr',
  'rollout',
  'motor_rpm',
  'top_speed',
  'power_to_weight',
];

function itemsFor(section: FieldSection): LayoutItem[] {
  const fields = FIELDS.flatMap((field) =>
    field.key === 'best_speed_date' || field.key === 'notes' || field.section !== section
      ? []
      : [field.key]
  );

  return section === 'performance' ? [...fields, ...CALCULATED] : fields;
}

export const MAX_TITLE_LENGTH = 30;

export const SECTION_TITLES: Record<BuiltInSectionKey, string> = {
  car: 'Car',
  electronics: 'Electronics',
  servo: 'Servo',
  gearing: 'Gearing',
  performance: 'Performance',
  maintenance: 'Maintenance',
};

export function sectionTitle({ key, title }: Pick<LayoutSection, 'key' | 'title'>): string {
  return title ?? SECTION_TITLES[key as BuiltInSectionKey] ?? '';
}

/** A value people added, and the title of the section it was added to. */
export interface CustomItem {
  key: CustomKey;
  section: string | null;
}

const CUSTOM_KEY = /^custom-[\w-]+$/;

/** Values added after layouts could be changed, and the value each one goes after. */
const ADDED_AFTER: readonly (readonly [LayoutItem, LayoutItem])[] = [
  ['volts_per_cell', 'cells'],
  ['motor_peak_w', 'motor_kv'],
  ['motor_cont_w', 'motor_peak_w'],
  ['power_to_weight', 'top_speed'],
];

export const DEFAULT_LAYOUT: readonly (LayoutSection & { key: BuiltInSectionKey })[] = [
  { key: 'maintenance', items: [] },
  { key: 'car', items: itemsFor('car') },
  { key: 'electronics', items: itemsFor('electronics') },
  { key: 'servo', items: itemsFor('servo') },
  { key: 'gearing', items: itemsFor('gearing') },
  { key: 'performance', items: itemsFor('performance') },
];

export function isCalculated(item: LayoutItem): item is CalculatedKey {
  return (CALCULATED as readonly string[]).includes(item);
}

/** Maintenance only holds to-dos. */
export function holdsValues({ key }: Pick<LayoutSection, 'key'>): boolean {
  return key !== 'maintenance';
}

/** A typed section name, or null when it's empty. */
export function cleanTitle(text: unknown): string | null {
  return (typeof text === 'string' && text.trim().slice(0, MAX_TITLE_LENGTH).trim()) || null;
}

/**
 * Build a whole layout from whatever was stored: unknown and repeated keys are
 * dropped, and a missing value goes to the end of its usual section. With
 * `keepRemoved`, sections that aren't there stay away, except Maintenance, and
 * their missing values go to the last section.
 *
 * A custom value that isn't placed yet, such as one from another phone, goes to
 * the section with the same title as on the phone that added it, or the last one.
 */
export function completeLayout(
  stored: unknown,
  keepRemoved = false,
  custom: readonly CustomItem[] = []
): LayoutSection[] {
  const layout: LayoutSection[] = [];
  const placed = new Set<string>();
  const allItems = [
    ...DEFAULT_LAYOUT.flatMap((section) => section.items),
    ...custom.map((item) => item.key),
  ];

  for (const entry of Array.isArray(stored) ? (stored as unknown[]) : []) {
    const { key, items, title } = (entry ?? {}) as Record<string, unknown>;
    const name = cleanTitle(title);
    const custom = typeof key === 'string' && CUSTOM_KEY.test(key) && name !== null;
    const known = custom
      ? { key: key as LayoutSectionKey }
      : DEFAULT_LAYOUT.find((section) => section.key === key);

    if (!known || layout.some((section) => section.key === key)) {
      continue;
    }

    layout.push({
      key: known.key,
      ...(name !== null ? { title: name } : {}),
      items: (Array.isArray(items) && holdsValues(known) ? items : []).filter(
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

  const restoreAll = !keepRemoved || !layout.some(holdsValues);

  // A value added in a later version goes right after the one it follows,
  // wherever that one was moved.
  for (const [item, before] of ADDED_AFTER) {
    const holder = layout.find((entry) => entry.items.includes(before));

    if (!placed.has(item) && holder) {
      holder.items.splice(holder.items.indexOf(before) + 1, 0, item);
      placed.add(item);
    }
  }

  for (const section of DEFAULT_LAYOUT) {
    const missing = section.items.filter((item) => !placed.has(item));
    const existing = layout.find((entry) => entry.key === section.key);

    if (existing) {
      existing.items.push(...missing);
    } else if (restoreAll || !holdsValues(section)) {
      layout.push({ key: section.key, items: missing });
    } else {
      layout.findLast(holdsValues)?.items.push(...missing);
    }
  }

  for (const { key, section: title } of custom) {
    if (!placed.has(key)) {
      const sections = layout.filter(holdsValues);
      const match = sections.find(
        (section) => sectionTitle(section).toLowerCase() === title?.trim().toLowerCase()
      );

      (match ?? sections.at(-1))?.items.push(key);
    }
  }

  return layout;
}

/** Read the stored layout, or the section order that versions up to 0.2.0 stored. */
export function parseLayout(
  stored: string | null,
  sectionOrder: string | null,
  custom: readonly CustomItem[] = []
): LayoutSection[] {
  try {
    if (stored !== null) {
      return completeLayout(JSON.parse(stored), true, custom);
    }

    if (sectionOrder !== null) {
      const order: unknown = JSON.parse(sectionOrder);

      if (Array.isArray(order)) {
        return completeLayout(
          order.map((key) => DEFAULT_LAYOUT.find((section) => section.key === key)),
          false,
          custom
        );
      }
    }
  } catch {
    // Not readable: use the usual layout.
  }

  return completeLayout(null, false, custom);
}

/** An empty section at the end. */
export function addSection(
  layout: readonly LayoutSection[],
  key: LayoutSectionKey,
  title: string
): LayoutSection[] {
  return [...layout, { key, title, items: [] }];
}

/** Put a value at the end of a section. */
export function addItem(
  layout: readonly LayoutSection[],
  key: LayoutSectionKey,
  item: LayoutItem
): LayoutSection[] {
  return layout.map((section) => ({
    ...section,
    items: [
      ...section.items.filter((other) => other !== item),
      ...(section.key === key ? [item] : []),
    ],
  }));
}

export function renameSection(
  layout: readonly LayoutSection[],
  key: LayoutSectionKey,
  title: string
): LayoutSection[] {
  return layout.map((section) => (section.key === key ? { ...section, title } : section));
}

/**
 * Where a section's values go when it's removed: the section above, or below for
 * the first. Undefined when it can't be removed: Maintenance, and the only
 * section that can hold values.
 */
export function sectionTakingOver(
  layout: readonly LayoutSection[],
  key: LayoutSectionKey
): LayoutSection | undefined {
  if (!holdsValues({ key })) {
    return undefined;
  }

  const index = layout.findIndex((section) => section.key === key);

  return layout.slice(0, index).findLast(holdsValues) ?? layout.slice(index + 1).find(holdsValues);
}

/** Remove a section. Its values move, so none are lost. */
export function removeSection(
  layout: readonly LayoutSection[],
  key: LayoutSectionKey
): LayoutSection[] {
  const removed = layout.find((section) => section.key === key);
  const heir = sectionTakingOver(layout, key);

  if (!removed || !heir) {
    return [...layout];
  }

  return layout
    .filter((section) => section !== removed)
    .map((section) =>
      section === heir ? { ...section, items: [...section.items, ...removed.items] } : section
    );
}

/** The layout as one list, the way the editor shows it. */
export type LayoutRow =
  | { id: string; type: 'section'; section: LayoutSection }
  | { id: string; type: 'item'; item: LayoutItem; first: boolean; last: boolean }
  /** Stands in for the to-dos, or for a section with nothing in it. */
  | { id: string; type: 'fixed'; section: LayoutSectionKey };

export function layoutRows(layout: readonly LayoutSection[]): LayoutRow[] {
  return layout.flatMap((section): LayoutRow[] => [
    { id: `section-${section.key}`, type: 'section', section },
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
    const index = next.findIndex((section) => section.key === moved.section.key);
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

  if (target < 0) {
    target = 0;
  }

  // Maintenance can't hold values, so use the nearest section that can.
  if (!holdsValues(next[target])) {
    const before = next.findLastIndex((section, index) => index < target && holdsValues(section));

    target = before === -1 ? next.findIndex(holdsValues) : before;
    position = before === -1 ? 0 : Infinity;
  }

  for (const section of next) {
    section.items = section.items.filter((item) => item !== moved.item);
  }

  next[target].items.splice(position, 0, moved.item);

  return next;
}

/** Move a whole section in front of the one at `to`, which can be one past the end. */
export function moveSection(
  layout: readonly LayoutSection[],
  from: number,
  to: number
): LayoutSection[] {
  const next = [...layout];
  const [moved] = next.splice(from, 1);

  if (moved) {
    next.splice(to > from ? to - 1 : to, 0, moved);
  }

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

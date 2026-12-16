/** What each section of the car screen shows, from the layout and the car's values. */
import { calculatedRows, type CalculatedRow } from './display';
import { isCalculated, sectionTitle, type LayoutItem, type LayoutSectionKey } from './layout';
import type { CarWithValues } from './repo';
import { activeSettings } from './settings';

export type CarRow =
  | { key: Exclude<LayoutItem, CalculatedRow['key']>; filled: boolean }
  | { key: CalculatedRow['key']; calculated: CalculatedRow };

export interface CarSection {
  key: LayoutSectionKey;
  title: string;
  rows: CarRow[];
  /** Whether some rows have no value yet, which Add details shows. */
  hasEmpty: boolean;
}

export function isEmptyRow(row: CarRow): boolean {
  return 'filled' in row && !row.filled;
}

/** The sections in their chosen order, without the ones that have nothing to show. */
export function carSections(car: CarWithValues): CarSection[] {
  const calculated = new Map(calculatedRows(car.values).map((row) => [row.key, row]));

  return activeSettings.carLayout.flatMap(({ key, title, items }) => {
    const rows = items.flatMap((item): CarRow[] => {
      if (!isCalculated(item)) {
        return [{ key: item, filled: (car.values[item] ?? '').trim() !== '' }];
      }

      const row = calculated.get(item);

      return row ? [{ key: item, calculated: row }] : [];
    });

    return rows.length === 0 && key !== 'maintenance'
      ? []
      : [{ key, title: sectionTitle({ key, title }), rows, hasEmpty: rows.some(isEmptyRow) }];
  });
}

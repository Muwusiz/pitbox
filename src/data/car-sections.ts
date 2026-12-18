/** What each section of the car screen shows, from the layout and the car's values. */
import { alwaysShown, calculatedRows, type CalculatedRow } from './display';
import { holdsValues, isCalculated, sectionTitle, type LayoutItem, type LayoutSectionKey } from './layout';
import type { CarWithValues } from './repo';
import { activeSettings } from './settings';

export type CarRow =
  | { key: Exclude<LayoutItem, CalculatedRow['key']>; filled: boolean }
  | { key: CalculatedRow['key']; calculated: CalculatedRow };

export interface CarSection {
  key: LayoutSectionKey;
  title: string;
  rows: CarRow[];
}

/** Whether anything on the page is filled in. A car without details opens ready for editing. */
export function hasDetails(car: CarWithValues): boolean {
  return Object.entries(car.values).some(
    ([key, value]) => key !== 'notes' && (value ?? '').trim() !== ''
  );
}

/**
 * The sections in their chosen order, without the ones that have nothing to show.
 * Rows without a value are only there while editing, except the ones that are always shown.
 */
export function carSections(car: CarWithValues, editing: boolean): CarSection[] {
  const calculated = new Map(calculatedRows(car.values).map((row) => [row.key, row]));

  return activeSettings.carLayout.flatMap(({ key, title, items }) => {
    const rows = items.flatMap((item): CarRow[] => {
      if (!isCalculated(item)) {
        const filled = (car.values[item] ?? '').trim() !== '';

        return filled || editing || alwaysShown(item) ? [{ key: item, filled }] : [];
      }

      const row = calculated.get(item);

      return row ? [{ key: item, calculated: row }] : [];
    });

    return rows.length === 0 && holdsValues({ key })
      ? []
      : [{ key, title: sectionTitle({ key, title }), rows }];
  });
}

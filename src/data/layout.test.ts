import {
  addSection,
  completeLayout,
  dropSnapped,
  layoutRows,
  moveLayoutRow,
  moveSection,
  parseLayout,
  removeSection,
  renameSection,
  sectionTakingOver,
  type LayoutSection,
} from './layout';

const small: LayoutSection[] = [
  { key: 'car', items: ['weight_g'] },
  { key: 'gearing', items: ['pinion', 'spur'] },
  { key: 'servo', items: [] },
  { key: 'maintenance', items: [] },
];
// 0 car, 1 weight, 2 gearing, 3 pinion, 4 spur, 5 servo, 6 (empty), 7 maintenance, 8 (to-dos)

function show(layout: LayoutSection[]): string {
  return layout.map(({ key, items }) => `${key}:${items.join(',')}`).join(' ');
}

describe('completeLayout', () => {
  it('drops what it does not know and adds what is missing', () => {
    const layout = completeLayout([
      { key: 'maintenance', items: ['motor'] },
      { key: 'car', items: ['motor', 'nonsense', 'motor', 'weight_g'] },
      { key: 'car', items: [] },
      { key: 'wheels', items: [] },
      null,
    ]);

    expect(layout.map((section) => section.key)).toEqual([
      'maintenance',
      'car',
      'electronics',
      'servo',
      'gearing',
      'performance',
    ]);
    expect(layout[0].items).toEqual([]);
    expect(layout[1].items).toEqual(['motor', 'weight_g']);
    expect(layout[2].items).not.toContain('motor');
    expect(layout[5].items).toEqual([
      'best_speed_kmh',
      'fdr',
      'rollout',
      'motor_rpm',
      'top_speed',
      'power_to_weight',
    ]);
  });

  it('puts volts per cell under the cell count, wherever that was moved', () => {
    const layout = completeLayout(
      [
        { key: 'car', items: ['cells', 'weight_g'] },
        { key: 'electronics', items: ['motor', 'motor_kv', 'esc_id', 'battery_mah', 'receiver'] },
      ],
      true
    );

    expect(layout.find((section) => section.key === 'car')?.items).toEqual([
      'cells',
      'volts_per_cell',
      'weight_g',
    ]);
  });

  it('reads a stored layout, an older section order, or nothing usable', () => {
    const usual = completeLayout(null);

    expect(parseLayout(JSON.stringify(usual), '["gearing"]')).toEqual(usual);
    expect(parseLayout(null, '["gearing","nope"]')[0].key).toBe('gearing');
    expect(parseLayout('not json', null)).toEqual(usual);
    expect(parseLayout(null, null)).toEqual(usual);
  });
});

describe('adding and removing sections', () => {
  const stored = (layout: LayoutSection[]) => parseLayout(JSON.stringify(layout), null);
  const everyItem = (layout: LayoutSection[]) => layout.flatMap((section) => section.items).sort();
  const usual = completeLayout(null);

  it('keeps added, renamed and removed sections after saving', () => {
    let layout = addSection(usual, 'custom-1', 'Body');

    layout = renameSection(layout, 'car', 'Chassis');
    layout = renameSection(layout, 'maintenance', 'To fix');
    layout = removeSection(layout, 'servo');

    const read = stored(layout);

    expect(read).toEqual(layout);
    expect(read.map((section) => section.title ?? section.key)).toEqual([
      'To fix',
      'Chassis',
      'electronics',
      'gearing',
      'performance',
      'Body',
    ]);
    expect(everyItem(read)).toEqual(everyItem(usual));
  });

  it('moves values to the section above, or below for the first', () => {
    expect(show(removeSection(small, 'gearing'))).toBe('car:weight_g,pinion,spur servo: maintenance:');
    expect(show(removeSection(small, 'car'))).toBe('gearing:pinion,spur,weight_g servo: maintenance:');
  });

  it('always has Maintenance', () => {
    expect(removeSection(usual, 'maintenance')).toEqual(usual);
    expect(stored([small[0]]).map((section) => section.key)).toEqual(['car', 'maintenance']);
  });

  it('never removes the last section for values', () => {
    const last: LayoutSection[] = [small[3], small[0]];

    expect(sectionTakingOver(last, 'car')).toBeUndefined();
    expect(removeSection(last, 'car')).toEqual(last);
    expect(stored([small[3]]).map((section) => section.key)).toContain('electronics');
  });

  it('puts a value whose section was removed in the last one', () => {
    const layout = removeSection(usual, 'performance').map((section) => ({
      ...section,
      items: section.items.filter((item) => item !== 'motor_rpm'),
    }));

    expect(stored(layout).find((section) => section.key === 'gearing')?.items.at(-1)).toBe(
      'motor_rpm'
    );
  });

  it('drops added sections without a name or with a bad key', () => {
    const bad = [
      { key: 'custom-1', items: [] },
      { key: 'custom-2', title: '  ', items: [] },
      { key: 'other', title: 'Other', items: [] },
      ...usual,
    ] as LayoutSection[];

    expect(stored(bad)).toEqual(usual);
  });
});

describe('moveSection', () => {
  const layout = completeLayout(null);
  const keys = (from: number, to: number) =>
    moveSection(layout, from, to).map((section) => section.key).join(' ');

  it('moves a section up, down and to the end', () => {
    expect(keys(2, 0)).toBe('electronics maintenance car servo gearing performance');
    expect(keys(0, 2)).toBe('car maintenance electronics servo gearing performance');
    expect(keys(0, 6)).toBe('car electronics servo gearing performance maintenance');
    expect(moveSection(layout, 2, 0)[0].items).toEqual(layout[2].items);
  });

  it('leaves the layout alone when nothing moved', () => {
    expect(moveSection(layout, 2, 2)).toEqual(layout);
    expect(moveSection(layout, 2, 3)).toEqual(layout);
    expect(moveSection(layout, 99, 0)).toEqual(layout);
  });
});

describe('moveLayoutRow', () => {
  it('keeps values out of Maintenance at the top', () => {
    const layout = [small[3], small[1], small[2]];
    // 0 maintenance, 1 (to-dos), 2 gearing, 3 pinion, 4 spur, 5 servo, 6 (empty)

    for (const to of [0, 1, 2, 3]) {
      expect(show(moveLayoutRow(layout, 4, to))).toBe('maintenance: gearing:spur,pinion servo:');
    }
  });

  it('lists every section with a stand-in for empty ones', () => {
    expect(layoutRows(small).map((row) => row.id)).toEqual([
      'section-car',
      'weight_g',
      'section-gearing',
      'pinion',
      'spur',
      'section-servo',
      'fixed-servo',
      'section-maintenance',
      'fixed-maintenance',
    ]);
  });

  it('moves a row inside its section and into another', () => {
    expect(show(moveLayoutRow(small, 3, 5))).toBe('car:weight_g gearing:spur,pinion servo: maintenance:');
    expect(show(moveLayoutRow(small, 4, 1))).toBe('car:spur,weight_g gearing:pinion servo: maintenance:');
    expect(show(moveLayoutRow(small, 3, 6))).toBe('car:weight_g gearing:spur servo:pinion maintenance:');
    expect(show(moveLayoutRow(small, 3, 7))).toBe('car:weight_g gearing:spur servo:pinion maintenance:');
    expect(show(moveLayoutRow(small, 3, 0))).toBe('car:pinion,weight_g gearing:spur servo: maintenance:');
  });

  it('keeps rows out of Maintenance', () => {
    expect(show(moveLayoutRow(small, 3, 9))).toBe('car:weight_g gearing:spur servo:pinion maintenance:');

    const first = [small[3], small[0]];

    expect(show(moveLayoutRow(first, 3, 1))).toBe('maintenance: car:weight_g');
  });

  it('moves a section with its rows', () => {
    expect(show(moveLayoutRow(small, 2, 0))).toBe('gearing:pinion,spur car:weight_g servo: maintenance:');
    expect(show(moveLayoutRow(small, 0, 5))).toBe('gearing:pinion,spur car:weight_g servo: maintenance:');
    expect(show(moveLayoutRow(small, 7, 0))).toBe('maintenance: car:weight_g gearing:pinion,spur servo:');
    // Dropped among its own rows, it stays put.
    expect(show(moveLayoutRow(small, 2, 4))).toBe(show(small));
    expect(show(moveLayoutRow(small, 2, 5))).toBe(show(small));
  });

  it('moves a section past one it was dropped inside', () => {
    expect(show(moveLayoutRow(small, 5, 4))).toBe('car:weight_g servo: gearing:pinion,spur maintenance:');
    expect(show(moveLayoutRow(small, 0, 4))).toBe('gearing:pinion,spur car:weight_g servo: maintenance:');
  });

  it('knows when a drop lands somewhere else than shown', () => {
    const snapped = (from: number, to: number) =>
      dropSnapped(small, moveLayoutRow(small, from, to), from, to);

    expect(snapped(3, 5)).toBe(false);
    expect(snapped(4, 1)).toBe(false);
    expect(snapped(2, 4)).toBe(true);
    expect(snapped(3, 9)).toBe(true);
    expect(snapped(2, 2)).toBe(false);
  });

  it('leaves the stand-ins alone', () => {
    expect(moveLayoutRow(small, 8, 0)).toEqual(small);
    expect(moveLayoutRow(small, 99, 0)).toEqual(small);
  });
});

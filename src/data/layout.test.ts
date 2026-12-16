import {
  completeLayout,
  dropSnapped,
  layoutRows,
  moveLayoutRow,
  parseLayout,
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
    expect(layout[5].items).toEqual(['best_speed_kmh', 'fdr', 'rollout', 'motor_rpm', 'top_speed']);
  });

  it('reads a stored layout, an older section order, or nothing usable', () => {
    const usual = completeLayout(null);

    expect(parseLayout(JSON.stringify(usual), '["gearing"]')).toEqual(usual);
    expect(parseLayout(null, '["gearing","nope"]')[0].key).toBe('gearing');
    expect(parseLayout('not json', null)).toEqual(usual);
    expect(parseLayout(null, null)).toEqual(usual);
  });
});

describe('moveLayoutRow', () => {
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

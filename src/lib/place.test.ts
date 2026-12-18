import { hrefOf, parsePlace, placeOf, stepsTo, type NavState } from './place';

const state: NavState = {
  routes: [
    {
      name: '__root',
      state: {
        index: 1,
        routes: [
          {
            name: '(garage)',
            state: {
              routes: [
                { name: 'index' },
                { name: 'car/[id]', params: { id: 'abc', editing: '1' } },
                { name: 'car/[id]/todo/[todoId]', params: { id: 'abc', todoId: 't 1' } },
              ],
            },
          },
          { name: '(todos)', state: { routes: [{ name: 'todos' }] } },
          { name: '(library)' },
          {
            name: '(settings)',
            state: { routes: [{ name: 'settings' }, { name: 'car-layout' }] },
          },
        ],
      },
    },
  ],
};

describe('place', () => {
  it('reads the tab in front and the screens open in each tab', () => {
    expect(placeOf(state)).toEqual({
      tab: '(todos)',
      tabs: {
        '(garage)': {
          root: 'index',
          screens: ['/(garage)/car/abc?editing=1', '/(garage)/car/abc/todo/t%201'],
        },
        '(todos)': { root: 'todos', screens: [] },
        '(settings)': { root: 'settings', screens: ['/(settings)/car-layout'] },
      },
    });
  });

  it('is null before the tabs exist', () => {
    expect(placeOf(undefined)).toBeNull();
    expect(placeOf({ routes: [] })).toBeNull();
  });

  it('opens the tabs behind first, then the one in front', () => {
    const place = placeOf(state)!;

    expect(stepsTo(place)).toEqual([
      '/(garage)/car/abc?editing=1',
      '/(garage)/car/abc/todo/t%201',
      '/(settings)/car-layout',
      '/(todos)/todos',
    ]);
    expect(stepsTo({ ...place, tab: '(garage)' })).toEqual([
      '/(settings)/car-layout',
      '/(garage)/car/abc?editing=1',
      '/(garage)/car/abc/todo/t%201',
    ]);
    expect(stepsTo({ tab: '(garage)', tabs: { '(garage)': { root: 'index', screens: [] } } })).toEqual([
      '/(garage)',
    ]);
  });

  it('only reads back a saved place', () => {
    const place = placeOf(state)!;

    expect(parsePlace(JSON.stringify(place))).toEqual(place);
    expect(parsePlace(null)).toBeNull();
    expect(parsePlace('not json')).toBeNull();
    expect(parsePlace('{"tab":"(garage)","tabs":{"(garage)":{"root":"index","screens":["https://x"]}}}')).toBeNull();
  });

  it('writes hrefs with the values filled in', () => {
    expect(hrefOf('(library)', { name: 'esc/[id]', params: { id: 'e/1' } })).toBe('/(library)/esc/e%2F1');
  });
});

/**
 * Where the app is: the open tab and the screens open in each tab. Saved as it
 * changes, so Pitbox can open where it was after iOS closes it in the
 * background. Swiping Pitbox away forgets it (see plugins/keep-place.js).
 */

/** The screens open in one tab, the tab's own first screen left out. */
export interface TabPlace {
  /** The tab's first screen, such as `index` or `todos`. */
  root: string;
  /** Each screen opened on top of it, oldest first, as an href. */
  screens: string[];
}

export interface Place {
  /** The tab group in front, such as `(garage)`. */
  tab: string;
  tabs: Record<string, TabPlace>;
}

/** The part of a navigation state this needs. */
export interface NavState {
  index?: number;
  routes: readonly NavRoute[];
}

export interface NavRoute {
  name: string;
  params?: object;
  state?: NavState;
}

const isTab = (route: NavRoute) => /^\(.+\)$/.test(route.name);

/** The tabs' state, wherever it sits in the root state. */
function findTabs(state: NavState | undefined): NavState | null {
  if (!state || state.routes.length === 0) {
    return null;
  }

  if (state.routes.every(isTab)) {
    return state;
  }

  for (const route of state.routes) {
    const found = findTabs(route.state);

    if (found) {
      return found;
    }
  }

  return null;
}

/** The href that opens `route`, such as `/(garage)/car/abc?editing=1`. */
export function hrefOf(tab: string, route: NavRoute): string {
  const params = { ...((route.params ?? {}) as Record<string, unknown>) };
  const path = route.name
    .split('/')
    .map((part) => {
      const name = /^\[(.+)\]$/.exec(part)?.[1];

      if (!name) {
        return part;
      }

      const value = params[name];

      delete params[name];

      return encodeURIComponent(String(value ?? ''));
    })
    .join('/');
  const query = Object.entries(params)
    .filter(([, value]) => typeof value === 'string' || typeof value === 'number')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');

  return `/${tab}/${path}${query ? `?${query}` : ''}`;
}

/** Where the app is now, or null before the tabs exist. */
export function placeOf(state: NavState | undefined): Place | null {
  const tabs = findTabs(state);

  if (!tabs) {
    return null;
  }

  const place: Place = { tab: tabs.routes[tabs.index ?? 0].name, tabs: {} };

  for (const tab of tabs.routes) {
    const stack = tab.state?.routes ?? [];

    if (stack.length > 0) {
      place.tabs[tab.name] = {
        root: stack[0].name,
        screens: stack.slice(1).map((route) => hrefOf(tab.name, route)),
      };
    }
  }

  return place;
}

/** Saved text back to a place, or null when it isn't one. */
export function parsePlace(text: string | null): Place | null {
  if (!text) {
    return null;
  }

  try {
    const value = JSON.parse(text) as Place;
    const tabsOk =
      typeof value?.tab === 'string' &&
      typeof value.tabs === 'object' &&
      value.tabs !== null &&
      Object.values(value.tabs).every(
        (tab) =>
          typeof tab?.root === 'string' &&
          Array.isArray(tab.screens) &&
          tab.screens.every((screen) => typeof screen === 'string' && screen.startsWith('/('))
      );

    return tabsOk ? value : null;
  } catch {
    return null;
  }
}

/** The href of a tab's first screen. */
function rootHref(tab: string, root: string): string {
  return root === 'index' ? `/${tab}` : `/${tab}/${root}`;
}

/**
 * The navigations that open `place`, in order: the tabs behind first, so the
 * one that was in front ends up there again.
 */
export function stepsTo(place: Place): string[] {
  const steps: string[] = [];
  const order = [
    ...Object.keys(place.tabs).filter((tab) => tab !== place.tab),
    ...(place.tabs[place.tab] ? [place.tab] : []),
  ];

  for (const tab of order) {
    steps.push(...place.tabs[tab].screens);
  }

  const front = place.tabs[place.tab];

  if (front && front.screens.length === 0) {
    steps.push(rootHref(place.tab, front.root));
  }

  return steps;
}

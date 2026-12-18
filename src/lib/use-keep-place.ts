/** Opens where the app was, then keeps saving where it is. */
import { router, useRootNavigationState } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { parsePlace, placeOf, stepsTo, type NavState } from './place';
import { savePlace, takePlace } from './place-store';

/** Gives a tab that wasn't open yet time to appear before the next screen opens in it. */
const STEP_MS = 60;

async function openSteps(hrefs: readonly string[]): Promise<void> {
  for (const href of hrefs) {
    try {
      // On top of the tab's first screen, so Back goes where it would have.
      router.push(href as never, { withAnchor: true });
    } catch {
      // A screen that's gone, such as a deleted car's, is skipped.
    }

    await new Promise((resolve) => setTimeout(resolve, STEP_MS));
  }
}

/** Waits this long after the last move before saving, and saves at once on leaving. */
const SAVE_AFTER_MS = 500;

export function useKeepPlace(): void {
  const state = useRootNavigationState() as NavState | undefined;
  const ready = Boolean(state && placeOf(state));
  const restored = useRef(false);
  const latest = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || restored.current) {
      return;
    }

    restored.current = true;

    const place = parsePlace(takePlace());

    if (place) {
      void openSteps(stepsTo(place));
    }
  }, [ready]);

  useEffect(() => {
    if (!restored.current) {
      return;
    }

    const place = placeOf(state);

    if (!place) {
      return;
    }

    latest.current = JSON.stringify(place);

    const timer = setTimeout(() => latest.current && savePlace(latest.current), SAVE_AFTER_MS);

    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (next) => {
      if (next !== 'active' && latest.current) {
        savePlace(latest.current);
      }
    });

    return () => listener.remove();
  }, []);
}

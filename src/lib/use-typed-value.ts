import { useNativeState } from '@expo/ui/swift-ui';
import { useEffect, useRef } from 'react';

import { saveFieldInput, saveTypedSoFar } from '@/data/car-edit';
import type { FieldKey } from '@/data/fields';
import { useMutate } from '@/data/store';

/** How long typing stops before what's typed so far is saved. */
const SAVE_AFTER_MS = 10_000;

/**
 * A car's value while it's typed in a native text field. With `live`, it also
 * saves after 10 seconds without typing, so other phones get it even while the
 * keyboard stays open. Call `commit` when the keyboard closes; it also saves when
 * the screen goes away.
 */
export function useTypedValue(
  carId: string,
  fieldKey: FieldKey,
  shown: string,
  { live = false }: { live?: boolean } = {}
) {
  const mutate = useMutate();
  const text = useNativeState(shown);
  const typed = useRef(shown);
  const saved = useRef(shown);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Follow changes from elsewhere (stepper, copy, undo, another phone), but
  // never over something half typed.
  useEffect(() => {
    if (typed.current === saved.current && typed.current !== shown) {
      typed.current = shown;
      text.set(shown);
    }

    saved.current = shown;
  }, [shown, text]);

  const stopTimer = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const commit = () => {
    stopTimer();

    if (typed.current === saved.current) {
      return;
    }

    const next = mutate((db) => saveFieldInput(db, carId, fieldKey, typed.current));

    typed.current = next;
    saved.current = next;
    text.set(next);
  };

  // The text field keeps what's typed as it is; it's tidied up when the keyboard closes.
  const saveSoFar = () => {
    timer.current = null;
    mutate((db) => saveTypedSoFar(db, carId, fieldKey, typed.current));
  };

  // Going back takes the row away before it loses focus.
  const commitLater = useRef(commit);

  useEffect(() => {
    commitLater.current = commit;
  });
  useEffect(() => () => commitLater.current(), []);

  return {
    text,
    onTextChange: (value: string) => {
      typed.current = value;

      if (live) {
        stopTimer();
        timer.current = setTimeout(saveSoFar, SAVE_AFTER_MS);
      }
    },
    commit,
  };
}

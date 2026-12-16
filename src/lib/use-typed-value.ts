import { useNativeState } from '@expo/ui/swift-ui';
import { useEffect, useRef } from 'react';

import { saveFieldInput } from '@/data/car-edit';
import type { FieldKey } from '@/data/fields';
import { useMutate } from '@/data/store';

/**
 * A car's value while it's typed in a native text field. Call `commit` when the
 * keyboard closes; it also saves when the screen goes away.
 */
export function useTypedValue(carId: string, fieldKey: FieldKey, shown: string) {
  const mutate = useMutate();
  const text = useNativeState(shown);
  const typed = useRef(shown);
  const saved = useRef(shown);

  // Follow changes from elsewhere (stepper, copy, undo, another phone), but
  // never over something half typed.
  useEffect(() => {
    if (typed.current === saved.current && typed.current !== shown) {
      typed.current = shown;
      text.set(shown);
    }

    saved.current = shown;
  }, [shown, text]);

  const commit = () => {
    if (typed.current === saved.current) {
      return;
    }

    const next = mutate((db) => saveFieldInput(db, carId, fieldKey, typed.current));

    typed.current = next;
    saved.current = next;
    text.set(next);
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
    },
    commit,
  };
}

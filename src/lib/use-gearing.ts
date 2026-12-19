import { useState } from 'react';

import { fieldLabel } from '@/data/display';
import {
  gearSpeeds,
  gearingValues,
  isChanged,
  missingForSpeed,
  tryStep,
  tryTyped,
  type Gear,
  type GearingField,
} from '@/data/gearing';
import type { CarWithValues } from '@/data/repo';

const GEARS: Gear[] = ['pinion', 'spur'];

/** The values being tried in the gearing calculator. They're gone when it closes. */
export function useGearing(car: CarWithValues) {
  const [values, setValues] = useState(() => gearingValues(car.values));
  /** Goes up when a value changes without typing, so its text field starts over with it. */
  const [version, setVersion] = useState(0);
  const missing = missingForSpeed(values);

  return {
    values,
    version,
    /** The speed with other pinions, then with other spurs. */
    lists: GEARS.map((gear) => ({
      gear,
      title: `Speed with each ${gear}`,
      rows: gearSpeeds(values, gear, car.values[gear]),
    })).filter((list) => list.rows.length > 0),
    changed: isChanged(values, car.values),
    /** What to fill in to get a speed, or null when there is one. */
    needs: missing.length === 0 ? null : `Still needed: ${missing.map(fieldLabel).join(', ')}`,
    type: (key: GearingField, input: string) => setValues(tryTyped(values, key, input)),
    step: (key: GearingField, delta: number) => {
      setValues(tryStep(values, key, delta));
      setVersion(version + 1);
    },
    pick: (gear: Gear, teeth: number) => {
      setValues({ ...values, [gear]: String(teeth) });
      setVersion(version + 1);
    },
    reset: () => {
      setValues(gearingValues(car.values));
      setVersion(version + 1);
    },
  };
}

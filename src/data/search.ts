/**
 * The garage's search: one field that finds cars by anything on them, and the
 * library's ESCs and servos. Plain words are looked for everywhere, and phrases
 * such as "6s", "over 60 mph", "pinion 17" and "no photo" ask about a value.
 * Everything typed has to fit, so "castle 6s" is a 6S car with a Castle part.
 */
import { simplify } from './brands';
import { calcForCar, carVoltsPerCell, type CarCalculation } from './calc';
import type { Db } from './db';
import { calculatedRows, fieldLabel, formatFieldValue } from './display';
import { escLabel, getEsc, listEscs } from './escs';
import { customKey, parseNumber, type BuiltInFieldKey } from './fields';
import type { CalculatedKey } from './layout';
import { coverPhotos } from './photos';
import { listTodos, type CarWithValues } from './repo';
import { getServo, listServos, servoLabel, type Servo } from './servos';
import { DISPLAY_UNITS, activeSettings } from './settings';
import { todoCount } from './todos';
import { typedNumber } from './typed-number';
import { GRAMS_PER_UNIT, KGCM_PER_UNIT, KMH_PER_UNIT, MM_PER_UNIT, formatCells } from './units';

export interface CarMatch {
  car: CarWithValues;
  /** What was found besides the name, such as "Steering servo: Savox SB-2290". */
  reasons: string[];
}

export interface PartMatch {
  kind: 'esc' | 'servo';
  id: string;
  label: string;
}

export interface SearchResults {
  cars: CarMatch[];
  parts: PartMatch[];
}

/* ---------------------------------- Values --------------------------------- */

/** A car with everything that can be asked about it. */
interface Facts {
  car: CarWithValues;
  calc: CarCalculation;
  servo?: Servo;
  /** Text to look for words in, apart from the name. */
  texts: { label: string; text: string; custom?: boolean }[];
  hasPhoto: boolean;
  openTodos: number;
}

interface NumberField {
  names: readonly string[];
  /** Units that mean this value, with how much of the stored unit one is. */
  units: Readonly<Record<string, number>>;
  /** The unit when only a number is typed after the name. */
  own: () => string;
  value: (facts: Facts) => number | null;
  shown: (facts: Facts) => string;
  /** Also found by its number alone. */
  alone?: boolean;
}

const one = (...units: string[]) => Object.fromEntries(units.map((unit) => [unit, 1]));

const SPEED = { mph: KMH_PER_UNIT.mph, ...one('km/h', 'kmh', 'kph') };
const WEIGHT = {
  ...GRAMS_PER_UNIT,
  lbs: GRAMS_PER_UNIT.lb,
  pounds: GRAMS_PER_UNIT.lb,
  grams: 1,
};
const LENGTH = { ...MM_PER_UNIT, inch: 25.4, inches: 25.4, '"': 25.4, cm: 10 };
const POWER = { ...one('w', 'watt', 'watts'), kw: 1000 };
const TEETH = one('t', 'tooth', 'teeth');

function stored(
  key: BuiltInFieldKey,
  names: readonly string[],
  units: Readonly<Record<string, number>>,
  more: Partial<NumberField> = {}
): NumberField {
  return {
    names,
    units,
    own: () => Object.keys(units)[0] ?? '',
    value: ({ car }) => parseNumber(car.values[key]),
    shown: ({ car }) => {
      const { value, unit } = formatFieldValue(key, car.values[key], car.values);

      return `${fieldLabel(key)}: ${unit ? `${value} ${unit}` : value}`;
    },
    ...more,
  };
}

function calculated(
  key: CalculatedKey,
  names: readonly string[],
  units: Readonly<Record<string, number>>,
  value: (calc: CarCalculation) => number | null,
  own: () => string = () => Object.keys(units)[0] ?? ''
): NumberField {
  return {
    names,
    units,
    own,
    value: ({ calc }) => value(calc),
    shown: ({ car }) => {
      const row = calculatedRows(car.values).find((item) => item.key === key);

      return row ? `${row.label}: ${row.unit ? `${row.value} ${row.unit}` : row.value}` : '';
    },
  };
}

const speedUnit = () => DISPLAY_UNITS.speed;
const lengthUnit = () => DISPLAY_UNITS.length;

const VOLTS_PER_CELL = stored('volts_per_cell', ['volts per cell'], one('v', 'volt', 'volts'));

const SERVO_TORQUE: NumberField = {
  names: ['servo torque', 'torque'],
  units: { ...KGCM_PER_UNIT, 'kg/cm': 1, kgcm: 1, 'oz/in': KGCM_PER_UNIT['oz-in'] },
  own: () => DISPLAY_UNITS.torque,
  value: ({ servo }) => (servo ? torque(servo) : null),
  shown: ({ servo }) => `${fieldLabel('servo_id')}: ${servo ? servoLabel(servo) : ''}`,
};

const NUMBER_FIELDS: readonly NumberField[] = [
  stored('weight_g', ['weight'], WEIGHT, { own: () => DISPLAY_UNITS.weight }),
  stored('motor_kv', ['motor kv', 'kv'], one('kv'), { alone: true }),
  stored('motor_peak_w', ['peak motor power', 'peak power', 'power'], POWER, { alone: true }),
  stored('motor_cont_w', ['continuous motor power', 'continuous power', 'power'], POWER, {
    alone: true,
  }),
  stored('battery_mah', ['battery capacity', 'capacity', 'battery'], { mah: 1, ah: 1000 }, {
    alone: true,
  }),
  stored('cells', ['cell count', 'cells'], one('s', 'cell', 'cells')),
  VOLTS_PER_CELL,
  {
    names: ['pack voltage', 'voltage', 'volts'],
    units: one('v', 'volt', 'volts'),
    own: () => 'v',
    value: ({ calc }) => calc.voltage,
    shown: ({ car }) =>
      `Voltage: ${formatCells(parseNumber(car.values.cells), carVoltsPerCell(car.values)).voltage}`,
  },
  stored('pinion', ['pinion'], TEETH, { alone: true }),
  stored('spur', ['spur'], TEETH, { alone: true }),
  stored('trans_ratio', ['transmission ratio', 'trans ratio', 'ratio'], {}),
  stored('tire_od_mm', ['tire diameter', 'tire size', 'tires', 'tire'], LENGTH, {
    own: lengthUnit,
    alone: true,
  }),
  calculated(
    'top_speed',
    ['calculated top speed', 'calculated speed', 'calc speed', 'top speed', 'speed'],
    SPEED,
    (calc) => calc.topSpeedKmh,
    speedUnit
  ),
  stored('best_speed_kmh', ['best measured speed', 'measured speed', 'best speed', 'speed'], SPEED, {
    own: speedUnit,
  }),
  calculated('fdr', ['final drive ratio', 'final drive', 'fdr'], {}, (calc) => calc.fdr),
  // Its unit alone means the tires, which people know better.
  calculated('rollout', ['rollout'], LENGTH, (calc) => calc.rolloutMm, lengthUnit),
  calculated('motor_rpm', ['motor rpm', 'rpm'], one('rpm'), (calc) => calc.motorRpm),
  calculated(
    'power_to_weight',
    ['power to weight'],
    { 'w/kg': 1, 'w/lb': 1000 / GRAMS_PER_UNIT.lb },
    (calc) => calc.wattsPerKg,
    () => (DISPLAY_UNITS.weight === 'lb' || DISPLAY_UNITS.weight === 'oz' ? 'w/lb' : 'w/kg')
  ),
  SERVO_TORQUE,
];

/** At its highest voltage, as on the car screen. */
function torque({ ratings }: Servo): number | null {
  const [best] = [...ratings].sort((a, b) => b.voltage - a.voltage);

  return best?.torque_kgcm ?? null;
}

function filled(car: CarWithValues, key: BuiltInFieldKey): boolean {
  return (car.values[key] ?? '').trim() !== '';
}

/** A value that is text: its line when the car has one. */
function textThing(key: BuiltInFieldKey, names: readonly string[]) {
  return {
    names,
    shown: ({ car, texts }: Facts) => {
      const label = fieldLabel(key);

      return filled(car, key)
        ? `${label}: ${texts.find((item) => item.label === label)?.text ?? ''}`
        : null;
    },
  };
}

/** What a car can have or lack, besides the numbers. */
const THINGS: readonly { names: readonly string[]; shown: (facts: Facts) => string | null }[] = [
  textThing('motor', ['motor']),
  textThing('esc_id', ['esc']),
  textThing('servo_id', ['steering servo', 'servo']),
  textThing('receiver', ['receiver', 'rx']),
  textThing('pitch', ['pitch']),
  { names: ['notes', 'note'], shown: ({ car }) => (filled(car, 'notes') ? 'Has notes' : null) },
  { names: ['photos', 'photo'], shown: ({ hasPhoto }) => (hasPhoto ? 'Has a photo' : null) },
  {
    names: ['to-dos', 'to-do', 'todos', 'todo', 'maintenance'],
    shown: ({ openTodos }) => (openTodos > 0 ? todoCount(openTodos) : null),
  },
];

/* ---------------------------------- Asking --------------------------------- */

type Test = (value: number) => boolean;

interface Comparison {
  words: readonly string[];
  test: (limit: number) => Test;
  /** "heavier than" is only about weight. */
  about?: string;
}

/** Values are worked out, so 60 can come out as 59.9999999. */
const CLOSE = 1e-6;
const above = (limit: number) => (value: number) => value > limit + CLOSE;
const below = (limit: number) => (value: number) => value < limit - CLOSE;

const COMPARISONS: readonly Comparison[] = [
  { words: ['>=', 'at least'], test: (limit) => (value) => value >= limit - CLOSE },
  { words: ['<=', 'at most'], test: (limit) => (value) => value <= limit + CLOSE },
  { words: ['>', 'over', 'above', 'more than'], test: above },
  { words: ['<', 'under', 'below', 'less than'], test: below },
  { words: ['faster than'], test: above, about: 'speed' },
  { words: ['slower than'], test: below, about: 'speed' },
  { words: ['heavier than'], test: above, about: 'weight' },
  { words: ['lighter than'], test: below, about: 'weight' },
];

/** The same number as typed: "80 mph" finds 80.4, and "80.4 mph" doesn't find 80.6. */
function equals(number: number, typed: string): Test {
  const decimals = /[.,](\d+)$/.exec(typed)?.[1].length ?? 0;
  const half = 0.5 / 10 ** decimals + CLOSE;

  return (value) => Math.abs(value - number) < half;
}

const anyOf = (words: readonly string[]) =>
  [...new Set(words)]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
    .join('|');

const NUMBER = String.raw`\d[\d.,]*|\.\d+`;
const END = String.raw`(?=\s|$)`;
const NUMBER_NAMES = anyOf(NUMBER_FIELDS.flatMap(({ names }) => names));
const COMPARED = anyOf(COMPARISONS.flatMap(({ words }) => words));
const UNITS = anyOf(NUMBER_FIELDS.flatMap(({ units }) => Object.keys(units)));

/** "6s", "over 60 mph", "50-70 mph", "60+ mph", "pinion 17", "17t pinion". */
const VALUE = new RegExp(
  `^(?:(?<name>${NUMBER_NAMES})\\s*[:=]?\\s*)?` +
    `(?:(?<compare>${COMPARED})\\s*)?` +
    `(?<from>${NUMBER})(?:\\s*(?:-|–|to)\\s*(?<to>${NUMBER}))?(?<plus>\\+)?` +
    `(?:\\s*(?<unit>${UNITS}))?(?<plusAfter>\\+)?` +
    `(?:\\s+(?<nameAfter>${NUMBER_NAMES}))?${END}`
);

/** "servo", "has notes", "no photo". */
const THING = new RegExp(
  `^(?:(?<without>no|without|missing)\\s+|(?:has|with)\\s+)?` +
    `(?<name>${anyOf([...NUMBER_FIELDS, ...THINGS].flatMap(({ names }) => names))})${END}`
);

/** "32p", "mod 1". */
const PITCH = new RegExp(
  `^(?:pitch\\s+)?(?:(?<p>\\d+)\\s*p|mod(?:ule)?\\s*(?<mod>\\d*[.,]?\\d+))${END}`
);

/** One thing that was typed. */
interface Term {
  /** As typed, also looked for as plain text. */
  text: string;
  /** What to show when a car fits, or null when it doesn't. An empty text shows nothing. */
  car?: (facts: Facts) => string | null;
  servo?: (servo: Servo) => boolean;
  /** The kind of part it names, or `none` when no part can fit. */
  kind?: PartMatch['kind'] | 'none';
  /** Whether it's only a question: nobody looks for the words "no photo". */
  onlyAsked?: boolean;
}

function valueTerm(match: RegExpExecArray): Term | null {
  const { name, compare, from = '', to, plus, unit, plusAfter, nameAfter } = match.groups ?? {};
  const comparison = COMPARISONS.find(({ words }) => words.includes(compare ?? ''));
  const named = name ?? nameAfter ?? comparison?.about;
  const first = typedNumber(from);
  const last = to === undefined ? null : typedNumber(to);
  const atLeast = plus !== undefined || plusAfter !== undefined;

  if (first === null || (to !== undefined && last === null)) {
    return null;
  }

  if (named === undefined && unit === undefined) {
    // "over 60" doesn't say of what. A number alone is looked for as text too.
    return comparison || to || atLeast
      ? null
      : { text: match[0], car: (facts) => loneNumber(facts, from, first) };
  }

  const test: Test =
    last !== null
      ? (value) => value >= first - CLOSE && value <= last + CLOSE
      : atLeast
        ? (value) => value >= first - CLOSE
        : (comparison?.test(first) ?? equals(first, from));
  const fields = NUMBER_FIELDS.filter((field) => {
    if (named !== undefined ? !field.names.includes(named) : field.names.includes('rollout')) {
      return false;
    }

    // Without its name, "under 12 V" is about packs. Every cell is under 12 V.
    if (named === undefined && field === VOLTS_PER_CELL && (comparison || first > 5)) {
      return false;
    }

    return unit === undefined || unit in field.units;
  });

  if (fields.length === 0) {
    return null;
  }

  const fits = (field: NumberField, value: number | null) =>
    value !== null && test(value / (field.units[unit ?? field.own()] ?? 1));

  return {
    text: match[0],
    car: (facts) => fields.find((field) => fits(field, field.value(facts)))?.shown(facts) ?? null,
    servo: (servo) => fields.includes(SERVO_TORQUE) && fits(SERVO_TORQUE, torque(servo)),
  };
}

function loneNumber(facts: Facts, typed: string, number: number): string | null {
  const field = NUMBER_FIELDS.find((item) => {
    const value = item.alone ? item.value(facts) : null;

    if (value === null) {
      return false;
    }

    const shown = value / (item.units[item.own()] ?? 1);

    return (
      equals(number, typed)(shown) ||
      // "205" on the way to "2050".
      (typed.length >= 3 && String(shown).startsWith(String(number)))
    );
  });

  return field?.shown(facts) ?? null;
}

function thingTerm(match: RegExpExecArray): Term {
  const { without, name = '' } = match.groups ?? {};
  const find = (facts: Facts): string | null =>
    THINGS.filter((thing) => thing.names.includes(name))
      .map((thing) => thing.shown(facts))
      .find((shown) => shown !== null) ??
    NUMBER_FIELDS.find((field) => field.names.includes(name) && field.value(facts) !== null)?.shown(
      facts
    ) ??
    null;

  return without
    ? {
        text: match[0],
        onlyAsked: true,
        kind: 'none',
        car: (facts) => (find(facts) === null ? '' : null),
      }
    : {
        text: match[0],
        car: find,
        kind: name === 'esc' ? 'esc' : name.endsWith('servo') ? 'servo' : undefined,
      };
}

function pitchTerm(match: RegExpExecArray): Term {
  const { p, mod = '' } = match.groups ?? {};
  const wanted = p ? `${p}p` : `mod${typedNumber(mod) ?? ''}`;

  return {
    text: match[0],
    // Not "Mod 1.5" for "mod 1".
    onlyAsked: true,
    car: ({ car }) => {
      const pitch = simplify(car.values.pitch ?? '').replace(/\s/g, '');

      return pitch === wanted ? `${fieldLabel('pitch')}: ${car.values.pitch}` : null;
    },
  };
}

/** Splits what was typed into values asked about and plain words. */
function termsOf(query: string): Term[] {
  const terms: Term[] = [];
  let rest = simplify(query);

  while (rest !== '') {
    const pitch = PITCH.exec(rest);
    const value = VALUE.exec(rest);
    const thing = THING.exec(rest);
    const term = (pitch && pitchTerm(pitch)) ??
      (value && valueTerm(value)) ??
      (thing && thingTerm(thing)) ?? { text: rest.split(' ')[0] };

    terms.push(term);
    rest = rest.slice(term.text.length).trim();
  }

  return terms;
}

/* ---------------------------------- Finding -------------------------------- */

const compact = (text: string) => text.replace(/[^a-z0-9]/g, '');

/** Whether `text` has what was typed. Dashes and spaces don't matter: "sb2290" finds "SB-2290". */
function contains(text: string, typed: string): boolean {
  const plain = simplify(text);
  const short = compact(typed);

  return plain.includes(typed) || (short.length >= 3 && compact(plain).includes(short));
}

const SNIPPET = 60;

/** The part of a long text around what was typed. */
function snippet(text: string, typed: string): string {
  const line = text.replace(/\s+/g, ' ').trim();

  if (line.length <= SNIPPET) {
    return line;
  }

  const at = line.toLowerCase().indexOf(typed) - 15;
  const start = Math.max(0, Math.min(at, line.length - SNIPPET));
  const end = start + SNIPPET;

  return `${start > 0 ? '…' : ''}${line.slice(start, end).trim()}${end < line.length ? '…' : ''}`;
}

function factsFor(db: Db, car: CarWithValues, photos: ReadonlyMap<string, string>): Facts {
  const { values } = car;
  const esc = values.esc_id ? getEsc(db, values.esc_id) : undefined;
  const servo = values.servo_id ? getServo(db, values.servo_id) : undefined;
  const todos = listTodos(db, car.id);
  const line = (key: BuiltInFieldKey, text = values[key] ?? '') => ({
    label: fieldLabel(key),
    text,
  });

  return {
    car,
    calc: calcForCar(values),
    servo,
    hasPhoto: photos.has(car.id),
    openTodos: todos.filter((todo) => !todo.done).length,
    texts: [
      line('motor'),
      line('esc_id', esc ? escLabel(esc) : ''),
      line('servo_id', servo ? [servoLabel(servo), servo.size].filter(Boolean).join(', ') : ''),
      line('receiver'),
      line('pitch'),
      ...activeSettings.customFields.flatMap((field) => {
        const value = (values[customKey(field.id)] ?? '').trim();

        return field.deleted_at !== null || value === ''
          ? []
          : [
              {
                label: field.name,
                text: [value, field.unit].filter(Boolean).join(' '),
                custom: true,
              },
            ];
      }),
      ...todos.map((todo) => ({ label: todo.done ? 'Done' : 'To-do', text: todo.text })),
      line('notes'),
    ],
  };
}

/** The reasons a car fits, or null when something typed isn't on it. */
function matchCar(facts: Facts, terms: readonly Term[]): string[] | null {
  const reasons = new Set<string>();

  for (const term of terms) {
    const asked = term.car?.(facts) ?? null;

    if (asked !== null) {
      if (asked !== '') {
        reasons.add(asked);
      }

      continue;
    }

    if (term.onlyAsked) {
      return null;
    }

    if (contains(facts.car.name, term.text)) {
      continue;
    }

    const found =
      facts.texts.find(({ text }) => contains(text, term.text)) ??
      // Values people added are found by their name too.
      facts.texts.find(({ label, custom }) => custom && contains(label, term.text));

    if (!found) {
      return null;
    }

    reasons.add(`${found.label}: ${snippet(found.text, term.text)}`);
  }

  return [...reasons];
}

function matchPart(
  kind: PartMatch['kind'],
  text: string,
  terms: readonly Term[],
  servo?: Servo
): boolean {
  return terms.every((term) => {
    if (term.kind === 'none') {
      return false;
    }

    return (
      term.kind === kind ||
      contains(text, term.text) ||
      (servo !== undefined && term.servo?.(servo) === true)
    );
  });
}

/**
 * Cars and library parts that fit everything typed. Cars found by their name
 * alone come first; otherwise they keep the order they came in.
 */
export function searchGarage(
  db: Db,
  cars: readonly CarWithValues[],
  query: string
): SearchResults {
  const terms = termsOf(query);

  if (terms.length === 0) {
    return { cars: cars.map((car) => ({ car, reasons: [] })), parts: [] };
  }

  const photos = coverPhotos(db, 'first');
  const matches = cars.flatMap((car): CarMatch[] => {
    const reasons = matchCar(factsFor(db, car, photos), terms);

    return reasons === null ? [] : [{ car, reasons }];
  });

  return {
    cars: [
      ...matches.filter(({ reasons }) => reasons.length === 0),
      ...matches.filter(({ reasons }) => reasons.length > 0),
    ],
    parts: [
      ...listServos(db)
        .filter((servo) =>
          matchPart('servo', `${servoLabel(servo)} ${servo.size ?? ''}`, terms, servo)
        )
        .map((servo) => ({ kind: 'servo' as const, id: servo.id, label: servoLabel(servo) })),
      ...listEscs(db)
        .filter((esc) => matchPart('esc', escLabel(esc), terms))
        .map((esc) => ({ kind: 'esc' as const, id: esc.id, label: escLabel(esc) })),
    ],
  };
}

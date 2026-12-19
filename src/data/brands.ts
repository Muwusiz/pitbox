/** Brand names to pick from while typing, so a library keeps one spelling of each. */

export type PartKind = 'esc' | 'servo';

const KNOWN_BRANDS: Record<PartKind, readonly string[]> = {
  esc: [
    'Arrma',
    'Axial',
    'Castle Creations',
    'Dynamite',
    'Flycolor',
    'Hobbywing',
    'Holmes Hobbies',
    'LRP',
    'Maclan Racing',
    'MaxAmps',
    'Reedy',
    'SkyRC',
    'Spektrum',
    'Surpass Hobby',
    'Team Orion',
    'Tekin',
    'Traxxas',
    'ZTW',
  ],
  servo: [
    'AGFRC',
    'Arrma',
    'Axial',
    'EcoPower',
    'Feetech',
    'Futaba',
    'Hitec',
    'Holmes Hobbies',
    'INJORA',
    'JX Servo',
    'KO Propo',
    'KST',
    'MKS',
    'NSDRC',
    'Power HD',
    'PowerHobby',
    'ProTek RC',
    'Reedy',
    'Reefs RC',
    'Sanwa',
    'Savox',
    'Spektrum',
    'Traxxas',
  ],
};

const MAX_SUGGESTIONS = 3;

/** Case, accents and spacing don't matter: "savöx" finds "Savox". */
export function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Brands that fit what is typed so far: names starting with it first, then
 * names with a later word starting with it. Brands already in the library count
 * too. A brand that is already typed exactly isn't offered.
 */
export function suggestBrands(
  kind: PartKind,
  typed: string,
  library: readonly (string | null)[]
): string[] {
  const query = simplify(typed);

  if (query === '') {
    return [];
  }

  const names = new Map<string, string>();

  // The known spelling wins over one typed differently before.
  for (const brand of [...KNOWN_BRANDS[kind], ...library]) {
    const name = (brand ?? '').trim();
    const key = simplify(name);

    if (key !== '' && !names.has(key)) {
      names.set(key, name);
    }
  }

  const matches = [...names].sort(([a], [b]) => a.localeCompare(b));
  const starts = matches.filter(([key]) => key.startsWith(query));
  const later = matches.filter(([key]) => !key.startsWith(query) && key.includes(` ${query}`));

  return [...starts, ...later]
    .map(([, name]) => name)
    .filter((name) => name !== typed.trim())
    .slice(0, MAX_SUGGESTIONS);
}

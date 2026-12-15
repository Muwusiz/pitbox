import { suggestBrands } from './brands';
import { BUILTIN_ESCS } from './esc-catalog';

describe('suggestBrands', () => {
  it('offers the full name for part of it', () => {
    expect(suggestBrands('esc', 'castle', [])).toEqual(['Castle Creations']);
    expect(suggestBrands('esc', ' CAS', [])).toEqual(['Castle Creations']);
    expect(suggestBrands('servo', 'savöx', [])).toEqual(['Savox']);
  });

  it('finds later words after names that start with it', () => {
    expect(suggestBrands('esc', 'cre', [])).toEqual(['Castle Creations']);
    expect(suggestBrands('servo', 'ho', [])).toEqual(['Holmes Hobbies']);
    expect(suggestBrands('servo', 'r', [])).toEqual(['Reedy', 'Reefs RC', 'ProTek RC']);
  });

  it('includes brands from the library without repeating known ones', () => {
    expect(suggestBrands('servo', 'zed', ['Zed Servos', 'zed servos', null, ''])).toEqual([
      'Zed Servos',
    ]);
    expect(suggestBrands('servo', 'sav', ['savox'])).toEqual(['Savox']);
  });

  it('fixes capitals but stops once the name is right', () => {
    expect(suggestBrands('esc', 'castle creations', [])).toEqual(['Castle Creations']);
    expect(suggestBrands('esc', 'Castle Creations', [])).toEqual([]);
  });

  it('offers nothing for an empty field or an unknown brand', () => {
    expect(suggestBrands('esc', '  ', [])).toEqual([]);
    expect(suggestBrands('esc', 'qqq', [])).toEqual([]);
  });

  it('knows every built-in ESC brand by its built-in spelling', () => {
    for (const { brand } of BUILTIN_ESCS) {
      expect(suggestBrands('esc', brand.toLowerCase(), [])).toContain(brand);
    }
  });
});

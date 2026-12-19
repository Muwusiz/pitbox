import { typedNumber } from './typed-number';

it.each([
  ['2.85', 2.85],
  ['2,85', 2.85],
  [' .5 ', 0.5],
  [',5', 0.5],
  ['4.', 4],
  ['5,000', 5000],
  ['1,234,567', 1234567],
  ['1,234.5', 1234.5],
  ['1.234,5', 1234.5],
])('reads %s', (text, value) => {
  expect(typedNumber(text, false)).toBe(value);
});

it('reads a comma as the decimal sign where the region uses it', () => {
  expect(typedNumber('2,850', true)).toBe(2.85);
  expect(typedNumber('1,234,567', true)).toBe(1234567);
});

it.each(['', '.', ',', 'abc', '5a', '1e3', '+5', '-5', '1,2,3', '1.2.3', '1,23.4', '1.2,3.4'])(
  'refuses "%s"',
  (text) => {
    expect(typedNumber(text, false)).toBeNull();
  }
);

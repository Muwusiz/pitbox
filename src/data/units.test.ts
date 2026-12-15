/**
 * @jest-environment node
 */
import {
  formatCells,
  lengthFromMm,
  lengthToMm,
  speedFromKmh,
  speedToKmh,
  torqueFromKgCm,
  torqueToKgCm,
  weightFromGrams,
  weightToGrams,
} from './units';

describe('weight', () => {
  it('knows the imperial and metric values', () => {
    expect(weightToGrams(1, 'lb')).toBeCloseTo(453.59237, 6);
    expect(weightToGrams(1, 'oz')).toBeCloseTo(28.349523125, 6);
    expect(weightToGrams(16, 'oz')).toBeCloseTo(453.59237, 6);
    expect(weightToGrams(1, 'kg')).toBeCloseTo(1000, 6);
    expect(weightToGrams(500, 'g')).toBe(500);
  });

  it('converts back from grams', () => {
    expect(weightFromGrams(453.59237, 'lb')).toBeCloseTo(1, 9);
    expect(weightFromGrams(28.349523125, 'oz')).toBeCloseTo(1, 9);
    expect(weightFromGrams(1000, 'kg')).toBeCloseTo(1, 9);
    expect(weightFromGrams(500, 'g')).toBe(500);
  });

  it('round trips through every unit', () => {
    for (const unit of ['g', 'oz', 'lb', 'kg'] as const) {
      expect(weightFromGrams(weightToGrams(7.25, unit), unit)).toBeCloseTo(7.25, 9);
    }
  });
});

describe('speed', () => {
  it('knows that 1 mph is 1.609344 km/h', () => {
    expect(speedToKmh(1, 'mph')).toBeCloseTo(1.609344, 9);
    expect(speedFromKmh(1.609344, 'mph')).toBeCloseTo(1, 9);
    expect(speedToKmh(100, 'km/h')).toBe(100);
  });

  it('round trips', () => {
    expect(speedFromKmh(speedToKmh(146.57, 'km/h'), 'km/h')).toBeCloseTo(146.57, 9);
    expect(speedFromKmh(speedToKmh(146.57, 'mph'), 'mph')).toBeCloseTo(146.57, 9);
    expect(speedToKmh(speedFromKmh(91.08, 'mph'), 'mph')).toBeCloseTo(91.08, 9);
  });
});

describe('torque', () => {
  it('knows that 1 kg-cm is 13.8874 oz-in', () => {
    expect(torqueFromKgCm(1, 'kg-cm')).toBe(1);
    expect(torqueFromKgCm(1, 'oz-in')).toBeCloseTo(13.8874, 4);
    expect(torqueToKgCm(13.8874, 'oz-in')).toBeCloseTo(1, 4);
    expect(torqueToKgCm(1, 'kg-cm')).toBe(1);
  });

  it('round trips', () => {
    for (const unit of ['kg-cm', 'oz-in'] as const) {
      expect(torqueFromKgCm(torqueToKgCm(8.5, unit), unit)).toBeCloseTo(8.5, 9);
    }
  });
});

describe('length', () => {
  it('knows that 1 inch is 25.4 mm', () => {
    expect(lengthToMm(1, 'in')).toBeCloseTo(25.4, 9);
    expect(lengthFromMm(25.4, 'in')).toBeCloseTo(1, 9);
    expect(lengthToMm(140, 'mm')).toBe(140);
    expect(lengthFromMm(140, 'mm')).toBe(140);
  });

  it('round trips', () => {
    expect(lengthFromMm(lengthToMm(2.2, 'in'), 'in')).toBeCloseTo(2.2, 9);
    expect(lengthFromMm(lengthToMm(140, 'mm'), 'mm')).toBeCloseTo(140, 9);
  });
});

describe('missing input', () => {
  it('returns null instead of NaN', () => {
    expect(weightToGrams(null, 'lb')).toBeNull();
    expect(weightFromGrams(Number.NaN, 'kg')).toBeNull();
    expect(speedToKmh(null, 'mph')).toBeNull();
    expect(speedFromKmh(Number.POSITIVE_INFINITY, 'mph')).toBeNull();
    expect(torqueToKgCm(null, 'oz-in')).toBeNull();
    expect(lengthFromMm(Number.NaN, 'in')).toBeNull();
  });
});

describe('formatCells', () => {
  it('shows the cell count with the pack voltage underneath', () => {
    expect(formatCells(6, 3.7)).toEqual({ label: '6S', voltage: '22.2 V' });
    expect(formatCells(6, 4.2)).toEqual({ label: '6S', voltage: '25.2 V' });
    expect(formatCells(3, 3.7)).toEqual({ label: '3S', voltage: '11.1 V' });
  });

  it('returns blanks when there is no usable cell count or voltage', () => {
    expect(formatCells(null, 3.7)).toEqual({ label: '', voltage: '' });
    expect(formatCells(0, 3.7)).toEqual({ label: '', voltage: '' });
    expect(formatCells(6, null)).toEqual({ label: '6S', voltage: '' });
    expect(formatCells(6, 0)).toEqual({ label: '6S', voltage: '' });
  });
});

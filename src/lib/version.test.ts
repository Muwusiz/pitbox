import { formatVersion } from './version';

describe('formatVersion', () => {
  it('shows the version and build number', () => {
    expect(formatVersion('0.1.0', '1')).toBe('0.1.0 (1)');
  });

  it('shows only the version when the build number is missing', () => {
    expect(formatVersion('0.1.0', '')).toBe('0.1.0');
  });

  it('treats a whitespace-only build number as missing', () => {
    expect(formatVersion('0.1.0', '  ')).toBe('0.1.0');
  });
});

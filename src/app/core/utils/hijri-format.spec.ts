import { formatHijri, formatStoredHijri, gregorianToPickerHijri } from './hijri-format';

describe('Hijri date display', () => {
  it('names a stored date in every month as Intl does', () => {
    // 30-day steps across 13 months visit all twelve Hijri months.
    for (let step = 0; step < 13; step++) {
      const date = new Date(2026, 0, 1 + step * 30, 12);

      expect(formatStoredHijri(gregorianToPickerHijri(date))).toBe(formatHijri(date));
    }
  });

  it('accepts the picker form and leaves anything else unchanged', () => {
    expect(formatStoredHijri('26 / 07 / 1448')).toBe('26 رجب 1448');
    expect(formatStoredHijri('1448-13-01')).toBe('1448-13-01');
    expect(formatStoredHijri(null)).toBe('');
  });
});

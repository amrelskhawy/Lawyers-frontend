import { COUNTRIES } from '../Models/countries.model';
import { joinPhone, splitPhone } from './phone';

describe('Phone editing', () => {
  for (const phone of ['966551234567', '+966551234567', '00966 55 123 4567', '+٩٦٦ (٥٥) ١٢٣-٤٥٦٧']) {
    it(`round trips ${phone} without duplicating its country code`, () => {
      const result = splitPhone(phone);
      expect(result.country.code).toBe('966');
      expect(result.localNumber).toBe('551234567');
      expect(joinPhone(result.localNumber, result.country)).toBe('966551234567');
    });
  }
  it('keeps local numbers intact', () => {
    expect(splitPhone('551234567').localNumber).toBe('551234567');
  });
  it('keeps the selected country when the number was saved with a trunk 0', () => {
    const uae = COUNTRIES.find(c => c.code === '971')!;
    const saved = joinPhone('0501234567', uae);
    expect(saved).toBe('971501234567');
    expect(splitPhone(saved).country.code).toBe('971');
    expect(splitPhone('9710501234567')).toEqual({ country: uae, localNumber: '501234567' });
    expect(splitPhone('+9710501234567').localNumber).toBe('501234567');
  });
  it('handles pasted full numbers and blank optional numbers', () => {
    expect(joinPhone('966551234567', COUNTRIES[0])).toBe('966551234567');
    expect(joinPhone('+966551234567', COUNTRIES[0])).toBe('+966551234567');
    expect(joinPhone('', COUNTRIES[0])).toBe('');
  });
});

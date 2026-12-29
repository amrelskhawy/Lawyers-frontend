import { Country, COUNTRIES } from '../Models/countries.model';

function cleanPhone(value: string | null | undefined): string {
  return (value ?? '').trim()
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\s()\-]/g, '')
    .replace(/^00/, '+');
}

/** National number after the dialing code, without the trunk "0" (e.g. 0501234567 -> 501234567). */
function nationalPart(digitsAfterCode: string): string {
  return digitsAfterCode.replace(/^0/, '');
}

export function splitPhone(value: string | null | undefined): { country: Country; localNumber: string } {
  const phone = cleanPhone(value);
  const digits = phone.replace(/^\+/, '');
  const country = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length)
    .find(country => digits.startsWith(country.code) &&
      (phone.startsWith('+') || nationalPart(digits.slice(country.code.length)).length === country.example.length));
  return country
    ? { country, localNumber: nationalPart(digits.slice(country.code.length)) }
    : { country: COUNTRIES[0], localNumber: phone };
}

export function joinPhone(value: string | null | undefined, country: Country): string {
  const phone = cleanPhone(value);
  if (!phone || phone.startsWith('+')) return phone;
  // A full number pasted with its dialing code: keep one code, without a trunk "0".
  if (phone.startsWith(country.code)) {
    const national = nationalPart(phone.slice(country.code.length));
    if (national.length === country.example.length) return country.code + national;
  }
  return country.code + nationalPart(phone);
}

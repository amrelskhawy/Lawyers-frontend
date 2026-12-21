import { Country, COUNTRIES } from '../Models/countries.model';

function cleanPhone(value: string | null | undefined): string {
  return (value ?? '').trim()
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\s()\-]/g, '')
    .replace(/^00/, '+');
}

export function splitPhone(value: string | null | undefined): { country: Country; localNumber: string } {
  const phone = cleanPhone(value);
  const digits = phone.replace(/^\+/, '');
  const country = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length)
    .find(country => digits.startsWith(country.code) &&
      (phone.startsWith('+') || digits.length === country.code.length + country.example.length));
  return country
    ? { country, localNumber: digits.slice(country.code.length) }
    : { country: COUNTRIES[0], localNumber: phone };
}

export function joinPhone(value: string | null | undefined, country: Country): string {
  const phone = cleanPhone(value);
  if (!phone || phone.startsWith('+')) return phone;
  // Avoid duplicating the dialing code when a full number is pasted.
  if (phone.startsWith(country.code) && phone.length === country.code.length + country.example.length) return phone;
  return country.code + phone;
}

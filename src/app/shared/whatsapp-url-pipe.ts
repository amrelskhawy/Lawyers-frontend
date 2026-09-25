import { Pipe, PipeTransform } from '@angular/core';

/**
 * Turn a stored phone number into a wa.me chat link, or null when there is no
 * usable number. Phones are saved loosely ("+966 50…", "0501234567", "00966…"),
 * while wa.me needs bare international digits — local Saudi numbers (05…/5…)
 * get the 966 country code.
 */
export function whatsappUrl(phone: string | null | undefined): string | null {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^05\d{8}$/.test(digits)) digits = '966' + digits.slice(1);
  else if (/^5\d{8}$/.test(digits)) digits = '966' + digits;
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

@Pipe({
  name: 'whatsappUrl',
  standalone: false,
})
export class WhatsappUrlPipe implements PipeTransform {
  transform(value: string | null | undefined): string | null {
    return whatsappUrl(value);
  }
}

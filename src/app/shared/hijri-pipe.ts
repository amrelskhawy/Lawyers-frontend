import { Pipe, PipeTransform } from '@angular/core';
import { HijriStyle, formatHijri } from '../core/utils/hijri-format';

/** `{{ value | hijri }}`, `{{ value | hijri: 'long' : lang : 'Asia/Riyadh' }}`. */
@Pipe({ name: 'hijri', standalone: true })
export class HijriPipe implements PipeTransform {
  transform(value: Date | string | number | null | undefined, style?: HijriStyle, lang?: string, timeZone?: string): string {
    return formatHijri(value, style, lang, timeZone);
  }
}

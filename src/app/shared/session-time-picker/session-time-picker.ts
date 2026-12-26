import { Component, forwardRef } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';

@Component({
  selector: 'app-session-time-picker',
  standalone: false,
  template: `
    <div class="time-fields">
      <label>الساعة
        <select aria-label="الساعة" [disabled]="disabled" [value]="hour" (change)="chooseHour($any($event.target).value)" (blur)="touch()">
          <option value="">اختر الساعة</option>
          @for (h of hours; track h) {
            <option [value]="h" [disabled]="h < 8 || h > 19">{{ h % 12 || 12 }} {{ h < 12 ? 'صباحًا' : 'مساءً' }}</option>
          }
        </select>
      </label>
      <label>الدقيقة
        <select aria-label="الدقيقة" [disabled]="disabled" [value]="minute" (change)="chooseMinute($any($event.target).value)" (blur)="touch()">
          @for (m of minutes; track m) {
            <option [value]="m" [disabled]="hour === '19' && m !== '00'">{{ m }}</option>
          }
        </select>
      </label>
      <span class="period" aria-live="polite">{{ hour === '' ? '—' : +hour < 12 ? 'صباحًا' : 'مساءً' }}</span>
    </div>
    <small>المواعيد المتاحة من 8 صباحًا إلى 7 مساءً</small>
  `,
  styles: [`
    :host { display:block; min-width:240px; }
    .time-fields { display:flex; gap:8px; align-items:end; }
    label { display:flex; flex:1; flex-direction:column; gap:5px; font-size:12px; }
    select { width:100%; height:40px; padding:0 8px; border:1px solid #dde0e5; border-radius:8px; background:white; color:#1f1f2d; font:inherit; font-feature-settings:"locl" 0; }
    option:disabled { color:#9ca3af; }
    .period { padding:10px 0; white-space:nowrap; font-size:12px; }
    small { display:block; margin-top:6px; color:#6b7280; font-size:11px; }
  `],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SessionTimePicker), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => SessionTimePicker), multi: true },
  ],
})
export class SessionTimePicker implements ControlValueAccessor, Validator {
  readonly hours = Array.from({ length: 24 }, (_, i) => (i + 8) % 24);
  readonly minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
  hour = '';
  minute = '00';
  disabled = false;
  private change: (value: string) => void = () => {};
  touch: () => void = () => {};
  writeValue(value: string | null) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? '');
    this.hour = match ? String(Number(match[1])) : '';
    this.minute = match?.[2] ?? '00';
  }
  registerOnChange(fn: (value: string) => void) { this.change = fn; }
  registerOnTouched(fn: () => void) { this.touch = fn; }
  setDisabledState(disabled: boolean) { this.disabled = disabled; }
  validate(control: AbstractControl): ValidationErrors | null {
    return !control.value || /^(?:0?[89]|1[0-8]):[0-5]\d$|^19:00$/.test(control.value)
      ? null : { sessionTimeRange: true };
  }
  chooseHour(hour: string) {
    if (!hour || +hour < 8 || +hour > 19) return;
    this.hour = hour;
    if (hour === '19') this.minute = '00';
    this.emit();
  }
  chooseMinute(minute: string) {
    if (!this.minutes.includes(minute) || (this.hour === '19' && minute !== '00')) return;
    this.minute = minute;
    this.emit();
  }
  private emit() {
    this.touch();
    this.change(this.hour === '' ? '' : `${this.hour.padStart(2, '0')}:${this.minute}`);
  }
}

import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { Data } from '../../../core/Servies/data';
import { ICaseSession, IDataCase, SessionAttendance } from '../../../core/Models/case.model';
import { canonicalToPickerHijri, formatStoredHijri, pickerToCanonicalHijri } from '../../../core/utils/hijri-format';
import { format12h } from '../../../core/utils/time-format';

/** A case's court-session history: every date is kept, each with its attendance mark. */
@Component({
  selector: 'app-session-history',
  standalone: false,
  templateUrl: './session-history.html',
  styleUrl: './session-history.scss',
})
export class SessionHistory {
  @Input({ required: true }) caseId = '';
  @Input() sessions: ICaseSession[] = [];
  @Input() canEdit = true;
  /** The case as returned by the server after any change. */
  @Output() changed = new EventEmitter<IDataCase>();

  readonly hijri = formatStoredHijri;
  readonly time12 = (time: string) => format12h(time, 'ar');
  readonly form;
  editingId = signal<string | null>(null);
  busy = signal(false);

  constructor(fb: FormBuilder, private data: Data) {
    this.form = fb.nonNullable.group({ date: ['', Validators.required], time: ['09:00', Validators.required], attendance: ['PENDING' as SessionAttendance, Validators.required] });
  }

  isPast(s: ICaseSession): boolean {
    return new Date(s.date).getTime() <= Date.now();
  }

  /** Adds a new date, or corrects the one being edited. */
  submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { date, time, attendance } = this.form.getRawValue();
    const body = { sessionHijriDate: pickerToCanonicalHijri(date), sessionTime: time };
    const id = this.editingId();
    this.send(
      id
        ? this.data.patch<{ data: IDataCase }>(`cases/${this.caseId}/sessions/${id}`, { ...body, attendance })
        : this.data.patch<{ data: IDataCase }>(`cases/${this.caseId}/session`, body),
      () => this.cancelEdit(),
    );
  }

  edit(s: ICaseSession) {
    this.editingId.set(s.id);
    this.form.setValue({ date: canonicalToPickerHijri(s.hijriDate), time: s.time, attendance: s.attendance });
  }

  cancelEdit() {
    this.editingId.set(null);
    this.form.reset();
  }

  /** Pressing the active mark again clears it. */
  mark(s: ICaseSession, attendance: SessionAttendance) {
    this.send(this.data.patch<{ data: IDataCase }>(`cases/${this.caseId}/sessions/${s.id}`, {
      attendance: s.attendance === attendance ? 'PENDING' : attendance,
    }));
  }

  remove(s: ICaseSession) {
    if (!this.canEdit || this.busy()) return;
    if (!confirm(`حذف موعد ${this.hijri(s.hijriDate)} من السجل؟`)) return;
    this.send(this.data.delete<{ data: IDataCase }>(`cases/${this.caseId}/sessions/${s.id}`), () => this.cancelEdit());
  }

  private send(request: Observable<{ data: IDataCase }>, done?: () => void) {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (res) => {
        this.busy.set(false);
        done?.();
        this.changed.emit(res.data);
      },
      error: () => this.busy.set(false),
    });
  }
}

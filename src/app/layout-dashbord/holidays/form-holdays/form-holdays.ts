import { Component, EventEmitter, Input, OnInit, Output, signal, OnDestroy } from '@angular/core';
import { Subscription, finalize } from 'rxjs';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Data } from '../../../core/Servies/data';
import { toIsoCalendarDate } from '../../../core/utils/date-format';

export interface HolidayEntry { id: string; name: string; date: string; isFullDay: boolean; blocksBookings?: boolean; startTime: string | null; endTime: string | null; }

@Component({
  selector: 'app-form-holdays',
  standalone: false,
  templateUrl: './form-holdays.html',
  styleUrl: './form-holdays.scss',
})
export class FormHoldays implements OnInit, OnDestroy {
  isFullDaySubscription?: Subscription;
  readonly editing = signal<HolidayEntry | null>(null);
  readonly submitting = signal(false);
  @Input() set objdata(value: HolidayEntry | null) {
    this.editing.set(value);
    if (this.Form().get('name')) this.fillForm(value);
  }
  private fillForm(value: HolidayEntry | null) {
    const timeDate = (time: string | null) => {
      if (!time) return null;
      const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(time);
      if (!match) return null;
      let hour = Number(match[1]);
      if (match[3]) hour = hour % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
      const date = new Date(); date.setHours(hour, Number(match[2]), 0, 0); return date;
    };
    this.Form().reset({ name: value?.name ?? '', date: value ? new Date(value.date.slice(0, 10) + 'T12:00:00') : '', isFullDay: value?.isFullDay ?? true, blocksBookings: value?.blocksBookings ?? true, startTime: timeDate(value?.startTime ?? null), endTime: timeDate(value?.endTime ?? null) });
  }
  constructor(
    private FB: FormBuilder,
    private Data: Data,
  ) { }

  ngOnInit(): void {
    this.createForm();
    this.fillForm(this.editing());
  }

  //************************************Varibels***************************************//
  @Input() visible: boolean = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() ResponseSuccess = new EventEmitter<boolean>();
  Form = signal<FormGroup>(new FormGroup({}));
  //************************************Varibels***************************************//

  //************************************Implemantion Methods***************************************//
  onClose() {
    this.visible = false;
    this.Form().reset({ date: '', name: '', isFullDay: true, blocksBookings: true, startTime: '', endTime: '' });
    this.visibleChange.emit(false);
  }

  closeDialog() {
    this.visible = false;
  }

  createForm() {
    this.Form.set(
      this.FB.group({
        date: ['', Validators.required],
        name: ['', Validators.required],
        isFullDay: [true],
        blocksBookings: [true],
        startTime: [''],
        endTime: [''],
      }),
    );

    this.isFullDaySubscription = this.Form().get('isFullDay')?.valueChanges.subscribe(isFullDay => {
      const startTimeControl = this.Form().get('startTime');
      const endTimeControl = this.Form().get('endTime');

      if (isFullDay) {
        startTimeControl?.clearValidators();
        endTimeControl?.clearValidators();
        startTimeControl?.setValue('');
        endTimeControl?.setValue('');
      } else {
        startTimeControl?.setValidators([Validators.required]);
        endTimeControl?.setValidators([Validators.required]);
      }
      startTimeControl?.updateValueAndValidity();
      endTimeControl?.updateValueAndValidity();
    });
  }

  ngOnDestroy() {
    if (this.isFullDaySubscription) {
      this.isFullDaySubscription.unsubscribe();
    }
  }

  onSubmitData() {
    if (this.submitting()) return;
    if (this.Form().invalid) {
      this.Form().markAllAsTouched();
      return;
    }
    const rawData = this.Form().value;
    const formatTime = (date: any) => {
      if (!date || !(date instanceof Date)) return date;

      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    };

    const dataToSend = {
      ...rawData,
      date: toIsoCalendarDate(rawData.date),
      startTime: rawData.isFullDay ? null : formatTime(rawData.startTime),
      endTime: rawData.isFullDay ? null : formatTime(rawData.endTime),
    };

    this.submitting.set(true);
    const request = this.editing() ? this.Data.patch(`holidays/${this.editing()!.id}`, dataToSend) : this.Data.post('holidays', dataToSend);
    request.pipe(finalize(() => this.submitting.set(false))).subscribe({ next: () => {
      this.HandelResponseSuccess();
    }, error: () => {} });
  }

  HandelResponseSuccess() {
    this.Form().reset({ date: '', name: '', isFullDay: true, blocksBookings: true, startTime: '', endTime: '' });
    this.onClose();
    this.ResponseSuccess.emit(true);
  }

  getControlName(controlName: string) {
    return this.Form().get(controlName);
  }
  //************************************Implemantion Methods***************************************//
}

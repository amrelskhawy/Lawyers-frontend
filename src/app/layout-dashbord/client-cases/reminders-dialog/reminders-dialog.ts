import { Component, EventEmitter, Input, OnChanges, Output, computed, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Observable, forkJoin, of, switchMap, tap } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';
import { Data } from '../../../core/Servies/data';
import { Core } from '../../../core/Servies/core';
import {
  CASE_DEGREE_OPTIONS,
  CASE_STAGE_OPTIONS,
  CaseDegree,
  CaseStage,
  ICaseBalanceNotification,
  IDataCase,
} from '../../../core/Models/case.model';
import { IAttachment, IReminder, IReminderTypeOption } from '../../../core/Models/reminder.model';
import { SendChannel } from '../../../core/Models/send-channel.model';
import {
  canonicalToPickerHijri,
  gregorianToPickerHijri,
  formatStoredHijri,
  pickerHijriToGregorian,
  pickerToCanonicalHijri,
} from '../../../core/utils/hijri-format';
import { format12h } from '../../../core/utils/time-format';
import { groupRemindersByDay } from '../../../core/utils/reminder-groups';
import { shareLink } from '../../../core/utils/share-link';
import QRCode from 'qrcode';

/** 'tabs' is the classic dialog; the others are the single-purpose Figma dialogs. */
export type CaseDialogView = 'tabs' | 'session' | 'reminders' | 'attachments';

@Component({
  selector: 'app-reminders-dialog',
  standalone: false,
  templateUrl: './reminders-dialog.html',
  styleUrl: './reminders-dialog.scss',
})
export class RemindersDialog implements OnChanges {
  @Input() visible = false;
  @Input() view: CaseDialogView = 'tabs';
  @Output() visibleChange = new EventEmitter<boolean>();
  /** Emitted when the case itself changes (e.g. degree saved) so the parent table can refresh. */
  @Output() caseUpdated = new EventEmitter<IDataCase>();

  activeTab = signal<'session' | 'reminders' | 'docs'>('session');
  isExpanded = signal<boolean>(false);
  showAddForm = signal<boolean>(false);
  showUpload = signal<boolean>(false);

  caseItem = signal<IDataCase | null>(null);
  // Court + case number editor (bound to the inputs; persisted state lives on caseItem).
  courtName = signal<string>('');
  caseNumber = signal<string>('');
  courtInfoSaving = signal<boolean>(false);
  courtInfoSaved = signal<boolean>(false);
  reminders = signal<IReminder[]>([]);
  types = signal<IReminderTypeOption[]>([]);
  editingId = signal<string | null>(null);
  sessionSaved = signal<boolean>(false);
  noSessionDateReported = signal<boolean>(false);
  attachments = signal<IAttachment[]>([]);
  selectedFiles = signal<File[]>([]);
  uploading = signal<boolean>(false);
  uploadLinkLoading = signal<boolean>(false);
  // Id of the attachment whose send-message input is open, the channel it
  // will go out on, plus its text.
  sendingId = signal<string | null>(null);
  sendChannel = signal<SendChannel>('whatsapp');
  sendMessage = signal<string>('');
  sendInFlight = signal<boolean>(false);
  // Attachment shown in the preview dialog (Drive's embeddable viewer).
  previewAttachment = signal<IAttachment | null>(null);
  previewUrl = computed<SafeResourceUrl | null>(() => {
    const a = this.previewAttachment();
    return a
      ? this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://drive.google.com/file/d/${encodeURIComponent(a.driveFileId)}/preview`,
        )
      : null;
  });
  // Attachment whose share link is shown as a QR code, and the rendered PNG
  // (QR + the link printed under it) — the same image the user downloads.
  qrAttachment = signal<IAttachment | null>(null);
  qrImage = signal<string | null>(null);
  // Litigation degree (الدرجة) — fixed color per degree, shown in the cases table.
  degreeOptions = CASE_DEGREE_OPTIONS;
  selectedDegree = signal<CaseDegree | ''>('');
  otherDegreeText = signal<string>('');
  degreeSaving = signal<boolean>(false);
  degreeSaved = signal<boolean>(false);
  stageOptions = CASE_STAGE_OPTIONS;
  selectedStage = signal<CaseStage | ''>('');
  stageSaving = signal<boolean>(false);
  stageSaved = signal<boolean>(false);
  // Memo-request section (LAWYER / ADMIN / MODERATOR send to assigned consultant).
  needsMemo = signal<boolean>(false);
  memoDeadline = signal<string>('');
  memoType = signal<string>('');
  memoSending = signal<boolean>(false);
  memoSent = signal<boolean>(false);
  memoError = signal<string>('');
  form: FormGroup;

  readonly reminderGroups = computed(() => groupRemindersByDay(this.reminders(), this.translate.currentLang));
  readonly dayCounts = computed(() => {
    const now = new Date();
    return {
      today: this.reminders().filter((r) => new Date(r.scheduledAt).toDateString() === now.toDateString()).length,
      late: this.reminders().filter((r) => r.status === 'PENDING' && new Date(r.scheduledAt) < now).length,
    };
  });

  ngOnChanges() {
    if (this.visible) this.activeTab.set(this.initialTab);
  }

  private get initialTab(): 'session' | 'reminders' | 'docs' {
    if (this.view === 'reminders') return 'reminders';
    return this.view === 'attachments' ? 'docs' : 'session';
  }

  get dialogWidth(): string {
    if (this.showUpload()) return '584px';
    if (this.showAddForm()) return '720px';
    return { tabs: '820px', session: '700px', reminders: '600px', attachments: '1104px' }[this.view];
  }

  get currentUser(): { id: string; role: string } | null {
    const raw = sessionStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  }

  get role(): string {
    return this.currentUser?.role ?? '';
  }

  get isStaff(): boolean {
    return ['ADMIN', 'MODERATOR'].includes(this.role);
  }

  get canSendAttachment(): boolean {
    return ['ADMIN', 'MODERATOR', 'RECEPTIONIST', 'CONSULTANT'].includes(this.role);
  }

  get isCaseHandler(): boolean {
    return this.role === 'LAWYER' || this.role === 'CONSULTANT';
  }

  /** Lawyers/consultants may only edit or delete reminders they created manually. */
  canManageReminder(r: IReminder): boolean {
    if (this.isStaff) return true;
    if (this.isCaseHandler) {
      return !r.autoScheduled && r.createdById === this.currentUser?.id;
    }
    return false;
  }

  /** Consultant has the same permissions as lawyer, so both may trigger memo requests. */
  get canSendMemoRequest(): boolean {
    return ['ADMIN', 'MODERATOR', 'LAWYER', 'CONSULTANT'].includes(this.role);
  }

  constructor(
    private fb: FormBuilder,
    private data: Data,
    private core: Core,
    private translate: TranslateService,
    private sanitizer: DomSanitizer,
  ) {
    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(120)]],
      type: ['', Validators.required],
      content: [''],
      date: ['', Validators.required],
      time: ['', Validators.required],
      repeat: [false],
      repeatEveryHours: [{ value: null, disabled: true }],


    });

    this.form.get('repeat')!.valueChanges.subscribe((on: boolean) => {
      const ctrl = this.form.get('repeatEveryHours')!;
      if (on) {
        ctrl.enable();
        ctrl.addValidators([Validators.required, Validators.min(1)]);
      } else {
        ctrl.clearValidators();
        ctrl.setValue(null);
        ctrl.disable();
      }
      ctrl.updateValueAndValidity();
    });
  }

  // Two-way binding setter: parent passes the case to manage reminders for.
  @Input() set objCase(value: IDataCase | null) {
    this.caseItem.set(value ?? null);
    this.notifyClient.set(true);
    this.sessionSaved.set(false);
    this.noSessionDateReported.set(false);
    this.selectedDegree.set(value?.caseDegree ?? '');
    this.selectedStage.set(value?.caseStage ?? '');
    this.stageSaved.set(false);
    this.otherDegreeText.set(value?.otherDegreeText ?? '');
    this.degreeSaved.set(false);
    this.courtName.set(value?.courtName ?? '');
    this.caseNumber.set(value?.caseNumber ?? '');
    this.courtInfoSaved.set(false);
    // Initialise memo section from the case's persisted state.
    this.needsMemo.set(value?.needsMemo ?? false);
    this.memoDeadline.set(
      value?.memoDeadline ? gregorianToPickerHijri(value.memoDeadline) : '',
    );
    this.memoType.set(value?.memoType ?? '');
    this.memoSent.set(false);
    this.memoError.set('');
    if (value?.id) {
      if (this.role !== 'RECEPTIONIST') {
        this.loadTypes();
        this.loadReminders(value.id);
      }
      this.loadAttachments(value.id);
    }
    this.applyCompletionState();
  }

  /** A completed case is read-only for reminder actions. */
  get isCompleted(): boolean {
    return !!this.caseItem()?.completedAt;
  }

  /** Disable the reminder form while the case is completed; re-enable on reopen. */
  private applyCompletionState() {
    if (this.isCompleted) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
      // `repeatEveryHours` is only enabled when `repeat` is on.
      if (!this.form.get('repeat')!.value) {
        this.form.get('repeatEveryHours')!.disable({ emitEvent: false });
      }
    }
  }

  get hasSessionDate(): boolean {
    return !!this.caseItem()?.sessionDate;
  }

  onSessionsChanged(c: IDataCase) {
    this.caseItem.set(c);
    this.sessionSaved.set(true);
    this.loadReminders(c.id);
    this.caseUpdated.emit(c);
  }

  /** Lawyer reports the court has not assigned a next-session date yet —
   *  the backend only records it in the activity log. */
  reportNoSessionDate() {
    const caseId = this.caseItem()?.id;
    if (!caseId || this.hasSessionDate) return;

    this.data
      .post<{ data: IDataCase }>(`cases/${caseId}/session/none`, {})
      .subscribe(() => this.noSessionDateReported.set(true));
  }

  /** True once the case has both a court and a case number persisted — the
   *  precondition for creating any reminder (enforced again on the backend). */
  get hasCaseInfo(): boolean {
    const c = this.caseItem();
    return !!c?.courtName?.trim() && !!c?.caseNumber?.trim();
  }

  /** Persist the court + case number entered inline in the reminders dialog. */
  saveCourtInfo() {
    const caseId = this.caseItem()?.id;
    if (!caseId) return;

    this.courtInfoSaving.set(true);
    this.patchCourtInfo(caseId).subscribe({
      next: () => {
        this.courtInfoSaving.set(false);
        this.courtInfoSaved.set(true);
      },
      error: () => this.courtInfoSaving.set(false),
    });
  }

  private patchCourtInfo(caseId: string) {
    return this.data
      .patch<{ data: IDataCase }>(`cases/${caseId}/court-info`, {
        courtName: this.courtName().trim() || null,
        caseNumber: this.caseNumber().trim() || null,
      })
      .pipe(tap((res) => {
        this.caseItem.set(res.data);
        this.courtName.set(res.data.courtName ?? '');
        this.caseNumber.set(res.data.caseNumber ?? '');
      }));
  }

  /** The add form needs a court and a case number before it can be sent. */
  get canSubmitReminder(): boolean {
    return this.form.valid && !this.missingCustomContent && !!this.courtName().trim() && !!this.caseNumber().trim();
  }

  get isCustomType(): boolean {
    return this.form.value.type === 'CUSTOM';
  }

  /** A custom reminder has no template, so its content is the message itself. */
  private get missingCustomContent(): boolean {
    return this.isCustomType && !this.form.value.content?.trim();
  }

  private get courtInfoChanged(): boolean {
    const c = this.caseItem();
    return this.courtName().trim() !== (c?.courtName ?? '') || this.caseNumber().trim() !== (c?.caseNumber ?? '');
  }

  get selectedDegreeColor(): string {
    const d = this.selectedDegree();
    return this.degreeOptions.find((o) => o.value === d)?.color ?? '#cbd5e1';
  }

  onDegreeChange(value: CaseDegree | '') {
    this.selectedDegree.set(value);
    this.degreeSaved.set(false);
    if (value !== 'OTHER') this.otherDegreeText.set('');
  }

  /** Persist the litigation degree to the case and notify the parent table. */
  /** Saves the case stage (مرحلة القضية) on its own, like the degree. */
  saveStage() {
    const caseId = this.caseItem()?.id;
    const caseStage = this.selectedStage();
    if (!caseId || !caseStage) return;

    this.stageSaving.set(true);
    this.data.patch<{ data: IDataCase }>(`cases/${caseId}/stage`, { caseStage }).subscribe({
      next: (res) => {
        this.caseItem.set(res.data);
        this.stageSaving.set(false);
        this.stageSaved.set(true);
        this.caseUpdated.emit(res.data);
      },
      error: () => this.stageSaving.set(false),
    });
  }

  saveDegree() {
    const caseId = this.caseItem()?.id;
    const caseDegree = this.selectedDegree();
    if (!caseId || !caseDegree) return;

    const body: any = { caseDegree };
    if (caseDegree === 'OTHER') body.otherDegreeText = this.otherDegreeText();
    this.degreeSaving.set(true);
    this.data.patch<{ data: IDataCase }>(`cases/${caseId}/degree`, body).subscribe({
      next: (res) => {
        this.caseItem.set(res.data);
        this.degreeSaving.set(false);
        this.degreeSaved.set(true);
        this.caseUpdated.emit(res.data);
      },
      error: () => this.degreeSaving.set(false),
    });
  }

  get sessionDate(): string {
    const c = this.caseItem();
    if (!c?.sessionHijriDate) return '';
    const date = formatStoredHijri(c.sessionHijriDate);
    return c.sessionTime ? `${date} - ${format12h(c.sessionTime)}` : date;
  }

  private loadTypes() {
    this.data.get<{ data: IReminderTypeOption[] }>('reminders/types').subscribe((res) => {
      this.types.set(res.data);
    });
  }

  private loadReminders(caseId: string) {
    this.data.get<{ data: IReminder[] }>(`reminders/case/${caseId}`).subscribe((res) => {
      this.reminders.set(res.data);
    });
  }

  private loadAttachments(caseId: string) {
    this.data.get<{ data: IAttachment[] }>(`attachments/case/${caseId}`).subscribe((res) => {
      this.attachments.set(res.data);
    });
  }

  // --- Attachments ---------------------------------------------------------

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    this.selectedFiles.set(input.files ? Array.from(input.files) : []);
    // Reset so re-selecting the same file(s) still triggers (change).
    input.value = '';
  }

  removeSelectedFile(index: number) {
    this.selectedFiles.update((files) => files.filter((_, i) => i !== index));
  }

  /** Upload each picked file to the customer's Drive folder. */
  uploadAttachment() {
    const caseId = this.caseItem()?.id;
    const files = this.selectedFiles();
    if (!caseId || !files.length) return;

    const uploads = files.map((file) => {
      const formData = new FormData();
      formData.append('file', file);
      return this.data.post(`attachments/case/${caseId}`, formData);
    });

    this.uploading.set(true);
    // TODO: make multi uploads by backend
    forkJoin(uploads).subscribe({
      next: () => {
        this.selectedFiles.set([]);
        this.uploading.set(false);
        this.showUpload.set(false);
        this.loadAttachments(caseId);
      },
      error: () => this.uploading.set(false),
    });
  }

  /** Get the client's national-ID-protected upload link and hand it to the
   *  share sheet (or copy it). The backend reuses a still-valid link. */
  shareClientUploadLink() {
    const caseId = this.caseItem()?.id;
    if (!caseId) return;

    this.uploadLinkLoading.set(true);
    this.data.post<{ data: { url: string } }>(`attachments/case/${caseId}/upload-link`, {}).subscribe({
      next: async (res) => {
        this.uploadLinkLoading.set(false);
        if ((await shareLink(res.data.url, this.translate.instant('client_upload_link'))) === 'copied') {
          this.core._Sussess.next(this.translate.instant('link_copied'));
        }
      },
      error: () => this.uploadLinkLoading.set(false),
    });
  }

  /** Default message prefilled when sending an attachment.
   *  The textarea stays editable so the user can adjust it before sending. */
  private defaultSendMessage(): string {
    const name = this.caseItem()?.customer?.fullName ?? '';
    return `السلام عليكم ورحمة الله وبركاته
الأستاذ/ة ${name}

تهديكم شركة سعد البقمي للمحاماة والاستشارات القانونية أطيب التحايا.

ونفيدكم بأنه تم الانتهاء من إعداد المذكرة الخاصة بكم، ونأمل التكرم بمراجعتها واعتمادها قبل التقديم الرسمي.

كما نرجو تزويدنا بأي ملاحظات أو تعديلات -إن وجدت- خلال أقرب وقت ممكن قبل إرفاقها في النظام.

ملاحظة: في حال عدم الرد خلال 24 ساعة، فهذا يُعد إقرارًا باعتماد المذكرة، وسيتم إرفاقها في النظام مباشرةً.

شاكرين لكم ثقتكم،
مع خالص التحية والتقدير.`;
  }

  /** Open the inline message input for sending an attachment on `channel`. */
  openSend(a: IAttachment, channel: SendChannel) {
    if (!this.canSendAttachment) return;
    this.sendingId.set(a.id);
    this.sendChannel.set(channel);
    this.sendMessage.set(this.defaultSendMessage());
  }

  /** Close the inline message input without sending. */
  cancelSend() {
    this.sendingId.set(null);
    this.sendMessage.set('');
  }

  openPreview(a: IAttachment) {
    this.previewAttachment.set(a);
  }

  closePreview() {
    this.previewAttachment.set(null);
  }

  /** Drive's page for viewing the file. `a.url` is the forced-download link
   *  (kept for WhatsApp sends and the download button), so anything meant to
   *  open the file — the name link, share, QR — uses this instead. */
  viewUrl(a: IAttachment): string {
    return `https://drive.google.com/file/d/${encodeURIComponent(a.driveFileId)}/view`;
  }

  /** Share the attachment's public view link (share sheet, or copy). */
  async shareAttachment(a: IAttachment) {
    if ((await shareLink(this.viewUrl(a), a.fileName)) === 'copied') {
      this.core._Sussess.next(this.translate.instant('link_copied'));
    }
  }

  /** Show the attachment's share link as a QR code ready to download. */
  async openQr(a: IAttachment) {
    this.qrImage.set(null);
    this.qrAttachment.set(a);
    this.qrImage.set(await this.renderQrWithLink(this.viewUrl(a)));
  }

  closeQr() {
    this.qrAttachment.set(null);
    this.qrImage.set(null);
  }

  /** Draw the QR code with the link wrapped underneath it, so the saved
   *  image still carries the link for anyone who can't scan it. */
  private async renderQrWithLink(url: string): Promise<string> {
    const size = 320;
    const pad = 24;
    const lineHeight = 18;
    const qr = document.createElement('canvas');
    await QRCode.toCanvas(qr, url, { width: size, margin: 1 });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = '13px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.font = font;
    // URLs have no spaces to break on, so wrap character by character.
    const lines: string[] = [];
    let line = '';
    for (const ch of url) {
      if (line && ctx.measureText(line + ch).width > size) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    if (line) lines.push(line);

    canvas.width = size + pad * 2;
    canvas.height = pad + size + 12 + lines.length * lineHeight + pad;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(qr, pad, pad);
    ctx.font = font;
    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => ctx.fillText(l, canvas.width / 2, pad + size + 12 + i * lineHeight));
    return canvas.toDataURL('image/png');
  }

  /** Send an uploaded attachment to the client (WhatsApp or email) with a message. */
  sendAttachment(a: IAttachment) {
    if (!this.canSendAttachment) return;
    const caseId = this.caseItem()?.id;
    this.sendInFlight.set(true);
    this.data
      .post(`attachments/${a.id}/send`, { message: this.sendMessage().trim(), channel: this.sendChannel() })
      .subscribe({
        next: () => {
          this.sendInFlight.set(false);
          this.cancelSend();
          if (caseId) this.loadAttachments(caseId);
        },
        error: () => this.sendInFlight.set(false),
      });
  }

  deleteAttachment(a: IAttachment) {
    const caseId = this.caseItem()?.id;
    this.data.delete(`attachments/${a.id}`).subscribe(() => {
      if (caseId) this.loadAttachments(caseId);
    });
  }

  // --- Case completion -----------------------------------------------------

  /** Whether closing the case also messages the client. */
  notifyClient = signal(true);

  /** Toggle the case's "fully completed" state (cancels pending reminders). */
  toggleCompletion(completed: boolean) {
    const caseId = this.caseItem()?.id;
    if (!caseId) return;
    this.data
      .patch<{ data: IDataCase }>(`cases/${caseId}/completion`, {
        completed,
        notifyClient: this.notifyClient(),
      })
      .subscribe((res) => {
        this.caseItem.set(res.data);
        this.applyCompletionState();
        this.loadReminders(caseId);
        this.announceBalanceNotification(res.data.balanceNotification);
      });
  }

  /**
   * Report what happened to the automatic outstanding-balance WhatsApp message,
   * on top of the generic "case closed" toast the success interceptor raises.
   * A fully-paid case says nothing — there was no message to send.
   */
  private announceBalanceNotification(n: ICaseBalanceNotification | undefined) {
    if (!n || n.skippedReason === 'NO_BALANCE') return;

    const params = { amount: this.formatAmount(n.remaining), phone: n.phone ?? '' };
    if (n.sent) {
      this.core._Sussess.next(this.translate.instant('case_balance_sms_sent', params));
    } else if (n.skippedReason === 'NO_PHONE') {
      this.core._Error.next(this.translate.instant('case_balance_sms_no_phone', params));
    } else {
      this.core._Error.next(this.translate.instant('case_balance_sms_failed', params));
    }
  }

  /** Money as it reads in a toast: grouped, no trailing ".00". Mirrors the backend. */
  private formatAmount(amount: number): string {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  }

  onSubmit() {
    if (this.isCompleted) return;
    // Court + case number must exist before any reminder can be created.
    if (!this.canSubmitReminder) return;
    const caseId = this.caseItem()?.id;
    if (!caseId) return;

    const v = this.form.getRawValue();
    // `v.date` is the Hijri picker's "DD / MM / YYYY"; the backend converts the
    // canonical Hijri date + time into the Gregorian `scheduledAt` it fires off.
    const body: any = {
      type: v.type,
      title: v.title.trim(),
      content: v.content || undefined,
      hijriDate: pickerToCanonicalHijri(v.date),
      time: v.time,
      repeat: v.repeat,
      repeatEveryHours: v.repeat ? Number(v.repeatEveryHours) : undefined,
    };

    const editingId = this.editingId();
    const req: Observable<unknown> = editingId
      ? this.data.patch(`reminders/${editingId}`, body)
      : this.data.post('reminders', { caseId, ...body });

    const courtSaved: Observable<unknown> = this.courtInfoChanged ? this.patchCourtInfo(caseId) : of(null);
    courtSaved.pipe(switchMap(() => req)).subscribe(() => {
      this.resetForm();
      this.showAddForm.set(false);
      this.loadReminders(caseId);
    });
  }

  onEdit(r: IReminder) {
    // Only pending reminders are editable.
    if (r.status !== 'PENDING') return;
    this.editingId.set(r.id);
    const d = new Date(r.scheduledAt);
    const pad = (n: number) => String(n).padStart(2, '0');
    this.form.patchValue({
      title: r.title || this.translate.instant('reminder_type_' + r.type.toLowerCase()),
      type: r.type,
      content: r.content ?? '',
      date: gregorianToPickerHijri(d),
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      repeat: r.repeat,
      repeatEveryHours: r.repeatEveryHours ?? null,
    });
  }

  onDelete(r: IReminder) {
    const caseId = this.caseItem()?.id;
    this.data.delete(`reminders/${r.id}`).subscribe(() => {
      if (caseId) this.loadReminders(caseId);
    });
  }

  deleteEditing() {
    const editing = this.reminders().find((r) => r.id === this.editingId());
    if (!editing) return;
    this.cancelAdd();
    this.onDelete(editing);
  }

  private resetForm() {
    this.editingId.set(null);
    this.form.reset({ title: '', type: '', content: '', date: '', time: '', repeat: false });
    this.courtName.set(this.caseItem()?.courtName ?? '');
    this.caseNumber.set(this.caseItem()?.caseNumber ?? '');
  }

  // --- Memo request ---------------------------------------------------------

  onNeedsMemoChange(value: boolean) {
    this.needsMemo.set(value);
    this.memoSent.set(false);
    this.memoError.set('');
    if (!value) {
      this.memoDeadline.set('');
      this.memoType.set('');
    }
  }

  sendMemoReminder() {
    const caseId = this.caseItem()?.id;
    const deadline = pickerHijriToGregorian(this.memoDeadline());
    if (!caseId || !deadline) return;

    this.memoSending.set(true);
    this.memoSent.set(false);
    this.memoError.set('');

    this.data.post<{ data: any }>('reminders/memo-request', { caseId, memoDeadline: deadline, memoType: this.memoType() || undefined }).subscribe({
      next: () => {
        this.memoSending.set(false);
        this.memoSent.set(true);
        this.loadReminders(caseId);
      },
      error: (err: any) => {
        this.memoSending.set(false);
        this.memoError.set(err?.error?.message ?? 'error');
      },
    });
  }

  setActiveTab(tab: 'session' | 'reminders' | 'docs') {
    this.activeTab.set(tab);
  }

  toggleExpand() {
    const expanding = !this.isExpanded();
    this.isExpanded.set(expanding);
    if (expanding && this.activeTab() === 'session') {
      this.activeTab.set('reminders');
    }
  }

  toggleAddForm() {
    const next = !this.showAddForm();
    this.showAddForm.set(next);
    if (!next) this.resetForm();
  }

  cancelAdd() {
    this.showAddForm.set(false);
    this.resetForm();
  }

  editAndOpen(r: IReminder) {
    this.onEdit(r);
    this.showAddForm.set(true);
    this.activeTab.set('reminders');
  }

  close() {
    this.resetForm();
    this.showAddForm.set(false);
    this.showUpload.set(false);
    this.selectedFiles.set([]);
    this.isExpanded.set(false);
    this.activeTab.set(this.initialTab);
    this.visible = false;
    this.visibleChange.emit(false);
  }
}

import { navigateDashboard } from '../../../core/utils/dashboard-navigation';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Subject, takeUntil } from 'rxjs';
import { Data } from '../../../core/Servies/data';
import { AssignmentKind, CaseAssignmentStatus, CASE_TYPE_OPTIONS, IDataCase, ILawyerOption } from '../../../core/Models/case.model';
import { TEAM_MEMBERS } from '../../../core/Models/team-members';
import { IDataCustomer } from '../../../core/Models/customers.model';
import { IUser } from '../../users/users';
import { CaseReportData } from '../case-report-template/case-report-template';
import { canonicalToPickerHijri, gregorianToPickerHijri, pickerToCanonicalHijri } from '../../../core/utils/hijri-format';
import { toIsoCalendarDate } from '../../../core/utils/date-format';

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

@Component({
  selector: 'app-edit-case',
  standalone: false,
  templateUrl: './edit-case.html',
  styleUrl: './edit-case.scss',
})
export class EditCase implements OnInit, OnDestroy {
  constructor(
    private fb: FormBuilder,
    private data: Data,
    private route: ActivatedRoute,
    private router: Router,
    private translate: TranslateService,
  ) {}

  readonly caseTypes = CASE_TYPE_OPTIONS;

  caseId = signal<string>('');
  loading = signal<boolean>(true);
  saveStatus = signal<SaveStatus>('idle');
  generating = signal<boolean>(false);
  sending = signal<boolean>(false);
  assigning = signal<boolean>(false);
  unassigning = signal<boolean>(false);
  savingStandIn = signal<boolean>(false);
  assignmentActioning = signal<boolean>(false);
  loadedCase = signal<IDataCase | null>(null);

  customers = signal<IDataCustomer[]>([]);
  // Full assignable list (both roles) — used by the session-receiver picker + preview.
  lawyers = signal<ILawyerOption[]>([]);
  // Split views for the two assign dropdowns.
  lawyerOptions = computed(() => this.lawyers().filter((l) => l.role === 'LAWYER'));
  consultantOptions = computed(() => this.lawyers().filter((l) => l.role === 'CONSULTANT'));
  // Every staff member (any role) — feeds the "source" picker, ADMIN/MODERATOR only.
  staff = signal<ILawyerOption[]>([]);
  staffOptions = computed(() =>
    this.staff().map((s) => ({ ...s, name: `${s.name} (${s.role})` })),
  );

  Form!: FormGroup;
  assignForm!: FormGroup;
  private destroy$ = new Subject<void>();
  private skipNextDirty = false;

  // Role helpers
  get currentUser(): any {
    const raw = sessionStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  }
  get role(): string { return this.currentUser?.role ?? ''; }
  get isLawyer(): boolean { return this.role === 'LAWYER' || this.role === 'CONSULTANT'; }
  get isStaff(): boolean { return ['ADMIN', 'MODERATOR', 'RECEPTIONIST'].includes(this.role); }
  get canAssign(): boolean { return ['ADMIN', 'MODERATOR', 'RECEPTIONIST'].includes(this.role); }

  // --- Per-slot status (staff view both) ---
  get lawyerStatus(): CaseAssignmentStatus { return this.loadedCase()?.assignmentStatus ?? 'UNASSIGNED'; }
  get consultantStatus(): CaseAssignmentStatus { return this.loadedCase()?.consultantAssignmentStatus ?? 'UNASSIGNED'; }
  get hasActiveLawyer(): boolean {
    return this.lawyerStatus === 'PENDING' || this.lawyerStatus === 'ACCEPTED';
  }
  get hasActiveConsultant(): boolean {
    return this.consultantStatus === 'PENDING' || this.consultantStatus === 'ACCEPTED';
  }
  get assignedLawyerName(): string {
    const c = this.loadedCase();
    return c?.preferredLawyerName ?? c?.preferredLawyer?.name ?? '';
  }
  get assignedConsultantName(): string {
    const c = this.loadedCase();
    return c?.consultantName ?? c?.consultant?.name ?? '';
  }

  // --- Stand-ins: who covers a slot while its holder is away ---
  get standInLawyerName(): string {
    const c = this.loadedCase();
    return c?.tempLawyerName ?? c?.tempLawyer?.name ?? '';
  }
  get standInConsultantName(): string {
    const c = this.loadedCase();
    return c?.tempConsultantName ?? c?.tempConsultant?.name ?? '';
  }
  /** Nobody stands in for themselves — the slot's holder drops out of the list. */
  standInLawyerOptions = computed(() =>
    this.lawyerOptions().filter((l) => l.id !== this.loadedCase()?.preferredLawyerId),
  );
  standInConsultantOptions = computed(() =>
    this.consultantOptions().filter((l) => l.id !== this.loadedCase()?.consultantId),
  );

  // --- "My slot" view (the logged-in lawyer or consultant) ---
  get isConsultantRole(): boolean { return this.role === 'CONSULTANT'; }
  get myAssignmentStatus(): CaseAssignmentStatus {
    return this.isConsultantRole ? this.consultantStatus : this.lawyerStatus;
  }
  private get myAssigneeId(): string | null {
    const c = this.loadedCase();
    return this.isConsultantRole ? (c?.consultantId ?? null) : (c?.preferredLawyerId ?? null);
  }
  get isPendingForMe(): boolean {
    return this.isLawyer && this.myAssignmentStatus === 'PENDING' && this.myAssigneeId === this.currentUser?.id;
  }
  get isAcceptedByMe(): boolean {
    return this.isLawyer && this.myAssignmentStatus === 'ACCEPTED' && this.myAssigneeId === this.currentUser?.id;
  }
  get previewShowPage1(): boolean { return !this.isLawyer; }
  get previewShowPage2(): boolean { return !['RECEPTIONIST'].includes(this.role); }

  /**
   * Who brought the client in is attribution used for the financial split, so
   * it stays with the staff who own that split — assignees don't see it.
   */
  get canViewSourceLawyer(): boolean { return ['ADMIN', 'MODERATOR'].includes(this.role); }

  // RECEPTIONIST can only assign a lawyer — cannot edit case data or notes
  get canEdit(): boolean {
    if (this.isLawyer) return this.isAcceptedByMe;
    if (this.role === 'RECEPTIONIST') return false;
    return ['ADMIN', 'MODERATOR'].includes(this.role);
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.caseId.set(id);
    this.buildForm();
    this.buildAssignForm();
    this.loadDropdowns();
    this.loadCase(id);
    this.wireSourceLawyer();
    this.wireDirtyTracking();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private buildForm() {
    this.Form = this.fb.group({
      customerId: ['', Validators.required],
      caseType: ['LABOR', Validators.required],
      otherCaseType: [''],
      caseDate: [new Date(), Validators.required],
      hijriDate: [null],
      agencyNumber: [''],
      isRealCustomer: [false],
      isCompany: [true],
      sourceLawyerId: [null],

      sessionReceiverId: [null],
      // Court session after the client meeting — saved via /cases/:id/session on main save.
      sessionHijriDate: [''],

      hasStructuredNotes: [false],
      weaknesses: this.fb.array([] as FormControl<string>[]),
      strengths: this.fb.array([] as FormControl<string>[]),
      gaps: this.fb.array([] as FormControl<string>[]),
      freeNotes: [''],
    });
  }

  private buildAssignForm() {
    this.assignForm = this.fb.group({
      lawyerId: [null],
      consultantId: [null],
      tempLawyerId: [null],
      tempConsultantId: [null],
    });
  }

  get weaknesses() { return this.Form.get('weaknesses') as FormArray; }
  get strengths() { return this.Form.get('strengths') as FormArray; }
  get gaps() { return this.Form.get('gaps') as FormArray; }

  addLine(group: 'weaknesses' | 'strengths' | 'gaps') {
    (this.Form.get(group) as FormArray).push(new FormControl<string>('', { nonNullable: true }));
  }
  removeLine(group: 'weaknesses' | 'strengths' | 'gaps', i: number) {
    (this.Form.get(group) as FormArray).removeAt(i);
  }

  private loadDropdowns() {
    this.data.get<{ data: IDataCustomer[] }>('customers').subscribe((res) => {
      this.customers.set(res.data ?? []);
    });
    this.data.get<{ data: IUser[] }>('public/lawyers').subscribe((res) => {
      this.lawyers.set(
        (res.data ?? []).map((u) => ({ id: u.id, name: u.nameAr || u.name, email: u.email, role: u.role })),
      );
    });
    if (this.canViewSourceLawyer) {
      this.data.get<{ data: IUser[] }>('cases/staff').subscribe((res) => {
        this.staff.set(
          (res.data ?? []).map((u) => ({ id: u.id, name: u.nameAr || u.name, email: u.email, role: u.role })),
        );
      });
    }
  }

  private loadCase(id: string) {
    this.loading.set(true);
    this.data.get<{ data: IDataCase }>(`cases/${id}`).subscribe({
      next: (res) => {
        const c = res.data;
        this.loadedCase.set(c);
        this.skipNextDirty = true;

        this.weaknesses.clear();
        (c.weaknesses ?? []).forEach((v) =>
          this.weaknesses.push(new FormControl(v, { nonNullable: true })),
        );
        this.strengths.clear();
        (c.strengths ?? []).forEach((v) =>
          this.strengths.push(new FormControl(v, { nonNullable: true })),
        );
        this.gaps.clear();
        (c.gaps ?? []).forEach((v) =>
          this.gaps.push(new FormControl(v, { nonNullable: true })),
        );

        let sessionReceiverFormId: string | null = c.sessionReceiverId;
        if (!sessionReceiverFormId && c.sessionReceiverName) {
          const match = TEAM_MEMBERS.find((m) => m.name_ar === c.sessionReceiverName);
          if (match) sessionReceiverFormId = `team:${match.name_en}`;
        }

        this.Form.patchValue({
          customerId: c.customerId,
          caseType: c.caseType,
          otherCaseType: c.otherCaseType ?? '',
          caseDate: c.caseDate ? new Date(c.caseDate) : null,
          hijriDate: c.hijriDate ?? null,
          agencyNumber: c.agencyNumber ?? '',
          isRealCustomer: c.isRealCustomer ?? false,
          isCompany: c.isCompany ?? true,
          // Patched after isCompany so the toggle handler can't clear it.
          sourceLawyerId: c.sourceLawyerId ?? null,
          sessionReceiverId: sessionReceiverFormId,
          sessionHijriDate: this.resolveSessionHijriDate(c),
          hasStructuredNotes: c.hasStructuredNotes,
          freeNotes: c.freeNotes ?? '',
        });

        this.syncSessionFieldAccess();

        this.syncAssignForm(c);

        this.loading.set(false);
        this.saveStatus.set('idle');
        this.formTick.update((n) => n + 1);
      },
      error: () => this.loading.set(false),
    });
  }

  /**
   * The source lawyer only applies to lawyer-sourced clients: required while
   * `isCompany` is off, cleared the moment it goes back on.
   */
  private wireSourceLawyer() {
    this.Form.get('isCompany')!
      .valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((isCompany: boolean) => {
        const ctrl = this.Form.get('sourceLawyerId')!;
        if (isCompany) {
          ctrl.clearValidators();
          ctrl.setValue(null, { emitEvent: false });
        } else {
          ctrl.setValidators(Validators.required);
        }
        ctrl.updateValueAndValidity({ emitEvent: false });
      });
  }

  private wireDirtyTracking() {
    this.Form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      if (this.skipNextDirty) {
        this.skipNextDirty = false;
        return;
      }
      if (this.loading()) return;
      this.saveStatus.set('unsaved');
    });
  }

  save() {
    if (!this.canEdit || this.saveStatus() === 'saving') return;
    if (this.Form.invalid) {
      this.Form.markAllAsTouched();
      this.saveStatus.set('error');
      return;
    }
    this.saveStatus.set('saving');
    const raw = this.Form.getRawValue();
    const sessionPicker = (raw.sessionHijriDate ?? '').trim();
    const sessionChanged = this.hasSessionDateChanged();

    this.data
      .patch<{ data: IDataCase }>(`cases/${this.caseId()}`, this.toPayload(raw))
      .subscribe({
        next: (res) => {
          if (sessionPicker && sessionChanged) {
            this.persistSessionDate(res.data, sessionPicker);
          } else {
            this.finishSave(res.data);
          }
        },
        error: () => this.saveStatus.set('error'),
      });
  }

  private finishSave(c: IDataCase) {
    this.loadedCase.set(c);
    this.skipNextDirty = true;
    this.patchSessionFields(c);
    this.saveStatus.set('saved');
    this.formTick.update((n) => n + 1);
  }

  private hasSessionDateChanged(): boolean {
    const c = this.loadedCase();
    if (!c) return false;
    const picker = (this.Form.getRawValue().sessionHijriDate ?? '').trim();
    return picker !== this.resolveSessionHijriDate(c).trim();
  }

  /** Backend still needs a time — keep the stored one or default to 09:00. */
  private persistSessionDate(afterCase: IDataCase, sessionPicker: string) {
    this.data
      .patch<{ data: IDataCase }>(`cases/${this.caseId()}/session`, {
        sessionHijriDate: pickerToCanonicalHijri(sessionPicker),
        sessionTime: afterCase.sessionTime ?? '09:00',
      })
      .subscribe({
        next: (res) => this.finishSave(res.data),
        error: () => this.saveStatus.set('error'),
      });
  }

  private toPayload(value: any) {
    const rawSessionId: string | null = value.sessionReceiverId || null;
    const isSessionTeamMember = rawSessionId?.startsWith('team:') ?? false;
    const sessionReceiverId = isSessionTeamMember ? null : rawSessionId;
    const sessionReceiverName = isSessionTeamMember
      ? (TEAM_MEMBERS.find((m) => `team:${m.name_en}` === rawSessionId)?.name_ar ?? null)
      : null;

    return {
      customerId: value.customerId,
      caseType: value.caseType,
      otherCaseType: value.caseType === 'OTHER' ? (value.otherCaseType || null) : null,
      caseDate: toIsoCalendarDate(value.caseDate) ?? undefined,
      sessionReceiverId,
      sessionReceiverName,
      hasStructuredNotes: false,
      weaknesses: (value.weaknesses ?? []).filter((s: string) => s && s.trim().length),
      strengths: (value.strengths ?? []).filter((s: string) => s && s.trim().length),
      gaps: (value.gaps ?? []).filter((s: string) => s && s.trim().length),
      freeNotes: value.freeNotes ?? null,
      hijriDate: value.hijriDate || null,
      agencyNumber: value.agencyNumber || null,
      isRealCustomer: !!value.isRealCustomer,
      isCompany: !!value.isCompany,
      sourceLawyerId: value.isCompany ? null : (value.sourceLawyerId || null),
    };
  }

  /** Keep both assign selects in sync with the case's current slots. */
  private syncAssignForm(c: IDataCase) {
    this.assignForm.patchValue({
      lawyerId: c.preferredLawyerId ?? null,
      consultantId: c.consultantId ?? null,
      tempLawyerId: c.tempLawyerId ?? null,
      tempConsultantId: c.tempConsultantId ?? null,
    });
  }

  /** Assign the chosen user to the given slot (lawyer or consultant). */
  assign(kind: AssignmentKind) {
    const active = kind === 'CONSULTANT' ? this.hasActiveConsultant : this.hasActiveLawyer;
    if (!this.canAssign || this.assigning() || active) return;
    const ctrl = kind === 'CONSULTANT' ? 'consultantId' : 'lawyerId';
    const rawId: string | null = this.assignForm.value[ctrl] || null;
    if (!rawId) return;

    this.assigning.set(true);
    this.data
      .patch<{ data: IDataCase }>(`cases/${this.caseId()}/assign`, { lawyerId: rawId, kind })
      .subscribe({
        next: (res) => {
          this.loadedCase.set(res.data);
          this.syncAssignForm(res.data);
          this.assigning.set(false);
        },
        error: () => this.assigning.set(false),
      });
  }

  /** Clear the given slot. */
  unassign(kind: AssignmentKind) {
    const active = kind === 'CONSULTANT' ? this.hasActiveConsultant : this.hasActiveLawyer;
    if (!this.canAssign || this.unassigning() || !active) return;
    const confirmed = window.confirm(this.translate.instant('confirm_unassign_lawyer'));
    if (!confirmed) return;

    this.unassigning.set(true);
    this.data
      .patch<{ data: IDataCase }>(`cases/${this.caseId()}/unassign`, { kind })
      .subscribe({
        next: (res) => {
          this.loadedCase.set(res.data);
          this.syncAssignForm(res.data);
          this.unassigning.set(false);
        },
        error: () => this.unassigning.set(false),
      });
  }

  /**
   * Name — or clear — the stand-in covering a slot. Unlike an assignment this
   * takes effect at once: a stand-in has no accept/reject step of their own.
   * `clear` sends null regardless of what the picker currently shows.
   */
  setStandIn(kind: AssignmentKind, clear = false) {
    const active = kind === 'CONSULTANT' ? this.hasActiveConsultant : this.hasActiveLawyer;
    if (!this.canAssign || this.savingStandIn() || !active) return;
    const ctrl = kind === 'CONSULTANT' ? 'tempConsultantId' : 'tempLawyerId';
    const userId: string | null = clear ? null : this.assignForm.value[ctrl] || null;

    this.savingStandIn.set(true);
    this.data
      .patch<{ data: IDataCase }>(`cases/${this.caseId()}/stand-in`, { kind, userId })
      .subscribe({
        next: (res) => {
          this.loadedCase.set(res.data);
          this.syncAssignForm(res.data);
          this.savingStandIn.set(false);
        },
        error: () => this.savingStandIn.set(false),
      });
  }

  /**
   * Hijri picker value for the meeting date. Uses the stored value if set,
   * otherwise defaults to the record creation date (editable, not forced).
   * Intentionally NOT derived from the user-entered case date.
   */
  private resolveSessionHijriDate(c: IDataCase): string {
    if (c.sessionHijriDate) return canonicalToPickerHijri(c.sessionHijriDate);
    if (c.createdAt) return gregorianToPickerHijri(c.createdAt);
    return '';
  }

  private syncSessionFieldAccess() {
    const sessionDate = this.Form.get('sessionHijriDate');
    if (!sessionDate) return;
    if (this.canEdit) {
      sessionDate.enable({ emitEvent: false });
    } else {
      sessionDate.disable({ emitEvent: false });
    }
  }

  private patchSessionFields(c: IDataCase) {
    this.Form.patchValue({
      sessionHijriDate: this.resolveSessionHijriDate(c),
    }, { emitEvent: false });
  }

  acceptAssignment() {
    if (!this.isPendingForMe || this.assignmentActioning()) return;
    this.assignmentActioning.set(true);
    this.data
      .patch<{ data: IDataCase }>(`cases/${this.caseId()}/assignment/accept`, {})
      .subscribe({
        next: (res) => {
          this.loadedCase.set(res.data);
          this.syncSessionFieldAccess();
          this.assignmentActioning.set(false);
        },
        error: () => this.assignmentActioning.set(false),
      });
  }

  rejectAssignment() {
    if (!this.isPendingForMe || this.assignmentActioning()) return;
    const reason = (window.prompt(this.translate.instant('reject_reason_prompt')) ?? '').trim();
    if (!reason) return;
    this.assignmentActioning.set(true);
    this.data
      .patch<{ data: IDataCase }>(`cases/${this.caseId()}/assignment/reject`, { reason })
      .subscribe({
        next: (res) => {
          this.loadedCase.set(res.data);
          this.assignmentActioning.set(false);
          navigateDashboard(this.router, ['/dashboard/content/client-cases']);
        },
        error: () => this.assignmentActioning.set(false),
      });
  }

  private resolveSessionReceiverName(rawId: string | null | undefined): string {
    if (!rawId) return '';
    if (rawId.startsWith('team:')) {
      return TEAM_MEMBERS.find((m) => `team:${m.name_en}` === rawId)?.name_ar ?? '';
    }
    return this.lawyers().find((l) => l.id === rawId)?.name ?? '';
  }

  // Live preview data
  previewData = computed<CaseReportData>(() => {
    void this.formTick();
    const v = this.Form?.getRawValue() ?? {};
    const customer = this.customers().find((c) => c.id === v.customerId);
    const c = this.loadedCase();
    return {
      customerName: customer?.fullName ?? '',
      customerPhone: customer?.phone ?? '',
      caseType: v.caseType,
      otherCaseType: v.caseType === 'OTHER' ? v.otherCaseType : null,
      caseDate: v.caseDate ?? null,
      hijriDate: v.hijriDate ?? null,
      agencyNumber: v.agencyNumber ?? null,
      wantsSpecificLawyer: c?.wantsSpecificLawyer ?? false,
      preferredLawyerName: c?.preferredLawyerName ?? c?.preferredLawyer?.name ?? '',
      sessionReceiverName: this.resolveSessionReceiverName(v.sessionReceiverId),
      sessionHijriDate: v.sessionHijriDate ?? '',
      hasStructuredNotes: false,
      weaknesses: (v.weaknesses ?? []).filter((s: string) => !!s),
      strengths: (v.strengths ?? []).filter((s: string) => !!s),
      gaps: (v.gaps ?? []).filter((s: string) => !!s),
      freeNotes: v.freeNotes ?? '',
    };
  });

  formTick = signal<number>(0);

  ngAfterViewInit() {
    this.Form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.formTick.update((n) => n + 1);
    });
  }

  generatePdf() {
    this.generating.set(true);
    this.data
      .post<{ data: IDataCase }>(`cases/${this.caseId()}/generate-pdf`, {})
      .subscribe({
        next: (res) => {
          this.loadedCase.set(res.data);
          this.generating.set(false);
          if (res.data.reportUrl) window.open(res.data.reportUrl, '_blank');
        },
        error: () => this.generating.set(false),
      });
  }

  sendToClient() {
    this.sending.set(true);
    this.data
      .post<{ data: IDataCase }>(`cases/${this.caseId()}/send-to-client`, {})
      .subscribe({
        next: (res) => {
          this.loadedCase.set(res.data);
          this.sending.set(false);
        },
        error: () => this.sending.set(false),
      });
  }

  back() {
    navigateDashboard(this.router, ['/dashboard/content/client-cases']);
  }
}

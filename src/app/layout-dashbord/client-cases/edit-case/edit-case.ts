import { navigateDashboard } from '../../../core/utils/dashboard-navigation';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, concat, last, map, of, switchMap, takeUntil } from 'rxjs';
import { Data } from '../../../core/Servies/data';
import {
  AssignmentKind, CaseAssignmentStatus, CASE_TYPE_OPTIONS, IDataCase, ILawyerOption, caseStatus, caseTypeLabel,
} from '../../../core/Models/case.model';
import { TEAM_MEMBERS } from '../../../core/Models/team-members';
import { IDataCustomer } from '../../../core/Models/customers.model';
import { IUser } from '../../users/users';
import { CaseReportData } from '../case-report-template/case-report-template';
import { canonicalToPickerHijri, gregorianToPickerHijri, pickerToCanonicalHijri } from '../../../core/utils/hijri-format';
import { formatDayMonthYear, toIsoCalendarDate } from '../../../core/utils/date-format';

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';
type LineGroup = 'weaknesses' | 'strengths' | 'gaps';

/** Copy and form controls for the two assignment slots of the team panel (Figma 484:53010). */
const SLOT_COPY = {
  LAWYER: {
    title: 'تكليف المحامي', label: 'المحامي المكلّف', placeholder: 'اختر المحامي',
    standInLabel: 'المحامي البديل', standInPlaceholder: 'اختر المحامي البديل',
    control: 'lawyerId', standInControl: 'tempLawyerId',
  },
  CONSULTANT: {
    title: 'تكليف المستشار', label: 'المستشار المكلّف', placeholder: 'اختر المستشار',
    standInLabel: 'المستشار البديل', standInPlaceholder: 'اختر المستشار البديل',
    control: 'consultantId', standInControl: 'tempConsultantId',
  },
} as const;

/**
 * Edit case (Figma 386:39354 / 484:53010) and the full-page add case form (386:40790).
 * Without an `:id` route param the page creates the case on save.
 */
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
  ) {}

  readonly caseTypes = CASE_TYPE_OPTIONS;
  readonly lineGroups: { key: LineGroup; title: string; placeholder: string }[] = [
    { key: 'weaknesses', title: 'نقاط الضعف', placeholder: 'أضف نقطة ضعف…' },
    { key: 'strengths', title: 'نقاط القوة', placeholder: 'أضف نقطة قوة…' },
    { key: 'gaps', title: 'الثغرات', placeholder: 'أضف ثغرة…' },
  ];

  caseId = signal<string>('');
  isNew = computed(() => !this.caseId());
  loading = signal<boolean>(true);
  saveStatus = signal<SaveStatus>('idle');
  generating = signal<boolean>(false);
  unassigning = signal<boolean>(false);
  savingStandIn = signal<boolean>(false);
  assignmentActioning = signal<boolean>(false);
  loadedCase = signal<IDataCase | null>(null);
  confirmUnassign = signal<AssignmentKind | null>(null);
  rejectVisible = signal<boolean>(false);

  customers = signal<IDataCustomer[]>([]);
  // Full assignable list (both roles) — used by the session-receiver picker + preview.
  lawyers = signal<ILawyerOption[]>([]);
  lawyerOptions = computed(() => this.lawyers().filter((l) => l.role === 'LAWYER'));
  consultantOptions = computed(() => this.lawyers().filter((l) => l.role === 'CONSULTANT'));
  // Every staff member (any role) — feeds the "source" picker, ADMIN/MODERATOR only.
  staff = signal<ILawyerOption[]>([]);
  staffOptions = computed(() => this.staff().map((s) => ({ ...s, name: `${s.name} (${s.role})` })));
  /** Source-lawyer picker: all staff for ADMIN/MODERATOR, lawyers for whoever else creates a case. */
  sourceOptions = computed(() => (this.canViewSourceLawyer ? this.staffOptions() : this.lawyerOptions()));

  Form!: FormGroup;
  assignForm!: FormGroup;
  formTick = signal<number>(0);
  private destroy$ = new Subject<void>();
  private skipNextDirty = false;

  // Role helpers
  get currentUser(): any {
    const raw = sessionStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  }
  get role(): string { return this.currentUser?.role ?? ''; }
  get isLawyer(): boolean { return this.role === 'LAWYER' || this.role === 'CONSULTANT'; }
  get canAssign(): boolean { return ['ADMIN', 'MODERATOR', 'RECEPTIONIST'].includes(this.role); }

  // --- Per-slot status (staff view both) ---
  get lawyerStatus(): CaseAssignmentStatus { return this.loadedCase()?.assignmentStatus ?? 'UNASSIGNED'; }
  get consultantStatus(): CaseAssignmentStatus { return this.loadedCase()?.consultantAssignmentStatus ?? 'UNASSIGNED'; }
  get hasActiveLawyer(): boolean { return this.lawyerStatus === 'PENDING' || this.lawyerStatus === 'ACCEPTED'; }
  get hasActiveConsultant(): boolean { return this.consultantStatus === 'PENDING' || this.consultantStatus === 'ACCEPTED'; }

  /** The two assignment slots, in display order, for the team panel. */
  get slots() {
    const c = this.loadedCase();
    const lawyer = {
      status: this.lawyerStatus, active: this.hasActiveLawyer, options: this.lawyerOptions(),
      name: c?.preferredLawyerName ?? c?.preferredLawyer?.name ?? '', holderId: c?.preferredLawyerId,
      rejectionReason: c?.assignmentRejectionReason ?? null,
    };
    const consultant = {
      status: this.consultantStatus, active: this.hasActiveConsultant, options: this.consultantOptions(),
      name: c?.consultantName ?? c?.consultant?.name ?? '', holderId: c?.consultantId,
      rejectionReason: c?.consultantAssignmentRejectionReason ?? null,
    };
    return ([['LAWYER', lawyer], ['CONSULTANT', consultant]] as const).map(([kind, slot]) => ({
      kind: kind as AssignmentKind,
      ...SLOT_COPY[kind],
      ...slot,
      // Nobody stands in for themselves.
      standInOptions: slot.options.filter((o) => o.id !== slot.holderId),
    }));
  }
  get anySlotActive(): boolean { return this.hasActiveLawyer || this.hasActiveConsultant; }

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
  get previewShowPage2(): boolean { return this.role !== 'RECEPTIONIST'; }
  /** Report pages this role may see; the preview shows one at a time, as in Figma. */
  get previewPages(): number[] {
    const pages: number[] = [];
    if (this.previewShowPage1) pages.push(1);
    if (this.previewShowPage2) pages.push(2);
    return pages;
  }
  previewIndex = signal(0);
  /** Print puts every page in the preview, not just the one on screen. */
  printing = signal(false);
  shows(page: number): boolean {
    const pages = this.previewPages;
    return this.printing() ? pages.includes(page) : pages[Math.min(this.previewIndex(), pages.length - 1)] === page;
  }
  turnPage(step: number) {
    const last = this.previewPages.length - 1;
    this.previewIndex.update((i) => Math.max(0, Math.min(last, i + step)));
  }

  /**
   * Who brought the client in is attribution used for the financial split, so
   * it stays with the staff who own that split — assignees don't see it.
   */
  get canViewSourceLawyer(): boolean { return ['ADMIN', 'MODERATOR'].includes(this.role); }
  /** Whoever creates the case names the source; afterwards only ADMIN/MODERATOR see or change it. */
  get canSetSourceLawyer(): boolean { return this.canViewSourceLawyer || this.isNew(); }
  get showSourceLawyer(): boolean { return !this.Form.get('isCompany')?.value && this.canSetSourceLawyer; }

  /** RECEPTIONIST may create a case and assign it, but not edit its data afterwards. */
  get canEdit(): boolean {
    if (this.isNew()) return this.canAssign;
    if (this.isLawyer) return this.isAcceptedByMe;
    return ['ADMIN', 'MODERATOR'].includes(this.role);
  }
  /** Meeting notes and the weakness/strength/gap lists. */
  get canEditNotes(): boolean { return this.canEdit && this.role !== 'RECEPTIONIST'; }
  /** The page saves something: case data, or (for a receptionist on an existing case) picked assignments. */
  get canSave(): boolean { return this.canEdit || this.canAssign; }

  // --- Header / summary ---
  readonly caseRef = computed(() => this.loadedCase()?.caseNumber || '');
  readonly status = computed(() => (this.isNew() ? { label: 'جديدة', tone: 'new' } : caseStatus(this.loadedCase())));
  readonly typeLabel = computed(() => {
    void this.formTick();
    return caseTypeLabel(this.Form?.getRawValue());
  });
  readonly customer = computed(() => {
    void this.formTick();
    const id = this.Form?.getRawValue().customerId;
    return this.customers().find((c) => c.id === id) ?? null;
  });
  readonly subtitle = computed(() =>
    [`قضية ${this.typeLabel()}`, this.customer()?.fullName, this.caseRef()].filter(Boolean).join(' · '),
  );
  readonly lastUpdate = computed(() => formatDayMonthYear(this.loadedCase()?.updatedAt) ?? '');

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.caseId.set(id);
    this.buildForm();
    this.buildAssignForm();
    this.loadDropdowns();
    this.wireSourceLawyer();
    this.wireDirtyTracking();
    if (id) this.loadCase(id);
    else this.startNewCase();
  }

  /** Blank add-case form (Figma 386:40790), optionally for a client picked beforehand. */
  private startNewCase() {
    const preset = this.route.snapshot.queryParamMap.get('customerId');
    this.Form.patchValue({ customerId: preset ?? '', caseType: '', caseDate: null }, { emitEvent: false });
    this.lineGroups.forEach(({ key }) => this.addLine(key));
    this.syncFormAccess();
    this.loading.set(false);
    this.formTick.update((n) => n + 1);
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
      caseDate: [new Date()],
      hijriDate: [null],
      agencyNumber: [''],
      isRealCustomer: [false],
      isCompany: [true],
      sourceLawyerId: [null],
      sessionReceiverId: [null],
      // Court session after the client meeting — saved via /cases/:id/session.
      sessionHijriDate: [''],
      weaknesses: this.fb.array([] as FormControl<string>[]),
      strengths: this.fb.array([] as FormControl<string>[]),
      gaps: this.fb.array([] as FormControl<string>[]),
      freeNotes: [''],
    });
    this.Form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.formTick.update((n) => n + 1));
  }

  private buildAssignForm() {
    this.assignForm = this.fb.group({
      lawyerId: [null],
      consultantId: [null],
      tempLawyerId: [null],
      tempConsultantId: [null],
    });
  }

  lines(group: LineGroup) { return this.Form.get(group) as FormArray; }
  addLine(group: LineGroup) { this.lines(group).push(new FormControl<string>('', { nonNullable: true })); }
  removeLine(group: LineGroup, i: number) { this.lines(group).removeAt(i); }

  private loadDropdowns() {
    this.data.get<{ data: IDataCustomer[] }>('customers').subscribe((res) => this.customers.set(res.data ?? []));
    this.data.get<{ data: IUser[] }>('public/lawyers').subscribe((res) => {
      this.lawyers.set((res.data ?? []).map((u) => ({ id: u.id, name: u.nameAr || u.name, email: u.email, role: u.role })));
    });
    if (this.canViewSourceLawyer) {
      this.data.get<{ data: IUser[] }>('cases/staff').subscribe((res) => {
        this.staff.set((res.data ?? []).map((u) => ({ id: u.id, name: u.nameAr || u.name, email: u.email, role: u.role })));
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

        for (const { key } of this.lineGroups) {
          this.lines(key).clear();
          const items = c[key]?.length ? c[key] : [''];
          items.forEach((v) => this.lines(key).push(new FormControl(v, { nonNullable: true })));
        }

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
          freeNotes: c.freeNotes ?? '',
        });
        this.syncFormAccess();

        this.syncAssignForm(c);
        this.loading.set(false);
        this.saveStatus.set('idle');
        this.formTick.update((n) => n + 1);
      },
      error: () => this.loading.set(false),
    });
  }

  /** Read-only unless the user may edit; the source toggle stays with whoever may see the source. */
  private syncFormAccess() {
    if (this.canEdit) this.Form.enable({ emitEvent: false });
    else this.Form.disable({ emitEvent: false });
    if (!this.canSetSourceLawyer) this.Form.get('isCompany')!.disable({ emitEvent: false });
    if (this.canAssign) this.assignForm.enable({ emitEvent: false });
    else this.assignForm.disable({ emitEvent: false });
  }

  /**
   * The source lawyer only applies to lawyer-sourced clients: required while
   * `isCompany` is off, cleared the moment it goes back on.
   */
  private wireSourceLawyer() {
    this.Form.get('isCompany')!.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((isCompany: boolean) => {
      const ctrl = this.Form.get('sourceLawyerId')!;
      if (isCompany || !this.canSetSourceLawyer) {
        ctrl.clearValidators();
        if (isCompany) ctrl.setValue(null, { emitEvent: false });
      } else {
        ctrl.setValidators(Validators.required);
      }
      ctrl.updateValueAndValidity({ emitEvent: false });
    });
  }

  private wireDirtyTracking() {
    const markDirty = () => {
      if (this.skipNextDirty) { this.skipNextDirty = false; return; }
      if (!this.loading()) this.saveStatus.set('unsaved');
    };
    this.Form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(markDirty);
  }

  /** One save for the whole page: case data, the court-session date, then any newly picked assignees. */
  save() {
    if (!this.canSave || this.saveStatus() === 'saving') return;
    if (this.canEdit && this.Form.invalid) {
      this.Form.markAllAsTouched();
      this.saveStatus.set('error');
      return;
    }
    this.saveStatus.set('saving');
    const raw = this.Form.getRawValue();
    this.saveCaseData(raw).pipe(
      switchMap((c) => this.saveSessionDate(c, raw.sessionHijriDate)),
      switchMap((c) => this.applyPickedAssignments(c)),
    ).subscribe({
      next: (c) => (this.isNew() ? navigateDashboard(this.router, ['/dashboard/content/client-cases', c.id]) : this.onSaved(c)),
      error: () => this.saveStatus.set('error'),
    });
  }

  /** Creates the case (then fills in its notes) or patches the existing one. */
  private saveCaseData(raw: any): Observable<IDataCase> {
    if (this.isNew()) {
      return this.data.post<{ data: IDataCase }>('cases', this.toCreatePayload(raw)).pipe(
        switchMap((res) => (this.canEditNotes ? this.patchCase(res.data.id, this.toPayload(raw)) : of(res.data))),
      );
    }
    return this.canEdit ? this.patchCase(this.caseId(), this.toPayload(raw)) : of(this.loadedCase()!);
  }

  private onSaved(c: IDataCase) {
    this.loadedCase.set(c);
    this.skipNextDirty = true;
    this.Form.patchValue({ sessionHijriDate: this.resolveSessionHijriDate(c) }, { emitEvent: false });
    this.syncAssignForm(c);
    this.saveStatus.set('saved');
    this.formTick.update((n) => n + 1);
  }

  private patchCase(id: string, payload: object): Observable<IDataCase> {
    return this.data.patch<{ data: IDataCase }>(`cases/${id}`, payload).pipe(map((res) => res.data));
  }

  /** Backend still needs a time — keep the stored one or default to 09:00. */
  private saveSessionDate(c: IDataCase, picker: string | null): Observable<IDataCase> {
    const value = (picker ?? '').trim();
    const stored = this.isNew() ? '' : this.resolveSessionHijriDate(this.loadedCase()!).trim();
    if (!this.canEditNotes || !value || value === stored) return of(c);
    return this.data
      .patch<{ data: IDataCase }>(`cases/${c.id}/session`, {
        sessionHijriDate: pickerToCanonicalHijri(value),
        sessionTime: c.sessionTime ?? '09:00',
      })
      .pipe(map((res) => res.data));
  }

  /** Assigns whoever was picked for an empty slot; each request returns the updated case. */
  private applyPickedAssignments(c: IDataCase): Observable<IDataCase> {
    if (!this.canAssign) return of(c);
    const picks = this.slots
      .filter((s) => !s.active && this.assignForm.value[s.control])
      .map((s) => this.data
        .patch<{ data: IDataCase }>(`cases/${c.id}/assign`, { lawyerId: this.assignForm.value[s.control], kind: s.kind })
        .pipe(map((res) => res.data)));
    return picks.length ? concat(...picks).pipe(last()) : of(c);
  }

  private toCreatePayload(v: any) {
    return {
      customerId: v.customerId,
      caseType: v.caseType,
      otherCaseType: v.caseType === 'OTHER' && v.otherCaseType ? v.otherCaseType : undefined,
      caseDate: toIsoCalendarDate(v.caseDate ?? new Date()),
      hijriDate: v.hijriDate || undefined,
      agencyNumber: v.agencyNumber || undefined,
      isRealCustomer: !!v.isRealCustomer,
      isCompany: !!v.isCompany,
      sourceLawyerId: v.isCompany ? null : (v.sourceLawyerId || null),
    };
  }

  private toPayload(value: any) {
    const rawSessionId: string | null = value.sessionReceiverId || null;
    const isSessionTeamMember = rawSessionId?.startsWith('team:') ?? false;
    const clean = (list: string[] | null) => (list ?? []).filter((s) => s && s.trim().length);
    return {
      customerId: value.customerId,
      caseType: value.caseType,
      otherCaseType: value.caseType === 'OTHER' ? (value.otherCaseType || null) : null,
      caseDate: toIsoCalendarDate(value.caseDate) ?? undefined,
      sessionReceiverId: isSessionTeamMember ? null : rawSessionId,
      sessionReceiverName: isSessionTeamMember
        ? (TEAM_MEMBERS.find((m) => `team:${m.name_en}` === rawSessionId)?.name_ar ?? null)
        : null,
      hasStructuredNotes: false,
      weaknesses: clean(value.weaknesses),
      strengths: clean(value.strengths),
      gaps: clean(value.gaps),
      freeNotes: value.freeNotes ?? null,
      hijriDate: value.hijriDate || null,
      agencyNumber: value.agencyNumber || null,
      isRealCustomer: !!value.isRealCustomer,
      isCompany: !!value.isCompany,
      sourceLawyerId: value.isCompany ? null : (value.sourceLawyerId || null),
    };
  }

  /** Keep the assign selects in sync with the case's current slots. */
  private syncAssignForm(c: IDataCase) {
    this.assignForm.patchValue({
      lawyerId: c.preferredLawyerId ?? null,
      consultantId: c.consultantId ?? null,
      tempLawyerId: c.tempLawyerId ?? null,
      tempConsultantId: c.tempConsultantId ?? null,
    });
  }

  /** Clear the given slot, after the confirm dialog. */
  unassign(kind: AssignmentKind) {
    this.confirmUnassign.set(null);
    if (!this.canAssign || this.unassigning()) return;
    this.unassigning.set(true);
    this.data.patch<{ data: IDataCase }>(`cases/${this.caseId()}/unassign`, { kind }).subscribe({
      next: (res) => {
        this.loadedCase.set(res.data);
        this.assignForm.patchValue({ [kind === 'CONSULTANT' ? 'consultantId' : 'lawyerId']: null });
        this.unassigning.set(false);
      },
      error: () => this.unassigning.set(false),
    });
  }

  /**
   * Name — or clear — the stand-in covering a slot. Unlike an assignment this
   * takes effect at once: a stand-in has no accept/reject step of their own.
   */
  setStandIn(kind: AssignmentKind, userId: string | null) {
    if (!this.canAssign || this.savingStandIn()) return;
    this.savingStandIn.set(true);
    this.data.patch<{ data: IDataCase }>(`cases/${this.caseId()}/stand-in`, { kind, userId }).subscribe({
      next: (res) => {
        this.loadedCase.set(res.data);
        this.syncAssignForm(res.data);
        this.savingStandIn.set(false);
      },
      error: () => {
        this.syncAssignForm(this.loadedCase()!);
        this.savingStandIn.set(false);
      },
    });
  }

  /**
   * Hijri picker value for the meeting date. Uses the stored value if set,
   * otherwise defaults to the record creation date (editable, not forced).
   */
  private resolveSessionHijriDate(c: IDataCase): string {
    if (c.sessionHijriDate) return canonicalToPickerHijri(c.sessionHijriDate);
    if (c.createdAt) return gregorianToPickerHijri(c.createdAt);
    return '';
  }

  acceptAssignment() {
    if (!this.isPendingForMe || this.assignmentActioning()) return;
    this.assignmentActioning.set(true);
    this.data.patch<{ data: IDataCase }>(`cases/${this.caseId()}/assignment/accept`, {}).subscribe({
      next: (res) => {
        this.loadedCase.set(res.data);
        this.syncFormAccess();
        this.assignmentActioning.set(false);
      },
      error: () => this.assignmentActioning.set(false),
    });
  }

  rejectAssignment(reason: string) {
    this.rejectVisible.set(false);
    if (!this.isPendingForMe || this.assignmentActioning() || !reason.trim()) return;
    this.assignmentActioning.set(true);
    this.data.patch<{ data: IDataCase }>(`cases/${this.caseId()}/assignment/reject`, { reason: reason.trim() }).subscribe({
      next: () => {
        this.assignmentActioning.set(false);
        navigateDashboard(this.router, ['/dashboard/content/client-cases']);
      },
      error: () => this.assignmentActioning.set(false),
    });
  }

  private resolveSessionReceiverName(rawId: string | null | undefined): string {
    if (!rawId) return '';
    if (rawId.startsWith('team:')) return TEAM_MEMBERS.find((m) => `team:${m.name_en}` === rawId)?.name_ar ?? '';
    return this.lawyers().find((l) => l.id === rawId)?.name ?? '';
  }

  // Live preview data
  previewData = computed<CaseReportData>(() => {
    void this.formTick();
    const v = this.Form?.getRawValue() ?? {};
    const c = this.loadedCase();
    const customer = this.customer();
    return {
      customerEmail: customer?.email,
      customerLocation: customer?.location,
      customerNationalId: customer?.nationalId,
      customerNationality: customer?.nationality,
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

  /** Regenerates the report from the saved case and opens it. */
  downloadPdf() {
    this.generating.set(true);
    this.data.post<{ data: IDataCase }>(`cases/${this.caseId()}/generate-pdf`, {}).subscribe({
      next: (res) => {
        this.loadedCase.set(res.data);
        this.generating.set(false);
        if (res.data.reportUrl) window.open(res.data.reportUrl, '_blank');
      },
      error: () => this.generating.set(false),
    });
  }

  print() {
    this.printing.set(true);
    document.body.classList.add('printing-case-file');
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('printing-case-file');
      this.printing.set(false);
    }, { once: true });
    setTimeout(() => window.print()); // after the hidden pages render
  }

  back() {
    navigateDashboard(this.router, this.isNew() ? ['/dashboard/content/client-cases'] : ['/dashboard/content/client-cases', this.caseId()]);
  }
}

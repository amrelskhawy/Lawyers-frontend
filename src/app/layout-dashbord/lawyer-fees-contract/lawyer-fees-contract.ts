import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, forkJoin, of, switchMap, takeUntil } from 'rxjs';
import { Data } from '../../core/Servies/data';
import { IDataCustomer } from '../../core/Models/customers.model';
import { CASE_TYPE_OPTIONS, IDataCase } from '../../core/Models/case.model';
import { ILawyerFeesContract } from '../../core/Models/lawyer-fees-contract.model';
import { LawyerFeesContractPreviewData } from '../../shared/lawyer-fees-contract-preview/lawyer-fees-contract-preview';
import { COUNTRIES, Country } from '../../core/Models/countries.model';
import { toIsoCalendarDate } from '../../core/utils/date-format';
import { canCreateFeeContract } from '../../core/utils/fee-contract-access';
import { Core } from '../../core/Servies/core';
import { Auth } from '../../core/Servies/auth';
import { TranslateService } from '@ngx-translate/core';

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

const PAGE2_DEFAULT = `<p>2 . جميع الأتعاب المدفوعة تعتبر مقابل الأعمال المنجزة وغير قابلة للاسترداد.</p><p>3 . يتحمل الطرف الثاني الرسوم القضائية، والمصاريف الحكومية، ورسوم الغرف التجارية، وأي مصاريف إدارية لازمة لسير الإجراءات.</p><p>4 . في حال كانت القضية خارج المنطقة الغربية، يتحمل الطرف الثاني تكاليف الإقامة والمعيشة والانتقالات الخاصة بالمحامي أو فريق العمل الميداني، على أن يتم إخطار الطرف الثاني بالمبالغ التقديرية قبل الانتقال وذلك وفق اتفاق منفصل.</p><p>5 . يتحمل الطرف الثاني رسوم الترجمة المعتمدة لأي مستندات أو مراسلات تستلزم ذلك.</p><p>6 . في حال إحالة القضية إلى الخبراء من قبل الجهة القضائية أو بناءً على مقتضى الإجراءات النظامية، يلتزم الطرف الثاني، بدفع كامل تكاليف ومصاريف الخبراء المعتمدين فور طلبها، ويشمل ذلك أتعاب الخبرة، وتكاليف الانتقال إن وجدت، وأي رسوم إدارية ذات صلة، دون أن يتحمل الطرف الأول أي مسؤولية مالية عنها.</p><p><strong>البند الثالث - التزامات الطرف الأول -:</strong></p><p>1. تقديم الخدمات القانونية المتفق عليها بكفاءة واحترافية.</p><p>2. اطلاع الطرف الثاني على أهم المستجدات القانونية.</p><p>3. الحفاظ على سرية جميع المعلومات.</p><p>4. العمل لمصلحة الطرف الثاني في كافة أنواع الدعاوى المتفق عليها، وكذلك مراجعة الجهات الحكومية والشرطية والنيابة العامة والجهات التي تستلزم الأعمال مراجعتها كافة.</p><p>5. بذل عناية الرجل الحريص لتحقيق مصلحة الطرف الثاني، كذلك مطالب ببذل عناية وليس تحقيق غاية وله في ذلك أن يسلك الطرق النظامية من إقامة دعاوى وتقديم بلاغات أو تواصل مع الخصم ... الخ.</p>`;

const PAGE3_DEFAULT = `<p><strong>البند الرابع – التزامات الطرف الثاني-:</strong></p><p>1. تزويد الطرف الأول بجميع المستندات والبيانات المطلوبة بدقة وفي الوقت المحدد.</p><p>أ- يقر الطرف الثاني بأن المعلومات التي قدمها للطرف الأول صحيحة ويتحمل كافة مسؤوليتها القانونية بما في ذلك العناوين والأرقام والأسماء وغيرها.. ويتحمل عواقب ما يترتب على عدم دقة البيانات من تأخير لسير العمل .</p><p>ب- يقر الطرف الثاني بأن كافة لمستندات التي يقدمها عبارة عن نسخ لا يطالب الطرف الأول بردها وأن اية صورة للمستندات والوثائق التي يلزم تقديمها للجهات المختصة سيقوم بإحضارها ولا يتحمل الطرف الأول مسؤوليتها.</p><p>2. التعاون التام مع الطرف الأول، وعدم تعيين أي محامٍ آخر في نفس القضية دون موافقة خطية منه.</p><p>3. في حالة قيام الطرف الثاني بالغاء الوكالة الممنوحة لطرف الأول في أي مرحلة من مراحل الدعوى بالإرادة المنفردة تعتبر جميع اتعاب الطرف الأول المالية حاله وواجبة السداد في حينه.</p><p><strong>البند الخامس - الحجية القانونية:</strong></p><p>يقر الطرفان بأن للنسخ الإلكترونية أو الضوئية الموقعة والمتبادلة بينهما تحمل نفس الحجية القانونية والأثر النظامي المترتب على النسخ الورقية الأصلية في الإثبات، وتُعد سندًا رسميًا يعتد به أمام الجهات المختصة، شريطة احتفاظ كل طرف بنسخة رقمية للعمل بموجبها.</p><p><strong>البند السادس -</strong></p><p>يتكون هذا العقد من 3 ورقات، يتضمن ستة بنود رئيسية بالإضافة إلى التمهيد، ويُعتبر كل منها مكملاً ومفسراً للآخر، وقع من نسختين أصليتين، ولا يُعتد بأي تعديل أو إضافة ما لم يكن مكتوباً وموقعاً من الطرفين.</p>`;

@Component({
  selector: 'app-lawyer-fees-contract',
  standalone: false,
  templateUrl: './lawyer-fees-contract.html',
  styleUrl: './lawyer-fees-contract.scss',
})
export class LawyerFeesContract implements OnInit, OnDestroy {
  constructor(
    private fb: FormBuilder,
    private data: Data,
    private route: ActivatedRoute,
    private router: Router,
    private core: Core,
    private translate: TranslateService,
    private auth: Auth,
  ) { }

  caseId = signal<string>('');
  contractId = signal<string>('');
  loading = signal<boolean>(true);
  saveStatus = signal<SaveStatus>('idle');
  generating = signal<boolean>(false);
  loaded = signal<ILawyerFeesContract | null>(null);
  paymentsVisible = signal<boolean>(false);
  /** Phone only: swaps the contract form for the document preview. */
  mobilePreview = signal<boolean>(false);
  loadedCase = signal<IDataCase | null>(null);
  customers = signal<IDataCustomer[]>([]);
  /** Cases of the currently linked customer — options for the case picker. */
  customerCases = signal<IDataCase[]>([]);
  loadingCases = signal<boolean>(false);

  /**
   * The case link decides which financial bucket the contract's money lands in
   * (company vs. the case's source lawyer), so it is offered whenever the
   * contract was not opened from a case in the first place.
   */
  caseOptions = computed(() =>
    this.customerCases().map((c) => ({ id: c.id, label: this.caseLabel(c) })),
  );

  countries = COUNTRIES;
  selectedCountry: Country = COUNTRIES[0];

  weekdayOptions = [
    { label: 'السبت', value: 'السبت' },
    { label: 'الأحد', value: 'الأحد' },
    { label: 'الإثنين', value: 'الإثنين' },
    { label: 'الثلاثاء', value: 'الثلاثاء' },
    { label: 'الأربعاء', value: 'الأربعاء' },
    { label: 'الخميس', value: 'الخميس' },
    { label: 'الجمعة', value: 'الجمعة' },
  ];

  Form!: FormGroup;
  formTick = signal<number>(0);
  private destroy$ = new Subject<void>();
  private skipNextDirty = false;

  ngOnInit() {
    const caseId = this.route.snapshot.paramMap.get('caseId') ?? '';
    const rawId = this.route.snapshot.paramMap.get('id') ?? '';
    const id = rawId === 'new' ? '' : rawId;
    this.caseId.set(caseId);
    this.buildForm();
    this.wireDirtyTracking();
    if (!caseId && !id && !this.canCreate()) {
      this.denyCreate();
      return;
    }
    this.bootstrap(caseId, id);
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private buildForm() {
    this.Form = this.fb.group({
      customerId: [null],
      caseId: [null],

      contractNumber: [''],
      contractDay: [''],
      contractDate: [null],
      hijriDate: [''],

      clientName: [''],
      clientIdNumber: [''],
      clientPhone: [''],

      serviceDescription: [''],

      totalFees: [null],
      firstInstallment: [null],
      firstInstallmentNote: [null],
      secondInstallment: [null],
      otherFees: [null],

      page2Content: [PAGE2_DEFAULT],
      page3Content: [PAGE3_DEFAULT],
    });
  }

  private bootstrap(caseId: string, id: string) {
    this.loading.set(true);

    if (caseId) {
      // Case-bound mode loads existing records; new contracts remain local until saved.
      forkJoin({
        caseRes: this.data.get<{ data: IDataCase }>(`cases/${caseId}`),
        customers: this.data.get<{ data: IDataCustomer[] }>('customers'),
      }).subscribe({
        next: ({ caseRes, customers }) => {
          this.loadedCase.set(caseRes.data);
          this.customers.set(customers.data ?? []);
          if (id) {
            this.loadExisting(id);
          } else {
            this.findExistingForCase(caseId);
          }
        },
        error: () => this.loading.set(false),
      });
      return;
    }

    // Standalone mode (from list page)
    forkJoin({
      customers: this.data.get<{ data: IDataCustomer[] }>('customers'),
    }).subscribe({
      next: ({ customers }) => {
        this.customers.set(customers.data ?? []);
        if (id) {
          this.loadExisting(id);
        } else {
          this.loading.set(false);
          this.saveStatus.set('idle');
        }
      },
      error: () => this.loading.set(false),
    });
  }

  private findExistingForCase(caseId: string) {
    this.data
      .get<{ data: ILawyerFeesContract[] }>(`lawyer-fees-contracts/by-case/${caseId}`)
      .subscribe({
        next: (res) => {
          const existing = (res.data ?? [])[0];
          if (existing) {
            this.patchContract(existing);
            navigateDashboard(this.router,
              ['/dashboard/content/lawyer-fees-contract/case', caseId, existing.id],
              { replaceUrl: true },
            );
          } else if (!this.canCreate()) {
            this.denyCreate();
          } else {
            const c = this.loadedCase();
            const phone = this.detectCountry(c?.customer?.phone ?? '');
            this.selectedCountry = phone.country;
            this.Form.patchValue({ caseId, customerId: c?.customerId ?? null,
              clientName: c?.customer?.fullName ?? '',
              clientIdNumber: c?.customer?.nationalId ?? '',
              clientPhone: phone.localNumber }, { emitEvent: false });
            this.loading.set(false);
            this.saveStatus.set('idle');
          }
        },
        error: () => { this.loading.set(false); this.saveStatus.set('error'); },
      });
  }

  private canCreate(): boolean {
    return canCreateFeeContract(this.auth.currentUser()?.role);
  }

  private denyCreate() {
    this.core._Error.next(this.translate.instant('contract_create_forbidden'));
    this.back();
  }

  private patchContract(c: ILawyerFeesContract) {
    this.loaded.set(c);
    this.contractId.set(c.id);
    this.editingPage2.set(false);
    this.editingPage3.set(false);
    this.skipNextDirty = true;
    const rawPhone = c.clientPhone ?? c.customer?.phone ?? this.loadedCase()?.customer?.phone ?? '';
    const detected = this.detectCountry(rawPhone);
    this.selectedCountry = detected.country;
    this.loadCustomerCases(c.customerId ?? null);
    this.Form.patchValue({
      customerId: c.customerId,
      caseId: c.caseId || this.caseId() || null,
      contractNumber: c.contractNumber ?? '',
      contractDay: c.contractDay ?? '',
      contractDate: c.contractDate ? new Date(c.contractDate) : null,
      hijriDate: c.hijriDate ?? '',
      clientName: c.clientName ?? c.customer?.fullName ?? this.loadedCase()?.customer?.fullName ?? '',
      clientIdNumber: c.clientIdNumber || (c.secondPartySignedAt ? '' :
        (c.customer?.nationalId ?? this.loadedCase()?.customer?.nationalId ?? '')),
      clientPhone: detected.localNumber,
      serviceDescription: c.serviceDescription ?? '',
      totalFees: c.totalFees ?? null,
      firstInstallment: c.firstInstallment ?? null,
      firstInstallmentNote: c.firstInstallmentNote ?? null,
      secondInstallment: c.secondInstallment ?? null,
      otherFees: c.otherFees ?? null,

      page2Content: this.ensureHtml(c.page2Content ?? PAGE2_DEFAULT),
      page3Content: this.ensureHtml(c.page3Content ?? PAGE3_DEFAULT),
    }, { emitEvent: true });
    this.loading.set(false);
    this.saveStatus.set('saved');
    if (c.secondPartySignedAt) {
      this.Form.disable({ emitEvent: false });
    } else {
      this.Form.enable({ emitEvent: false });
    }
  }

  private loadExisting(id: string) {
    this.data
      .get<{ data: ILawyerFeesContract }>(`lawyer-fees-contracts/${id}`)
      .subscribe({
        next: (res) => this.patchContract(res.data),
        error: () => this.loading.set(false),
      });
  }

  private wireDirtyTracking() {
    this.Form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.formTick.update((n) => n + 1);
      if (this.skipNextDirty) { this.skipNextDirty = false; return; }
      if (this.loading()) return;
      this.saveStatus.set('unsaved');
    });
  }

  onCustomerChange(customerId: string | null) {
    // The old customer's cases are no longer valid options — and neither is a
    // case link pointing at one of them.
    this.Form.patchValue({ caseId: null });
    this.loadCustomerCases(customerId);
    if (!customerId) return;
    const c = this.customers().find((x) => x.id === customerId);
    if (!c) return;
    const detected = this.detectCountry(c.phone ?? '');
    this.selectedCountry = detected.country;
    this.Form.patchValue({
      clientName: c.fullName ?? '',
      clientIdNumber: c.nationalId ?? '',
      clientPhone: detected.localNumber,
    });
  }

  /** Options for the case picker. Cleared when no customer is linked. */
  private loadCustomerCases(customerId: string | null) {
    if (!customerId) {
      this.customerCases.set([]);
      return;
    }
    this.loadingCases.set(true);
    this.data
      .get<{ data: IDataCase[] }>(`cases?customerId=${customerId}`)
      .subscribe({
        next: (res) => {
          this.customerCases.set(res.data ?? []);
          this.loadingCases.set(false);
        },
        error: () => {
          this.customerCases.set([]);
          this.loadingCases.set(false);
        },
      });
  }

  private caseLabel(c: IDataCase): string {
    const type =
      c.caseType === 'OTHER' && c.otherCaseType
        ? c.otherCaseType
        : (CASE_TYPE_OPTIONS.find((o) => o.value === c.caseType)?.label ?? c.caseType);
    const date = c.hijriDate || (c.caseDate ? c.caseDate.slice(0, 10) : '');
    const agency = c.customer?.agencyNumber ? ` — ${c.customer?.agencyNumber}` : '';
    return date ? `${type}${agency} (${date})` : `${type}${agency}`;
  }

  private detectCountry(phone: string): { country: Country; localNumber: string } {
    if (!phone) return { country: COUNTRIES[0], localNumber: phone };
    const stripped = phone.replace(/^\+/, '');
    const sorted = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length);
    for (const c of sorted) {
      if (stripped.startsWith(c.code)) {
        return { country: c, localNumber: stripped.slice(c.code.length) };
      }
    }
    return { country: COUNTRIES[0], localNumber: phone };
  }

  isSigned = computed<boolean>(() => !!this.loaded()?.secondPartySignedAt);

  previewData = computed<LawyerFeesContractPreviewData>(() => {
    void this.formTick();
    const v = this.Form?.value ?? {};
    const c = this.loaded();
    return {
      contractNumber: v.contractNumber,
      contractDay: v.contractDay,
      contractDate: v.contractDate,
      hijriDate: v.hijriDate,
      clientName: v.clientName,
      clientIdNumber: v.clientIdNumber,
      clientPhone: v.clientPhone,
      serviceDescription: v.serviceDescription,
      totalFees: v.totalFees,
      firstInstallment: v.firstInstallment,
      firstInstallmentNote: v.firstInstallmentNote,
      secondInstallment: v.secondInstallment,
      otherFees: v.otherFees,
      page2Content: v.page2Content,
      page3Content: v.page3Content,
      firstPartySignature: c?.firstPartySignature ?? null,
      secondPartySignature: c?.secondPartySignature ?? null,
      secondPartySignedAt: c?.secondPartySignedAt ?? null,
    };
  });

  save() {
    if (this.loading() || this.loaded()?.secondPartySignedAt || this.saveStatus() === 'saving') return;
    this.saveStatus.set('saving');
    const creating = !this.contractId();
    const value = this.Form.getRawValue();
    const contract: Observable<{ data: { id: string; contractNumber?: string | null } }> = creating
      ? this.data.post<{ data: ILawyerFeesContract }>('lawyer-fees-contracts', { caseId: value.caseId || null, customerId: value.customerId || null })
      : of({ data: { id: this.contractId(), contractNumber: null } });
    contract.pipe(
      switchMap(response => {
        this.contractId.set(response.data.id);
        if (!value.contractNumber && response.data.contractNumber) {
          this.Form.patchValue({ contractNumber: response.data.contractNumber }, { emitEvent: false });
        }
        return this.data.patch<{ data: ILawyerFeesContract }>(
          `lawyer-fees-contracts/${this.contractId()}`, this.toPayload(this.Form.getRawValue()));
      }), takeUntil(this.destroy$),
    ).subscribe({
      next: response => {
        this.loaded.set(response.data); this.saveStatus.set('saved');
        if (creating) navigateDashboard(this.router, this.caseId()
          ? ['/dashboard/content/lawyer-fees-contract/case', this.caseId(), response.data.id]
          : ['/dashboard/content/lawyer-fees-contract', response.data.id], { replaceUrl: true });
      },
      error: () => this.saveStatus.set('error'),
    });
  }

  /**
   * Quill 2's getSemanticHTML() (what p-editor emits) escapes every space as &nbsp;, which
   * makes a paragraph one unbreakable word — it then refuses to wrap at spaces, stranding
   * markers like "أ-" on their own line and splitting words mid-word in the preview/PDF.
   */
  private normalizeSpaces(html: string): string {
    return html.replace(/&nbsp;/gi, ' ').replace(/\u00a0/g, ' ');
  }

  private ensureHtml(text: string | null | undefined): string {
    if (!text) return '';
    if (/<[a-zA-Z]/.test(text)) return this.normalizeSpaces(text);
    return text
      .split('\n')
      .map((line) => (line ? `<p>${line}</p>` : '<p><br></p>'))
      .join('');
  }

  private numOrNull(v: any): number | null {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return isNaN(n) ? null : n;
  }

  private toPayload(v: any) {
    return {
      customerId: v.customerId || null,
      // Drives the financials bucket: an unlinked contract counts as company money.
      caseId: v.caseId || null,

      contractNumber: v.contractNumber || null,
      contractDay: v.contractDay || null,
      contractDate: toIsoCalendarDate(v.contractDate),
      hijriDate: v.hijriDate || null,

      clientName: v.clientName || null,
      clientIdNumber: v.clientIdNumber || null,
      clientPhone: v.clientPhone ? this.selectedCountry.code + v.clientPhone : null,

      serviceDescription: v.serviceDescription || null,

      totalFees: this.numOrNull(v.totalFees),
      firstInstallment: this.numOrNull(v.firstInstallment),
      firstInstallmentNote: v.firstInstallmentNote || null,
      secondInstallment: this.numOrNull(v.secondInstallment),
      otherFees: v.otherFees || null,

      page2Content: v.page2Content ? this.normalizeSpaces(v.page2Content) : null,
      page3Content: v.page3Content ? this.normalizeSpaces(v.page3Content) : null,
    };
  }

  editingPage2 = signal<boolean>(false);
  editingPage3 = signal<boolean>(false);

  toggleEditPage2() {
    this.editingPage2.update((v) => !v);
  }

  toggleEditPage3() {
    this.editingPage3.update((v) => !v);
  }

  signingUrl = signal<string>('');
  signingExpiresAt = signal<string>('');
  generatingLink = signal<boolean>(false);

  generateSigningLink() {
    if (!this.contractId() || this.generatingLink()) return;
    if (this.saveStatus() === 'unsaved') return;
    this.generatingLink.set(true);
    this.data
      .post<{ data: { url: string; token: string; expiresAt: string } }>(
        `lawyer-fees-contracts/${this.contractId()}/signing-link`,
        {},
      )
      .subscribe({
        next: (res) => {
          this.signingUrl.set(res.data.url);
          this.signingExpiresAt.set(res.data.expiresAt);
          this.generatingLink.set(false);
        },
        error: () => this.generatingLink.set(false),
      });
  }

  copySigningLink() {
    const url = this.signingUrl();
    if (!url) return;
    navigator.clipboard?.writeText(url);
  }

  sendingWhatsapp = signal<boolean>(false);
  whatsappSentAt = signal<string>('');

  sendSigningLinkWhatsapp() {
    if (!this.contractId() || this.sendingWhatsapp()) return;
    this.sendingWhatsapp.set(true);
    this.data
      .post<{ data: { url: string; expiresAt: string; sentTo: string } }>(
        `lawyer-fees-contracts/${this.contractId()}/signing-link/send-whatsapp`,
        {},
      )
      .subscribe({
        next: (res) => {
          // The endpoint may have refreshed an expired token, so sync the URL
          this.signingUrl.set(res.data.url);
          this.signingExpiresAt.set(res.data.expiresAt);
          this.whatsappSentAt.set(new Date().toISOString());
          this.sendingWhatsapp.set(false);
        },
        error: () => this.sendingWhatsapp.set(false),
      });
  }

  sendingEmail = signal<boolean>(false);
  emailSentAt = signal<string>('');
  /** The signing-link email goes to the linked customer's email. */
  customerEmail = computed<string | null>(() => this.loaded()?.customer?.email || null);

  sendSigningLinkEmail() {
    if (!this.contractId() || this.sendingEmail() || !this.customerEmail()) return;
    this.sendingEmail.set(true);
    this.data
      .post<{ data: { url: string; expiresAt: string; sentTo: string } }>(
        `lawyer-fees-contracts/${this.contractId()}/signing-link/send-email`,
        {},
      )
      .subscribe({
        next: (res) => {
          // The endpoint may have refreshed an expired token, so sync the URL
          this.signingUrl.set(res.data.url);
          this.signingExpiresAt.set(res.data.expiresAt);
          this.emailSentAt.set(new Date().toISOString());
          this.sendingEmail.set(false);
        },
        error: () => this.sendingEmail.set(false),
      });
  }

  generatePdf() {
    if (!this.contractId()) return;
    this.generating.set(true);
    this.data
      .post<{ data: ILawyerFeesContract }>(
        `lawyer-fees-contracts/${this.contractId()}/generate-pdf`,
        {},
      )
      .subscribe({
        next: (res) => {
          this.loaded.set(res.data);
          this.generating.set(false);
          if (res.data.reportUrl) window.open(res.data.reportUrl, '_blank');
        },
        error: () => this.generating.set(false),
      });
  }

  back() {
    const caseId = this.caseId();
    if (caseId) {
      navigateDashboard(this.router, ['/dashboard/content/client-cases']);
    } else {
      navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contracts']);
    }
  }
}

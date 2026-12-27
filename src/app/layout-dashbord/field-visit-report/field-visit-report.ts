import { printReportPreview } from '../../core/utils/report-print';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, forkJoin, of, switchMap, takeUntil } from 'rxjs';
import { Data } from '../../core/Servies/data';
import { IDataCase, ILawyerOption } from '../../core/Models/case.model';
import { IDataCustomer } from '../../core/Models/customers.model';
import { TEAM_MEMBERS } from '../../core/Models/team-members';
import { IFieldVisitReport } from '../../core/Models/field-visit-report.model';
import { FieldVisitReportPreviewData } from './field-visit-report-template/field-visit-report-template';
import { toIsoCalendarDate } from '../../core/utils/date-format';
import { SendChannel } from '../../core/Models/send-channel.model';

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

@Component({
  selector: 'app-field-visit-report',
  standalone: false,
  templateUrl: './field-visit-report.html',
  styleUrl: './field-visit-report.scss',
})
export class FieldVisitReport implements OnInit, OnDestroy {
  /** Phone only: the document preview replaces the form (Figma 1530:42664). */
  readonly phonePreview = signal(false);
  constructor(
    private fb: FormBuilder,
    private data: Data,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  caseId    = signal<string>('');
  reportId  = signal<string>('');
  loading   = signal<boolean>(true);
  saveStatus = signal<SaveStatus>('idle');
  generating = signal<boolean>(false);
  /** Channel of the send in flight, or null when idle. */
  sending    = signal<SendChannel | null>(null);
  loadedCase   = signal<IDataCase | null>(null);
  loadedReport = signal<IFieldVisitReport | null>(null);
  customers    = signal<IDataCustomer[]>([]);
  lawyers      = signal<ILawyerOption[]>([]);

  Form!: FormGroup;
  formTick = signal<number>(0);
  private destroy$ = new Subject<void>();
  private skipNextDirty = false;

  ngOnInit() {
    const caseId     = this.route.snapshot.paramMap.get('caseId') ?? '';
    const rawReportId = this.route.snapshot.paramMap.get('reportId') ?? '';
    const reportId   = rawReportId === 'new' ? '' : rawReportId;
    this.caseId.set(caseId);
    this.buildForm();
    this.wireDirtyTracking();
    this.bootstrap(caseId, reportId);
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private buildForm() {
    this.Form = this.fb.group({
      reviewLawyer:  [''],
      reviewPlace:   [''],
      agencyNumber:  [''],
      clientName:    [''],
      caseNumber:    [''],
      reviewDate:    [null],
      reportSummary: [''],
    });
  }

  private bootstrap(caseId: string, reportId: string) {
    this.loading.set(true);
    forkJoin({
      caseRes:   this.data.get<{ data: IDataCase }>(`cases/${caseId}`),
      customers: this.data.get<{ data: IDataCustomer[] }>('customers'),
      lawyers:   this.data.get<{ data: ILawyerOption[] }>('cases/lawyers'),
    }).subscribe({
      next: ({ caseRes, customers, lawyers }) => {
        this.loadedCase.set(caseRes.data);
        this.customers.set(customers.data ?? []);
        const teamOptions: ILawyerOption[] = TEAM_MEMBERS
          .filter((m) => m.isLawyer)
          .map((m) => ({ id: `team:${m.name_en}`, name: m.name_ar, email: m.role_ar }));
        this.lawyers.set([...(lawyers.data ?? []), ...teamOptions]);
        if (reportId) {
          this.loadExisting(reportId);
        } else {
          this.Form.patchValue({ clientName: caseRes.data.customer?.fullName ?? '', agencyNumber: caseRes.data.customer?.agencyNumber ?? '' }, { emitEvent: false });
          this.loading.set(false);
          this.saveStatus.set('idle');
        }
      },
      error: () => this.loading.set(false),
    });
  }

  private patchReport(r: IFieldVisitReport) {
    this.loadedReport.set(r);
    this.reportId.set(r.id);
    this.skipNextDirty = true;
    this.Form.patchValue({
      reviewLawyer:  r.reviewLawyer  ?? '',
      reviewPlace:   r.reviewPlace   ?? '',
      agencyNumber:  r.agencyNumber  ?? this.loadedCase()?.customer?.agencyNumber ?? '',
      clientName:    this.loadedCase()?.customer?.fullName ?? r.clientName ?? '',
      caseNumber:    r.caseNumber    ?? '',
      reviewDate:    r.reviewDate ? new Date(r.reviewDate) : null,
      reportSummary: r.reportSummary ?? '',
    }, { emitEvent: true });
    this.loading.set(false);
    this.saveStatus.set('saved');
  }

  private loadExisting(reportId: string) {
    this.data
      .get<{ data: IFieldVisitReport }>(`field-visit-reports/${reportId}`)
      .subscribe({
        next: (res) => this.patchReport(res.data),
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

  previewData = computed<FieldVisitReportPreviewData>(() => {
    void this.formTick();
    const v = this.Form?.value ?? {};
    return {
      reviewLawyer:  v.reviewLawyer,
      reviewPlace:   v.reviewPlace,
      agencyNumber:  v.agencyNumber,
      clientName:    v.clientName,
      caseNumber:    v.caseNumber,
      reviewDate:    v.reviewDate,
      reportSummary: v.reportSummary,
    };
  });

  save() {
    if (this.loading() || this.saveStatus() === 'saving') return;
    this.saveStatus.set('saving');
    const creating = !this.reportId();
    const report = creating
      ? this.data.post<{ data: IFieldVisitReport }>('field-visit-reports', { caseId: this.caseId() })
      : of({ data: { id: this.reportId() } });
    report.pipe(
      switchMap(response => {
        this.reportId.set(response.data.id);
        return this.data.patch<{ data: IFieldVisitReport }>(
          `field-visit-reports/${this.reportId()}`, this.toPayload(this.Form.getRawValue()),
        );
      }),
      takeUntil(this.destroy$),
    ).subscribe({
      next: response => {
        this.loadedReport.set(response.data);
        this.saveStatus.set('saved');
        if (creating) navigateDashboard(this.router,
          ['/dashboard/content/field-visit-report', this.caseId(), response.data.id], { replaceUrl: true });
      },
      error: () => this.saveStatus.set('error'),
    });
  }

  private toPayload(v: any) {
    return {
      reviewLawyer:  v.reviewLawyer  || null,
      reviewPlace:   v.reviewPlace   || null,
      agencyNumber:  v.agencyNumber  || null,
      clientName:    v.clientName    || null,
      caseNumber:    v.caseNumber    || null,
      reviewDate:    toIsoCalendarDate(v.reviewDate),
      reportSummary: v.reportSummary || null,
    };
  }

  generatePdf() {
    if (!this.reportId()) return;
    this.generating.set(true);
    this.data
      .post<{ data: IFieldVisitReport }>(`field-visit-reports/${this.reportId()}/generate-pdf`, {})
      .subscribe({
        next: (res) => {
          this.loadedReport.set(res.data);
          this.generating.set(false);
          if (res.data.reportUrl) window.open(res.data.reportUrl, '_blank');
        },
        error: () => this.generating.set(false),
      });
  }

  sendToClient(channel: SendChannel) {
    if (!this.reportId()) return;
    this.sending.set(channel);
    this.data
      .post<{ data: IFieldVisitReport }>(`field-visit-reports/${this.reportId()}/send-to-client`, { channel })
      .subscribe({
        next: (res) => { this.loadedReport.set(res.data); this.sending.set(null); },
        error: () => this.sending.set(null),
      });
  }

  print() {
    printReportPreview();
  }

  back() {
    const caseId = this.caseId();
    if (caseId) {
      navigateDashboard(this.router, ['/dashboard/content/field-visit-reports', caseId]);
    } else {
      navigateDashboard(this.router, ['/dashboard/content/client-cases']);
    }
  }
}

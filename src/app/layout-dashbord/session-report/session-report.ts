import { printReportPreview } from '../../core/utils/report-print';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, of, switchMap, takeUntil } from 'rxjs';
import { Data } from '../../core/Servies/data';
import { IDataCase } from '../../core/Models/case.model';
import { IDataSessionReport } from '../../core/Models/session-report.model';
import { SessionReportPreviewData } from './session-report-template/session-report-template';
import { toIsoCalendarDate } from '../../core/utils/date-format';
import { SendChannel } from '../../core/Models/send-channel.model';

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

@Component({
  selector: 'app-session-report',
  standalone: false,
  templateUrl: './session-report.html',
  styleUrl: './session-report.scss',
})
export class SessionReport implements OnInit, OnDestroy {
  /** Phone only: the document preview replaces the form (Figma 1530:42664). */
  readonly phonePreview = signal(false);
  constructor(
    private fb: FormBuilder,
    private data: Data,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  caseId = signal<string>('');
  reportId = signal<string>('');
  loading = signal<boolean>(true);
  saveStatus = signal<SaveStatus>('idle');
  generating = signal<boolean>(false);
  /** Channel of the send in flight, or null when idle. */
  sending = signal<SendChannel | null>(null);
  loadedCase = signal<IDataCase | null>(null);
  loadedReport = signal<IDataSessionReport | null>(null);

  Form!: FormGroup;
  formTick = signal<number>(0);
  private destroy$ = new Subject<void>();
  private skipNextDirty = false;

  ngOnInit() {
    const caseId = this.route.snapshot.paramMap.get('caseId') ?? '';
    const rawReportId = this.route.snapshot.paramMap.get('reportId') ?? '';
    const reportId = rawReportId === 'new' ? '' : rawReportId;
    this.caseId.set(caseId);
    this.buildForm();
    this.bootstrap(caseId, reportId);
    this.wireDirtyTracking();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private buildForm() {
    // Only fields that actually render on the report preview — keep this
    // list in sync with session-report-template.html overlays.
    this.Form = this.fb.group({
      reportNumber: [''],
      courtName: [''],
      courtCircuit: [''],
      caseCharge: [''],
      opponentName: [''],
      caseNumber: [''],
      caseData: [''],
      sessionOrdinal: [''],
      sessionDate: [null],
      sessionTime: [null],
      hijriDate: [null],
      sessionSummary: [''],
      closingNote: [''],
    });
  }

  /**
   * Loads the case for pre-fill, then either:
   * - fetches the existing session report by id (edit mode), or
   * - leaves the form local until the user explicitly saves a new report.
   */
  private bootstrap(caseId: string, reportId: string) {
    this.loading.set(true);
    this.data.get<{ data: IDataCase }>(`cases/${caseId}`).subscribe({
      next: (caseRes) => {
        this.loadedCase.set(caseRes.data);
        if (reportId) {
          this.loadExisting(reportId);
        } else {
          const params = this.route.snapshot.queryParamMap;
          const day = params?.get('sessionDate');
          const validDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(new Date(day + 'T12:00:00').getTime());
          if (validDay) {
            this.Form.patchValue({
              sessionDate: new Date(day + 'T12:00:00'),
              sessionTime: this.parseTimeString(params.get('sessionTime')),
              hijriDate: params.get('hijriDate') ?? caseRes.data.sessionHijriDate ?? null,
            });
          }
          this.loading.set(false);
          this.saveStatus.set('idle');
        }
      },
      error: () => this.loading.set(false),
    });
  }

  private loadExisting(reportId: string) {
    this.data
      .get<{ data: IDataSessionReport }>(`session-reports/${reportId}`)
      .subscribe({
        next: (reportRes) => {
          const r = reportRes.data;
          this.loadedReport.set(r);
          this.reportId.set(r.id);
          this.skipNextDirty = true;
          this.Form.patchValue(
            {
              reportNumber: r.reportNumber ?? '',
              courtName: r.courtName ?? '',
              courtCircuit: r.courtCircuit ?? '',
              caseCharge: r.caseCharge ?? '',
              opponentName: r.opponentName ?? '',
              caseNumber: r.caseNumber ?? '',
              caseData: r.caseData ?? '',
              sessionOrdinal: r.sessionOrdinal ?? '',
              sessionDate: r.sessionDate ? new Date(r.sessionDate) : null,
              sessionTime: this.parseTimeString(r.sessionTime),
              hijriDate: r.hijriDate ?? null,
              sessionSummary: r.sessionSummary ?? '',
              closingNote: r.closingNote ?? '',
            },
            { emitEvent: true },
          );
          this.loading.set(false);
          this.saveStatus.set('saved');
        },
        error: () => this.loading.set(false),
      });
  }

  private wireDirtyTracking() {
    this.Form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.formTick.update((n) => n + 1);
      if (this.skipNextDirty) {
        this.skipNextDirty = false;
        return;
      }
      if (this.loading()) return;
      this.saveStatus.set('unsaved');
    });
  }

  previewData = computed<SessionReportPreviewData>(() => {
    void this.formTick();
    const v = this.Form?.value ?? {};
    const c = this.loadedCase();
    return {
      id: this.reportId(),
      reportNumber: v.reportNumber,
      customerName: c?.customer?.fullName ?? '',
      customerPhone: c?.customer?.phone ?? '',
      caseType: c?.caseType ?? null,
      preferredLawyerName: c?.preferredLawyer?.name ?? '',

      courtName: v.courtName,
      courtCircuit: v.courtCircuit,
      caseCharge: v.caseCharge,
      opponentName: v.opponentName,
      caseNumber: v.caseNumber,
      caseData: v.caseData,
      sessionOrdinal: v.sessionOrdinal,
      sessionDate: v.sessionDate,
      sessionTime: this.formatTime(v.sessionTime) ?? '',
      hijriDate: v.hijriDate ?? '',
      sessionSummary: v.sessionSummary,
      closingNote: v.closingNote,
    };
  });

  save() {
    if (this.loading() || this.saveStatus() === 'saving') return;
    this.saveStatus.set('saving');
    const creating = !this.reportId();
    const report = creating
      ? this.data.post<{ data: IDataSessionReport }>('session-reports', { caseId: this.caseId() })
      : of({ data: { id: this.reportId() } });
    report.pipe(
      switchMap(response => {
        this.reportId.set(response.data.id);
        return this.data.patch<{ data: IDataSessionReport }>(
          `session-reports/${this.reportId()}`, this.toPayload(this.Form.value),
        );
      }),
      takeUntil(this.destroy$),
    ).subscribe({
      next: response => {
        this.loadedReport.set(response.data);
        this.saveStatus.set('saved');
        if (creating) navigateDashboard(this.router,
          ['/dashboard/content/session-report', this.caseId(), response.data.id], { replaceUrl: true });
      },
      error: () => this.saveStatus.set('error'),
    });
  }

  private toPayload(v: any) {
    return {
      reportNumber: v.reportNumber || null,
      sessionDate: toIsoCalendarDate(v.sessionDate),
      sessionSummary: v.sessionSummary || null,
      courtName: v.courtName || null,
      courtCircuit: v.courtCircuit || null,
      caseCharge: v.caseCharge || null,
      opponentName: v.opponentName || null,
      caseNumber: v.caseNumber || null,
      caseData: v.caseData || null,
      sessionOrdinal: v.sessionOrdinal || null,
      sessionTime: this.formatTime(v.sessionTime),
      hijriDate: v.hijriDate || null,
      closingNote: v.closingNote || null,
    };
  }

  private parseTimeString(s: string | null | undefined): Date | null {
    if (!s) return null;
    const m = s.match(/(\d{1,2}):(\d{2})\s*(AM|PM|ص|م)?/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const period = (m[3] || '').toUpperCase();
    if (period === 'PM' || period === 'م') { if (h < 12) h += 12; }
    else if (period === 'AM' || period === 'ص') { if (h === 12) h = 0; }
    const d = new Date();
    d.setHours(h, min, 0, 0);
    return d;
  }

  private formatTime(v: any): string | null {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    if (isNaN(d.getTime())) return null;
    let h = d.getHours();
    const min = d.getMinutes();
    const period = h >= 12 ? 'م' : 'ص';
    h = h % 12 || 12;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
  }

  generatePdf() {
    if (!this.reportId()) return;
    this.generating.set(true);
    this.data
      .post<{ data: IDataSessionReport }>(
        `session-reports/${this.reportId()}/generate-pdf`,
        {},
      )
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
      .post<{ data: IDataSessionReport }>(
        `session-reports/${this.reportId()}/send-to-client`,
        { channel },
      )
      .subscribe({
        next: (res) => {
          this.loadedReport.set(res.data);
          this.sending.set(null);
        },
        error: () => this.sending.set(null),
      });
  }

  print() {
    printReportPreview();
  }

  back() {
    const caseId = this.caseId();
    if (caseId) {
      navigateDashboard(this.router, ['/dashboard/content/session-reports', caseId]);
    } else {
      navigateDashboard(this.router, ['/dashboard/content/client-cases']);
    }
  }
}

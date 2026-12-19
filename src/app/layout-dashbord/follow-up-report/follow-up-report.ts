import { prepareReportPrintCover } from '../../core/utils/report-print';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Data } from '../../core/Servies/data';
import { Auth } from '../../core/Servies/auth';
import { IDataCase } from '../../core/Models/case.model';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';

interface FollowUpReportRow {
  id: string; caseId: string; content: string; createdAt: string; createdById: string;
  attachment: { id: string; url: string; fileName: string; mimeType: string } | null;
  createdBy: { id: string; name: string };
}

@Component({ selector: 'app-follow-up-report', standalone: false, templateUrl: './follow-up-report.html', styleUrl: './follow-up-report.scss' })
export class FollowUpReport implements OnInit {
  private readonly api = inject(Data);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  readonly editable = signal(!this.route.snapshot.paramMap.get('reportId'));
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly caseId = this.route.snapshot.paramMap.get('caseId') ?? '';
  readonly reportId = signal(this.route.snapshot.paramMap.get('reportId') ?? '');
  readonly form = inject(FormBuilder).nonNullable.group({ content: ['', [Validators.required, Validators.maxLength(20000)]] });
  readonly caseData = signal<IDataCase | null>(null);
  readonly attachment = signal<FollowUpReportRow['attachment']>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly uploading = signal(false);
  readonly sending = signal(false);
  readonly exporting = signal(false);
  readonly failed = signal(false);
  readonly saved = signal(false);
  readonly fileError = signal(false);

  ngOnInit() {
    this.loadCase();
    if (this.reportId()) this.loadReport();
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.saved.set(false));
  }

  private loadCase() {
    this.api.get<{ data: IDataCase }>(`cases/${this.caseId}`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => { this.caseData.set(response.data); this.loading.set(false); },
      error: () => { this.failed.set(true); this.loading.set(false); },
    });
  }

  private loadReport() {
    this.api.get<{ data: FollowUpReportRow }>(`follow-up-reports/${this.reportId()}`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => this.applyReport(response.data),
      error: () => this.failed.set(true),
    });
  }

  private applyReport(report: FollowUpReportRow) {
    if (report.caseId !== this.caseId) { this.failed.set(true); return; }
    this.form.patchValue({ content: report.content });
    this.attachment.set(report.attachment);
    const currentUser = this.auth.currentUser();
    this.editable.set(['ADMIN', 'MODERATOR'].includes(currentUser?.role) || currentUser?.id === report.createdById);
    if (!this.editable()) this.form.disable();
  }

  save() {
    if (!this.editable() || this.saving() || this.uploading()) return;
    const content = this.form.getRawValue().content.trim();
    if (this.form.invalid || !content) { this.form.markAllAsTouched(); return; }
    this.saving.set(true); this.failed.set(false);
    const payload = { caseId: this.caseId, content, attachmentId: this.attachment()?.id ?? null };
    const request = this.reportId()
      ? this.api.patch<{ data: FollowUpReportRow }>(`follow-up-reports/${this.reportId()}`, payload)
      : this.api.post<{ data: FollowUpReportRow }>('follow-up-reports', payload);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => this.markSaved(response.data.id), error: () => { this.saving.set(false); this.failed.set(true); },
    });
  }

  private markSaved(reportId: string) {
    this.reportId.set(reportId);
    this.saving.set(false);
    this.saved.set(true);
    this.form.markAsPristine();
    navigateDashboard(this.router, ['/dashboard/content/follow-up-report', this.caseId, reportId], { replaceUrl: true });
  }

  upload(event: Event) {
    if (!this.editable()) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file) return;
    this.fileError.set(false);
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5 * 1024 * 1024) { this.fileError.set(true); return; }
    this.uploadAttachment(file);
  }

  private uploadAttachment(file: File) {
    const uploadBody = new FormData();
    uploadBody.append('file', file);
    this.uploading.set(true);
    this.api.post<{ data: NonNullable<FollowUpReportRow['attachment']> }>(`attachments/case/${this.caseId}`, uploadBody).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => { this.attachment.set(response.data); this.uploading.set(false); this.form.markAsDirty(); this.saved.set(false); },
      error: () => { this.uploading.set(false); this.failed.set(true); },
    });
  }

  removeAttachment() { if (!this.editable()) return; this.attachment.set(null); this.form.markAsDirty(); this.saved.set(false); }
  back() { navigateDashboard(this.router, ['/dashboard/content/client-cases', this.caseId], { queryParams: { tab: 'follow-ups' } }); }
  download() {
    if (!this.reportId() || this.form.dirty) return;
    this.exporting.set(true);
    this.api.getFile(`follow-up-reports/${this.reportId()}/pdf`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob); const link = document.createElement('a');
        link.href = url; link.download = `follow-up-${this.reportId()}.pdf`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000); this.exporting.set(false);
      }, error: () => { this.exporting.set(false); this.failed.set(true); },
    });
  }
  send(channel: 'email' | 'whatsapp') {
    if (!this.reportId() || this.form.dirty || this.sending()) return;
    this.sending.set(true);
    this.api.post(`follow-up-reports/${this.reportId()}/send`, { channel }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.sending.set(false), error: () => { this.sending.set(false); this.failed.set(true); },
    });
  }
  async print() {
    await prepareReportPrintCover('.preview-panel');
    window.print();
  }
}

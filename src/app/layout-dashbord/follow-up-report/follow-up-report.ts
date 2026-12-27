import { prepareReportPrintCover } from '../../core/utils/report-print';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Data } from '../../core/Servies/data';
import { Auth } from '../../core/Servies/auth';
import { IDataCase } from '../../core/Models/case.model';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Subscription } from 'rxjs';

interface ImagePlacement { attachmentX: number; attachmentY: number; attachmentWidth: number; attachmentHeight: number; }
const DEFAULT_PLACEMENT: ImagePlacement = { attachmentX: .6, attachmentY: .45, attachmentWidth: .28, attachmentHeight: .1 };

interface FollowUpReportRow extends ImagePlacement {
  id: string; caseId: string; content: string; createdAt: string; createdById: string;
  attachment: { id: string; url: string; fileName: string; mimeType: string } | null;
  createdBy: { id: string; name: string };
}

@Component({ selector: 'app-follow-up-report', standalone: false, templateUrl: './follow-up-report.html', styleUrl: './follow-up-report.scss' })
export class FollowUpReport implements OnInit {
  /** Phone only: the document preview replaces the form (Figma 1530:42664). */
  readonly phonePreview = signal(false);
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
  readonly imageUrl = signal('');
  readonly imageLoading = signal(false);
  readonly imageFailed = signal(false);
  readonly placement = signal<ImagePlacement>({ ...DEFAULT_PLACEMENT });
  private imageRequest?: Subscription;
  private stopPointer?: () => void;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly uploading = signal(false);
  readonly sending = signal(false);
  readonly exporting = signal(false);
  readonly failed = signal(false);
  readonly saved = signal(false);
  readonly fileError = signal(false);

  ngOnInit() {
    this.destroyRef.onDestroy(() => { this.stopPointer?.(); this.imageRequest?.unsubscribe(); this.setImageUrl(''); });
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
    this.placement.set({ attachmentX: report.attachmentX ?? .6, attachmentY: report.attachmentY ?? .45,
      attachmentWidth: report.attachmentWidth ?? .28, attachmentHeight: report.attachmentHeight ?? .1 });
    this.loadImage();
    const currentUser = this.auth.currentUser();
    this.editable.set(['ADMIN', 'MODERATOR'].includes(currentUser?.role) || currentUser?.id === report.createdById);
    if (!this.editable()) this.form.disable();
  }

  save() {
    if (!this.editable() || this.saving() || this.uploading()) return;
    const content = this.form.getRawValue().content.trim();
    if (this.form.invalid || !content) { this.form.markAllAsTouched(); return; }
    this.saving.set(true); this.failed.set(false);
    const payload = { caseId: this.caseId, content, attachmentId: this.attachment()?.id ?? null, ...this.placement() };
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
    if (!this.editable() || this.saving() || this.uploading()) return;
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
      next: response => {
        this.imageRequest?.unsubscribe();
        this.attachment.set(response.data); this.placement.set({ ...DEFAULT_PLACEMENT });
        this.setImageUrl(URL.createObjectURL(file)); this.imageLoading.set(false); this.imageFailed.set(false);
        this.uploading.set(false); this.form.markAsDirty(); this.saved.set(false);
      },
      error: () => { this.uploading.set(false); this.failed.set(true); },
    });
  }

  removeAttachment() {
    if (!this.editable() || this.saving() || this.uploading()) return;
    this.stopPointer?.(); this.imageRequest?.unsubscribe(); this.setImageUrl(''); this.attachment.set(null);
    this.imageLoading.set(false); this.imageFailed.set(false); this.form.markAsDirty(); this.saved.set(false);
  }

  private setImageUrl(url: string) {
    const previous = this.imageUrl();
    this.imageUrl.set(url);
    if (previous) URL.revokeObjectURL(previous);
  }

  loadImage() {
    this.imageRequest?.unsubscribe(); this.setImageUrl(''); this.imageFailed.set(false);
    const file = this.attachment();
    if (!file) return;
    this.imageLoading.set(true);
    this.imageRequest = this.api.getFile(`attachments/${file.id}/image`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { this.setImageUrl(URL.createObjectURL(blob)); this.imageLoading.set(false); },
      error: () => { this.imageLoading.set(false); this.imageFailed.set(true); },
    });
  }

  startImagePointer(event: PointerEvent, page: HTMLElement, resize = false) {
    if (!this.editable() || this.saving() || event.button !== 0) return;
    event.preventDefault(); event.stopPropagation(); this.stopPointer?.();
    const rect = page.getBoundingClientRect();
    const start = { ...this.placement() }; const x = event.clientX; const y = event.clientY;
    const pointerId = event.pointerId;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dx = (e.clientX - x) / rect.width; const dy = (e.clientY - y) / rect.height;
      if (resize) {
        const ratio = start.attachmentHeight / start.attachmentWidth;
        const width = Math.max(.02 / Math.min(1, ratio), Math.min(start.attachmentWidth + dx,
          1 - start.attachmentX, (1 - start.attachmentY) / ratio));
        this.updatePlacement({ ...start, attachmentWidth: width, attachmentHeight: width * ratio });
      } else {
        this.updatePlacement({ ...start, attachmentX: Math.max(0, Math.min(1 - start.attachmentWidth, start.attachmentX + dx)),
          attachmentY: Math.max(0, Math.min(1 - start.attachmentHeight, start.attachmentY + dy)) });
      }
    };
    const up = (e: PointerEvent) => { if (e.pointerId === pointerId) this.stopPointer?.(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    this.stopPointer = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up); this.stopPointer = undefined;
    };
  }

  imageKey(event: KeyboardEvent) {
    if (!this.editable() || this.saving() || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const p = this.placement(); const step = event.shiftKey ? .02 : .005;
    this.updatePlacement({ ...p,
      attachmentX: Math.max(0, Math.min(1 - p.attachmentWidth, p.attachmentX + (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0))),
      attachmentY: Math.max(0, Math.min(1 - p.attachmentHeight, p.attachmentY + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0))),
    });
  }

  private updatePlacement(placement: ImagePlacement) {
    this.placement.set(placement); this.form.markAsDirty(); this.saved.set(false);
  }
  back() { navigateDashboard(this.router, ['/dashboard/content/client-cases', this.caseId], { queryParams: { tab: 'follow-ups' } }); }
  download() {
    if (!this.reportId() || this.form.dirty) return;
    this.exporting.set(true);
    this.api.getFile(`follow-up-reports/${this.reportId()}/pdf`).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob); const link = document.createElement('a');
        link.href = url; link.download = `تقرير متابعة دورية.pdf`; link.click();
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
    if (this.attachment() && (!this.imageUrl() || this.imageLoading() || this.imageFailed())) return;
    const image = document.querySelector<HTMLImageElement>('.placed-image img');
    if (image) {
      try { await image.decode(); } catch { this.imageFailed.set(true); return; }
    }
    await prepareReportPrintCover('.preview-panel');
    window.print();
  }
}

import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { IDataCustomer } from '../../../core/Models/customers.model';
import {
  ISigningDocument,
  SIGNING_ACCEPT,
  SIGNING_CHANNELS,
  SigningChannel,
  fileSizeLabel,
  fileTypeLabel,
  signingStatus,
} from '../../../core/Models/signing-document.model';
import { Data } from '../../../core/Servies/data';
import { navigateDashboard } from '../../../core/utils/dashboard-navigation';
import { PreviewPage, renderPdfPages } from '../../../core/utils/pdf-preview';

type Version = 'original' | 'signed';

const SEND_COPY: Record<SigningChannel, { action: string; hint: string; caption: string }> = {
  WHATSAPP: { action: 'إرسال عبر واتساب', hint: 'سيتم إرسال المستند إلى رقم العميل المسجل', caption: 'إرسال مباشرة إلى العميل' },
  EMAIL: { action: 'إرسال بالبريد الإلكتروني', hint: 'سيتم إرسال المستند إلى بريد العميل المسجل', caption: 'إرسال إلى بريد العميل' },
  DOWNLOAD: { action: 'تنزيل PDF', hint: 'سيتم تنزيل نسخة من المستند على جهازك', caption: 'حفظ نسخة على الجهاز' },
};

/**
 * Upload a document, send it to the client and record the signed copy —
 * Figma 574:11032 (first upload), 572:10623 (prepare and send), 574:10904 /
 * 574:10968 (email / download), 578:11709 (signed copy pop-up), 578:11771 (received).
 */
@Component({
  selector: 'app-signing-document-editor',
  standalone: false,
  templateUrl: './signing-document-editor.html',
  styleUrl: './signing-document-editor.scss',
})
export class SigningDocumentEditor implements OnInit {
  private readonly data = inject(Data);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly accept = SIGNING_ACCEPT;
  readonly channels = SIGNING_CHANNELS.map((c) => ({ ...c, caption: SEND_COPY[c.value].caption }));

  readonly doc = signal<ISigningDocument | null>(null);
  readonly customers = signal<{ id: string; label: string }[]>([]);
  readonly customerId = signal<string | null>(null);
  readonly channel = signal<SigningChannel>('WHATSAPP');
  readonly pages = signal<PreviewPage[]>([]);
  readonly previewState = signal<'empty' | 'loading' | 'ready' | 'unsupported' | 'failed'>('empty');
  readonly busy = signal(false);
  readonly signedDialog = signal(false);
  readonly signedFile = signal<File | null>(null);

  /** The original picked on the "new" page before a client is chosen. */
  private readonly draft = signal<File | null>(null);

  readonly isNew = computed(() => !this.doc());
  readonly status = computed(() => (this.doc() ? signingStatus(this.doc()!) : null));
  readonly sendCopy = computed(() => SEND_COPY[this.channel()]);
  readonly fileType = computed(() => fileTypeLabel(this.doc()?.originalName ?? ''));
  readonly original = computed(() => {
    const doc = this.doc();
    const file = this.draft();
    if (doc) return { name: doc.originalName, meta: `${fileTypeLabel(doc.originalName)} · ${fileSizeLabel(doc.originalSize)}` };
    return file ? { name: file.name, meta: `${fileTypeLabel(file.name)} · ${fileSizeLabel(file.size)}` } : null;
  });

  ngOnInit(): void {
    this.data.get<{ data: IDataCustomer[] }>('customers').subscribe((res) =>
      this.customers.set((res.data ?? []).map((c) => ({ id: c.id, label: c.phone ? `${c.fullName} — ${c.phone}` : c.fullName }))),
    );
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.load(id);
  }

  private load(id: string): void {
    this.data.get<{ data: ISigningDocument }>(`signing-documents/${id}`).subscribe((res) => {
      this.doc.set(res.data);
      this.customerId.set(res.data.customer.id);
      this.previewStored(res.data);
    });
  }

  // ── Original ─────────────────────────────────────────────────────────────
  onOriginalPicked(event: Event): void {
    const file = this.takeFile(event);
    if (!file) return;
    const doc = this.doc();
    if (doc) {
      this.sendFile(`signing-documents/${doc.id}/original`, file, 'put').then((updated) => updated && this.previewStored(updated));
    } else {
      this.draft.set(file);
      this.preview(file, file.type);
      this.createWhenReady();
    }
  }

  onCustomerChosen(id: string | null): void {
    this.customerId.set(id);
    this.createWhenReady();
  }

  /** A new document is saved as soon as it has both a file and a client. */
  private async createWhenReady(): Promise<void> {
    const file = this.draft();
    const customerId = this.customerId();
    if (!file || !customerId || this.busy()) return;
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('customerId', customerId);
    const created = await this.run(() => this.data.post<{ data: ISigningDocument }>('signing-documents', form));
    if (!created) return;
    this.draft.set(null);
    this.doc.set(created.data);
    navigateDashboard(this.router, ['/dashboard/content/document-signer', created.data.id], { replaceUrl: true });
  }

  // ── Signed copy ──────────────────────────────────────────────────────────
  openSignedDialog(): void {
    this.signedFile.set(null);
    this.signedDialog.set(true);
  }

  onSignedPicked(event: Event): void {
    this.signedFile.set(this.takeFile(event));
  }

  saveSigned(): void {
    const file = this.signedFile();
    const doc = this.doc();
    if (!file || !doc) return;
    this.sendFile(`signing-documents/${doc.id}/signed`, file, 'post').then((updated) => updated && this.signedDialog.set(false));
  }

  // ── Send / download ──────────────────────────────────────────────────────
  async send(): Promise<void> {
    const doc = this.doc();
    if (!doc) return;
    if (this.channel() === 'DOWNLOAD') await this.download('original');
    const channel = this.channel().toLowerCase();
    const res = await this.run(() => this.data.post<{ data: ISigningDocument }>(`signing-documents/${doc.id}/send`, { channel }));
    if (res) this.doc.set(res.data);
  }

  async download(version: Version): Promise<void> {
    const doc = this.doc();
    if (!doc) return;
    const blob = await firstValueFrom(this.data.getFile(this.fileUrl(doc.id, version)));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = (version === 'signed' ? doc.signedName : doc.originalName) ?? 'document';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  back(): void {
    navigateDashboard(this.router, ['/dashboard/content/document-signer']);
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  /** Uploads a file to the document and keeps the returned record; null when it failed. */
  private async sendFile(endpoint: string, file: File, method: 'post' | 'put'): Promise<ISigningDocument | null> {
    const form = new FormData();
    form.append('file', file, file.name);
    const res = await this.run(() => this.data[method]<{ data: ISigningDocument }>(endpoint, form));
    if (res) this.doc.set(res.data);
    return res?.data ?? null;
  }

  /** Runs a request with the busy flag; resolves to null when it fails (the interceptor shows the error). */
  private async run<T>(request: () => Observable<T>): Promise<T | null> {
    this.busy.set(true);
    try {
      return await firstValueFrom(request());
    } catch {
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  private previewStored(doc: ISigningDocument): void {
    this.previewState.set('loading');
    this.data.getFile(this.fileUrl(doc.id, 'original')).subscribe({
      next: (blob) => this.preview(blob, doc.originalMime),
      error: () => this.previewState.set('failed'),
    });
  }

  private async preview(blob: Blob, mime: string): Promise<void> {
    this.pages.set([]);
    if (mime === 'application/pdf') {
      this.previewState.set('loading');
      try {
        this.pages.set(await renderPdfPages(await blob.arrayBuffer()));
        this.previewState.set('ready');
      } catch {
        this.previewState.set('failed');
      }
    } else if (mime.startsWith('image/')) {
      this.pages.set([{ src: URL.createObjectURL(blob), width: 0, height: 0 }]);
      this.previewState.set('ready');
    } else {
      this.previewState.set('unsupported');
    }
  }

  private fileUrl(id: string, version: Version): string {
    return `signing-documents/${id}/file?version=${version}`;
  }

  private takeFile(event: Event): File | null {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    return file;
  }
}

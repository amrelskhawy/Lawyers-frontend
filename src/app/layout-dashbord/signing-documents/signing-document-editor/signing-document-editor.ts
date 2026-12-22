import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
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
import {
  PlacedSignature,
  groupSignaturesByPage,
  loadHtmlImage,
  readAsDataUrl,
  dataUrlToBlob,
  stampImage,
  stampPdf,
} from '../../../core/utils/signature-stamp';

type Version = 'original' | 'signed';

/** A signature saved on the server, reusable across documents. */
interface SavedSignature {
  id: string;
  dataUrl: string;
  fileName: string;
}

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
export class SigningDocumentEditor implements OnInit, OnDestroy {
  private readonly data = inject(Data);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly accept = SIGNING_ACCEPT;
  readonly channels = SIGNING_CHANNELS.map((c) => ({ ...c, caption: SEND_COPY[c.value].caption }));

  readonly doc = signal<ISigningDocument | null>(null);
  readonly customers = signal<{ id: string; label: string }[]>([]);
  readonly customerId = signal<string | null>(null);
  readonly channel = signal<SigningChannel>('WHATSAPP');
  readonly fileName = signal('');
  readonly pages = signal<PreviewPage[]>([]);
  readonly previewState = signal<'empty' | 'loading' | 'ready' | 'unsupported' | 'failed'>('empty');
  readonly busy = signal(false);
  readonly signedDialog = signal(false);
  readonly signedFile = signal<File | null>(null);

  // ── Signatures placed on the pages ─────────────────────────────────────
  readonly savedSignatures = signal<SavedSignature[]>([]);
  readonly activeSignature = signal<string>('');
  readonly placed = signal<PlacedSignature[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly signaturesByPage = computed(() => groupSignaturesByPage(this.placed()));
  readonly signError = signal<string>('');
  private activeAspect = 1;
  private nextSignatureId = 1;
  /** Bytes of the displayed version, so later stamps retain earlier saved ones. */
  private originalBytes: Uint8Array | null = null;
  private previewVersion: Version = 'original';
  private dragCleanup: (() => void) | null = null;
  /** One object URL per signature image, so the browser decodes each image once, not once per page. */
  private readonly displayUrls = new Map<string, string>();

  /** The original picked on the "new" page before a client is chosen. */
  private readonly draft = signal<File | null>(null);

  readonly isNew = computed(() => !this.doc());
  /** Local downloads need a saved document; delivery also needs a client. */
  readonly canSend = computed(() => !!this.doc() && (this.channel() === 'DOWNLOAD' || !!this.doc()?.customer));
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
    this.loadSignatures();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.load(id);
  }

  ngOnDestroy(): void {
    this.dragCleanup?.();
    this.displayUrls.forEach((url) => URL.revokeObjectURL(url));
  }

  signatureUrl(src: string): string {
    let url = this.displayUrls.get(src);
    if (!url) {
      url = URL.createObjectURL(dataUrlToBlob(src));
      this.displayUrls.set(src, url);
    }
    return url;
  }

  private load(id: string): void {
    this.data.get<{ data: ISigningDocument }>(`signing-documents/${id}`).subscribe((res) => {
      this.doc.set(res.data);
      this.customerId.set(res.data.customer?.id ?? null);
      this.previewStored(res.data);
    });
  }

  // ── Original ─────────────────────────────────────────────────────────────
  onOriginalPicked(event: Event): void {
    const file = this.takeFile(event);
    if (!file) return;
    const doc = this.doc();
    if (doc) {
      this.sendFile(`signing-documents/${doc.id}/original`, file, 'put').then((updated) => updated && this.previewStored(updated, 'original'));
    } else {
      this.draft.set(file);
      this.preview(file, file.type);
      this.createWhenReady();
    }
  }

  /** Chooses the client: a saved document is assigned to them; otherwise the choice waits for the file. */
  async onCustomerChosen(id: string | null): Promise<void> {
    this.customerId.set(id);
    const doc = this.doc();
    if (!doc) {
      this.createWhenReady();
      return;
    }
    if (!id || doc.customer?.id === id) return;
    const res = await this.run(() => this.data.patch<{ data: ISigningDocument }>(`signing-documents/${doc.id}/customer`, { customerId: id }));
    if (res) this.doc.set(res.data);
  }

  /** A new document is saved as soon as it has a file; the client can be chosen before or after. */
  private async createWhenReady(): Promise<void> {
    const file = this.draft();
    const customerId = this.customerId();
    if (!file || this.busy()) return;
    const form = new FormData();
    form.append('file', file, file.name);
    if (customerId) form.append('customerId', customerId);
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
    this.sendFile(`signing-documents/${doc.id}/signed`, file, 'post').then((updated) => {
      if (updated) {
        this.signedDialog.set(false);
        this.previewStored(updated);
      }
    });
  }

  // ── Signatures: saved list, placement, drag and resize ───────────────────
  private loadSignatures(): void {
    this.data.get<{ data: SavedSignature[] }>('signatures').subscribe((res) => this.savedSignatures.set(res.data ?? []));
  }

  /** Uploads a new signature image, keeps it on the server for reuse and makes it the active one. */
  async onSignatureSelected(event: Event): Promise<void> {
    const file = this.takeFile(event);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.signError.set('ملف التوقيع يجب أن يكون صورة');
      return;
    }
    const src = await readAsDataUrl(file);
    await this.activateSignature(src);
    const form = new FormData();
    form.append('file', file, file.name);
    const res = await this.run(() => this.data.post<{ data: SavedSignature }>('signatures', form));
    if (res?.data?.id) {
      this.savedSignatures.update((list) => [{ id: res.data.id, dataUrl: src, fileName: file.name }, ...list]);
    }
  }

  async selectSavedSignature(sig: SavedSignature): Promise<void> {
    await this.activateSignature(sig.dataUrl);
  }

  deleteSavedSignature(sig: SavedSignature, event: Event): void {
    event.stopPropagation();
    this.data.delete(`signatures/${sig.id}`).subscribe({
      next: () => this.savedSignatures.update((list) => list.filter((s) => s.id !== sig.id)),
      error: () => {},
    });
  }

  private async activateSignature(src: string): Promise<void> {
    const img = await loadHtmlImage(src);
    this.activeAspect = img.naturalHeight / img.naturalWidth || 1;
    this.activeSignature.set(src);
  }

  /** Places the active signature centred on the clicked point of a page. */
  addSignatureAt(event: MouseEvent, pageIndex: number, wrapper: HTMLElement): void {
    const src = this.activeSignature();
    if (!src) return;
    const rect = wrapper.getBoundingClientRect();
    const wFrac = 0.25;
    const hFrac = wFrac * this.activeAspect * (rect.width / rect.height);
    const sig: PlacedSignature = {
      id: this.nextSignatureId++,
      pageIndex,
      src,
      wFrac,
      xFrac: clamp((event.clientX - rect.left) / rect.width - wFrac / 2, 0, 1 - wFrac),
      yFrac: clamp((event.clientY - rect.top) / rect.height - hFrac / 2, 0, 1 - hFrac),
      aspect: this.activeAspect,
    };
    this.placed.update((list) => [...list, sig]);
    this.selectedId.set(sig.id);
  }

  /** Copies a placed signature to every other page at the same spot, skipping pages that already have it. */
  applyToAllPages(sig: PlacedSignature): void {
    const taken = new Set(this.placed().map((s) => `${s.pageIndex}|${s.src}|${s.xFrac}|${s.yFrac}`));
    const additions: PlacedSignature[] = [];
    for (let page = 0; page < this.pages().length; page++) {
      if (taken.has(`${page}|${sig.src}|${sig.xFrac}|${sig.yFrac}`)) continue;
      additions.push({ ...sig, id: this.nextSignatureId++, pageIndex: page });
    }
    this.placed.update((list) => [...list, ...additions]);
  }

  removeSignature(id: number): void {
    this.placed.update((list) => list.filter((s) => s.id !== id));
    if (this.selectedId() === id) this.selectedId.set(null);
  }

  select(id: number | null): void {
    this.selectedId.set(id);
  }

  /** Signature height as a fraction of its page height. */
  heightFrac(sig: PlacedSignature, page: PreviewPage): number {
    return page.height ? (sig.wFrac * page.width * sig.aspect) / page.height : 0;
  }

  startDrag(event: PointerEvent, sig: PlacedSignature, wrapper: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectedId.set(sig.id);
    const rect = wrapper.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const { xFrac: startXFrac, yFrac: startYFrac } = sig;
    this.trackPointer((e) => {
      const dx = (e.clientX - startX) / rect.width;
      const dy = (e.clientY - startY) / rect.height;
      this.updateSignature(sig.id, (s) => ({
        ...s,
        xFrac: clamp(startXFrac + dx, 0, 1 - s.wFrac),
        yFrac: clamp(startYFrac + dy, 0, 1),
      }));
    });
  }

  startResize(event: PointerEvent, sig: PlacedSignature, wrapper: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectedId.set(sig.id);
    const rect = wrapper.getBoundingClientRect();
    const startX = event.clientX;
    const startW = sig.wFrac;
    this.trackPointer((e) => {
      const dw = (e.clientX - startX) / rect.width;
      this.updateSignature(sig.id, (s) => ({ ...s, wFrac: clamp(startW + dw, 0.05, 1 - s.xFrac) }));
    });
  }

  private trackPointer(move: (e: PointerEvent) => void): void {
    this.dragCleanup?.();
    const up = () => this.dragCleanup?.();
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.dragCleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.dragCleanup = null;
    };
  }

  private updateSignature(id: number, change: (s: PlacedSignature) => PlacedSignature): void {
    this.placed.update((list) => list.map((s) => (s.id === id ? change(s) : s)));
  }

  /** Stamps the placed signatures onto the original and uploads the result as the signed copy. */
  async saveSignedCopy(): Promise<void> {
    const doc = this.doc();
    if (!doc || !this.placed().length || this.busy()) return;
    this.signError.set('');
    this.busy.set(true);
    let file: File;
    try {
      file = await this.buildSignedFile(doc);
    } catch (err) {
      console.error('[signing] stamping failed', err);
      this.signError.set('تعذّر تجهيز النسخة الموقّعة');
      this.busy.set(false);
      return;
    }
    const saved = await this.sendFile(`signing-documents/${doc.id}/signed`, file, 'post');
    if (!saved) {
      this.signError.set('تعذّر حفظ النسخة الموقّعة');
    } else {
      this.previewStored(saved);
    }
  }

  private async buildSignedFile(doc: ISigningDocument): Promise<File> {
    const base = doc.originalName.replace(/\.[^.]+$/, '') || 'document';
    const mime = this.previewVersion === 'signed' ? doc.signedMime : doc.originalMime;
    if (mime === 'application/pdf') {
      const stamped = await stampPdf(await this.originalPdfBytes(doc), this.placed());
      return new File([stamped as BlobPart], this.outputName(`${base}-signed.pdf`), { type: 'application/pdf' });
    }
    const png = await stampImage(this.pages()[0].src, this.placed());
    return new File([png], this.outputName(`${base}-signed.png`), { type: 'image/png' });
  }

  private async originalPdfBytes(doc: ISigningDocument): Promise<Uint8Array> {
    if (this.originalBytes) return this.originalBytes;
    const blob = await firstValueFrom(this.data.getFile(this.fileUrl(doc.id, this.previewVersion)));
    return new Uint8Array(await blob.arrayBuffer());
  }

  // ── Send / download ──────────────────────────────────────────────────────
  async send(): Promise<void> {
    let doc = this.doc();
    if (!doc || !this.canSend() || this.busy()) return;
    if (this.placed().length) {
      await this.saveSignedCopy();
      if (this.signError()) return;
      doc = this.doc();
      if (!doc?.signedName) return;
    }
    if (this.channel() === 'DOWNLOAD') {
      await this.download(doc!.signedName ? 'signed' : 'original');
    }
    const channel = this.channel().toLowerCase();
    const res = await this.run(() => this.data.post<{ data: ISigningDocument }>(`signing-documents/${doc!.id}/send`, { channel, fileName: this.fileName() }));
    if (res) this.doc.set(res.data);
  }

  private outputName(defaultName: string): string {
    const requested = this.fileName().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
    const extension = defaultName.match(/\.[^.]+$/)?.[0] ?? '';
    return requested ? requested.replace(/\.[^.]+$/, '') + extension : defaultName;
  }

  async downloadCurrent(): Promise<void> {
    if (this.busy()) return;
    if (this.placed().length) {
      await this.saveSignedCopy();
      if (this.signError()) return;
    }
    await this.download(this.doc()?.signedName ? 'signed' : 'original');
  }

  async download(version: Version): Promise<void> {
    const doc = this.doc();
    if (!doc) return;
    const blob = await firstValueFrom(this.data.getFile(this.fileUrl(doc.id, version)));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = this.outputName((version === 'signed' ? doc.signedName : doc.originalName) ?? 'document');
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

  private previewStored(doc: ISigningDocument, version: Version = doc.signedName ? 'signed' : 'original'): void {
    this.previewVersion = version;
    this.placed.set([]);
    this.selectedId.set(null);
    this.originalBytes = null;
    this.previewState.set('loading');
    this.data.getFile(this.fileUrl(doc.id, version)).subscribe({
      next: (blob) => this.preview(blob, (version === 'signed' ? doc.signedMime : doc.originalMime) ?? doc.originalMime),
      error: () => this.previewState.set('failed'),
    });
  }

  private async preview(blob: Blob, mime: string): Promise<void> {
    this.pages.set([]);
    this.originalBytes = null;
    if (mime === 'application/pdf') {
      this.previewState.set('loading');
      try {
        const bytes = await blob.arrayBuffer();
        this.originalBytes = new Uint8Array(bytes.slice(0));
        this.pages.set(await renderPdfPages(bytes));
        this.previewState.set('ready');
      } catch {
        this.previewState.set('failed');
      }
    } else if (mime.startsWith('image/')) {
      const src = URL.createObjectURL(blob);
      const img = await loadHtmlImage(src);
      this.pages.set([{ src, width: img.naturalWidth, height: img.naturalHeight }]);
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

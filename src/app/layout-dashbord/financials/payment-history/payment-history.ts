import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, computed, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Data } from '../../../core/Servies/data';
import { IContractPayment, IContractPaymentAttachment, IContractPaymentsSummary } from '../../../core/Models/financials.model';

@Component({ selector: 'app-payment-history', standalone: false, templateUrl: './payment-history.html', styleUrl: './payment-history.scss' })
export class PaymentHistory implements OnChanges, OnDestroy {
  constructor(private data: Data, private sanitizer: DomSanitizer) {}
  @Input() visible = false;
  @Input() contractId: string | null = null;
  @Input() currency = 'SAR';
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() paymentsChanged = new EventEmitter<void>();
  readonly summary = signal<IContractPaymentsSummary | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly recordVisible = signal(false);
  readonly editing = signal<IContractPayment | null>(null);
  readonly viewing = signal<IContractPayment | null>(null);
  readonly attachment = signal<IContractPaymentAttachment | null>(null);
  readonly attachmentUrl = signal<SafeResourceUrl | null>(null);
  readonly search = signal('');
  readonly year = signal('');
  readonly page = signal(1);
  readonly pageSize = signal(10);
  private request?: Subscription;
  readonly ratio = computed(() => { const s = this.summary(); return s?.totalFees ? Math.min(100, s.paidTotal / s.totalFees * 100) : 0; });
  readonly years = computed(() => [...new Set((this.summary()?.payments ?? []).map(p => p.paidAt.slice(0,4)))].sort().reverse());
  readonly rows = computed(() => {
    const s = this.summary();
    if (!s) return [];
    let cumulative = 0;
    const chronological = [...s.payments].sort((a,b) => a.paidAt.localeCompare(b.paidAt) || a.createdAt.localeCompare(b.createdAt));
    return chronological.map(payment => {
      cumulative += Number(payment.amount);
      return { payment, paidTotal: cumulative, remaining: Math.max(0,s.totalFees - cumulative), ratio: s.totalFees > 0 ? Math.min(100,cumulative/s.totalFees*100) : 0 };
    }).reverse().filter(row => (!this.year() || row.payment.paidAt.startsWith(this.year())) && (!this.search() || [row.payment.paidAt, row.payment.note, row.payment.amount].join(' ').toLowerCase().includes(this.search().toLowerCase())));
  });
  readonly pageRows = computed(() => this.rows().slice((this.page()-1)*this.pageSize(),this.page()*this.pageSize()));
  readonly pages = computed(() => Math.max(1,Math.ceil(this.rows().length/this.pageSize())));
  readonly rangeEnd = computed(() => Math.min(this.page()*this.pageSize(),this.rows().length));
  ngOnChanges() { if (this.visible && this.contractId) { this.search.set(''); this.year.set(''); this.page.set(1); this.reload(); } else if (!this.visible) { this.request?.unsubscribe(); this.recordVisible.set(false); this.closeDetails(); } }
  reload() {
    if (!this.contractId) return;
    this.request?.unsubscribe(); this.loading.set(true); this.failed.set(false);
    this.request = this.data.get<{data:IContractPaymentsSummary}>(`lawyer-fees-contracts/${this.contractId}/payments`).subscribe({ next: res => { this.summary.set(res.data); this.loading.set(false); if (this.page() > this.pages()) this.page.set(this.pages()); }, error: () => { this.failed.set(true); this.loading.set(false); } });
  }
  setSearch(value:string) { this.search.set(value); this.page.set(1); }
  setYear(value:string) { this.year.set(value); this.page.set(1); }
  setSize(value:number) { this.pageSize.set(value); this.page.set(1); }
  openRecord(payment: IContractPayment | null = null) { this.editing.set(payment); this.recordVisible.set(true); }
  onSaved() { this.reload(); this.paymentsChanged.emit(); }
  openAttachment(file: IContractPaymentAttachment) {
    // Only web URLs may be embedded as documents.
    let url: URL;
    try { url = new URL(file.url); if (!['https:', 'http:'].includes(url.protocol)) return; } catch { return; }
    const driveHost = ['drive.google.com', 'docs.google.com'].includes(url.hostname);
    const driveId = file.driveFileId || (driveHost ? url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id') : null);
    const previewUrl = driveId && /^[\w-]+$/.test(driveId)
      ? `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`
      : file.mimeType === 'application/pdf' ? file.url : null;
    this.attachmentUrl.set(previewUrl ? this.sanitizer.bypassSecurityTrustResourceUrl(previewUrl) : null);
    this.attachment.set(file);
  }
  closeAttachment() { this.attachment.set(null); this.attachmentUrl.set(null); }
  closeDetails() { this.closeAttachment(); this.viewing.set(null); }
  close() { this.visibleChange.emit(false); }
  ngOnDestroy() { this.request?.unsubscribe(); }
}

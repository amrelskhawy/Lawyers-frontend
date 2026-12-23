import { Component, OnInit, computed, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Data } from '../../core/Servies/data';

/** الحالات المتوقعة (WAAPI docs): queued, sent, delivered, read, failed. */
type WaapiDeliveryStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed';

interface Delivery {
  id: string;
  recipientId: string;
  recipientName: string;
  phone: string;
  status: 'PENDING' | 'SUBMITTED' | 'FAILED';
  messageId: string | null;
  providerStatus: WaapiDeliveryStatus | null;
  failureReason: string | null;
  createdAt: string;
  broadcast: { id: string; label: string; audience: 'USER' | 'CUSTOMER' };
}

@Component({
  selector: 'app-broadcast-history',
  standalone: false,
  templateUrl: './broadcast-history.html',
  styleUrl: './broadcast-history.scss',
})
export class BroadcastHistory implements OnInit {
  rows = signal<Delivery[]>([]);
  total = signal(0);
  loading = signal(false);
  error = signal('');
  /** Phone totals — Figma mobile campaign history. */
  private readonly totals = signal<{ all: number | null; failed: number | null; sent: number | null }>({ all: null, failed: null, sent: null });
  readonly metrics = computed(() => [
    { label: 'إجمالي الرسائل', value: this.totals().all },
    { label: 'فشل الإرسال', value: this.totals().failed },
    { label: 'تم الإرسال', value: this.totals().sent },
  ]);
  page = 1;
  limit = 10;
  readonly broadcastVisible = signal(false);
  readonly min = Math.min;
  search = '';
  status = '';
  audience = '';

  constructor(private data: Data, private route: ActivatedRoute) {}

  ngOnInit() {
    this.audience = this.route.snapshot.queryParamMap.get('audience') ?? '';
    this.load();
    this.loadTotals();
  }

  private loadTotals() {
    const count = (key: 'all' | 'failed' | 'sent', status?: Delivery['status']) =>
      this.data.get<{ meta: { total: number } }>('broadcasts/deliveries', { page: 1, limit: 1, status })
        .subscribe({ next: (response) => this.totals.update((totals) => ({ ...totals, [key]: response.meta?.total ?? 0 })) });
    count('all');
    count('failed', 'FAILED');
    count('sent', 'SUBMITTED');
  }

  resetFilters() {
    this.audience = '';
    this.status = '';
    this.load(true);
  }

  onSent() {
    this.load(true);
    this.loadTotals();
  }

  load(reset = false) {
    if (reset) this.page = 1;
    this.loading.set(true);
    this.error.set('');
    this.data.get<{ data: Delivery[]; meta: { total: number } }>('broadcasts/deliveries', {
      page: this.page,
      limit: this.limit,
      audience: this.audience || undefined,
      status: this.status || undefined,
      search: this.search.trim() || undefined,
    }).subscribe({
      next: (response) => {
        this.rows.set(response.data ?? []);
        this.total.set(response.meta?.total ?? 0);
        this.loading.set(false);
        this.refreshStatuses();
      },
      error: () => {
        this.rows.set([]);
        this.total.set(0);
        this.error.set('تعذر تحميل سجل الرسائل');
        this.loading.set(false);
      },
    });
  }

  /** Re-checks WAAPI for the currently visible "submitted" rows, since a message
   *  accepted at send time can still bounce afterwards without us hearing about it. */
  private refreshStatuses() {
    const messageIds = this.rows()
      .filter((row) => row.status === 'SUBMITTED' && row.messageId)
      .map((row) => row.messageId as string);
    if (!messageIds.length) return;

    this.data
      .post<{ data: { messageId: string; status?: 'FAILED'; providerStatus: WaapiDeliveryStatus }[] }>(
        'broadcasts/deliveries/refresh-status',
        { messageIds },
      )
      .subscribe({
        next: (response) => {
          const updates = new Map((response.data ?? []).map((update) => [update.messageId, update]));
          if (!updates.size) return;
          this.rows.update((rows) =>
            rows.map((row) => {
              const update = row.messageId ? updates.get(row.messageId) : undefined;
              if (!update) return row;
              return {
                ...row,
                status: update.status ?? row.status,
                providerStatus: update.providerStatus,
                failureReason: update.status === 'FAILED' ? 'تعذر تسليم الرسالة' : row.failureReason,
              };
            }),
          );
        },
        error: () => {},
      });
  }

  pageCount() {
    return Math.max(1, Math.ceil(this.total() / this.limit));
  }

  goTo(page: number) {
    if (page < 1 || page > this.pageCount()) return;
    this.page = page;
    this.load();
  }

  changeLimit(limit: number) {
    this.limit = limit;
    this.load(true);
  }

  /** Campaign ids are UUIDs — show the "4b9bf302…926a" form from the design. */
  shortId(id: string) {
    const compact = id.replace(/-/g, '');
    return compact.length > 12 ? `${compact.slice(0, 8)}…${compact.slice(-4)}` : id;
  }

  private static readonly PROVIDER_STATUS_LABELS: Record<WaapiDeliveryStatus, string> = {
    queued: 'في قائمة الانتظار',
    sent: 'أُرسلت',
    delivered: 'تم التسليم',
    read: 'تمت القراءة',
    failed: 'فشل الإرسال',
  };

  /** `SUBMITTED` only means WAAPI accepted the message — show the finer-grained
   *  provider status (queued/sent/delivered/read) once we have it instead of the generic label. */
  statusLabel(row: Delivery) {
    if (row.status === 'SUBMITTED' && row.providerStatus) {
      return BroadcastHistory.PROVIDER_STATUS_LABELS[row.providerStatus] ?? 'قُبلت من واتساب';
    }
    return { PENDING: 'قيد الإرسال', SUBMITTED: 'قُبلت من واتساب', FAILED: 'فشل الإرسال' }[row.status];
  }
}

import { Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Data } from '../../core/Servies/data';

interface Delivery {
  id: string;
  recipientId: string;
  recipientName: string;
  phone: string;
  status: 'PENDING' | 'SUBMITTED' | 'FAILED';
  messageId: string | null;
  providerStatus: string | null;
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
  page = 1;
  limit = 25;
  search = '';
  status = '';
  audience = '';

  constructor(private data: Data, private route: ActivatedRoute) {}

  ngOnInit() {
    this.audience = this.route.snapshot.queryParamMap.get('audience') ?? '';
    this.load();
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
      },
      error: () => {
        this.rows.set([]);
        this.total.set(0);
        this.error.set('تعذر تحميل سجل الرسائل');
        this.loading.set(false);
      },
    });
  }

  changePage(event: { page?: number; rows?: number }) {
    this.page = (event.page ?? 0) + 1;
    this.limit = event.rows ?? this.limit;
    this.load();
  }

  statusLabel(status: Delivery['status']) {
    return { PENDING: 'قيد الإرسال', SUBMITTED: 'قُبلت من واتساب', FAILED: 'فشل الإرسال' }[status];
  }
}

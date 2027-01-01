import { formatHijri } from '../../core/utils/hijri-format';
import { Component, OnInit, TemplateRef, ViewChild, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Data } from '../../core/Servies/data';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { format12h } from '../../core/utils/time-format';
import {
  ISigningDocument,
  SIGNING_CHANNELS,
  SIGNING_FILE_KINDS,
  SigningCounts,
  fileSizeLabel,
  fileTypeLabel,
  signingStatus,
} from '../../core/Models/signing-document.model';
import { IColumn } from '../types/shared';
import { DashboardCrudPage, PageMeta } from '../dashboard-crud-page/dashboard-crud-page';


type StatusTab = '' | 'pending' | 'signed';

/** Documents sent to clients for signature — Figma 557:22458 / 564:9915 / 564:9974. */
@Component({
  selector: 'app-signing-documents',
  standalone: false,
  templateUrl: './signing-documents.html',
  styleUrl: './signing-documents.scss',
})
export class SigningDocuments implements OnInit {
  private readonly data = inject(Data);
  private readonly router = inject(Router);

  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;
  @ViewChild('nameCell', { static: true }) nameCell!: TemplateRef<unknown>;
  @ViewChild('dateCell', { static: true }) dateCell!: TemplateRef<unknown>;
  @ViewChild('channelCell', { static: true }) channelCell!: TemplateRef<unknown>;
  @ViewChild('statusCell', { static: true }) statusCell!: TemplateRef<unknown>;

  readonly channels = SIGNING_CHANNELS;
  readonly kinds = SIGNING_FILE_KINDS;
  readonly columns: IColumn[] = [
    { key: 'اسم المستند', value: 'originalName', minWidth: '201px' },
    { key: 'اسم العميل', value: 'customerName', minWidth: '150px' },
    { key: 'تاريخ الإرسال', value: 'sentAt', minWidth: '150px' },
    { key: 'أُرسل بواسطة', value: 'senderName', minWidth: '130px', sortable: false },
    { key: 'طريقة الإرسال', value: 'sentVia', minWidth: '130px', sortable: false },
    { key: 'حالة التوقيع', value: 'status', minWidth: '120px', sortable: false },
  ];
  readonly searchFields = ['originalName', 'customerName'];
  columnTemplates: Record<string, TemplateRef<unknown>> = {};

  readonly filters = signal<Record<string, string>>({});
  readonly tab = signal<StatusTab>('');
  readonly params = computed(() => ({ ...this.filters(), ...(this.tab() && { status: this.tab() }) }));
  readonly counts = signal<SigningCounts | null>(null);
  readonly staff = signal<{ id: string; name: string }[]>([]);

  readonly tabs = computed(() => {
    const c = this.counts();
    return [
      { value: '' as StatusTab, label: 'الكل', count: c?.all },
      { value: 'pending' as StatusTab, label: 'بانتظار التوقيع', count: c?.pending },
      { value: 'signed' as StatusTab, label: 'الموقّعة', count: c?.signed },
    ];
  });

  readonly metrics = computed(() => {
    const c = this.counts();
    return [
      { label: 'إجمالي المستندات', value: c?.all ?? null },
      { label: 'بانتظار التوقيع', value: c?.pending ?? null },
      { label: 'المستندات الموقّعة', value: c?.signed ?? null },
    ];
  });

  ngOnInit(): void {
    this.columnTemplates = {
      originalName: this.nameCell,
      sentAt: this.dateCell,
      sentVia: this.channelCell,
      status: this.statusCell,
    };
    this.data.get<{ data: { id: string; name: string }[] }>('cases/staff').subscribe((res) => this.staff.set(res.data ?? []));
  }

  dataMapper = (doc: ISigningDocument) => ({
    ...doc,
    customerName: doc.customer?.fullName ?? '—',
    senderName: doc.sentBy.name,
    caption: `${fileTypeLabel(doc.originalName)} · ${fileSizeLabel(doc.originalSize)}`,
    sentDate: doc.sentAt ? formatHijri(doc.sentAt) : '—',
    sentTime: doc.sentAt ? format12h(new Date(doc.sentAt).toTimeString().slice(0, 5), 'ar') : '',
    channel: SIGNING_CHANNELS.find((c) => c.value === doc.sentVia) ?? null,
    status: signingStatus(doc),
  });

  onMeta(meta: PageMeta | null): void {
    if (meta) this.counts.set(meta['counts']);
  }

  setFilter(key: 'sentVia' | 'sentById' | 'kind', value: string): void {
    const next = { ...this.filters() };
    if (value) next[key] = value;
    else delete next[key];
    this.filters.set(next);
  }

  openNew(): void {
    navigateDashboard(this.router, ['/dashboard/content/document-signer/new']);
  }

  resend(doc: ISigningDocument, channel: 'whatsapp' | 'email'): void {
    this.data.post(`signing-documents/${doc.id}/send`, { channel }).subscribe(() => this.crudPage.loadData());
  }
}

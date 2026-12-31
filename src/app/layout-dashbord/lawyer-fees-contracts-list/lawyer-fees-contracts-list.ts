import { Content } from '../content/content';
import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { formatDate } from '@angular/common';
import { Component, computed, inject, OnInit, signal, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { ILawyerFeesContract } from '../../core/Models/lawyer-fees-contract.model';
import { IColumn } from '../types/shared';
import { Core } from '../../core/Servies/core';
import { shareLink } from '../../core/utils/share-link';
import { canCreateFeeContract } from '../../core/utils/fee-contract-access';
import { Auth } from '../../core/Servies/auth';

/** Per-currency fee totals returned with the list summary. */
interface FeeCurrencyTotal { currency: string; total: number }

/** Summary returned with the contract list. */
interface ContractSummary {
  total: number;
  signed: number;
  sent: number;
  drafts: number;
  feesByCurrency?: FeeCurrencyTotal[];
}

@Component({
  selector: 'app-lawyer-fees-contracts-list',
  standalone: false,
  templateUrl: './lawyer-fees-contracts-list.html',
  styleUrl: './lawyer-fees-contracts-list.scss',
})
export class LawyerFeesContractsList implements OnInit {
  readonly preview = inject(Content).preview;
  readonly summary = signal<ContractSummary | null>(null);
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  constructor(private router: Router, private translate: TranslateService, private core: Core) { }

  readonly status = signal('');
  readonly contractFrom = signal('');
  readonly contractTo = signal('');
  readonly filters = computed(() => ({ status: this.status(), contractFrom: this.contractFrom(), contractTo: this.contractTo() }));
  readonly feeTotals = computed(() => this.summary()?.feesByCurrency ?? []);
  /** The count cards under the fee total, in display order. */
  readonly metricCards = computed(() => {
    const summary = this.summary();
    return [
      { label: 'dashboard_v2_contracts_total', value: summary?.total, status: '' },
      { label: 'dashboard_v2_contracts_draft', value: summary?.drafts, status: 'DRAFT' },
      { label: 'dashboard_v2_contracts_signed', value: summary?.signed, status: 'SIGNED' },
    ];
  });
  endpoint = signal<string>('lawyer-fees-contracts');
  columns: IColumn[] = [];
  searchFields = ['contractNumber', 'clientName', 'clientIdNumber'];

  readonly canCreate = canCreateFeeContract(inject(Auth).currentUser()?.role);

  /** Contract the payments dialog is currently opened on. */
  activeContractId = signal<string | null>(null);
  paymentsVisible = signal<boolean>(false);

  /** Same rule as the cases list — collections stay with the staff who own them. */
  get canManagePayments(): boolean {
    const raw = sessionStorage.getItem('user');
    return ['ADMIN', 'MODERATOR'].includes(raw ? JSON.parse(raw)?.role : '');
  }

  dataMapper = (item: ILawyerFeesContract, index: number) => ({
    ...item,
    index: index + 1,
    contractNumberDisplay:
      item.contractNumber ?? (item.id ? item.id.slice(0, 4).toUpperCase() : ''),
    clientNameDisplay: item.clientName ?? item.customer?.fullName ?? this.translate.instant('dashboard_v2_not_linked_to_client'),
    contractDateFormatted: item.contractDate ? this.formatDate(item.contractDate) : '—',
    totalFeesFormatted: item.totalFees != null ? `${item.totalFees}` : '—',
    statusLabel: item.secondPartySignedAt
      ? this.translate.instant('signed')
      : item.sentToClientAt
        ? this.translate.instant('sent')
        : this.translate.instant('draft'),
    createdAtFormatted: item.createdAt ? formatDate(item.createdAt, 'yyyy/MM/dd h:mm a', 'en-US') : '',
  });

  private formatDate(value: string | Date): string {
    const d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return '';
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}/${month}/${day}`;
  }

  ngOnInit() {
    this.columns = [
      { key: '#', value: 'index' },
      { key: this.translate.instant('contract_number'), value: 'contractNumberDisplay' },
      { key: this.translate.instant('client_name'), value: 'clientNameDisplay', frozen: true },
      { key: this.translate.instant('contract_date'), value: 'contractDateFormatted' },
      { key: this.translate.instant('total_fees'), value: 'totalFeesFormatted' },
      { key: this.translate.instant('status'), value: 'statusLabel', sortable: false },
      { key: this.translate.instant('created_at'), value: 'createdAtFormatted' },
    ];
  }

  onEdit(item: ILawyerFeesContract) {
    navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contract', item.id]);
  }

  onOpenClient(item: ILawyerFeesContract) {
    if (item.customerId) navigateDashboard(this.router, ['/dashboard/content/customers', item.customerId]);
  }

  onOpenCase(item: ILawyerFeesContract) {
    if (item.caseId) navigateDashboard(this.router, ['/dashboard/content/client-cases', item.caseId]);
  }

  onAddNew() {
    navigateDashboard(this.router, ['/dashboard/content/lawyer-fees-contract', 'new']);
  }

  onManagePayments(item: ILawyerFeesContract) {
    if (!item.id) return;
    this.activeContractId.set(item.id);
    this.paymentsVisible.set(true);
  }

  /** Totals shown in the table move with the collections, so reload the page. */
  onPaymentsChanged() {
    this.crudPage?.refresh();
  }

  /** Shares the generated contract PDF. */
  async onShare(item: ILawyerFeesContract) {
    if (!item.reportUrl) return;
    const title = `${this.translate.instant('lawyer_fees_contracts')} ${item.contractNumber ?? ''}`.trim();
    if ((await shareLink(item.reportUrl, title)) === 'copied') {
      this.core._Sussess.next(this.translate.instant('link_copied'));
    }
  }

  onOpenDriveFolder(item: ILawyerFeesContract) {
    const folderId = item.customer?.caseReportsFolderId;
    if (!folderId) return;
    window.open(`https://drive.google.com/drive/folders/${folderId}`, '_blank');
  }
}

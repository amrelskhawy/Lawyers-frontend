import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, OnInit, computed, inject, signal, ViewChild } from '@angular/core';
import { Data } from '../../core/Servies/data';
import { ActivatedRoute, Router } from '@angular/router';
import { IDataCustomer } from '../../core/Models/customers.model';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { IColumn } from '../types/shared';
import { Auth } from '../../core/Servies/auth';

@Component({
  selector: 'app-customers',
  standalone: false,
  templateUrl: './customers.html',
  styleUrl: './customers.scss',
})
export class Customers implements OnInit {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  constructor(private auth: Auth, private router: Router, private route: ActivatedRoute) { }

  columns: IColumn[] = [];
  searchFields = ['fullName', 'email', 'phone', 'location'];
  objdata = signal<IDataCustomer | null>(null);
  visibelform = signal<boolean>(false);

  consultingObjdata = signal<any>(null);
  visibelConsultingForm = signal<boolean>(false);
  broadcastVisible = signal<boolean>(false);

  private readonly api = inject(Data);
  readonly cities = signal<string[]>([]);
  readonly city = signal('');
  readonly createdFrom = signal('');
  readonly createdTo = signal('');
  readonly dateOpen = signal(false);
  readonly expandedCustomers = signal<Set<string>>(new Set());
  get canReadContracts() { return ['ADMIN', 'MODERATOR'].includes(this.auth.currentUser()?.role); }
  toggleDetails(id: string) {
    this.expandedCustomers.update(current => {
      const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next;
    });
  }
  openCustomerTab(customer: IDataCustomer, tab: 'cases' | 'bookings' | 'fees') {
    navigateDashboard(this.router, ['/dashboard/content/customers', customer.id], { queryParams: { tab } });
  }
  /** Server-side filters for the list; a new object on change triggers a reload. */
  readonly filterParams = computed(() => {
    const params: Record<string, string> = {};
    if (this.city()) params['location'] = this.city();
    if (this.createdFrom()) params['createdFrom'] = this.createdFrom();
    if (this.createdTo()) params['createdTo'] = this.createdTo();
    return params;
  });

  setCity(value: string) { this.city.set(value); }

  initials(name: string | null | undefined): string {
    const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
    return parts.slice(0, 2).map(p => p[0]).join(' ');
  }

  get broadcastFilters() {
    return this.crudPage?.getActiveFilters() ?? {};
  }

  ngOnInit() {
    // Deep links from the overview: ?createdFrom=YYYY-MM-DD&createdTo=YYYY-MM-DD.
    this.createdFrom.set(this.route.snapshot.queryParamMap.get('createdFrom') ?? '');
    this.createdTo.set(this.route.snapshot.queryParamMap.get('createdTo') ?? '');
    // Column widths from Figma 247:12720 (1101px table).
    this.columns = [
      { key: 'الاسم الكامل', value: 'fullName', minWidth: '150px' },
      { key: 'عدد القضايا', value: 'casesCount', sortable: false, minWidth: '110px' },
      { key: 'رقم الهاتف', value: 'phone', minWidth: '150px' },
      { key: 'البريد الإلكتروني', value: 'email', minWidth: '140px' },
      { key: 'المدينة', value: 'location', minWidth: '75px' },
      { key: 'تاريخ الإنشاء', value: 'createdAt', minWidth: '130px' },
    ];
    this.api.get<{ data: string[] }>('customers/locations').subscribe({ next: res => this.cities.set(res.data ?? []) });
  }

  onEditData(item: IDataCustomer) {
    this.visibelform.set(true);
    this.objdata.set(item);
  }

  onViewData(item: IDataCustomer) {
    navigateDashboard(this.router, ['/dashboard/content/customers', item.id]);
  }

  onHandelRespnseProccing() {
    this.visibelform.set(false);
    this.objdata.set(null);
    this.crudPage.loadData();
  }

  ResetForm() {
    this.objdata.set(null);
  }

  onAddConsulting(item: IDataCustomer) {
    this.consultingObjdata.set({ customerId: item.id });
    this.visibelConsultingForm.set(true);
  }

  onConsultingSuccess() {
    this.visibelConsultingForm.set(false);
    this.consultingObjdata.set(null);
  }

  openBroadcast() {
    this.broadcastVisible.set(true);
  }

  get canBroadcast() {
    return this.auth.currentUser()?.role === 'ADMIN';
  }
}

import { Component, OnInit, signal, ViewChild } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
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

  constructor(private translate: TranslateService, private auth: Auth) { }

  columns: IColumn[] = [];
  searchFields = ['fullName', 'email', 'phone', 'location'];
  objdata = signal<IDataCustomer | null>(null);
  visibelform = signal<boolean>(false);
  visibelAllData = signal<boolean>(false);

  consultingObjdata = signal<any>(null);
  visibelConsultingForm = signal<boolean>(false);
  broadcastVisible = signal<boolean>(false);

  get broadcastFilters() {
    return this.crudPage?.getActiveFilters() ?? {};
  }

  ngOnInit() {
    this.columns = [
      { key: '#', value: 'index' },
      { key: this.translate.instant('full_name'), value: 'fullName', frozen: true, minWidth: '20rem' },
      { key: this.translate.instant('email'), value: 'email' },
      { key: this.translate.instant('phone'), value: 'phone' },
      { key: this.translate.instant('location'), value: 'location' },
      { key: 'created_At', value: 'createdAt' },
    ];
  }

  onEditData(item: IDataCustomer) {
    this.visibelform.set(true);
    this.objdata.set(item);
  }

  onViewData(item: IDataCustomer) {
    this.objdata.set(item);
    this.visibelAllData.set(true);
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

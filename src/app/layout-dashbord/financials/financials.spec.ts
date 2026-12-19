import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Auth } from '../../core/Servies/auth';
import { Financials } from './financials';

describe('Financial account filters and permissions', () => {
  let get: jasmine.Spy;
  let form: Financials;
  function create(role = 'ADMIN') {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: Auth, useValue: { currentUser: () => ({ role }) } }] });
    get = jasmine.createSpy('get').and.callFake((endpoint: string) => {
      if (endpoint === 'financials/years') return of({ data: { contractYears: [2026, 2025], paymentYears: [2026] } });
      if (endpoint === 'financials/contracts') return of({ data: [], meta: { total: 27 } });
      if (endpoint === 'consulting/summary') return of({ data: { count: 2, total: 56 } });
      return of({ data: { contractsCount: 3, contractsTotal: 100, paidTotal: 40, paidInPeriod: 20, remainingTotal: 60, byLawyer: [] } });
    });
    form = TestBed.runInInjectionContext(() => new Financials({ get } as never));
    form.ngOnInit();
  }
  it('preserves both independent payment and contract period filters', () => {
    create();
    form.setContractYear(2025); form.setContractMonth(7); form.setPaymentMonth(9);
    expect(get).toHaveBeenCalledWith('financials/contracts', jasmine.objectContaining({ contractYear: 2025, contractMonth: 7, paymentYear: 2026, paymentMonth: 9 }));
  });
  it('opens only one date menu and toggles the active menu closed', () => {
    create();
    form.togglePeriodFilter('payment');
    expect(form.openPeriodFilter()).toBe('payment');
    form.togglePeriodFilter('contract');
    expect(form.openPeriodFilter()).toBe('contract');
    form.togglePeriodFilter('contract');
    expect(form.openPeriodFilter()).toBeNull();
  });
  it('keeps the menu open for its controls and closes it for outside clicks or Escape', () => {
    create();
    const filter = document.createElement('details');
    filter.className = 'period-filter';
    const select = document.createElement('select');
    filter.append(select);
    form.togglePeriodFilter('payment');
    form.onOutsidePeriodClick({ target: select } as unknown as MouseEvent);
    expect(form.openPeriodFilter()).toBe('payment');
    form.onOutsidePeriodClick({ target: document.body } as unknown as MouseEvent);
    expect(form.openPeriodFilter()).toBeNull();
    form.togglePeriodFilter('contract');
    form.closePeriodFilter();
    expect(form.openPeriodFilter()).toBeNull();
  });
  it('resets pagination when the page size changes', () => {
    create(); form.goToPage(3); form.setPageSize(25);
    expect(form.page()).toBe(1);
    expect(get).toHaveBeenCalledWith('financials/contracts', jasmine.objectContaining({ page: 1, limit: 25 }));
  });
  it('clears a selected employee when switching back to company contracts', () => {
    create(); form.setScope('LAWYER'); form.setLawyer('staff'); form.setScope('COMPANY');
    expect(form.sourceLawyerId()).toBeNull();
    expect(form.activeTab()).toBe('COMPANY');
  });
  it('keeps self-scoped roles away from consulting and cross-scope summaries', () => {
    create('LAWYER');
    expect(form.selfScoped).toBeTrue();
    expect(form.scope()).toBe('LAWYER');
    expect(get.calls.allArgs().some(args => args[0] === 'consulting/summary')).toBeFalse();
    expect(form.showSourceLawyer()).toBeFalse();
  });
});

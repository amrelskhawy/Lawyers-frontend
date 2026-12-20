import { signal } from '@angular/core';
import { convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ClientCases } from './client-cases';
import { CASE_LIST_VARIANTS } from './case-list-variants';
import { Tasks } from '../tasks/tasks';

describe('case summary card filters', () => {
  let page: ClientCases;
  let navigate: jasmine.Spy;
  beforeEach(() => {
    navigate = jasmine.createSpy().and.resolveTo(true);
    page = new ClientCases({} as never, { url: '/dashboard/v2/client-cases', navigate } as never,
      {} as never, {} as never, {} as never);
    page.casesFilter.set({ isRealCustomer: 'true', lawyerId: 'lawyer', caseType: 'LABOR' });
  });
  it('filters closed/open/all while preserving the current case and staff scope', () => {
    page.filterByMetric('closed');
    expect(page.casesFilter()).toEqual({ isRealCustomer: 'true', lawyerId: 'lawyer', caseType: 'LABOR', onlyClosed: 'true' });
    expect(page.statusFilter).toBe('closed');
    expect(page.metrics().find(card => card.action === 'closed')?.active).toBeTrue();
    page.filterByMetric('all');
    expect(page.casesFilter()['onlyClosed']).toBeUndefined();
    expect(page.casesFilter()['includeClosed']).toBe('true');
    expect(page.statusFilter).toBe('all');
    page.filterByMetric('open');
    expect(page.casesFilter()).toEqual({ isRealCustomer: 'true', lawyerId: 'lawyer', caseType: 'LABOR' });
  });
  it('keeps the status dropdown synchronized with the card selection', () => {
    page.filterByMetric('all');
    page.setStatusFilter('closed');
    expect(page.casesFilter()['includeClosed']).toBeUndefined();
    expect(page.metrics().find(card => card.action === 'closed')?.active).toBeTrue();
  });
  it('filters both unscheduled categories and can show their combined total', () => {
    page.variant = CASE_LIST_VARIANTS.unscheduled;
    page.filterByMetric('none');
    expect(page.casesFilter()['scheduling']).toBe('none');
    page.filterByMetric('past');
    expect(page.casesFilter()['scheduling']).toBe('past');
    page.filterByMetric('all');
    expect(page.casesFilter()['scheduling']).toBeUndefined();
    expect(page.casesFilter()['includeClosed']).toBeUndefined();
  });
  it('opens all tasks within the current dashboard version', () => {
    page.filterByMetric('tasks');
    expect(navigate).toHaveBeenCalledWith(['/dashboard/v2/tasks'], { queryParams: { scope: 'total' } });
  });
});

describe('task summary card destinations', () => {
  it('supports total, unfinished and completed tasks, including direct navigation', () => {
    const page = new Tasks({} as never, { get: () => of({ data: [] }) } as never,
      { scopeCounts: signal({ all: 3, completed: 2, created: 1, assigned: 2 }) } as never,
      { snapshot: { queryParamMap: convertToParamMap({ scope: 'total' }) } } as never);
    page.ngOnInit();
    expect(page.extraParams()).toEqual({});
    expect(page.metrics()[0]?.value).toBe(5);
    page.filterByMetric('completed');
    expect(page.extraParams()).toEqual({ status: 'DONE' });
    page.filterByMetric('all');
    expect(page.extraParams()).toEqual({ excludeStatus: 'DONE' });
  });
});

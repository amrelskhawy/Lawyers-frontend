import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { Data } from '../../core/Servies/data';
import { DashboardCrudPage } from './dashboard-crud-page';

describe('dashboard list loading', () => {
  let page: DashboardCrudPage;
  let api: { get: jasmine.Spy };

  beforeEach(() => {
    api = { get: jasmine.createSpy('get') };
    const parameters = convertToParamMap({ search: 'needle' });
    TestBed.configureTestingModule({ providers: [
      provideZonelessChangeDetection(),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: parameters }, queryParamMap: of(parameters) } },
    ] });
    page = TestBed.runInInjectionContext(() => new DashboardCrudPage(api as unknown as Data));
    page.endpoint = 'tasks';
    page.columns = [];
    page.searchFields = ['title'];
  });

  it('keeps server pagination totals and row numbering', () => {
    api.get.and.returnValue(of({ data: [{ id: 'task' }], meta: { total: 25, page: 2, limit: 10, totalPages: 3 } }));
    page.ngOnInit();
    expect(page.data()[0].index).toBe(11);
    expect(page.total()).toBe(25);
    expect(page.pageIndex()).toBe(2);
    expect(api.get).toHaveBeenCalledWith('tasks', { page: 1, limit: 10, search: 'needle' }, { background: true });
  });

  it('searches the complete legacy response before slicing', () => {
    api.get.and.returnValue(of({ data: [{ id: 'other', title: 'Other' }, { id: 'match', title: 'Needle task' }] }));
    page.ngOnInit();
    expect(page.data().map(row => row.id)).toEqual(['match']);
    expect(page.total()).toBe(1);
  });

  it('clears failed results and recovers on retry', () => {
    api.get.and.returnValue(throwError(() => new Error('Unavailable')));
    page.ngOnInit();
    expect(page.failed()).toBeTrue();
    expect(page.data()).toEqual([]);
    api.get.and.returnValue(of({ data: [{ id: 'ready', title: 'Needle' }] }));
    page.refresh();
    expect(page.failed()).toBeFalse();
    expect(page.data()[0].id).toBe('ready');
  });

  it('ignores a stale response after refreshing the list', () => {
    const staleResponse = new Subject<unknown>();
    api.get.and.returnValues(staleResponse, of({ data: [{ id: 'ready', title: 'Needle' }] }));
    page.ngOnInit();
    page.refresh();
    staleResponse.next({ data: [{ id: 'stale', title: 'Needle' }] });
    expect(page.data()[0].id).toBe('ready');
  });
  it('debounces typing and skips the same normalized search', () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date());
    try {
      api.get.and.returnValue(of({ data: [], meta: { total: 0, page: 1, limit: 10 } }));
      page.ngOnInit();
      page.onSearch('a');
      jasmine.clock().tick(200);
      page.onSearch('ali');
      jasmine.clock().tick(399);
      expect(api.get).toHaveBeenCalledTimes(1);
      jasmine.clock().tick(1);
      expect(api.get).toHaveBeenCalledTimes(2);
      expect(api.get).toHaveBeenCalledWith('tasks', { page: 1, limit: 10, search: 'ali' }, { background: true });
      page.onSearch('ali ');
      jasmine.clock().tick(400);
      expect(api.get).toHaveBeenCalledTimes(2);
    } finally { jasmine.clock().uninstall(); }
  });

  it('keeps rows and pagination stable while the table skeleton is shown', () => {
    const response = new Subject<unknown>();
    api.get.and.returnValues(
      of({ data: [{ id: 'ready' }], meta: { total: 25, page: 1, limit: 10 } }), response,
    );
    page.ngOnInit();
    page.refresh();
    expect(page.dataStatus()).toBe('loading');
    expect(page.data()[0].id).toBe('ready');
    expect(page.total()).toBe(25);
    response.next({ data: [{ id: 'updated' }], meta: { total: 1, page: 1, limit: 10 } });
    expect(page.dataStatus()).toBe('has-data');
    expect(page.data()[0].id).toBe('updated');
  });

});

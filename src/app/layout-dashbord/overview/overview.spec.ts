import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, Subject } from 'rxjs';
import { Auth } from '../../core/Servies/auth';
import { Data } from '../../core/Servies/data';
import { TaskCount } from '../../core/Servies/task-count';
import { Overview } from './overview';

describe('Overview section preferences', () => {
  const user = signal({ id: 'staff-a', role: 'ADMIN' });
  let saved: Map<string, string>;
  let get: jasmine.Spy;
  let patch: jasmine.Spy;

  const create = () => TestBed.runInInjectionContext(() => new Overview());

  beforeEach(() => {
    saved = new Map();
    user.set({ id: 'staff-a', role: 'ADMIN' });
    get = jasmine.createSpy('get').and.returnValue(EMPTY);
    patch = jasmine.createSpy('patch').and.returnValue(EMPTY);
    spyOn(Storage.prototype, 'getItem').and.callFake(key => saved.get(key) ?? null);
    spyOn(Storage.prototype, 'setItem').and.callFake((key, value) => { saved.set(key, value); });
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(),
      { provide: Auth, useValue: { currentUser: user } },
      { provide: Data, useValue: { get, patch } },
      { provide: TaskCount, useValue: { refresh() {} } },
      { provide: TranslateService, useValue: { currentLang: 'ar', onLangChange: new Subject(), stream: () => EMPTY, instant: (key: string) => key } },
    ] });
  });

  it('restores hidden sections for the same user without mutating backend data', () => {
    const first = create();
    first.ngOnInit();
    first.toggleSection('sessions');
    const next = create();
    next.ngOnInit();
    expect(next.sectionVisible('sessions')).toBeFalse();
    expect(next.sectionVisible('tasks')).toBeTrue();
    expect(patch).not.toHaveBeenCalled();
    expect(get).toHaveBeenCalledWith('dashboard/overview', { months: 6 });
  });

  it('keeps preferences isolated between staff accounts', () => {
    create().toggleSection('kpis');
    user.set({ id: 'staff-b', role: 'ADMIN' });
    const other = create();
    other.ngOnInit();
    expect(other.sectionVisible('kpis')).toBeTrue();
  });

  it('does not expose restricted sections to lawyers', () => {
    user.set({ id: 'lawyer', role: 'LAWYER' });
    const overview = create();
    expect(overview.availableSections().map(section => section.id)).toEqual(['kpis', 'actions', 'sessions', 'tasks', 'prospects']);
    overview.toggleSection('finance');
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });

  it('ignores unknown saved section IDs and recovers from malformed preferences', () => {
    saved.set('dashboard-v2:overview:staff-a:hidden', '["tasks", "unknown"]');
    const valid = create();
    valid.ngOnInit();
    expect([...valid.hiddenSections()]).toEqual(['tasks']);
    saved.set('dashboard-v2:overview:staff-a:hidden', '{invalid');
    const invalid = create();
    invalid.ngOnInit();
    expect(invalid.hiddenSections().size).toBe(0);
  });

  it('still updates the current view when browser storage is unavailable', () => {
    (localStorage.setItem as jasmine.Spy).and.throwError('Storage unavailable');
    const overview = create();
    expect(() => overview.toggleSection('tasks')).not.toThrow();
    expect(overview.sectionVisible('tasks')).toBeFalse();
    overview.toggleSection('tasks');
    expect(overview.sectionVisible('tasks')).toBeTrue();
  });

  it('offers all permitted modules and restores selected shortcuts after reopening', () => {
    const first = create(); first.ngOnInit();
    expect(first.availableShortcuts().some(item => item.route.endsWith('/client-cases'))).toBeTrue();
    expect(first.availableShortcuts().some(item => item.route.endsWith('/lawyer-fees-contracts'))).toBeTrue();
    expect(first.pinnedShortcuts()).toEqual([]);
    first.toggleShortcut('/dashboard/content/client-cases');
    const next = create(); next.ngOnInit();
    expect(next.pinnedShortcuts().map(item => item.route)).toEqual(['/dashboard/content/client-cases']);
    next.toggleShortcut('/dashboard/content/client-cases');
    expect(next.pinnedShortcuts()).toEqual([]);
    expect(patch).not.toHaveBeenCalled();
  });

  it('isolates shortcut selections by user and filters unauthorized or unknown routes', () => {
    saved.set('dashboard-v2:overview:staff-a:hidden:shortcuts', JSON.stringify([
      '/dashboard/content/client-cases', '/dashboard/content/users', '/unknown',
    ]));
    user.set({ id: 'staff-a', role: 'LAWYER' });
    const lawyer = create(); lawyer.ngOnInit();
    expect(lawyer.pinnedShortcuts().map(item => item.route)).toEqual(['/dashboard/content/client-cases']);
    expect(lawyer.availableShortcuts().some(item => item.route.endsWith('/users'))).toBeFalse();
    lawyer.toggleShortcut('/dashboard/content/users');
    expect(localStorage.setItem).not.toHaveBeenCalled();
    user.set({ id: 'staff-b', role: 'ADMIN' });
    const other = create(); other.ngOnInit();
    expect(other.pinnedShortcuts()).toEqual([]);
  });
});

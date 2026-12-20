import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { IDataCase } from '../../core/Models/case.model';
import { Data } from '../../core/Servies/data';
import { CalendarGrid } from './calendar-grid';
import { CasesCalendar } from './cases-calendar';

describe('calendar session reports', () => {
  let rows: IDataCase[];
  let calendar: CasesCalendar;
  let navigate: jasmine.Spy;
  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-20T20:00:00Z'));
    rows = [];
    navigate = jasmine.createSpy().and.resolveTo(true);
    spyOn(Storage.prototype, 'getItem').and.returnValue(null);
    TestBed.configureTestingModule({ providers: [
      provideZonelessChangeDetection(), CalendarGrid,
      { provide: Data, useValue: { get: () => of({ data: rows }) } },
      { provide: Router, useValue: { url: '/dashboard/v2/cases-calendar', navigate } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ view: 'day' }) } } },
    ] });
    calendar = TestBed.runInInjectionContext(() => new CasesCalendar());
    calendar.ngOnInit();
  });
  afterEach(() => { TestBed.resetTestingModule(); jasmine.clock().uninstall(); });

  function load(reports: NonNullable<IDataCase['sessionReports']> = []) {
    rows = [{ id: 'case', sessionHijriDate: calendar.selectedDay().hijri,
      sessionDate: '2026-12-20T05:30:00Z', sessionTime: '08:30',
      customer: { fullName: 'Client' }, preferredLawyer: { name: 'Lawyer' },
      consultant: { name: 'Consultant' }, sessionReports: reports,
    } as IDataCase];
    TestBed.tick();
    return calendar.selectedSessions()[0]!;
  }

  it('shows today as unsent when no report exists, alongside both assigned staff', () => {
    const session = load();
    expect(session.reportState).toBe('unsent');
    expect(session.lawyerName).toBe('Lawyer');
    expect(session.consultantName).toBe('Consultant');
    expect(calendar.view()).toBe('day');
  });

  it('matches reports by the Riyadh session day and ignores reports for other sessions', () => {
    const session = load([
      { id: 'other-session', sessionDate: '2026-12-19T00:00:00Z', sentToClientAt: '2026-12-19T10:00:00Z' },
      { id: 'draft', sessionDate: '2026-12-20T00:00:00Z', sentToClientAt: null },
      { id: 'sent', sessionDate: '2026-12-19T22:00:00Z', sentToClientAt: '2026-12-20T06:00:00Z' },
    ]);
    expect(session.reportState).toBe('sent');
    expect(session.reportId).toBe('sent');
    calendar.openReport(session, new Event('click'));
    expect(navigate).toHaveBeenCalledWith(['/dashboard/v2/session-report', 'case', 'sent'], undefined);
  });

  it('opens the saved draft for this session and does not use another session’s sent status', () => {
    const session = load([
      { id: 'other-session', sessionDate: '2026-12-19T00:00:00Z', sentToClientAt: '2026-12-19T10:00:00Z' },
      { id: 'draft', sessionDate: '2026-12-20T00:00:00Z', sentToClientAt: null },
    ]);
    expect(session.reportState).toBe('unsent');
    expect(session.reportId).toBe('draft');
  });

  it('starts a new report with the selected session date and time', () => {
    const session = load();
    calendar.openReport(session, new Event('click'));
    expect(navigate).toHaveBeenCalledWith(['/dashboard/v2/session-report', 'case'], {
      queryParams: { sessionDate: '2026-12-20', sessionTime: '08:30', hijriDate: session.hijri },
    });
  });
});

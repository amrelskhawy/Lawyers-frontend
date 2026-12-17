import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Content } from '../content/content';
import { HijriCalendar } from '../cases-calendar/hijri-calendar';
import { ConsultantReminders } from './consultant-reminders';

describe('Consultant reminder calendar integration', () => {
  it('uses the scheduled delivery date and Riyadh time rather than the memo deadline', () => {
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),{provide:Content,useValue:{preview:true}}]});
    const record={id:'reminder',caseId:'case',scheduledAt:'2026-11-16T22:30:00Z',memoDeadline:'2026-12-01T00:00:00Z',title:'Memo review',status:'PENDING',case:{caseNumber:'case-17',consultantId:'consultant',consultant:{name:'Consultant'}}};
    const calendar=TestBed.runInInjectionContext(()=>new ConsultantReminders({get:()=>of({data:[record]})} as never,{} as never,new HijriCalendar()));
    calendar.load();
    expect(calendar.calendarReminders()[0]).toEqual(jasmine.objectContaining({date:'2026-11-17',startTime:'01:30',title:'Memo review'}));
    calendar.status.set('SENT');expect(calendar.calendarReminders().length).toBe(0);
    calendar.status.set('');calendar.search.set('case-17');expect(calendar.calendarReminders().length).toBe(1);
  });
});

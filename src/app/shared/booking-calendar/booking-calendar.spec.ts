import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { BookingCalendar } from './booking-calendar';
import { addCalendarDays } from './calendar-dates';

describe('Operational calendar systems', () => {
  let calendar: BookingCalendar;
  beforeEach(() => {
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),{provide:TranslateService,useValue:{currentLang:'ar',onLangChange:new Subject()}}]});
    calendar=TestBed.runInInjectionContext(()=>new BookingCalendar());
  });
  it('formats Gregorian and Hijri labels with supported browser calendar identifiers', () => {
    expect(calendar.label('2026-12-17')).toContain('2026');
    calendar.setSystem('islamic-umalqura');
    expect(calendar.label('2026-12-17')).toContain('1448');
  });
  it('includes adjacent dates in complete Gregorian weeks', () => {
    calendar.anchor.set('2026-12-17');
    const cells=calendar.cells();
    expect(cells.length % 7).toBe(0);
    expect(cells[0]).toEqual({key:'2026-11-29',inMonth:false});
    expect(cells.filter(day=>day.inMonth).length).toBe(31);
    cells.slice(1).forEach((day,index)=>expect(day.key).toBe(addCalendarDays(cells[index].key,1)));
  });
  it('publishes Gregorian API boundaries when displaying a Hijri month', () => {
    calendar.anchor.set('2026-12-17');
    const emit=spyOn(calendar.rangeChange,'emit');
    calendar.setSystem('islamic-umalqura');
    const range=calendar.range();
    expect(range.from).toMatch(/^2026-\d{2}-\d{2}$/);
    expect(range.from <= '2026-12-17' && range.to > '2026-12-17').toBeTrue();
    expect(emit).toHaveBeenCalledWith(range);
    expect(calendar.cells().filter(day=>day.inMonth).length).toBeGreaterThanOrEqual(29);
    expect(calendar.cells().filter(day=>day.inMonth).length).toBeLessThanOrEqual(30);
  });
  it('keeps record grouping stable when switching calendar systems', () => {
    calendar.bookings=[{id:'booking',date:'2026-12-17',startTime:'09:00',status:'PENDING'}];
    calendar.setSystem('islamic-umalqura');
    expect(calendar.events('2026-12-17')[0].id).toBe('booking');
    calendar.setSystem('gregorian');
    expect(calendar.events('2026-12-17').length).toBe(1);
  });
  it('keeps early, late and untimed records accessible in the hourly timeline', () => {
    calendar.anchor.set('2026-12-17');
    calendar.view.set('day');
    calendar.bookings=[
      {id:'early',date:'2026-12-17',startTime:'06:30',status:'PENDING'},
      {id:'late',date:'2026-12-17',startTime:'10:15 PM',status:'PENDING'},
      {id:'untimed',date:'2026-12-17',startTime:null,status:'PENDING'},
      {id:'other-day',date:'2026-12-18',startTime:'03:00',status:'PENDING'},
    ];
    expect(calendar.timelineHours()[0]).toBe(6);
    expect(calendar.timelineHours().at(-1)).toBe(22);
    expect(calendar.hourEvents('2026-12-17',22).map(event=>event.id)).toEqual(['late']);
    expect(calendar.untimedEvents('2026-12-17').map(event=>event.id)).toEqual(['untimed']);
    calendar.view.set('week');
    expect(calendar.timelineHours()[0]).toBe(3);
  });

});

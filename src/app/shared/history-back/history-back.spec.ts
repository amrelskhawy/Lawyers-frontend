import { Location } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HistoryBack } from './history-back';

describe('dashboard back navigation', () => {
  const back = jasmine.createSpy('back');
  const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
  const router = { url: '/dashboard/content/customers', navigate };
  beforeEach(() => {
    router.url = '/dashboard/content/customers';
    back.calls.reset();
    navigate.calls.reset();
    TestBed.configureTestingModule({ providers: [
      provideZonelessChangeDetection(),
      { provide: Location, useValue: { back } },
      { provide: Router, useValue: router },
    ] });
  });

  it('returns through browser history instead of navigating to a fixed parent route', () => {
    spyOnProperty(window.history, 'length', 'get').and.returnValue(3);
    const button = TestBed.runInInjectionContext(() => new HistoryBack());
    button.goBack();
    expect(back).toHaveBeenCalledOnceWith();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps v2 inside the dashboard when history came from elsewhere', () => {
    spyOnProperty(window.history, 'length', 'get').and.returnValue(3);
    router.url = '/dashboard/v2/customers';
    const button = TestBed.runInInjectionContext(() => new HistoryBack());
    button.goBack();
    expect(back).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/dashboard/v2'], undefined);
  });

  for (const prefix of ['/dashboard/content', '/dashboard/v2']) {
    it(`falls back to the matching overview for a direct visit to ${prefix}`, () => {
      spyOnProperty(window.history, 'length', 'get').and.returnValue(1);
      router.url = `${prefix}/customers`;
      const button = TestBed.runInInjectionContext(() => new HistoryBack());
      button.goBack();
      expect(back).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith([prefix], undefined);
    });
  }
});

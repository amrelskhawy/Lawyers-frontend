import { Location } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { TaskCount } from '../../core/Servies/task-count';
import { Content } from './content';

describe('dashboard back navigation', () => {
  const back = jasmine.createSpy('back');
  const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
  const router = { url: '/dashboard/content/customers', events: new Subject(), navigate };
  beforeEach(() => {
    back.calls.reset();
    navigate.calls.reset();
    TestBed.configureTestingModule({ providers: [
      provideZonelessChangeDetection(),
      { provide: Location, useValue: { back } },
      { provide: Router, useValue: router },
      { provide: ActivatedRoute, useValue: { snapshot: { data: {} } } },
      { provide: TaskCount, useValue: {} },
    ] });
  });

  it('returns through browser history instead of navigating to a fixed parent route', () => {
    spyOnProperty(window.history, 'length', 'get').and.returnValue(3);
    const content = TestBed.runInInjectionContext(() => new Content({} as never, {} as never));
    content.goBack();
    expect(back).toHaveBeenCalledOnceWith();
    expect(navigate).not.toHaveBeenCalled();
  });

  for (const prefix of ['/dashboard/content', '/dashboard/v2']) {
    it(`falls back to the matching overview for a direct visit to ${prefix}`, () => {
      spyOnProperty(window.history, 'length', 'get').and.returnValue(1);
      router.url = `${prefix}/customers`;
      const content = TestBed.runInInjectionContext(() => new Content({} as never, {} as never));
      content.goBack();
      expect(back).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith([prefix], undefined);
    });
  }
});

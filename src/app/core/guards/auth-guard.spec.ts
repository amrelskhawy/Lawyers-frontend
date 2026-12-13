import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Router } from '@angular/router';
import { AuthGurade, roleGuard } from './auth-guard';

describe('dashboard route permissions', () => {
  let router: { navigate: jasmine.Spy };
  const token = (exp: number) => `e30.${btoa(JSON.stringify({ exp }))}.test`;

  beforeEach(() => {
    router = { navigate: jasmine.createSpy('navigate').and.resolveTo(true) };
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: Router, useValue: router }] });
    sessionStorage.clear();
  });
  afterEach(() => sessionStorage.clear());

  it('rejects expired sessions and clears stale user state', () => {
    sessionStorage.setItem('token', token(Math.floor(Date.now() / 1000) - 1));
    sessionStorage.setItem('user', JSON.stringify({ role: 'ADMIN' }));
    expect(new AuthGurade(router as any).canActivate()).toBeFalse();
    expect(sessionStorage.getItem('user')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login']);
  });

  for (const role of ['ADMIN', 'MODERATOR', 'RECEPTIONIST', 'LAWYER', 'CONSULTANT']) {
    it(`applies manager-only access for ${role}`, () => {
      sessionStorage.setItem('token', token(Math.floor(Date.now() / 1000) + 3600));
      sessionStorage.setItem('user', JSON.stringify({ role }));
      const result = TestBed.runInInjectionContext(() => roleGuard('ADMIN', 'MODERATOR')({} as any, {} as any));
      expect(result).toBe(['ADMIN', 'MODERATOR'].includes(role));
      expect(router.navigate).toHaveBeenCalledTimes(['ADMIN', 'MODERATOR'].includes(role) ? 0 : 1);
    });
  }

  it('rejects malformed tokens without throwing', () => {
    sessionStorage.setItem('token', 'invalid');
    expect(new AuthGurade(router as any).canActivate()).toBeFalse();
  });
});

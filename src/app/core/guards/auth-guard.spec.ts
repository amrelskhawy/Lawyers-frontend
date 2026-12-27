import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../Servies/auth';
import { AuthGurade, isAdminGuard, roleGuard, guestGuard } from './auth-guard';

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

  for (const guard of [isAdminGuard, roleGuard('ADMIN')]) {
    for (const role of ['LAWYER', 'RECEPTIONIST']) {
      it(`keeps denied ${role} navigation in v2 on a direct visit`, () => {
        sessionStorage.setItem('token', token(Date.now() / 1000 + 3600));
        sessionStorage.setItem('user', JSON.stringify({ role }));
        TestBed.runInInjectionContext(() => guard({} as any, { url: '/dashboard/v2/users' } as any));
        expect(router.navigate).toHaveBeenCalledWith([
          role === 'LAWYER' ? '/dashboard/v2/client-cases' : '/dashboard/v2',
        ]);
      });
    }
  }

  it('rejects malformed tokens without throwing', () => {
    sessionStorage.setItem('token', 'invalid');
    expect(new AuthGurade(router as any).canActivate()).toBeFalse();
  });
});

describe('returning to login with an existing session', () => {
  afterEach(() => sessionStorage.clear());

  for (const role of ['ADMIN', 'LAWYER', 'CONSULTANT']) {
    it(`restores ${role} and redirects to the appropriate dashboard`, () => {
      sessionStorage.setItem('token', `e30.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 3600 }))}.test`);
      sessionStorage.setItem('user', JSON.stringify({ id: 'user-1', role }));
      const router = { createUrlTree: jasmine.createSpy().and.returnValue('dashboard-tree') };
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: Router, useValue: router }] });
      expect(TestBed.inject(Auth).currentUser().id).toBe('user-1');
      expect(TestBed.runInInjectionContext(() => guestGuard({} as any, {} as any))).toBe('dashboard-tree' as any);
      expect(router.createUrlTree).toHaveBeenCalledWith([
        role === 'ADMIN' ? '/dashboard/content' : '/dashboard/content/client-cases',
      ]);
      expect(sessionStorage.getItem('token')).not.toBeNull();
    });
  }

  it('allows guests to open login and updates user state immediately after login', () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: Router, useValue: {} }] });
    expect(TestBed.runInInjectionContext(() => guestGuard({} as any, {} as any))).toBeTrue();
    const auth = TestBed.inject(Auth);
    auth.setSession('token', { id: 'new-user', role: 'ADMIN' });
    expect(auth.currentUser().id).toBe('new-user');
    expect(JSON.parse(sessionStorage.getItem('user')!).id).toBe('new-user');
  });
});

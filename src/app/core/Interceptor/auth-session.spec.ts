import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { AuthInterceptor } from './authcathion.interceptor';
import { ErrorInterceptor } from './Error.interceptor';

describe('navigation session handling', () => {
  afterEach(() => sessionStorage.clear());

  it('sends the stored token to the API when cookies are unavailable', () => {
    sessionStorage.setItem('token', 'session');
    const handle = jasmine.createSpy().and.returnValue(of(new HttpResponse()));
    new AuthInterceptor().intercept(new HttpRequest('GET', '/api/v1/users/me'), { handle });
    const req = handle.calls.mostRecent().args[0];
    expect(req.headers.get('Authorization')).toBe('Bearer session');
    expect(req.withCredentials).toBeTrue();
  });

  it('does not send credentials to external services or local assets', () => {
    sessionStorage.setItem('token', 'session');
    for (const url of ['https://external.example/api/v1/users', '/assets/i18n/ar.json']) {
      const req = new HttpRequest('GET', url);
      const handle = jasmine.createSpy().and.returnValue(of(new HttpResponse()));
      new AuthInterceptor().intercept(req, { handle });
      expect(handle).toHaveBeenCalledWith(req);
    }
  });

  for (const url of ['/api/v1/users/me', '/api/v1/auth/login', 'https://external.example/data']) {
    it(`only ends the current session for an API authentication failure: ${url}`, () => {
      sessionStorage.setItem('token', 'session');
      const forceLogout = jasmine.createSpy();
      const interceptor = new ErrorInterceptor(
        { _Error: new Subject() } as any,
        { instant: (key: string) => key } as any, { forceLogout } as any,
      );
      interceptor.intercept(new HttpRequest('GET', url), {
        handle: () => throwError(() => new HttpErrorResponse({ status: 401 })),
      }).subscribe({ error: () => {} });
      expect(forceLogout.calls.count()).toBe(url === '/api/v1/users/me' ? 1 : 0);
    });
  }

  it('preserves a new login when an old request fails late', () => {
    sessionStorage.setItem('token', 'old-session');
    const response = new Subject<any>();
    const forceLogout = jasmine.createSpy();
    const interceptor = new ErrorInterceptor(
      { _Error: new Subject() } as any, { instant: (key: string) => key } as any,
      { forceLogout } as any,
    );
    interceptor.intercept(new HttpRequest('GET', '/api/v1/users/me'), {
      handle: () => response,
    }).subscribe({ error: () => {} });
    sessionStorage.setItem('token', 'new-session');
    response.error(new HttpErrorResponse({ status: 401 }));
    expect(forceLogout).not.toHaveBeenCalled();
  });
});

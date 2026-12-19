import { Injectable } from '@angular/core';
import { HttpInterceptor, HttpRequest, HttpHandler } from '@angular/common/http';
import { environment } from '../../environments/environment';

/** Keep credentials limited to our API origin and path. */
export function isApiRequest(url: string): boolean {
  const api = new URL(environment.baseApi, window.location.origin);
  const target = new URL(url, window.location.origin);
  return target.origin === api.origin && target.pathname.startsWith(api.pathname);
}

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  intercept(req: HttpRequest<any>, next: HttpHandler) {
    if (!isApiRequest(req.url)) return next.handle(req);
    const token = sessionStorage.getItem('token');
    return next.handle(req.clone({
      withCredentials: true,
      ...(token && !req.headers.has('Authorization')
        ? { setHeaders: { Authorization: `Bearer ${token}` } } : {}),
    }));
  }
}

import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { Observable, tap, of, shareReplay } from 'rxjs';
import { SKIP_GLOBAL_LOADER } from '../Interceptor/loding-spaner.interceptor';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class Data {
  private baseUrl: string = environment.baseApi;
  publicData = signal<any>(null);
  private serviceCategories$?: Observable<any>;

  constructor(private http: HttpClient) { }

  getFile(endpoint: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}${endpoint}`, { responseType: 'blob' });
  }

  getPublicData(): Observable<any> {
    if (this.publicData()) {
      return of({ data: this.publicData() });
    }
    return this.http.get<any>(`${this.baseUrl}public`).pipe(
      tap(res => this.publicData.set(res.data))
    );
  }

  /** Shared by the header and the home grid so the list is requested once. */
  getServiceCategories(): Observable<any> {
    return (this.serviceCategories$ ??= this.get<any>('public/service-categories').pipe(
      tap({ error: () => (this.serviceCategories$ = undefined) }),
      shareReplay(1),
    ));
  }

  // ============================================== GET Request ============================================== //
  /**
   * @param endpoint
   * @param params
   */
  get<T>(endpoint: string, params?: { [key: string]: any }, options?: { background?: boolean }): Observable<T> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach((key) => {
        if (params[key] !== null && params[key] !== undefined) {
          httpParams = httpParams.append(key, params[key].toString());
        }
      });
    }
    return this.http.get<T>(`${this.baseUrl}${endpoint}`, {
      params: httpParams,
      context: new HttpContext().set(SKIP_GLOBAL_LOADER, options?.background ?? false),
    });
  }
  // ==============================================GET Request============================================== //

  // ==============================================POST Request============================================== //
  /**
   * @param endpoint
   * @param body
   */
  post<T>(endpoint: string, body: any): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}${endpoint}`, body);
  }
  // ============================================== POST Request ============================================== //

  // ============================================== Delete Request ============================================== //
  /**
   * Delete Request
   * @param endpoint
   * @param params
   */
  delete<T>(endpoint: string, params?: { [key: string]: any }): Observable<T> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach((key) => {
        const value = params[key];

        if (value !== null && value !== undefined) {
          if (Array.isArray(value)) {
            value.forEach((item) => {
              httpParams = httpParams.append(key, item.toString());
            });
          } else {
            httpParams = httpParams.append(key, value.toString());
          }
        }
      });
    }
    return this.http.delete<T>(`${this.baseUrl}${endpoint}`, {
      params: httpParams,
    });
  }

  deleteMany<T>(endpoint: string, ids: string[]): Observable<T> {
    return this.http.delete<T>(`${this.baseUrl}${endpoint}`, {
      body: { ids },
    });
  }
  // ============================================== Delete Request ============================================== //

  // ============================================== Put Request ============================================== //
  /**
   * @param endpoint
   * @param body
   */
  put<T>(endpoint: string, body: any): Observable<T> {
    return this.http.put<T>(`${this.baseUrl}${endpoint}`, body);
  }
  // ============================================== Put Request ============================================== //

  // ============================================== Patch Request ============================================== //
  /**
   * @param endpoint
   * @param body
   */
  patch<T>(endpoint: string, body: any): Observable<T> {
    return this.http.patch<T>(`${this.baseUrl}${endpoint}`, body);
  }
  // ============================================== Patch Request ============================================== //
}

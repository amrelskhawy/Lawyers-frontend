import { isDevMode, NgModule, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { ServiceWorkerModule } from '@angular/service-worker';
import Aura from '@primeuix/themes/aura';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { AppRoutingModule } from './app-routing-module';
import { App } from './app';
import { FinancialAccessDialog } from './core/financial-access/financial-access-dialog';
import { RouterModule } from '@angular/router';
import { CoreModule } from './core/core-module';
import { HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { SharedModule } from './shared/shared-module';
import { providePrimeNG } from 'primeng/config';
import { Observable } from 'rxjs';

//===========================Translatetion=======================================//
export class CustomTranslateLoader implements TranslateLoader {
  constructor(
    private http: HttpClient,
    private prefix: string = './assets/i18n/',
    private suffix: string = '.json',
  ) { }

  getTranslation(lang: string): Observable<any> {
    return this.http.get(`${this.prefix}${lang}${this.suffix}`);
  }
}

export function createTranslateLoader(http: HttpClient): TranslateLoader {
  return new CustomTranslateLoader(http, './assets/i18n/', '.json');
}
//===========================Translatetion=======================================//

@NgModule({
  declarations: [App],
  imports: [
    BrowserModule,
    FinancialAccessDialog,
    AppRoutingModule,
    RouterModule.forRoot([]),
    CoreModule,
    SharedModule,
    TranslateModule.forRoot({
      defaultLanguage: 'ar',
      loader: {
        provide: TranslateLoader,
        useFactory: createTranslateLoader,
        deps: [HttpClient],
      },
    }),
    // PWA: register the generated service worker in production builds only.
    // Delayed because installing it prefetches every JS chunk, which must not
    // compete with the first render.
    ServiceWorkerModule.register('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWithDelay:15000',
    }),
  ],
  providers: [
    provideZonelessChangeDetection(),

    provideBrowserGlobalErrorListeners(),
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptorsFromDi()),
    provideAnimationsAsync(),
    providePrimeNG({
      theme: {
        preset: Aura,
        options: {
          darkModeSelector: 'none',
        },
      },
    }),
  ],
  bootstrap: [App],
})
export class AppModule { }

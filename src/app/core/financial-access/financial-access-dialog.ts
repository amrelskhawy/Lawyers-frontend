import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { DialogModule } from 'primeng/dialog';
import { FinancialAccess } from './financial-access';

@Component({
  selector: 'app-financial-access-dialog',
  standalone: true,
  imports: [FormsModule, TranslateModule, DialogModule],
  template: `
    <p-dialog [visible]="access.visible()" [modal]="true" [draggable]="false" [resizable]="false"
      [header]="'dashboard_v2_finance_access_title' | translate" [style]="{ width: '420px', maxWidth: 'calc(100vw - 32px)' }"
      (onHide)="cancel()" styleClass="financial-access-dialog">
      <form (ngSubmit)="verify()">
        <label for="finance-access-code">{{ 'dashboard_v2_finance_access_prompt' | translate }}</label>
        <input id="finance-access-code" name="financeCode" type="password" inputmode="numeric" autocomplete="off"
          [(ngModel)]="code" autofocus [attr.aria-invalid]="access.incorrect()" aria-describedby="finance-access-error" />
        <p id="finance-access-error" role="alert">@if (access.incorrect()) {{{ 'dashboard_v2_finance_access_incorrect' | translate }}}</p>
        <div class="actions"><button type="submit">{{ 'confirm' | translate }}</button><button type="button" (click)="cancel()">{{ 'cancel' | translate }}</button></div>
      </form>
    </p-dialog>
  `,
  styles: `
    form { display: flex; flex-direction: column; gap: 12px; font-family: 'IBM Plex Sans Arabic',sans-serif; }
    label { color: #1f1f2d; font-size: 14px; }
    input { width: 100%; height: 44px; box-sizing: border-box; padding: 0 14px; border: 1px solid #dde0e5; border-radius: 10px; font: inherit; }
    input:focus { outline: 2px solid #8a7033; outline-offset: 2px; }
    input[aria-invalid=true] { border-color: #a23b2c; }
    p { margin: 0; color: #a23b2c; font-size: 12px; }
    .actions { display: flex; gap: 16px; }
    button { flex: 1; min-height: 44px; border: 1px solid #6b7280; border-radius: 12px; background: white; color: #6b7280; font: 600 14px/22px 'IBM Plex Sans Arabic',sans-serif; cursor: pointer; }
    button[type=submit] { background: linear-gradient(126deg,#1f1f2d,#7f4c00); border: 0; color: white; }
  `,
})
export class FinancialAccessDialog implements OnInit {
  private readonly translate = inject(TranslateService);
  ngOnInit() {
    if (!this.translate.getCurrentLang()) this.translate.use(localStorage.getItem('Language') === 'en' ? 'en' : 'ar');
  }
  readonly access = inject(FinancialAccess);
  code = '';
  verify() { this.access.verify(this.code); this.code = ''; }
  cancel() { this.code = ''; this.access.cancel(); }
}

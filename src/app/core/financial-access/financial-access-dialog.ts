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
      (onHide)="cancel()" styleClass="figma-plain-modal" maskStyleClass="figma-modal-mask">
      <form (ngSubmit)="verify()">
        <label for="finance-access-code">{{ 'dashboard_v2_finance_access_prompt' | translate }}</label>
        <input id="finance-access-code" name="financeCode" type="password" inputmode="numeric" autocomplete="off"
          [(ngModel)]="code" autofocus [attr.aria-invalid]="access.incorrect()" aria-describedby="finance-access-error" />
        <p id="finance-access-error" role="alert">@if (access.incorrect()) {{{ 'dashboard_v2_finance_access_incorrect' | translate }}}</p>
        <div class="actions"><button type="submit">{{ 'confirm' | translate }}</button><button type="button" (click)="cancel()">{{ 'cancel' | translate }}</button></div>
      </form>
    </p-dialog>
  `,
  styleUrl: './financial-access-dialog.scss',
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

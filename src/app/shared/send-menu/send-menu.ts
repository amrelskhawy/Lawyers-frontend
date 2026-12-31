import { Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SendChannel } from '../../core/Models/send-channel.model';

/** The single "send" button of the report previews, offering WhatsApp or email. */
@Component({
  selector: 'app-send-menu',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <details #menu [class.disabled]="disabled()">
      <summary [attr.aria-disabled]="disabled()" (click)="disabled() ? $event.preventDefault() : null">
        <i class="fa-regular fa-paper-plane" aria-hidden="true"></i> ارسال
      </summary>
      <div class="choices">
        <button type="button" [disabled]="disabled()" (click)="menu.open = false; choose.emit('whatsapp')">{{ 'send_via_whatsapp' | translate }}</button>
        <button type="button" [disabled]="disabled()" (click)="menu.open = false; choose.emit('email')">{{ 'send_via_email' | translate }}</button>
      </div>
    </details>
  `,
  styleUrl: './send-menu.scss',
})
export class SendMenu {
  readonly disabled = input(false);
  readonly choose = output<SendChannel>();
}

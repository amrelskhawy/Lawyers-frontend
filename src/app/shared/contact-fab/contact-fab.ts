import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Floating call + WhatsApp + location buttons for the public site.
 *
 * Rendered on every page outside the dashboard. The chatbot FAB sits in the
 * opposite bottom corner, so the two never overlap.
 */
@Component({
  selector: 'app-contact-fab',
  standalone: false,
  templateUrl: './contact-fab.html',
  styleUrl: './contact-fab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactFab {
  readonly phone = '+966535041555';
  readonly whatsapp = 'https://wa.me/966535041555';
  readonly location =
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('شركة سعد البقمي للمحاماة والاستشارات القانونية جدة');
}

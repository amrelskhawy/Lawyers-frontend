import { Component, OnInit } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Seo } from '../../../core/Servies/seo';

/** Standalone "Customer Feedback" page — same content as the homepage section,
 *  reachable on its own URL and linked from the navbar. */
@Component({
  selector: 'app-feedback-page',
  standalone: false,
  templateUrl: './feedback-page.html',
  styleUrl: './feedback-page.scss',
})
export class FeedbackPage implements OnInit {
  constructor(
    private seo: Seo,
    private translate: TranslateService,
  ) {}

  ngOnInit(): void {
    this.translate
      .get(['FEEDBACK_TITLE', 'FEEDBACK_SUBTITLE'])
      .subscribe((labels: Record<string, string>) => {
        this.seo.apply({
          title: labels['FEEDBACK_TITLE'],
          description: labels['FEEDBACK_SUBTITLE'],
        });
      });
  }
}

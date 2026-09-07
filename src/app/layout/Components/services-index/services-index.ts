import { Component, OnInit } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Seo } from '../../../core/Servies/seo';

/**
 * Standalone `/services` page: the same 8-category grid shown on the
 * homepage, as its own reachable page. Exists so `/services` is a real
 * breadcrumb target for every category page rather than a dead link.
 */
@Component({
  selector: 'app-services-index',
  standalone: false,
  templateUrl: './services-index.html',
  styleUrl: './services-index.scss',
})
export class ServicesIndex implements OnInit {
  constructor(
    private seo: Seo,
    private translate: TranslateService,
  ) {}

  ngOnInit(): void {
    this.translate
      .get(['PRACTICE_AREAS_TITLE', 'PRACTICE_AREAS_SUBTITLE'])
      .subscribe((labels: Record<string, string>) => {
        const canonical = this.seo.url('services');
        this.seo.apply({
          title: `${labels['PRACTICE_AREAS_TITLE']} | ${this.seo.siteName}`,
          description: labels['PRACTICE_AREAS_SUBTITLE'],
          canonical,
          type: 'website',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: this.seo.siteName, item: this.seo.url('') },
              { '@type': 'ListItem', position: 2, name: labels['PRACTICE_AREAS_TITLE'], item: canonical },
            ],
          },
        });
      });
  }
}

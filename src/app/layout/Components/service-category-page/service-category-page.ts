import { Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { switchMap } from 'rxjs';
import { Data } from '../../../core/Servies/data';
import { Seo } from '../../../core/Servies/seo';
import { ICategoryService, IServiceCategoryDetails } from '../../../core/Models/service-category.model';

/**
 * Public reader page for one fixed practice-area category: intro copy plus
 * every published (active) service currently assigned to it. Reassigning a
 * service in the dashboard moves it here automatically — the page always
 * reflects the live `categoryId` on `Service`, nothing is cached client-side.
 */
@Component({
  selector: 'app-service-category-page',
  standalone: false,
  templateUrl: './service-category-page.html',
  styleUrl: './service-category-page.scss',
})
export class ServiceCategoryPage implements OnInit {
  category = signal<IServiceCategoryDetails | null>(null);
  loading = signal<boolean>(true);
  notFound = signal<boolean>(false);

  selectedService = signal<any>(null);
  showDetails = signal<boolean>(false);

  constructor(
    private route: ActivatedRoute,
    private data: Data,
    private seo: Seo,
    private translate: TranslateService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          this.loading.set(true);
          this.notFound.set(false);
          const slug = params.get('slug') ?? '';
          return this.data.get<any>(`public/service-categories/${encodeURIComponent(slug)}`);
        }),
      )
      .subscribe({
        next: (res) => {
          const category: IServiceCategoryDetails | null = res?.data ?? null;
          this.category.set(category);
          this.loading.set(false);
          if (category) this.applyMetadata(category);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
        error: () => {
          this.category.set(null);
          this.loading.set(false);
          this.notFound.set(true);
        },
      });
  }

  getcuurentLangauage(): string {
    return localStorage.getItem('Language') ?? 'ar';
  }

  categoryName(category: IServiceCategoryDetails): string {
    return this.getcuurentLangauage() === 'ar' ? category.name_ar : category.name_en;
  }

  categoryIntro(category: IServiceCategoryDetails): string {
    return this.getcuurentLangauage() === 'ar' ? category.intro_ar : category.intro_en;
  }

  serviceName(service: ICategoryService): string {
    return this.getcuurentLangauage() === 'ar' ? service.name_ar : service.name_en;
  }

  serviceDescription(service: ICategoryService): string | null {
    return this.getcuurentLangauage() === 'ar' ? service.description_ar : service.description_en;
  }

  showServiceDetails(service: ICategoryService) {
    this.selectedService.set(service);
    this.showDetails.set(true);
  }

  bookService(event: Event, service: ICategoryService) {
    event.stopPropagation();
    this.router.navigate(['/booking'], { queryParams: { serviceId: service.id } });
  }

  /**
   * Everything a crawler reads about this page — same shape as the article
   * reader page, so canonical URLs and breadcrumb structured data follow one
   * convention across the site.
   */
  private applyMetadata(category: IServiceCategoryDetails): void {
    const language = this.seo.uiLanguage;
    const title = this.categoryName(category);
    const description = language === 'ar' ? category.description_ar : category.description_en;
    const canonical = this.seo.url(`services/${category.slug}`);

    this.seo.apply({
      title: `${title} | ${this.seo.siteName}`,
      description,
      canonical,
      type: 'website',
      language,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: title,
          description,
          url: canonical,
          areaServed: 'SA',
          provider: { '@type': 'LegalService', name: this.seo.siteName },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: this.seo.siteName, item: this.seo.url('') },
            {
              '@type': 'ListItem',
              position: 2,
              name: this.translate.instant('NAV_SERVICES'),
              item: this.seo.url('services'),
            },
            { '@type': 'ListItem', position: 3, name: title, item: canonical },
          ],
        },
      ],
    });
  }
}

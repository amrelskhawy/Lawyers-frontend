import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Data } from '../../../core/Servies/data';
import { Seo } from '../../../core/Servies/seo';
import { ARTICLE_SECTIONS, ArticleCategory, IArticleCard } from '../../../core/Models/article.model';

/** Blog-index keywords — narrower than the general practice-area list on `Seo.siteKeywords`. */
const ARTICLES_LIST_KEYWORDS: Record<'ar' | 'en', string[]> = {
  ar: ['استشارة قانونية', 'مستشار قانوني', 'استشارات قانونية مجانية', 'البحث عن محامي', 'محامي قانوني'],
  en: ['legal services', 'Legal', 'legal office'],
};

/** Public blog / news index — published items of the route's category only, newest first. */
@Component({
  selector: 'app-articles-list',
  standalone: false,
  templateUrl: './articles-list.html',
  styleUrl: './articles-list.scss',
})
export class ArticlesList implements OnInit {
  articles = signal<IArticleCard[]>([]);
  loading = signal<boolean>(true);

  /** Paging is "load more" here — a blog reads better than it paginates. */
  page = signal<number>(1);
  hasMore = signal<boolean>(false);
  loadingMore = signal<boolean>(false);

  private readonly PAGE_SIZE = 9;

  /** Set per route: `/articles` lists ARTICLE, `/news` lists NEWS. */
  readonly category: ArticleCategory = inject(ActivatedRoute).snapshot.data['category'] ?? 'ARTICLE';
  readonly section = ARTICLE_SECTIONS[this.category];

  constructor(
    private data: Data,
    private seo: Seo,
    private translate: TranslateService,
  ) {}

  ngOnInit(): void {
    this.translate
      .get(this.section.title)
      .subscribe((title: string) => {
        this.pageTitle = title;
        this.applyMetadata();
      });
    this.fetch();
  }

  private pageTitle = '';

  /**
   * The index page's own listing. `ItemList` is what lets Google show the
   * newest posts as sitelinks under the blog result instead of one bare row.
   */
  private applyMetadata() {
    this.translate.get(this.section.description).subscribe((description: string) => {
      this.seo.apply({
        title: this.pageTitle,
        description,
        canonical: this.seo.url(this.section.path),
        type: 'website',
        keywords:
          this.category === 'ARTICLE' ? ARTICLES_LIST_KEYWORDS[this.seo.uiLanguage] : this.seo.siteKeywords,
        language: this.seo.uiLanguage,
        jsonLd: this.category === 'NEWS' ? this.newsJsonLd(description) : this.blogJsonLd(description),
      });
    });
  }

  private blogJsonLd(description: string) {
    return {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      '@id': this.seo.url(this.section.path),
      name: this.pageTitle,
      description,
      inLanguage: this.seo.uiLanguage,
      publisher: { '@type': 'Organization', name: this.seo.siteName },
      blogPost: this.articles().map((article) => ({
        '@type': 'BlogPosting',
        headline: article.title,
        url: article.seo.canonical,
        datePublished: article.seo.publishedTime ?? undefined,
        image: article.seo.image ?? undefined,
      })),
    };
  }

  /** News isn't a blog — list the items as `NewsArticle`s on a collection page. */
  private newsJsonLd(description: string) {
    return {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      '@id': this.seo.url(this.section.path),
      name: this.pageTitle,
      description,
      inLanguage: this.seo.uiLanguage,
      publisher: { '@type': 'Organization', name: this.seo.siteName },
      hasPart: this.articles().map((item) => ({
        '@type': 'NewsArticle',
        headline: item.title,
        url: item.seo.canonical,
        datePublished: item.seo.publishedTime ?? undefined,
        image: item.seo.image ?? undefined,
      })),
    };
  }

  private fetch() {
    this.data
      .get<any>('public/articles', { page: this.page(), limit: this.PAGE_SIZE, category: this.category })
      .subscribe({
        next: (res) => {
          const rows: IArticleCard[] = res?.data ?? [];
          this.articles.update((current) => (this.page() === 1 ? rows : [...current, ...rows]));
          this.hasMore.set((res?.meta?.page ?? 1) < (res?.meta?.totalPages ?? 1));
          // The listing is only worth emitting once there are cards in it.
          if (this.pageTitle) this.applyMetadata();
          this.loading.set(false);
          this.loadingMore.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.loadingMore.set(false);
        },
      });
  }

  loadMore() {
    if (this.loadingMore() || !this.hasMore()) return;
    this.loadingMore.set(true);
    this.page.update((p) => p + 1);
    this.fetch();
  }
}

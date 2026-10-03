import { ChangeDetectionStrategy, Component, computed, input, OnInit, signal } from '@angular/core';
import { Data } from '../../../core/Servies/data';
import { ARTICLE_SECTIONS, ArticleCategory, IArticleCard } from '../../../core/Models/article.model';

/** Home-page teaser: the three newest published articles (or news) plus a link to the full list. */
@Component({
  selector: 'app-latest-articles',
  standalone: false,
  templateUrl: './latest-articles.html',
  styleUrl: './latest-articles.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LatestArticles implements OnInit {
  category = input<ArticleCategory>('ARTICLE');
  section = computed(() => ARTICLE_SECTIONS[this.category()]);
  articles = signal<IArticleCard[]>([]);

  constructor(private data: Data) {}

  ngOnInit(): void {
    this.data.get<any>('public/articles', { page: 1, limit: 3, category: this.category() }).subscribe({
      next: (res) => this.articles.set(res?.data ?? []),
    });
  }
}

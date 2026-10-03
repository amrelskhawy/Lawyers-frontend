import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { ARTICLE_SECTIONS, IArticleCard } from '../../../core/Models/article.model';

/** One published-article or news teaser linking to its page — shared by the list pages and the home page. */
@Component({
  selector: 'app-article-card',
  standalone: false,
  templateUrl: './article-card.html',
  styleUrl: './article-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArticleCard {
  article = input.required<IArticleCard>();

  link = computed(() => ['/', ARTICLE_SECTIONS[this.article().category ?? 'ARTICLE'].path, this.article().slug]);

  // Drive's thumbnail endpoint is unofficial and occasionally blips — fall back
  // to the same placeholder used for "no image" instead of a broken-image icon.
  coverFailed = signal<boolean>(false);
}

import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { IArticleCard } from '../../../core/Models/article.model';

/** One published-article teaser linking to its page — shared by the blog index and the home page. */
@Component({
  selector: 'app-article-card',
  standalone: false,
  templateUrl: './article-card.html',
  styleUrl: './article-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArticleCard {
  article = input.required<IArticleCard>();

  // Drive's thumbnail endpoint is unofficial and occasionally blips — fall back
  // to the same placeholder used for "no image" instead of a broken-image icon.
  coverFailed = signal<boolean>(false);
}

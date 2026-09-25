import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { Data } from '../../../core/Servies/data';
import { IArticleCard } from '../../../core/Models/article.model';

/** Home-page teaser: the three newest published articles plus a link to the full blog. */
@Component({
  selector: 'app-latest-articles',
  standalone: false,
  templateUrl: './latest-articles.html',
  styleUrl: './latest-articles.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LatestArticles implements OnInit {
  articles = signal<IArticleCard[]>([]);

  constructor(private data: Data) {}

  ngOnInit(): void {
    this.data.get<any>('public/articles', { page: 1, limit: 3 }).subscribe({
      next: (res) => this.articles.set(res?.data ?? []),
    });
  }
}

import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { IArticle, ARTICLE_SECTIONS } from '../../../core/Models/article.model';

/** Read-only preview — the article exactly as a visitor would read it. */
@Component({
  selector: 'app-show-article-data',
  standalone: false,
  templateUrl: './show-article-data.html',
  styleUrl: './show-article-data.scss',
})
export class ShowArticleData {
  @Input() visible: boolean = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() editRequested = new EventEmitter<any>();

  @Input() set objdata(value: IArticle | null) {
    this.article.set(value ?? null);
  }

  article = signal<IArticle | null>(null);

  /** Where this article lives on the public site once it is published. */
  get publicUrl(): string {
    const article = this.article();
    if (!article?.slug) return '';
    const path = ARTICLE_SECTIONS[article.category ?? 'ARTICLE'].path;
    return `${window.location.origin}/${path}/${encodeURIComponent(article.slug)}`;
  }

  requestEdit() {
    const item = this.article();
    this.closeDialog();
    this.editRequested.emit(item);
  }

  closeDialog() {
    this.visible = false;
    this.visibleChange.emit(false);
  }
}

export type ArticleStatus = 'DRAFT' | 'PUBLISHED';

/** ARTICLE is a blog post; NEWS is a company announcement. Same editor and workflow. */
export type ArticleCategory = 'ARTICLE' | 'NEWS';

/** Public URL section and translation keys for each category's pages. */
export interface IArticleSection {
  path: string;
  title: string;
  subtitle: string;
  description: string;
  empty: string;
  backToList: string;
  latestTitle: string;
  viewAll: string;
  /** Dashboard labels. */
  manageTitle: string;
  add: string;
  edit: string;
  /** Show slug, excerpt and SEO fields in the editor; left out, the server derives them. */
  advancedFields: boolean;
}

export const ARTICLE_SECTIONS: Record<ArticleCategory, IArticleSection> = {
  ARTICLE: {
    path: 'articles',
    title: 'articles_page_title',
    subtitle: 'articles_page_subtitle',
    description: 'articles_page_description',
    empty: 'articles_empty',
    backToList: 'article_back_to_list',
    latestTitle: 'LATEST_ARTICLES_TITLE',
    viewAll: 'LATEST_ARTICLES_VIEW_ALL',
    manageTitle: 'articles',
    add: 'add_article',
    edit: 'edit_article',
    advancedFields: true,
  },
  NEWS: {
    path: 'news',
    title: 'news_page_title',
    subtitle: 'news_page_subtitle',
    description: 'news_page_description',
    empty: 'news_empty',
    backToList: 'news_back_to_list',
    latestTitle: 'LATEST_NEWS_TITLE',
    viewAll: 'LATEST_NEWS_VIEW_ALL',
    manageTitle: 'news',
    add: 'add_news',
    edit: 'edit_news',
    advancedFields: false,
  },
};

/**
 * Crawler-facing values for one article, resolved by the API — the fallbacks
 * (meta title → title, meta description → excerpt → body) and the canonical URL
 * are decided server-side so the page and the sitemap can never disagree.
 */
export interface IArticleSeo {
  /** The article's own language, not the visitor's UI language. */
  language: 'ar' | 'en';
  /** Open Graph locale for that language, e.g. `ar_SA`. */
  locale: string;
  dir: 'rtl' | 'ltr';
  title: string;
  description: string;
  canonical: string;
  image: string | null;
  keywords: string[];
  robots: string;
  publishedTime: string | null;
  modifiedTime: string | null;
}

/** A blog article. `content` is sanitised rich-text HTML from the editor. */
export interface IArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  coverImage: string | null;
  status: ArticleStatus;
  category: ArticleCategory;
  metaTitle: string | null;
  metaDescription: string | null;
  keywords: string[];
  noIndex: boolean;
  language: 'ar' | 'en';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: { id?: string; name: string; picture?: string | null } | null;
  updatedBy?: { id: string; name: string } | null;
}

/** Card shape returned by the public endpoints — no body, no draft fields. */
export interface IArticleCard {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  coverImage: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  category: ArticleCategory;
  seo: IArticleSeo;
  createdBy?: { name: string; picture?: string | null } | null;
}

/** Reader page payload: the article plus a short "keep reading" rail. */
export interface IArticleDetails extends IArticleCard {
  content: string;
  related: IArticleCard[];
}

/** What the dashboard form sends on create/update. */
export interface IArticlePayload {
  title: string;
  slug?: string;
  excerpt?: string | null;
  content: string;
  coverImage?: string | null;
  status?: ArticleStatus;
  category?: ArticleCategory;
  metaTitle?: string | null;
  metaDescription?: string | null;
  keywords?: string[];
  noIndex?: boolean;
  /** Detected from the body server-side; sent only to override a wrong guess. */
  language?: 'ar' | 'en';
}

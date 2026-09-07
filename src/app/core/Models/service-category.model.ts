/** One of the fixed practice-area categories. Metadata is resolved server-side. */
export interface IServiceCategory {
  id: string;
  /** URL key for /services/:slug. */
  slug: string;
  order: number;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  intro_ar: string;
  intro_en: string;
  /** Font Awesome class, e.g. "fa-briefcase". */
  icon: string;
  /** Hex accent for the card band, icon badge and page hero. */
  color: string;
  /** Count of published (active) services in this category — homepage list only. */
  serviceCount?: number;
}

/** Card shape returned inside a category page's `services` array. */
export interface ICategoryService {
  id: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  price: string | null;
  isFree: boolean;
  isInstallmentPlans: boolean;
}

/** `/public/service-categories/:slug` payload: the category plus its services. */
export interface IServiceCategoryDetails extends IServiceCategory {
  services: ICategoryService[];
}

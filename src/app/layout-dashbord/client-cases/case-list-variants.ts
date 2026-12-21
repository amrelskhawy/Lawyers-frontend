import { DashboardMetric } from '../../shared/dashboard-metrics/dashboard-metrics';
import { IColumn } from '../types/shared';

/** Summary counts a case list can show; null until the first page has loaded. */
export interface CaseListCounts {
  open: number | null;
  closed: number | null;
  tasks: number | null;
  neverScheduled: number | null;
  pastSession: number | null;
}

/** One choice of the status filter and the list params it sets. */
export interface CaseStatusOption {
  value: string;
  label: string;
  params: Record<string, string>;
}

/** What differs between the pages built on the shared cases list. */
export interface CaseListVariant {
  endpoint: string;
  title: string;
  subtitle: string;
  addLabel: string;
  searchPlaceholder: string;
  /** Adds through the quick pop-up rather than the full add-case page. */
  addInPopup: boolean;
  /** Taller stat cards with smaller labels (Figma 471:51340). */
  tallMetrics: boolean;
  /** The summary needs the open-tasks total from the tasks list. */
  showsTasks: boolean;
  statusOptions: CaseStatusOption[];
  /** The last two data columns, before the actions. */
  trailingColumns: IColumn[];
  metrics(counts: CaseListCounts): DashboardMetric[];
}

const sum = (...values: (number | null)[]) => (values.includes(null) ? null : values.reduce<number>((a, b) => a + (b ?? 0), 0));

const CASE_STATUS_COLUMNS: IColumn[] = [
  { key: 'حالة الطلب', value: 'status', minWidth: '110px', sortable: false },
  { key: 'dashboard_v2_session_date', value: 'sessionLabel', minWidth: '150px' },
];

const CASE_STATUS_OPTIONS: CaseStatusOption[] = [
  { value: '', label: 'غير المنتهية', params: {} },
  { value: 'all', label: 'كل الحالات', params: { includeClosed: 'true' } },
  { value: 'unscheduled', label: 'غير مجدولة', params: { onlyUnscheduled: 'true' } },
  { value: 'closed', label: 'مكتملة', params: { onlyClosed: 'true' } },
];

/** Figma 441:5058: the cases list opens on "كل الحالات", so it has no open-only entry. */
const CASE_LIST_STATUS_OPTIONS: CaseStatusOption[] = CASE_STATUS_OPTIONS.filter((o) => o.value !== '');

export type CaseListVariantName = 'cases' | 'potential' | 'unscheduled';

export const CASE_LIST_VARIANTS: Record<CaseListVariantName, CaseListVariant> = {
  // Figma 436:48749, 441:5058
  cases: {
    endpoint: 'cases',
    title: 'القضايا',
    subtitle: 'تابع جميع القضايا والعملاء المرتبطين بها',
    addLabel: 'اضافة قضية',
    searchPlaceholder: 'ابحث باسم القضية أو العميل…',
    addInPopup: false,
    tallMetrics: false,
    showsTasks: true,
    statusOptions: CASE_LIST_STATUS_OPTIONS,
    trailingColumns: [
      { key: 'حالة القضية', value: 'status', minWidth: '110px', sortable: false },
      { key: 'dashboard_v2_session_date', value: 'sessionLabel', minWidth: '150px' },
    ],
    metrics: (c) => [
      { label: 'إجمالي القضايا', value: sum(c.open, c.closed), action: 'all' },
      { label: 'إجمالي المهام', value: c.tasks, action: 'tasks' },
      { label: 'القضايا المنتهية', value: c.closed, action: 'closed' },
      { label: 'القضايا الأخرى', value: c.open, action: 'open' },
    ],
  },
  // Figma 471:51333
  potential: {
    endpoint: 'cases',
    title: 'عملاء محتملون',
    subtitle: 'الطلبات التي لم تُؤكَّد بعد، في انتظار الموافقة أو سداد العربون.',
    addLabel: 'إضافة طلب قضية',
    searchPlaceholder: 'ابحث باسم الطلب أو العميل…',
    addInPopup: true,
    tallMetrics: true,
    showsTasks: false,
    statusOptions: CASE_STATUS_OPTIONS,
    trailingColumns: CASE_STATUS_COLUMNS,
    metrics: (c) => [
      { label: 'إجمالي القضايا', value: sum(c.open, c.closed), action: 'all' },
      { label: 'انتظار الموافقة', value: c.open, action: 'open' },
      { label: 'القضايا الاخرى', value: c.closed, action: 'closed' },
    ],
  },
  // Figma 545:21923
  unscheduled: {
    endpoint: 'cases/unscheduled',
    title: 'القضايا غير المجدولة',
    subtitle: 'القضايا التي لم يُحدد لها موعد جلسة، أو مضت جلستها الأخيرة دون تسجيل موعد جديد',
    addLabel: 'اضافة قضية',
    searchPlaceholder: 'ابحث باسم القضية أو العميل…',
    addInPopup: false,
    tallMetrics: false,
    showsTasks: false,
    statusOptions: [
      { value: '', label: 'كل الحالات', params: {} },
      { value: 'none', label: 'لم تُحدد جلسة', params: { scheduling: 'none' } },
      { value: 'past', label: 'بانتظار موعد', params: { scheduling: 'past' } },
    ],
    trailingColumns: [
      { key: 'حالة الجدولة', value: 'scheduling', minWidth: '110px', sortable: false },
      { key: 'آخر جلسة', value: 'sessionLabel', minWidth: '150px' },
    ],
    metrics: (c) => [
      { label: 'إجمالي القضايا غير المجدولة', value: sum(c.neverScheduled, c.pastSession), action: 'all' },
      { label: 'لم تُحدد لها جلسة', value: c.neverScheduled, action: 'none' },
      { label: 'بانتظار موعد جديد', value: c.pastSession, action: 'past' },
    ],
  },
};

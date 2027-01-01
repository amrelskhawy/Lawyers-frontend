import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Data } from '../../core/Servies/data';
import {
  ACTIVITY_RESOURCE_OPTIONS,
  ROLE_LABELS,
  activityActionLabel,
  activityResourceLabel,
} from '../../core/utils/activity-labels';
import { AuditEntry, FieldChange, buildFieldChanges, isIsoTimestamp } from './audit-diff';

type FilterKey =
  'entity' | 'action' | 'actorId' | 'recordId' | 'field' | 'requestId' | 'from' | 'to';

const FILTER_KEYS: FilterKey[] = [
  'entity', 'action', 'actorId', 'recordId', 'field', 'requestId', 'from', 'to',
];

/** Same placeholder the backend writes for secret fields (core/audit/audit-values.ts). */
const REDACTED = '[REDACTED]';

const arDateTime = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
const arNumber = new Intl.NumberFormat('ar-EG-u-nu-latn');

/** Audit trail — every recorded write, expandable to its full details and field diff. */
@Component({
  selector: 'app-audit-logs',
  standalone: false,
  templateUrl: './audit-logs.html',
  styleUrl: './audit-logs.scss',
})
export class AuditLogs implements OnInit {
  private readonly data = inject(Data);

  readonly rows = signal<AuditEntry[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly page = signal(1);
  readonly limit = signal(25);
  readonly expanded = signal<Set<string>>(new Set());
  readonly users = signal<{ id: string; name: string }[]>([]);

  readonly entity = signal('');
  readonly action = signal('');
  readonly actorId = signal('');
  readonly recordId = signal('');
  readonly field = signal('');
  readonly requestId = signal('');
  readonly from = signal('');
  readonly to = signal('');

  readonly entityOptions = ACTIVITY_RESOURCE_OPTIONS.map((value) => ({
    value,
    label: activityResourceLabel(value),
  }));
  readonly actionOptions = (['CREATE', 'UPDATE', 'DELETE'] as const).map((value) => ({
    value,
    label: activityActionLabel(value),
  }));
  readonly totalLabel = computed(() => arNumber.format(this.total()));
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly rangeStart = computed(() => (this.total() ? (this.page() - 1) * this.limit() + 1 : 0));
  readonly rangeEnd = computed(() => Math.min(this.total(), this.page() * this.limit()));
  readonly hasFilters = computed(() => FILTER_KEYS.some((key) => this[key]()));

  /** Only the latest request may update the list, so a slow earlier response cannot overwrite newer filters. */
  private latestLoad = 0;

  ngOnInit() {
    this.load();
    this.data
      .get<{
        data: { id: string; name?: string; nameAr?: string; nameEn?: string; email: string }[];
      }>('admin/users')
      .subscribe({
        next: (res) =>
          this.users.set(
            (res?.data ?? [])
              .map((u) => ({ id: u.id, name: u.nameAr || u.name || u.nameEn || u.email }))
              .sort((a, b) => a.name.localeCompare(b.name, 'ar')),
          ),
        // The user filter is optional: without it the list still loads, just unfiltered by user.
        error: () => {},
      });
  }

  load() {
    const ticket = ++this.latestLoad;
    this.loading.set(true);
    this.error.set('');
    this.data
      .get<{ data: AuditEntry[]; meta: { total: number } }>('audit', this.queryParams())
      .subscribe({
        next: (res) => {
          if (ticket !== this.latestLoad) return;
          this.rows.set(res?.data ?? []);
          this.total.set(res?.meta?.total ?? 0);
          this.expanded.set(new Set());
          this.loading.set(false);
        },
        error: () => {
          if (ticket !== this.latestLoad) return;
          this.rows.set([]);
          this.total.set(0);
          this.error.set('تعذر تحميل سجل التدقيق');
          this.loading.set(false);
        },
      });
  }

  private queryParams(): Record<string, string | number> {
    // Day filters are Riyadh days (+03:00), inclusive at both ends.
    const params: Record<string, string | number> = { page: this.page(), limit: this.limit() };
    const values: Partial<Record<FilterKey, string>> = {
      entity: this.entity(),
      action: this.action(),
      actorId: this.actorId(),
      recordId: this.recordId().trim(),
      field: this.field().trim(),
      requestId: this.requestId().trim(),
    };
    for (const [key, value] of Object.entries(values)) if (value) params[key] = value;
    if (this.from()) params['from'] = `${this.from()}T00:00:00+03:00`;
    if (this.to()) params['to'] = `${this.to()}T23:59:59.999+03:00`;
    return params;
  }

  setFilter(key: FilterKey, value: string) {
    this[key].set(value);
    if (key === 'from' && this.to() && this.from() > this.to()) this.to.set(value);
    if (key === 'to' && this.from() && this.to() < this.from()) this.from.set(value);
    this.loadFirstPage();
  }

  resetFilters() {
    FILTER_KEYS.forEach((key) => this[key].set(''));
    this.loadFirstPage();
  }

  /** Show every change made by one HTTP request (one row's "requestId" link). */
  showRequest(requestId: string) {
    FILTER_KEYS.forEach((key) => this[key].set(''));
    this.requestId.set(requestId);
    this.loadFirstPage();
  }

  goTo(page: number) {
    if (page >= 1 && page <= this.pageCount()) {
      this.page.set(page);
      this.load();
    }
  }

  changeLimit(limit: number) {
    this.limit.set(limit);
    this.loadFirstPage();
  }

  /** Any change to the filters or page size starts again from page one. */
  private loadFirstPage() {
    this.page.set(1);
    this.load();
  }

  isOpen(id: string) {
    return this.expanded().has(id);
  }

  toggle(id: string) {
    const next = new Set(this.expanded());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.expanded.set(next);
  }

  // ── Presentation ──────────────────────────────────────────────────────
  count(n: number) {
    return arNumber.format(n);
  }

  dateTime(iso: string) {
    return arDateTime.format(new Date(iso));
  }

  actionLabel(action: string) {
    return activityActionLabel(action);
  }

  entityLabel(entity: string) {
    return activityResourceLabel(entity);
  }

  roleLabel(role: string | null): string {
    return role ? (ROLE_LABELS[role] ?? role) : '';
  }

  sourceLabel(entry: AuditEntry) {
    if (entry.source === 'SYSTEM') return 'مهمة تلقائية';
    return entry.actorName ? 'طلب من المستخدم' : 'طلب بدون تسجيل دخول';
  }

  changes(entry: AuditEntry): FieldChange[] {
    return buildFieldChanges(entry);
  }

  /** Number of fields behind the row (for the summary column). */
  changeCount(entry: AuditEntry): number {
    if (entry.bulkCount !== null) return entry.bulkCount;
    return entry.action === 'UPDATE'
      ? entry.changedFields.length
      : Object.keys(entry.newValues ?? entry.oldValues ?? {}).length;
  }

  /** Human-readable value: booleans as نعم/لا, dates localised, secrets masked, objects as JSON. */
  value(v: unknown): string {
    if (v === undefined || v === null || v === '') return '—';
    if (v === REDACTED) return 'مخفي';
    if (typeof v === 'boolean') return v ? 'نعم' : 'لا';
    if (isIsoTimestamp(v)) return arDateTime.format(new Date(v as string));
    if (typeof v === 'object') return JSON.stringify(v, null, 2);
    return String(v);
  }

  initials(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join(' ');
  }

  shortId(id: string | null) {
    return id ? id.slice(0, 8) : '—';
  }

  isDanger(action: string) {
    return action === 'DELETE';
  }
}

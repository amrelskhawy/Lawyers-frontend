import { format12h } from '../utils/time-format';

export type CaseAssignmentStatus = 'UNASSIGNED' | 'PENDING' | 'ACCEPTED' | 'REJECTED';

export type CaseType =
  | 'CRIMINAL'
  | 'ADMINISTRATIVE'
  | 'LABOR'
  | 'COMMERCIAL'
  | 'PENAL'
  | 'GENERAL'
  | 'PERSONAL_STATUS'
  | 'OTHER';

/** Litigation degree (درجة التقاضي) — each degree has a fixed display color. */
export type CaseDegree = 'FIRST_INSTANCE' | 'APPEAL' | 'CASSATION' | 'PETITION' | 'OTHER';

/** Where the case stands in its proceedings (مرحلة القضية). */
export type CaseStage =
  | 'FILE_REVIEW'
  | 'FILED'
  | 'UNDER_REVIEW'
  | 'ACCEPTED'
  | 'FIRST_INSTANCE'
  | 'APPEAL'
  | 'CASSATION'
  | 'RETRIAL'
  | 'ENFORCEMENT'
  | 'ENFORCEMENT_ACCEPTED';

/**
 * Outcome of the automatic "you still owe X" WhatsApp message the backend sends
 * when a case is closed. Returned only by `PATCH cases/:id/completion` with
 * `completed: true`; sending is best-effort, so `sent: false` never means the
 * case failed to close.
 */
export interface ICaseBalanceNotification {
  /** Money still owed across the case's fees contracts. 0 when fully paid. */
  remaining: number;
  sent: boolean;
  /** The number the message went to (or would have gone to). */
  phone?: string;
  /** Why nothing was sent, when the send was never attempted. */
  skippedReason?: 'NO_BALANCE' | 'NO_PHONE';
  /** WhatsApp provider failure, when the send was attempted and failed. */
  error?: string;
}

export type SessionAttendance = 'PENDING' | 'ATTENDED' | 'MISSED';

export interface ICaseSession {
  id: string;
  hijriDate: string;
  time: string;
  date: string;
  attendance: SessionAttendance;
}

export interface IDataCase {
  id: string;
  customerId: string;
  caseType: CaseType;
  otherCaseType: string | null;
  caseDegree: CaseDegree | null;
  otherDegreeText: string | null;
  caseStage?: CaseStage | null;
  caseDate: string;
  hijriDate: string | null;
  // true → shown in "Client Cases"; false (default) → shown in "Customer Meetings".
  isRealCustomer: boolean;
  // true (default) → the client came through the company;
  // false → a lawyer brought the client to the company.
  isCompany: boolean;
  // Set only when isCompany is false: the lawyer who brought the client in.
  // Attribution only — unrelated to the assignment slots below.
  sourceLawyerId: string | null;
  sourceLawyer?: { id: string; name: string } | null;

  // Lawyer slot
  wantsSpecificLawyer: boolean;
  preferredLawyerId: string | null;
  preferredLawyerName: string | null;
  assignmentStatus: CaseAssignmentStatus;
  lawyerAssignedAt: string | null;
  assignmentRejectedAt: string | null;
  assignmentRejectionReason: string | null;
  // Consultant slot (independent lifecycle)
  consultantId: string | null;
  consultantName: string | null;
  consultantAssignmentStatus: CaseAssignmentStatus;
  consultantAssignedAt: string | null;
  consultantAssignmentRejectedAt: string | null;
  consultantAssignmentRejectionReason: string | null;
  // Stand-ins: who covers each slot while its holder is away. Set directly by
  // staff (no accept/reject of their own) and cleared when the slot is emptied.
  tempLawyerId: string | null;
  tempLawyerName: string | null;
  tempConsultantId: string | null;
  tempConsultantName: string | null;
  sessionReceiverId: string | null;
  sessionReceiverName: string | null;
  // Canonical session date is Hijri (sessionHijriDate + sessionTime); sessionDate
  // is the derived Gregorian instant used by the reminder scheduler.
  sessionHijriDate: string | null;
  sessionTime: string | null;
  sessionDate: string | null;
  /** Every session date the case has had, oldest first. */
  sessions?: ICaseSession[];
  /** Session reports of this case (non-deleted); used for the calendar's report state. */
  sessionReports?: { id: string; sessionDate: string | null; sentToClientAt: string | null }[];
  // Court (المحكمة) + case number (رقم القضية), edited from the reminders dialog.
  courtName: string | null;
  caseNumber: string | null;

  hasStructuredNotes: boolean;
  weaknesses: string[];
  strengths: string[];
  gaps: string[];
  freeNotes: string | null;

  reportFileId: string | null;
  reportUrl: string | null;
  sentToClientAt: string | null;

  // Set when the case is marked "fully completed" from the reminders dialog.
  completedAt: string | null;
  completedById?: string | null;
  // Only present on the response to closing a case — see ICaseBalanceNotification.
  balanceNotification?: ICaseBalanceNotification;

  // Whether a consultant memo has been requested for this case.
  needsMemo?: boolean;
  memoDeadline?: string | null;
  memoType?: string | null;

  createdById: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;

  customer?: {
    agencyNumber?: string | null; id: string; fullName: string; email: string; phone: string; location?: string | null; nationalId?: string | null; nationality?: string | null; caseReportsFolderId?: string | null } | null;
  preferredLawyer?: { id: string; name: string } | null;
  consultant?: { id: string; name: string } | null;
  tempLawyer?: { id: string; name: string } | null;
  tempConsultant?: { id: string; name: string } | null;
  sessionReceiver?: { id: string; name: string } | null;
  createdBy?: { id: string; name: string } | null;
}

export type AssignmentKind = 'LAWYER' | 'CONSULTANT';

export interface ILawyerOption {
  id: string;
  name: string;
  email: string;
  role?: string;
}

/**
 * Display order + Arabic labels for the case-type checkbox grid.
 * Mirrors the backend CASE_TYPE_LABELS — the report renders them in this order.
 */
export const CASE_TYPE_OPTIONS: { value: CaseType; label: string }[] = [
  { value: 'CRIMINAL', label: 'جنائية' },
  { value: 'ADMINISTRATIVE', label: 'إدارية' },
  { value: 'LABOR', label: 'عمالية' },
  { value: 'COMMERCIAL', label: 'تجارية' },
  { value: 'PENAL', label: 'جزائية' },
  { value: 'GENERAL', label: 'عامة' },
  { value: 'PERSONAL_STATUS', label: 'أحوال شخصية' },
  { value: 'OTHER', label: 'أخرى' },
];

/** Arabic case-type label, using the free-text type for OTHER. */
export function caseTypeLabel(c: Pick<IDataCase, 'caseType' | 'otherCaseType'> | null | undefined): string {
  if (!c) return '';
  if (c.caseType === 'OTHER' && c.otherCaseType) return c.otherCaseType;
  return CASE_TYPE_OPTIONS.find((t) => t.value === c.caseType)?.label ?? '—';
}

/** Status pill shown on the case file and edit pages. */
export function caseStatus(c: Pick<IDataCase, 'completedAt' | 'sessionDate'> | null | undefined): { label: string; tone: 'done' | 'active' | 'pending' } {
  if (c?.completedAt) return { label: 'مكتملة', tone: 'done' };
  if (c?.sessionDate) return { label: 'قيد المتابعة', tone: 'active' };
  return { label: 'غير مجدولة', tone: 'pending' };
}

/**
 * Litigation degrees (الدرجات) with their fixed colors:
 * الابتدائية = أخضر، الاستئناف = أصفر، النقض = أزرق، الالتماس = برتقالي.
 * `colorLight` is the gradient end used by the dashboard stat cards.
 */
export const CASE_STAGE_OPTIONS: { value: CaseStage; label: string }[] = [
  { value: 'FILE_REVIEW', label: 'جاري دراسة الملفات' },
  { value: 'FILED', label: 'تم رفع الدعوى' },
  { value: 'UNDER_REVIEW', label: 'الدعوى تحت المراجعة' },
  { value: 'ACCEPTED', label: 'تم قبول الدعوى' },
  { value: 'FIRST_INSTANCE', label: 'المرحلة الابتدائية' },
  { value: 'APPEAL', label: 'مرحلة الاستئناف' },
  { value: 'CASSATION', label: 'مرحلة النقض' },
  { value: 'RETRIAL', label: 'التماس إعادة النظر' },
  { value: 'ENFORCEMENT', label: 'التنفيذ' },
  { value: 'ENFORCEMENT_ACCEPTED', label: 'قبول التنفيذ' },
];

export const CASE_DEGREE_OPTIONS: {
  value: CaseDegree;
  label: string;
  color: string;
  colorLight: string;
}[] = [
  { value: 'FIRST_INSTANCE', label: 'الابتدائية', color: '#16a34a', colorLight: '#4ade80' },
  { value: 'APPEAL', label: 'الاستئناف', color: '#eab308', colorLight: '#facc15' },
  { value: 'CASSATION', label: 'النقض', color: '#2563eb', colorLight: '#60a5fa' },
  { value: 'PETITION', label: 'الالتماس', color: '#f97316', colorLight: '#fb923c' },
  { value: 'OTHER', label: 'أخرى', color: '#8b5cf6', colorLight: '#a78bfa' },
];

/** Litigation degree as shown in case tables; '—' when none is set yet. */
export function caseDegreeLabel(c: Pick<IDataCase, 'caseDegree' | 'otherDegreeText'>): string {
  if (!c.caseDegree) return '—';
  if (c.caseDegree === 'OTHER' && c.otherDegreeText) return c.otherDegreeText;
  return CASE_DEGREE_OPTIONS.find((d) => d.value === c.caseDegree)?.label ?? '—';
}

/** Who brought the client in: the firm itself, or the named source lawyer. */
export function caseSourceLabel(c: Pick<IDataCase, 'isCompany' | 'sourceLawyer'>): string {
  return c.isCompany ? 'الشركة' : c.sourceLawyer?.name ?? '—';
}

/** Next session as "DD/MM/YYYY · h:mm ص" (Gregorian, local time); '—' when unscheduled. */
export function caseSessionLabel(c: Pick<IDataCase, 'sessionDate' | 'sessionTime'>): string {
  if (!c.sessionDate) return '—';
  const d = new Date(c.sessionDate);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return c.sessionTime ? `${date} · ${format12h(c.sessionTime, 'ar')}` : date;
}

/** When a pending request was sent, or a declined one refused, as "DD/MM/YYYY · h:mm ص". */
export function assignmentMoment(status: CaseAssignmentStatus, sentAt: string | null, rejectedAt: string | null): string {
  const at = status === 'PENDING' ? sentAt : status === 'REJECTED' ? rejectedAt : null;
  if (!at) return '';
  const d = new Date(at);
  return caseSessionLabel({ sessionDate: at, sessionTime: `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` });
}

export const REPORT_REQUIREMENTS: string[] = [
  'صورة الهوية',
  'رقم جوال أبشر',
  'العنوان الوطني',
  'صورة من المستندات',
  'تحميل تطبيق نفاذ',
];

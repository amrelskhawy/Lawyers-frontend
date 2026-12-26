/** Arabic labels for activity-log actions and resource types (shared by the activity log and overview). */
const ACTION_LABELS: Record<string, string> = {
  CREATE: 'إنشاء',
  UPDATE: 'تعديل',
  DELETE: 'حذف',
  LIST: 'عرض القائمة',
  VIEW: 'عرض',
  ASSIGN: 'تعيين محامٍ',
  ACCEPT_ASSIGNMENT: 'قبول التعيين',
  REJECT_ASSIGNMENT: 'رفض التعيين',
  CONFIRM: 'تأكيد',
  COMPLETE: 'إتمام',
  CANCEL: 'إلغاء',
  GENERATE_PDF: 'توليد PDF',
  SEND_TO_CLIENT: 'إرسال للعميل',
  UNASSIGN: 'إلغاء التعيين',
  SET_SESSION_DATE: 'تحديد موعد الجلسة',
  NO_SESSION_DATE: 'لا يوجد موعد للجلسة',
  SET_COMPLETION: 'إنهاء القضية',
  SET_CASE_DEGREE: 'تحديد درجة القضية',
  SET_CASE_STAGE: 'تحديد مرحلة القضية',
  DELETE_MANY: 'حذف متعدد',
  TOGGLE_STATUS: 'تغيير الحالة',
  SEND: 'إرسال',
  CREATE_SIGNING_LINK: 'إنشاء رابط التوقيع',
  SEND_SIGNING_LINK: 'إرسال رابط التوقيع',
  CREATE_UPLOAD_LINK: 'إنشاء رابط رفع للعميل',
  UPDATE_PROGRESS: 'تحديث التقدم',
  SET_STAND_IN: 'تعيين بديل',
  SET_CASE_COURT_INFO: 'تحديد بيانات المحكمة',
  BROADCAST: 'رسالة جماعية',
  UPLOAD_IMAGE: 'رفع صورة',
  APPROVE: 'اعتماد',
  REJECT: 'رفض',
  UPLOAD_SIGNED: 'رفع النسخة الموقّعة',
};

const RESOURCE_LABELS: Record<string, string> = {
  Case: 'قضية',
  Booking: 'حجز',
  Customer: 'عميل',
  User: 'مستخدم',
  SessionReport: 'تقرير جلسة',
  FieldVisitReport: 'تقرير زيارة',
  LawyerFeesContract: 'عقد أتعاب',
  CaseAttachment: 'مرفق قضية',
  Reminder: 'تذكير',
  Holiday: 'إجازة',
  Organizer: 'منظم',
  Service: 'خدمة',
  WorkingDay: 'يوم عمل',
  Task: 'مهمة',
  ContractPayment: 'دفعة عقد',
  Article: 'مقال',
  Signature: 'توقيع',
  MemoReminder: 'تذكير مذكرة',
  Feedback: 'رأي عميل',
  ConsultingRecord: 'استشارة',
  SigningDocument: 'مستند توقيع',
};

export const activityActionLabel = (action: string): string => ACTION_LABELS[action] ?? action;
export const activityResourceLabel = (resource: string): string =>
  RESOURCE_LABELS[resource] ?? resource;

/** Keep audit filters complete and aligned with the display labels. */
export const ACTIVITY_ACTION_OPTIONS = Object.keys(ACTION_LABELS);
export const ACTIVITY_RESOURCE_OPTIONS = Object.keys(RESOURCE_LABELS);

/** Arabic labels for user roles (shared by the activity log and the audit trail). */
export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'مدير',
  MODERATOR: 'مشرف',
  RECEPTIONIST: 'موظف استقبال',
  LAWYER: 'محامٍ',
  CONSULTANT: 'مستشار قانوني',
};

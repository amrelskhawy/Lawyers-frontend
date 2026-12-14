/** Labels and pill tones follow Figma 618:29960. */
export interface TaskOption {
  value: string;
  label: string;
  tone: string;
}

export const TASK_STATUSES: TaskOption[] = [
  { value: 'TODO', label: 'قيد الانتظار', tone: 'waiting' },
  { value: 'IN_PROGRESS', label: 'قيد التنفيذ', tone: 'info' },
  { value: 'DONE', label: 'تم التنفيذ', tone: 'done' },
];
export const TASK_PRIORITIES: TaskOption[] = [
  { value: 'LOW', label: 'منخفضة', tone: 'muted' },
  { value: 'MEDIUM', label: 'متوسطة', tone: 'info' },
  { value: 'HIGH', label: 'عاجلة', tone: 'urgent' },
];

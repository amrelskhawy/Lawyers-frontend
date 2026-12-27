import { IReminder } from '../Models/reminder.model';

export interface IReminderDayGroup {
  key: string;
  label: string;
  items: { reminder: IReminder; time: string; weekday: string }[];
}

/** The reminders list as Figma 1516:69245 shows it: oldest first, one heading per local day. */
export function groupRemindersByDay(reminders: IReminder[], lang: string, now = new Date()): IReminderDayGroup[] {
  const locale = lang === 'en' ? 'en-GB' : 'ar-u-nu-latn-ca-gregory';
  const fullDay = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const nearDays = new Map([[now.toDateString(), relative.format(0, 'day')], [tomorrow.toDateString(), relative.format(1, 'day')]]);

  const groups = new Map<string, IReminderDayGroup>();
  const ordered = [...reminders].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  for (const reminder of ordered) {
    const at = new Date(reminder.scheduledAt);
    const key = at.toDateString();
    const near = nearDays.get(key);
    const group = groups.get(key) ?? { key, label: near ? `${near} · ${fullDay.format(at)}` : fullDay.format(at), items: [] };
    group.items.push({
      reminder,
      time: at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      weekday: nearDays.get(key) === relative.format(0, 'day') ? near! : weekday.format(at),
    });
    groups.set(key, group);
  }
  return [...groups.values()];
}

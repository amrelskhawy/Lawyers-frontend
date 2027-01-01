import { IReminder } from '../Models/reminder.model';

export interface IReminderDayGroup {
  key: string;
  label: string;
  items: { reminder: IReminder; time: string; weekday: string }[];
}

/** The reminders list as Figma 1516:69245 shows it: oldest first, headings for each near day and one for the rest of the week. */
export function groupRemindersByDay(reminders: IReminder[], lang: string, now = new Date()): IReminderDayGroup[] {
  const locale = lang === 'en' ? 'en-GB-u-ca-islamic-umalqura' : 'ar-u-nu-latn-ca-islamic-umalqura';
  const fullDay = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const laterThisWeek = lang === 'en' ? 'Later this week' : 'لاحقًا هذا الأسبوع';
  const today = relative.format(0, 'day');
  const nearDays = new Map([[now.toDateString(), today], [tomorrow.toDateString(), relative.format(1, 'day')]]);

  const groups = new Map<string, IReminderDayGroup>();
  const ordered = [...reminders].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  for (const reminder of ordered) {
    const at = new Date(reminder.scheduledAt);
    const key = at.toDateString();
    const near = nearDays.get(key);
    const daysAhead = Math.round((new Date(key).getTime() - new Date(now.toDateString()).getTime()) / 86_400_000);
    const thisWeek = daysAhead > 1 && daysAhead < 7;
    const groupKey = thisWeek ? 'week' : key;
    const label = thisWeek ? laterThisWeek : near ? `${near} · ${fullDay.format(at)}` : fullDay.format(at);
    const group = groups.get(groupKey) ?? { key: groupKey, label, items: [] };
    group.items.push({
      reminder,
      time: at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      weekday: near === today ? today : weekday.format(at),
    });
    groups.set(groupKey, group);
  }
  return [...groups.values()];
}

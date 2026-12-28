import { IReminder } from '../Models/reminder.model';
import { groupRemindersByDay } from './reminder-groups';

const at = (id: string, date: Date) => ({ id, scheduledAt: date.toISOString() }) as IReminder;

describe('groupRemindersByDay', () => {
  const now = new Date(2026, 11, 9, 8);

  it('groups by local day, oldest first, and names today', () => {
    const groups = groupRemindersByDay(
      [at('next', new Date(2026, 11, 10, 10)), at('late', new Date(2026, 11, 9, 16, 30)), at('early', new Date(2026, 11, 9, 12))],
      'en',
      now,
    );

    expect(groups.map((group) => group.items.map((item) => item.reminder.id))).toEqual([['early', 'late'], ['next']]);
    expect(groups[0].label).toContain('today');
    expect(groups[1].label).toContain('tomorrow');
    expect(groups[0].items[0].time).toBe('12:00');
  });

  it('puts the days after tomorrow under one heading', () => {
    const groups = groupRemindersByDay([at('sun', new Date(2026, 11, 13, 11)), at('sat', new Date(2026, 11, 12, 9))], 'en', now);

    expect(groups.length).toBe(1);
    expect(groups[0].label).toBe('Later this week');
    expect(groups[0].items.map((item) => item.weekday)).toEqual(['Saturday', 'Sunday']);
  });

  it('returns no groups for no reminders', () => {
    expect(groupRemindersByDay([], 'ar', now)).toEqual([]);
  });
});

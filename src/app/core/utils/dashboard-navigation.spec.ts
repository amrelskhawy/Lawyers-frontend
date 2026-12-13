import { dashboardCommands, dashboardPath, isDashboardPreview } from './dashboard-navigation';

describe('dashboard navigation', () => {
  it('recognizes preview routes without matching similarly named routes', () => {
    expect(isDashboardPreview('/dashboard/v2')).toBeTrue();
    expect(isDashboardPreview('/dashboard/v2/client-cases/123?tab=payments')).toBeTrue();
    expect(isDashboardPreview('/dashboard/v20')).toBeFalse();
    expect(isDashboardPreview('/dashboard/content')).toBeFalse();
  });

  it('preserves detail ids, matrix parameters, and external destinations', () => {
    const commands = ['/dashboard/content/client-cases', '123', { tab: 'sessions' }];
    expect(dashboardCommands(commands, true)).toEqual(['/dashboard/v2/client-cases', '123', { tab: 'sessions' }]);
    expect(commands[0]).toBe('/dashboard/content/client-cases');
    expect(dashboardPath('/auth/login', true)).toBe('/auth/login');
    expect(dashboardPath('/dashboard/contentious', true)).toBe('/dashboard/contentious');
    expect(dashboardCommands([], true)).toEqual([]);
  });

  it('leaves all current dashboard navigation unchanged', () => {
    expect(dashboardPath('/dashboard/content/tasks?status=DONE', false))
      .toBe('/dashboard/content/tasks?status=DONE');
  });
});

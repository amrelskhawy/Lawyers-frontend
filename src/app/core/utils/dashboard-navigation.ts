import { NavigationExtras, Router } from '@angular/router';

export const CURRENT_DASHBOARD = '/dashboard/content';
export const PREVIEW_DASHBOARD = '/dashboard/v2';

export function isDashboardPreview(url: string): boolean {
  return /^\/dashboard\/v2(?:[/?#;]|$)/.test(url);
}

/** Keep deep links in the dashboard version the user explicitly opened. */
export function dashboardPath(path: string, preview: boolean): string {
  return preview
    ? path.replace(/^\/dashboard\/content(?=[/?#;]|$)/, PREVIEW_DASHBOARD)
    : path;
}

export function dashboardCommands(commands: readonly unknown[], preview: boolean): unknown[] {
  return commands.map((command, index) =>
    index === 0 && typeof command === 'string' ? dashboardPath(command, preview) : command,
  );
}

export function navigateDashboard(router: Router, commands: readonly unknown[], extras?: NavigationExtras) {
  return router.navigate(dashboardCommands(commands, isDashboardPreview(router.url)), extras);
}

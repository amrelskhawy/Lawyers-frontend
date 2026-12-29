type Role = 'ADMIN' | 'MODERATOR' | 'RECEPTIONIST' | 'LAWYER' | 'CONSULTANT';
export interface MenuItem {
  section: string;
  label: string;
  icon: string;
  route: string;
  roles: string[];
  exact?: boolean;
  badge?: boolean;
}

const ALL: Role[] = ['ADMIN', 'MODERATOR', 'RECEPTIONIST', 'LAWYER', 'CONSULTANT'];
const MANAGERS: Role[] = ['ADMIN', 'MODERATOR'];
const FRONT_DESK: Role[] = ['ADMIN', 'MODERATOR', 'RECEPTIONIST'];
const CASE_TEAM: Role[] = ['ADMIN', 'MODERATOR', 'LAWYER', 'CONSULTANT'];

/** Sidebar entries — order, labels and icons follow the Figma sidebar; roles mirror the route guards. */
export const DASHBOARD_MENU: MenuItem[] = [
  {
    section: 'NAV_HOME',
    label: 'dashboard_v2_overview',
    icon: 'grid',
    route: '/dashboard/content',
    roles: ALL,
    exact: true,
  },
  {
    section: 'NAV_HOME',
    label: 'activity_logs',
    icon: 'activity-02',
    route: '/dashboard/content/activity-logs',
    roles: ['ADMIN'],
  },
  {
    section: 'NAV_HOME',
    label: 'audit_trail',
    icon: 'file-01',
    route: '/dashboard/content/audit-logs',
    roles: ['ADMIN'],
  },
  {
    section: 'customers',
    label: 'customers',
    icon: 'user-group',
    route: '/dashboard/content/customers',
    roles: FRONT_DESK,
  },
  {
    section: 'customers',
    label: 'customer_meetings',
    icon: 'user-add-01',
    route: '/dashboard/content/customer-meetings',
    roles: ALL,
  },
  {
    section: 'customers',
    label: 'feedback',
    icon: 'bubble-chat',
    route: '/dashboard/content/feedback',
    roles: MANAGERS,
  },
  {
    section: 'dashboard_v2_cases',
    label: 'client_cases',
    icon: 'folder-01',
    route: '/dashboard/content/client-cases',
    roles: ALL,
  },
  {
    section: 'dashboard_v2_cases',
    label: 'cases_calendar',
    icon: 'calendar-01',
    route: '/dashboard/content/cases-calendar',
    roles: CASE_TEAM,
  },
  {
    section: 'dashboard_v2_cases',
    label: 'unscheduled_cases',
    icon: 'calendar-remove-01',
    route: '/dashboard/content/unscheduled-cases',
    roles: CASE_TEAM,
  },
  {
    section: 'dashboard_v2_cases',
    label: 'document_signer',
    icon: 'signature',
    route: '/dashboard/content/document-signer',
    roles: MANAGERS,
  },
  {
    section: 'dashboard_v2_work_management',
    label: 'tasks',
    icon: 'check-list',
    route: '/dashboard/content/tasks',
    roles: ALL,
    badge: true,
  },
  {
    section: 'dashboard_v2_work_management',
    label: 'consultant_reminders',
    icon: 'notification-01',
    route: '/dashboard/content/consultant-reminders',
    roles: CASE_TEAM,
  },
  {
    section: 'dashboard_v2_work_management',
    label: 'Reservations',
    icon: 'appointment-01',
    route: '/dashboard/content/reservations',
    roles: FRONT_DESK,
  },
  {
    section: 'dashboard_v2_work_management',
    label: 'work_holidays',
    icon: 'sun-01',
    route: '/dashboard/content/Holidays',
    roles: MANAGERS,
  },
  {
    section: 'dashboard_v2_finance',
    label: 'financials',
    icon: 'wallet-01',
    route: '/dashboard/content/financials',
    roles: ['ADMIN', 'RECEPTIONIST', 'LAWYER', 'CONSULTANT'],
  },
  {
    section: 'dashboard_v2_finance',
    label: 'lawyer_fees_contracts',
    icon: 'file-01',
    route: '/dashboard/content/lawyer-fees-contracts',
    roles: CASE_TEAM,
  },
  {
    section: 'dashboard_v2_website_content',
    label: 'services',
    icon: 'settings-03',
    route: '/dashboard/content/addservies',
    roles: MANAGERS,
  },
  {
    section: 'dashboard_v2_website_content',
    label: 'articles_page_title',
    icon: 'news',
    route: '/dashboard/content/articles',
    roles: MANAGERS,
  },
  {
    section: 'dashboard_v2_website_content',
    label: 'NAV_NEWS',
    icon: 'megaphone-01',
    route: '/dashboard/content/news',
    roles: MANAGERS,
  },
  {
    section: 'dashboard_v2_settings',
    label: 'dashboard_v2_message_history',
    icon: 'megaphone-01',
    route: '/dashboard/content/broadcasts',
    roles: ['ADMIN'],
  },
  {
    section: 'dashboard_v2_settings',
    label: 'users',
    icon: 'user-settings-01',
    route: '/dashboard/content/users',
    roles: ['ADMIN'],
  },
];

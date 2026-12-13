import { dashboardPath, isDashboardPreview, navigateDashboard } from '../../core/utils/dashboard-navigation';
import {
  Component,
  computed,
  DestroyRef,
  EventEmitter,
  HostListener,
  inject,
  Input,
  OnDestroy,
  OnInit,
  Output,
  signal,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { PwaInstallService } from '../../shared/pwa-install/pwa-install.service';
import { TaskCount } from '../../core/Servies/task-count';

type Role = 'ADMIN' | 'MODERATOR' | 'RECEPTIONIST' | 'LAWYER' | 'CONSULTANT';
interface MenuItem { section: string; label: string; icon: string; route: string; roles: string[]; exact?: boolean; badge?: boolean; }

const ALL: Role[] = ['ADMIN', 'MODERATOR', 'RECEPTIONIST', 'LAWYER', 'CONSULTANT'];
const MANAGERS: Role[] = ['ADMIN', 'MODERATOR'];
const FRONT_DESK: Role[] = ['ADMIN', 'MODERATOR', 'RECEPTIONIST'];
const CASE_TEAM: Role[] = ['ADMIN', 'MODERATOR', 'LAWYER', 'CONSULTANT'];

const SECTIONS = [
  { title: 'customers', icon: 'user-group' },
  { title: 'dashboard_v2_cases', icon: 'folder-01' },
  { title: 'dashboard_v2_work_management', icon: 'check-list' },
  { title: 'dashboard_v2_finance', icon: 'wallet-01' },
  { title: 'dashboard_v2_website_content', icon: 'news' },
  { title: 'dashboard_v2_settings', icon: 'user-settings-01' },
];

/** Sidebar entries — order, labels and icons follow the Figma sidebar; roles mirror the route guards. */
const MENU: MenuItem[] = [
  { section: 'NAV_HOME', label: 'dashboard_v2_overview', icon: 'grid', route: '/dashboard/content', roles: ALL, exact: true },
  { section: 'NAV_HOME', label: 'activity_logs', icon: 'activity-02', route: '/dashboard/content/activity-logs', roles: ['ADMIN'] },
  { section: 'customers', label: 'customers', icon: 'user-group', route: '/dashboard/content/customers', roles: FRONT_DESK },
  { section: 'customers', label: 'customer_meetings', icon: 'user-add-01', route: '/dashboard/content/customer-meetings', roles: ALL },
  { section: 'customers', label: 'feedback', icon: 'bubble-chat', route: '/dashboard/content/feedback', roles: MANAGERS },
  { section: 'dashboard_v2_cases', label: 'client_cases', icon: 'folder-01', route: '/dashboard/content/client-cases', roles: ALL },
  { section: 'dashboard_v2_cases', label: 'cases_calendar', icon: 'calendar-01', route: '/dashboard/content/cases-calendar', roles: CASE_TEAM },
  { section: 'dashboard_v2_cases', label: 'unscheduled_cases', icon: 'calendar-remove-01', route: '/dashboard/content/unscheduled-cases', roles: CASE_TEAM },
  { section: 'dashboard_v2_cases', label: 'document_signer', icon: 'signature', route: '/dashboard/content/document-signer', roles: MANAGERS },
  { section: 'dashboard_v2_work_management', label: 'tasks', icon: 'check-list', route: '/dashboard/content/tasks', roles: ALL, badge: true },
  { section: 'dashboard_v2_work_management', label: 'consultant_reminders', icon: 'notification-01', route: '/dashboard/content/consultant-reminders', roles: CASE_TEAM },
  { section: 'dashboard_v2_work_management', label: 'Reservations', icon: 'appointment-01', route: '/dashboard/content/reservations', roles: FRONT_DESK },
  { section: 'dashboard_v2_work_management', label: 'work_holidays', icon: 'sun-01', route: '/dashboard/content/Holidays', roles: MANAGERS },
  { section: 'dashboard_v2_finance', label: 'financials', icon: 'wallet-01', route: '/dashboard/content/financials', roles: ALL },
  { section: 'dashboard_v2_finance', label: 'lawyer_fees_contracts', icon: 'file-01', route: '/dashboard/content/lawyer-fees-contracts', roles: CASE_TEAM },
  { section: 'dashboard_v2_website_content', label: 'services', icon: 'settings-03', route: '/dashboard/content/addservies', roles: MANAGERS },
  { section: 'dashboard_v2_website_content', label: 'articles_page_title', icon: 'news', route: '/dashboard/content/articles', roles: MANAGERS },
  { section: 'dashboard_v2_website_content', label: 'NAV_NEWS', icon: 'megaphone-01', route: '/dashboard/content/news', roles: MANAGERS },
  { section: 'dashboard_v2_settings', label: 'dashboard_v2_message_history', icon: 'megaphone-01', route: '/dashboard/content/broadcasts', roles: ['ADMIN'] },
  { section: 'dashboard_v2_settings', label: 'users', icon: 'user-settings-01', route: '/dashboard/content/users', roles: ['ADMIN'] },
];

@Component({
  selector: 'app-menue',
  standalone: false,
  templateUrl: './menue.html',
  styleUrl: './menue.scss',
})
export class Menue implements OnInit, OnDestroy {
  ngOnInit(): void {
    // Seed the mobile flag from the current viewport. Without this it stays
    // `false` until a resize event fires, so a fresh mobile load renders the
    // open drawer as a squeezed icon-only rail with no labels.
    this.widthScreen.set(window.innerWidth < 768);
    this.GetDataMenue();
    this.openCurrentSection();
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.openCurrentSection());
    this.taskCount.startPolling();
  }

  ngOnDestroy(): void {
    this.taskCount.stopPolling();
  }

  constructor(private router: Router) { }
  private readonly destroyRef = inject(DestroyRef);

  /** Backs the "install app" button in the sidebar footer. */
  readonly pwa = inject(PwaInstallService);

  /** Unfinished-task count shown as a badge next to the Tasks entry. */
  readonly taskCount = inject(TaskCount);

  openWorkDay() {
    this.visibelform.set(true);
  }

  /** Install from the sidebar; collapses the menu on mobile so any iOS
   *  instruction banner isn't hidden behind the drawer. */
  onInstall() {
    this.onCloselMenue();
    this.pwa.install();
  }

  @Output() toggelMenue = new EventEmitter<boolean>();
  statusMenue = signal<boolean>(true);
  widthScreen = signal<boolean>(false);
  ListMenue = signal<MenuItem[]>([]);
  visibelform = signal<boolean>(false);
  canManageWorkDay = signal<boolean>(false);
  readonly openSections = signal<Set<string>>(new Set());
  /** Collapsible groups, in the Figma sidebar order. */
  readonly sections = computed(() => SECTIONS
    .map(section => ({ ...section, links: this.ListMenue().filter(link => link.section === section.title) }))
    .filter(section => section.links.length > 0));
  readonly homeLinks = computed(() => this.ListMenue().filter(link => link.section === 'NAV_HOME'));
  toggleSection(title: string) {
    const expanded = new Set(this.openSections());
    expanded.has(title) ? expanded.delete(title) : expanded.add(title);
    this.openSections.set(expanded);
  }
  private openCurrentSection() {
    const active = this.sections().find(section => section.links.some(link => this.router.url.split('?')[0] === dashboardPath(link.route, isDashboardPreview(this.router.url))));
    if (active) this.openSections.update(expanded => new Set([...expanded, active.title]));
  }

  @Input()
  set toggel(event: boolean) {
    this.statusMenue.set(event);
  }

  onCloselMenue() {
    this.toggelMenue.emit(false);
  }

  @HostListener('window:resize')
  onResize() {
    const isMobile = window.innerWidth < 768;
    this.widthScreen.set(isMobile);
  }

  GetDataMenue() {
    const raw = sessionStorage.getItem('user');
    if (!raw) return;
    const role: string = JSON.parse(raw).role;
    this.canManageWorkDay.set(role === 'ADMIN' || role === 'MODERATOR');
    this.ListMenue.set(MENU.filter(item => item.roles.includes(role)));
  }

  onLogout() {
    sessionStorage.removeItem('token');
    navigateDashboard(this.router, ['/']);
  }
}

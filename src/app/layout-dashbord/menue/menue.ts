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

import { DASHBOARD_MENU as MENU, type MenuItem } from '../../core/utils/dashboard-menu';

const SECTIONS = [
  { title: 'customers', icon: 'user-group' },
  { title: 'dashboard_v2_cases', icon: 'folder-01' },
  { title: 'dashboard_v2_work_management', icon: 'check-list' },
  { title: 'dashboard_v2_finance', icon: 'wallet-01' },
  { title: 'dashboard_v2_website_content', icon: 'news' },
  { title: 'dashboard_v2_settings', icon: 'user-settings-01' },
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

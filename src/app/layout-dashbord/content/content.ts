import { navigateDashboard } from '../../core/utils/dashboard-navigation';
import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { TaskCount } from '../../core/Servies/task-count';
import { Data } from '../../core/Servies/data';
import { Auth } from '../../core/Servies/auth';

@Component({
  selector: 'app-content',
  standalone: false,
  templateUrl: './content.html',
  styleUrl: './content.scss',
})
export class Content implements OnInit {
  constructor(
    private data: Data,
    public auth: Auth,
  ) {}
  readonly router = inject(Router);
  readonly preview = inject(ActivatedRoute).snapshot.data['dashboardV2'] === true;
  readonly accountMenu = signal(false);
  @HostListener('document:click') closeAccountMenu() {
    this.accountMenu.set(false);
  }
  @HostListener('document:keydown.escape') closeAccountMenuOnEscape() {
    this.accountMenu.set(false);
  }
  readonly taskCount = inject(TaskCount);
  readonly roleLabel = computed(() => {
    const roles: Record<string, string> = {
      ADMIN: 'dashboard_v2_administrator',
      MODERATOR: 'dashboard_v2_moderator',
      RECEPTIONIST: 'dashboard_v2_receptionist',
      LAWYER: 'dashboard_v2_lawyer',
      CONSULTANT: 'dashboard_v2_consultant',
    };
    return roles[this.auth.currentUser()?.role] || '';
  });
  search = '';
  readonly navigation = toSignal(
    this.router.events.pipe(filter((event) => event instanceof NavigationEnd)),
  );
  readonly pageTitle = computed(() => {
    this.navigation();
    const route = this.router.url.split('?')[0].split('/').pop() || '';
    const titles: Record<string, string> = {
      content: 'dashboard_v2_overview',
      customers: 'customers',
      'client-cases': 'dashboard_v2_cases',
      'customer-meetings': 'dashboard_v2_prospective_customers',
      tasks: 'dashboard_v2_task_management',
      reservations: 'reservations',
      financials: 'financials',
      'activity-logs': 'activity_logs',
      'audit-logs': 'audit_trail',
      'cases-calendar': 'cases_calendar',
      'consultant-reminders': 'consultant_reminders',
      'unscheduled-cases': 'unscheduled_cases',
      'document-signer': 'document_signer',
      'lawyer-fees-contracts': 'lawyer_fees_contracts',
      addservies: 'services',
      articles: 'articles_page_title',
      news: 'NAV_NEWS',
      users: 'dashboard_v2_users',
      Holidays: 'work_holidays',
      feedback: 'feedback',
      broadcasts: 'dashboard_v2_campaign_message_history',
    };
    return titles[route] || 'dashboard_v2_case_file';
  });
  readonly isOverview = computed(() => {
    this.navigation();
    return /^\/dashboard\/(content|v2)\/?$/.test(this.router.url.split('?')[0]);
  });
  readonly versionLink = computed(() => {
    this.navigation();
    const tree = this.router.parseUrl(this.router.url);
    const primary = tree.root.children['primary'];
    if (primary?.segments[1]) primary.segments[1].path = this.preview ? 'content' : 'v2';
    return tree;
  });

  searchDashboard() {
    const query = this.search.trim();
    if (!query) return;
    navigateDashboard(this.router, ['/dashboard/content/client-cases'], {
      queryParams: { search: query },
    });
  }

  ngOnInit(): void {
    // Refresh the signed-in user (incl. the latest profile picture) on dashboard
    // load, so the avatar updates without requiring a re-login.
    this.data.get<{ data: any }>('auth/user').subscribe({
      next: (res) => {
        if (res?.data) this.auth.setCurrentUser(res.data);
      },
      error: () => {
        /* stale session already handled by the error interceptor */
      },
    });
  }

  toggel = signal<boolean>(false);

  onToggelMenue(event: boolean) {
    this.toggel.set(event);
  }
}

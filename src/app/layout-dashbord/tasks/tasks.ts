import { formatDate } from '@angular/common';
import { Component, OnDestroy, OnInit, Optional, ViewChild, computed, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { IColumn } from '../types/shared';
import { Auth } from '../../core/Servies/auth';
import { Data } from '../../core/Servies/data';
import { TaskCount } from '../../core/Servies/task-count';
import { TASK_PRIORITIES, TASK_STATUSES, TaskOption } from './task-options';

type TaskScope = 'all' | 'created' | 'completed' | 'total';

const SCOPE_TABS: { value: TaskScope; label: string }[] = [
  { value: 'total', label: 'جميع المهام' },
  { value: 'all', label: 'كل المهام' },
  { value: 'created', label: 'مهامي' },
  { value: 'completed', label: 'المكتملة' },
];
const optionOf = (options: readonly TaskOption[], value: string) => options.find((o) => o.value === value) ?? options[0];

/** Two letters at most — an Arabic name's first two words read best. */
function initialsOf(name: string): string {
  return (name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('');
}

/**
 * Tasks list — Figma 618:29960. The server already limits the response to tasks
 * the signed-in user created or was assigned to (plus shared ones for managers).
 */
@Component({
  selector: 'app-tasks',
  standalone: false,
  templateUrl: './tasks.html',
  styleUrl: './tasks.scss',
})
export class Tasks implements OnInit, OnDestroy {
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  readonly columns: IColumn[] = [
    { key: 'عنوان المهمة', value: 'title', minWidth: '201px' },
    { key: 'أنشأها', value: 'createdByName', minWidth: '150px', sortable: false },
    { key: 'تاريخ الاستحقاق', value: 'dueDate', minWidth: '150px' },
    { key: 'المسؤول', value: 'assigneeNames', minWidth: '130px', sortable: false },
    { key: 'الأولوية', value: 'priority', minWidth: '130px' },
    { key: 'الحالة', value: 'status', minWidth: '120px' },
  ];
  readonly searchFields = ['title', 'assigneeNames', 'createdByName'];
  readonly statusOptions = TASK_STATUSES;
  readonly priorityOptions = TASK_PRIORITIES;
  visibelform = signal<boolean>(false);
  visibelShow = signal<boolean>(false);
  selectedTask = signal<any>(null);

  /** Server-side filters handed to the crud page. */
  extraParams = signal<{ [key: string]: any }>({ excludeStatus: 'DONE' });
  activeScope = signal<TaskScope>('all');

  /** Staff for the user filters. */
  users = signal<{ label: string; value: string }[]>([]);
  selectedUserId = signal<string | null>(null);
  readonly selectedCreatorId = signal('');
  readonly selectedStatus = signal('');
  readonly selectedPriority = signal('');
  /** Phone only: the filters open as a bottom sheet. */
  filterSheetOpen = signal<boolean>(false);

  readonly tabs = computed(() => {
    const counts = this.taskCount.scopeCounts();
    return SCOPE_TABS.map((tab) => ({ ...tab, count: tab.value === 'total' ? counts.all + counts.completed : counts[tab.value] }));
  });
  readonly metrics = computed(() => {
    const counts = this.taskCount.scopeCounts();
    return [
      { label: 'إجمالي المهام', value: counts.all + counts.completed, action: 'total', active: this.activeScope() === 'total' },
      { label: 'قيد الانتظار', value: counts.all, action: 'all', active: this.activeScope() === 'all' },
      { label: 'المهام المكتملة', value: counts.completed, action: 'completed', active: this.activeScope() === 'completed' },
    ];
  });

  constructor(
    private auth: Auth,
    private Data: Data,
    /** Read by the template so the sidebar badge follows this list. */
    public taskCount: TaskCount,
    @Optional() private route?: ActivatedRoute,
  ) {}

  ngOnInit() {
    const scope = this.route?.snapshot.queryParamMap.get('scope');
    if (SCOPE_TABS.some(tab => tab.value === scope)) this.setScope(scope as TaskScope);
    this.Data.get<any>('tasks/assignable-users').subscribe((res) => {
      this.users.set((res?.data ?? []).map((u: any) => ({ label: u.name, value: u.id })));
    });
  }

  /** The filter lives on a root service, so leaving the page must clear it. */
  /** The user filter lives on a root service, so leaving the page must clear it. */
  ngOnDestroy() {
    this.taskCount.userFilter.set(null);
  }

  private get myId(): string {
    return this.auth.currentUser()?.id ?? '';
  }

  private get isManager(): boolean {
    const role = this.auth.currentUser()?.role;
    return role === 'ADMIN' || role === 'MODERATOR';
  }

  dataMapper = (item: any) => {
    const due = item.dueDate ? new Date(item.dueDate) : null;
    return {
      ...item,
      statusPill: optionOf(TASK_STATUSES, item.status),
      priorityPill: optionOf(TASK_PRIORITIES, item.priority),
      // Kept for client-side search only; the cell renders the avatars.
      assigneeNames: (item.assignees ?? []).map((a: any) => a.user?.name).filter(Boolean).join('، '),
      assigneeAvatars: this.toAvatars(item),
      createdByName: item.createdBy?.name ?? '',
      // Due dates are calendar days stored at UTC midnight, so format in UTC to keep the picked day.
      dueDateLabel: due ? formatDate(due, 'dd/MM/yyyy', 'en-US', 'UTC') : '—',
      // Overdue only matters while there is still work left on the task.
      isOverdue: !!due && due.getTime() < Date.now() && item.status !== 'DONE',
      isMine: item.createdById === this.myId,
      canChangeStatus: this.isParticipant(item),
      // Deleting is the creator's, plus an ADMIN/MODERATOR assigned to the task.
      canDelete: item.createdById === this.myId || (this.isManager && this.isParticipant(item)),
    };
  };

  /** One ring per person assigned to the task. */
  private toAvatars(item: any) {
    return (item.assignees ?? [])
      .filter((a: any) => !!a.user)
      .map((a: any) => ({
        id: a.user.id,
        name: a.user.name,
        initials: initialsOf(a.user.name),
      }));
  }

  private isParticipant(item: any): boolean {
    return (
      item.createdById === this.myId ||
      (item.assignees ?? []).some((a: any) => a.userId === this.myId)
    );
  }

  setScope(scope: TaskScope) {
    this.activeScope.set(scope);
    this.selectedStatus.set('');
    this.applyFilters();
  }

  filterByMetric(action: string) {
    if (action === 'total' || action === 'all' || action === 'completed') this.setScope(action);
  }

  setFilter(filter: 'status' | 'priority' | 'creator', value: string) {
    const target = { status: this.selectedStatus, priority: this.selectedPriority, creator: this.selectedCreatorId }[filter];
    target.set(value);
    this.applyFilters();
  }

  /** Clears every filter in one pass, so the list refetches once. */
  resetFilters() {
    this.selectedStatus.set('');
    this.selectedPriority.set('');
    this.selectedCreatorId.set('');
    this.selectedUserId.set(null);
    this.taskCount.userFilter.set(null);
    this.applyFilters();
  }

  /** The tab counts follow the user filter too, so they refresh with the list. */
  onUserChange(userId: string) {
    this.selectedUserId.set(userId || null);
    this.taskCount.userFilter.set(userId || null);
    this.applyFilters();
  }

  private applyFilters() {
    const scope = this.activeScope();
    const params: { [key: string]: any } = scope === 'completed' ? { status: 'DONE' } : scope === 'total' ? {} : { excludeStatus: 'DONE' };
    if (scope === 'created') params['mine'] = 'created';
    if (this.selectedStatus() && scope !== 'completed') {
      params['status'] = this.selectedStatus();
      delete params['excludeStatus'];
    }
    if (this.selectedPriority()) params['priority'] = this.selectedPriority();
    if (this.selectedUserId()) params['userId'] = this.selectedUserId();
    if (this.selectedCreatorId()) params['createdById'] = this.selectedCreatorId();
    this.extraParams.set(params);
  }

  onAdd() {
    this.selectedTask.set(null);
    this.visibelform.set(true);
  }

  onEdit(item: any) {
    this.selectedTask.set(item);
    this.visibelform.set(true);
  }

  onView(item: any) {
    this.selectedTask.set(item);
    this.visibelShow.set(true);
  }

  /**
   * Assignees can advance a task without being allowed to edit it. Completing
   * a task moves it off whichever tab is active, so the list must reload.
   */
  onStatusChange(item: any, status: string) {
    if (!status || status === item.status) return;
    this.Data.patch(`tasks/${item.id}/progress`, { status }).subscribe(() =>
      this.crudPage.loadData(),
    );
  }

  /** Progress notes are saved from the details dialog by creator or assignee. */
  onNotesSaved() {
    this.crudPage.loadData();
  }

  HandelResponseSuccess() {
    this.crudPage.loadData();
    this.visibelform.set(false);
  }
}

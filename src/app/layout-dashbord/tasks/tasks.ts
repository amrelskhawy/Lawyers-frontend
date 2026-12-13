import { Content } from '../content/content';
import { formatDate } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { DashboardCrudPage } from '../dashboard-crud-page/dashboard-crud-page';
import { IColumn } from '../types/shared';
import { Auth } from '../../core/Servies/auth';
import { Data } from '../../core/Servies/data';
import { TaskCount } from '../../core/Servies/task-count';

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
 * Tasks list. The server already limits the response to tasks the signed-in
 * user created or was assigned to, so there is nothing to filter here — even an
 * ADMIN sees only their own slice.
 */
@Component({
  selector: 'app-tasks',
  standalone: false,
  templateUrl: './tasks.html',
  styleUrl: './tasks.scss',
})
export class Tasks implements OnInit, OnDestroy {
  readonly preview = inject(Content).preview;
  @ViewChild(DashboardCrudPage) crudPage!: DashboardCrudPage;

  columns: IColumn[] = [];
  searchFields = ['title', 'description', 'assigneeNames', 'statusLabel', 'priorityLabel'];
  visibelform = signal<boolean>(false);
  visibelShow = signal<boolean>(false);
  selectedTask = signal<any>(null);

  /** Server-side filters handed to the crud page. */
  extraParams = signal<{ [key: string]: any }>({ excludeStatus: 'DONE' });
  activeScope = signal<'all' | 'created' | 'assigned' | 'completed'>('all');

  /** Staff for the user filter; picking one keeps the tasks they created or are assigned to. */
  users = signal<{ label: string; value: string }[]>([]);
  selectedUserId = signal<string | null>(null);
  readonly selectedStatus = signal('');
  readonly selectedPriority = signal('');
  readonly priorities = ['LOW', 'MEDIUM', 'HIGH'];
  setStatusFilter(value: string) { this.selectedStatus.set(value); this.applyFilters(); }
  setPriorityFilter(value: string) { this.selectedPriority.set(value); this.applyFilters(); }

  statusOptions: { label: string; value: string }[] = [];

  constructor(
    private translate: TranslateService,
    private auth: Auth,
    private Data: Data,
    /** Read by the template so the sidebar badge follows this list. */
    public taskCount: TaskCount,
  ) {}

  ngOnInit() {
    this.columns = [
      { key: '#', value: 'index' },
      { key: this.translate.instant('task_title'), value: 'title', frozen: true },
      { key: this.translate.instant('task_status'), value: 'statusLabel' },
      { key: this.translate.instant('task_priority'), value: 'priorityLabel' },
      { key: this.translate.instant('task_assignees'), value: 'assigneeNames', sortable: false },
      { key: this.translate.instant('task_due_date'), value: 'dueDateLabel' },
      { key: this.translate.instant('task_created_by'), value: 'createdByName', sortable: false },
      { key: this.translate.instant('created_at'), value: 'createdAt' },
    ];

    // Labels stay as i18n keys and are translated by the pipe in the template:
    // ngOnInit runs before the language file resolves, so instant() here would
    // bake in the raw key.
    this.statusOptions = ['TODO', 'IN_PROGRESS', 'DONE'].map((value) => ({
      label: `task_status_${value}`,
      value,
    }));

    this.Data.get<any>('tasks/assignable-users').subscribe((res) => {
      this.users.set((res?.data ?? []).map((u: any) => ({ label: u.name, value: u.id })));
    });
  }

  /** The filter lives on a root service, so leaving the page must clear it. */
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

  dataMapper = (item: any, index: number) => {
    const due = item.dueDate ? new Date(item.dueDate) : null;
    return {
      ...item,
      index: index + 1,
      // Kept for client-side search only — the cells render the pipe instead.
      statusLabel: this.translate.instant(`task_status_${item.status}`),
      priorityLabel: this.translate.instant(`task_priority_${item.priority}`),
      assigneeNames: (item.assignees ?? []).map((a: any) => a.user?.name).filter(Boolean).join('، '),
      // Rings rendered in the cell; the joined names above stay for search.
      assigneeAvatars: this.toAvatars(item),
      createdByName: item.createdBy?.name ?? '',
      // Same layout as the created-at column. Due dates are calendar days stored at
      // UTC midnight (no time picked), so format in UTC to keep the picked day.
      dueDateLabel: due ? formatDate(due, 'yyyy/MM/dd', 'en-US', 'UTC') : '—',
      // Overdue only matters while there is still work left on the task.
      isOverdue: !!due && due.getTime() < Date.now() && item.status !== 'DONE',
      isMine: item.createdById === this.myId,
      canChangeStatus: this.isParticipant(item),
      // Deleting is the creator's, plus an ADMIN/MODERATOR assigned to the task.
      canDelete:
        item.createdById === this.myId || (this.isManager && this.isParticipant(item)),
    };
  };

  /** One ring per person assigned to the task. */
  private toAvatars(item: any) {
    return (item.assignees ?? [])
      .filter((a: any) => !!a.user)
      .map((a: any) => ({
        id: a.user.id,
        name: a.user.name,
        tooltip: a.user.name,
        initials: initialsOf(a.user.name),
      }));
  }

  private isParticipant(item: any): boolean {
    return (
      item.createdById === this.myId ||
      (item.assignees ?? []).some((a: any) => a.userId === this.myId)
    );
  }

  setScope(scope: 'all' | 'created' | 'assigned' | 'completed') {
    this.activeScope.set(scope);
    this.selectedStatus.set('');
    this.applyFilters();
  }

  /** The tab counts follow the user filter too, so they refresh with the list. */
  onUserChange(userId: string | null) {
    this.selectedUserId.set(userId ?? null);
    this.taskCount.userFilter.set(userId ?? null);
    this.applyFilters();
  }

  private applyFilters() {
    const scope = this.activeScope();
    const params: { [key: string]: any } =
      scope === 'completed'
        ? { status: 'DONE' }
        : scope === 'all'
          ? { excludeStatus: 'DONE' }
          : { mine: scope, excludeStatus: 'DONE' };
    const userId = this.selectedUserId();
    if (userId) params['userId'] = userId;
    if (this.selectedStatus() && scope !== 'completed') {
      params['status'] = this.selectedStatus();
      delete params['excludeStatus'];
    }
    if (this.selectedPriority()) params['priority'] = this.selectedPriority();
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

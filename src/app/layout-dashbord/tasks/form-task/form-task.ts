import { Component, EventEmitter, Input, OnInit, Output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Data } from '../../../core/Servies/data';
import { Auth } from '../../../core/Servies/auth';
import { toIsoCalendarDate } from '../../../core/utils/date-format';
import { TASK_PRIORITIES } from '../task-options';

/** Create/edit dialog. Any staff member may create a task and assign it to anyone. */
@Component({
  selector: 'app-form-task',
  standalone: false,
  templateUrl: './form-task.html',
  styleUrl: './form-task.scss',
})
export class FormTask implements OnInit {
  @Input() visible: boolean = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() success = new EventEmitter<boolean>();

  @Input() set objdata(value: any) {
    this.editing.set(value ?? null);
    if (this.Form().controls['title']) this.patchForm(value);
  }

  Form = signal<FormGroup>(new FormGroup({}));
  editing = signal<any>(null);
  users = signal<{ label: string; value: string }[]>([]);

  readonly priorityOptions = TASK_PRIORITIES;
  readonly submitting = signal(false);

  constructor(
    private FB: FormBuilder,
    private Data: Data,
    private auth: Auth,
  ) {}

  /** Only an ADMIN/MODERATOR may share a task with other managers. */
  get canShareWithManagers(): boolean {
    const role = this.auth.currentUser()?.role;
    return role === 'ADMIN' || role === 'MODERATOR';
  }

  ngOnInit(): void {
    this.createForm();
    this.patchForm(this.editing());
    this.loadUsers();
  }

  createForm() {
    this.Form.set(
      this.FB.group({
        title: ['', [Validators.required, Validators.maxLength(200)]],
        description: [''],
        priority: ['MEDIUM', Validators.required],
        dueDate: [null],
        assigneeIds: [[]],
        isVisibleForOtherAdmins: [false],
      }),
    );
  }

  private patchForm(task: any) {
    if (!task) {
      this.resetForm();
      return;
    }
    this.Form().patchValue({
      title: task.title ?? '',
      description: task.description ?? '',
      priority: task.priority ?? 'MEDIUM',
      dueDate: task.dueDate ? new Date(task.dueDate) : null,
      assigneeIds: (task.assignees ?? []).map((a: any) => a.userId),
      isVisibleForOtherAdmins: task.isVisibleForOtherAdmins ?? false,
    });
  }

  /** The blank state, shared by "add" and by a successful save. */
  private resetForm() {
    this.Form().reset({
      priority: 'MEDIUM',
      assigneeIds: [],
      isVisibleForOtherAdmins: false,
    });
  }

  loadUsers() {
    this.Data.get<any>('tasks/assignable-users').subscribe((res) => {
      this.users.set(
        (res.data as any[]).map((u) => ({ label: u.name, value: u.id })),
      );
    });
  }

  onSubmit() {
    if (this.Form().invalid) {
      this.Form().markAllAsTouched();
      return;
    }

    const raw = this.Form().value;
    const body = {
      ...raw,
      description: raw.description?.trim() ? raw.description.trim() : null,
      dueDate: toIsoCalendarDate(raw.dueDate),
      assigneeIds: raw.assigneeIds ?? [],
    };

    const task = this.editing();
    const request = task?.id ? this.Data.put(`tasks/${task.id}`, body) : this.Data.post('tasks', body);
    this.submitting.set(true);
    request.pipe(finalize(() => this.submitting.set(false))).subscribe(() => this.handelResponseSuccess());
  }

  handelResponseSuccess() {
    this.resetForm();
    this.editing.set(null);
    this.success.emit(true);
  }

  closeDialog() {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  getControlName(controlName: string) {
    return this.Form().get(controlName);
  }
}

import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { Data } from '../../core/Servies/data';

export type BroadcastAudience = 'users' | 'customers';

@Component({
  selector: 'app-broadcast-dialog',
  standalone: false,
  templateUrl: './broadcast-dialog.html',
  styleUrl: './broadcast-dialog.scss',
})
export class BroadcastDialog {
  @Input() visible = false;
  @Input() audience: BroadcastAudience = 'users';
  @Input() filters: Record<string, any> = {};
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() sent = new EventEmitter<void>();

  readonly roles = [
    { label: 'مدير', value: 'ADMIN' },
    { label: 'مشرف', value: 'MODERATOR' },
    { label: 'موظف استقبال', value: 'RECEPTIONIST' },
    { label: 'محامي', value: 'LAWYER' },
    { label: 'مستشار قانوني', value: 'CONSULTANT' },
  ];
  selectedRoles = this.roles.map((role) => role.value);
  label = '';
  message = '';
  file: File | null = null;
  saving = signal(false);
  error = signal('');
  result = signal('');

  constructor(private data: Data) {}

  get isUsers() { return this.audience === 'users'; }
  get audienceLabel() { return this.isUsers ? 'المستخدمين' : 'العملاء'; }

  onShow() {
    this.label = '';
    this.message = '';
    this.file = null;
    this.selectedRoles = this.roles.map((role) => role.value);
    this.error.set('');
    this.result.set('');
  }

  close() {
    this.visible = false;
    this.visibleChange.emit(false);
  }

  toggleRole(role: string) {
    this.selectedRoles = this.selectedRoles.includes(role)
      ? this.selectedRoles.filter((item) => item !== role)
      : [...this.selectedRoles, role];
  }

  /** Mirrors the backend's per-type caps (BroadcastsService.assertSupportedMedia) so bad files are caught before upload. */
  private static readonly MEDIA_LIMITS: { test: (type: string) => boolean; max: number; label: string }[] = [
    { test: (type) => type.startsWith('image/'), max: 5 * 1024 * 1024, label: 'الصورة بحجم لا يتجاوز 5 ميجابايت' },
    { test: (type) => type.startsWith('video/'), max: 16 * 1024 * 1024, label: 'الفيديو بحجم لا يتجاوز 16 ميجابايت' },
    { test: (type) => type === 'application/pdf', max: 100 * 1024 * 1024, label: 'ملف PDF بحجم لا يتجاوز 100 ميجابايت' },
  ];

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    const rule = BroadcastDialog.MEDIA_LIMITS.find(({ test }) => test(file.type));
    if (!rule) {
      this.error.set('نوع الملف غير مدعوم، يمكنك إرفاق صورة أو فيديو أو PDF فقط');
      input.value = '';
      return;
    }
    if (file.size > rule.max) {
      this.error.set(`يرجى اختيار ${rule.label}`);
      input.value = '';
      return;
    }
    this.file = file;
    this.error.set('');
  }

  submit() {
    if (!this.label.trim() || this.label.trim().length > 120) {
      this.error.set('أدخل اسم حملة لا يتجاوز 120 حرفاً');
      return;
    }
    if (this.result()) return;
    if (this.saving() || (!this.message.trim() && !this.file)) {
      if (!this.message.trim() && !this.file) this.error.set('اكتب رسالة أو أرفق ملف لإرسالها');
      return;
    }
    if (this.isUsers && !this.selectedRoles.length) {
      this.error.set('اختر دوراً واحداً على الأقل');
      return;
    }
    const form = new FormData();
    form.append('label', this.label.trim());
    form.append('message', this.message.trim());
    if (this.file) form.append('file', this.file);
    if (this.filters['search']) form.append('search', this.filters['search']);
    if (this.isUsers) {
      form.append('roles', JSON.stringify(this.selectedRoles));
      if (this.filters['role']) form.append('role', this.filters['role']);
    }
    this.saving.set(true);
    this.error.set('');
    this.data.post<{ data: { broadcastId: string; recipients: number; sent: number; failed: number } }>(`broadcasts/${this.audience}`, form).subscribe({
      next: (response) => {
        this.saving.set(false);
        const data = response.data;
        this.result.set(`تم الإرسال إلى ${data.sent} من أصل ${data.recipients}${data.failed ? ` (تعذر إرسال ${data.failed})` : ''}`);
        this.sent.emit();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err?.error?.message ?? 'تعذر إرسال الرسالة، حاول مرة أخرى');
      },
    });
  }
}

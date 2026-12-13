import { Component, OnInit, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { from, throwError } from 'rxjs';
import { catchError, concatMap } from 'rxjs/operators';
import { Data } from '../core/Servies/data';
import { PUBLIC_LINK_TTL_HOURS } from '../core/utils/public-links';

type Phase = 'verify' | 'upload';

interface UploadedFile {
  id: string;
  fileName: string;
}

/**
 * Public page reached from the client upload link. The client proves who they
 * are with their national ID (as on the contract signing page), then uploads
 * files into their own folder. Every upload re-sends the ID — the backend
 * checks it on each call.
 */
@Component({
  selector: 'app-upload-files',
  standalone: false,
  templateUrl: './upload-files.html',
  styleUrls: ['../sign-contract/sign-contract.scss', './upload-files.scss'],
})
export class UploadFiles implements OnInit {
  constructor(
    private fb: FormBuilder,
    private data: Data,
    private route: ActivatedRoute,
    private translate: TranslateService,
  ) {}

  token = signal<string>('');
  phase = signal<Phase>('verify');
  loading = signal<boolean>(false);
  error = signal<string>('');
  clientName = signal<string>('');
  expiresAt = signal<string | null>(null);
  readonly linkTtlHours = PUBLIC_LINK_TTL_HOURS;
  selectedFiles = signal<File[]>([]);
  uploaded = signal<UploadedFile[]>([]);

  verifyForm!: FormGroup;

  ngOnInit() {
    // Public page — not under the layouts that load translations.
    const saved = (typeof localStorage !== 'undefined' && localStorage.getItem('Language')) || 'ar';
    const lang = saved === 'ar' || saved === 'en' ? saved : 'ar';
    this.translate.setDefaultLang('ar');
    this.translate.use(lang);
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;

    this.token.set(this.route.snapshot.paramMap.get('token') ?? '');
    this.verifyForm = this.fb.group({
      idNumber: ['', [Validators.required, Validators.minLength(4)]],
    });
  }

  private get idNumber(): string {
    return this.verifyForm.value.idNumber;
  }

  verify() {
    if (this.verifyForm.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.data
      .post<{ data: { clientName: string | null; expiresAt: string } }>(`public/case-upload/${this.token()}/verify`, {
        idNumber: this.idNumber,
      })
      .subscribe({
        next: (res) => {
          this.clientName.set(res.data?.clientName ?? '');
          this.expiresAt.set(res.data?.expiresAt ?? null);
          this.phase.set('upload');
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(err?.error?.message ?? 'IDENTITY_MISMATCH');
          this.loading.set(false);
        },
      });
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    this.selectedFiles.set(input.files ? Array.from(input.files) : []);
    input.value = '';
  }

  removeSelectedFile(index: number) {
    this.selectedFiles.update((files) => files.filter((_, i) => i !== index));
  }

  /** Upload the picked files one at a time; each done file leaves the queue. */
  upload() {
    const files = this.selectedFiles();
    if (!files.length || this.loading()) return;

    this.loading.set(true);
    this.error.set('');
    from(files)
      .pipe(
        concatMap((file) =>
          // Read the bytes up front: a file that vanished or is cloud-only on the device
          // fails here with a clear error instead of sending a truncated multipart body.
          from(file.arrayBuffer()).pipe(
            catchError(() => throwError(() => ({ error: { message: 'UPLOAD_INTERRUPTED' } }))),
            concatMap((buffer) => {
              const formData = new FormData();
              formData.append('idNumber', this.idNumber);
              formData.append('file', new Blob([buffer], { type: file.type }), file.name);
              return this.data.post<{ data: UploadedFile }>(
                `public/case-upload/${this.token()}/upload`,
                formData,
              );
            }),
          ),
        ),
      )
      .subscribe({
        next: (res) => {
          this.uploaded.update((list) => [res.data, ...list]);
          this.selectedFiles.update((list) => list.slice(1));
        },
        error: (err) => {
          this.error.set(err?.error?.message ?? 'DRIVE_UPLOAD_FAILED');
          this.loading.set(false);
        },
        complete: () => this.loading.set(false),
      });
  }
}

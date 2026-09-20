import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Data } from '../../../core/Servies/data';
import { IPublicFeedback, ICreateFeedback } from '../../../core/Models/feedback.model';

/** Public "Customer Feedback" section: lists approved testimonials and lets
 *  any visitor submit new feedback — no login required. New submissions stay
 *  hidden until an admin/moderator approves them. */
@Component({
  selector: 'app-feedback-section',
  standalone: false,
  templateUrl: './feedback-section.html',
  styleUrl: './feedback-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeedbackSection implements OnInit {
  constructor(
    private fb: FormBuilder,
    private dataService: Data,
  ) {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.required, Validators.pattern(/^\+?[0-9\s\-()]{7,20}$/)]],
      message: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(1000)]],
      rating: [0],
    });
  }

  readonly stars = [1, 2, 3, 4, 5];

  testimonials = signal<IPublicFeedback[]>([]);
  loadingTestimonials = signal<boolean>(true);

  submitting = signal<boolean>(false);
  submitStatus = signal<'idle' | 'success' | 'error'>('idle');

  responsiveOptions = [
    { breakpoint: '1200px', numVisible: 2, numScroll: 1 },
    { breakpoint: '768px', numVisible: 1, numScroll: 1 },
  ];

  form: FormGroup;

  ngOnInit(): void {
    this.loadTestimonials();
  }

  loadTestimonials() {
    this.loadingTestimonials.set(true);
    this.dataService.get<{ data: IPublicFeedback[] }>('public/feedback').subscribe({
      next: (res) => {
        this.testimonials.set(res?.data ?? []);
        this.loadingTestimonials.set(false);
      },
      error: () => this.loadingTestimonials.set(false),
    });
  }

  getControl(name: string) {
    return this.form.get(name);
  }

  setRating(value: number) {
    this.form.get('rating')?.setValue(value);
  }

  onSubmit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.submitStatus.set('idle');

    const payload: ICreateFeedback = {
      ...this.form.value,
      rating: this.form.value.rating > 0 ? this.form.value.rating : undefined,
    };

    this.dataService.post('public/feedback', payload).subscribe({
      next: () => {
        this.submitting.set(false);
        this.submitStatus.set('success');
        this.form.reset({ name: '', email: '', phone: '', message: '', rating: 0 });
      },
      error: () => {
        this.submitting.set(false);
        this.submitStatus.set('error');
      },
    });
  }
}

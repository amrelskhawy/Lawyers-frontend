import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  signal,
  viewChild,
} from '@angular/core';
import { BookingService } from '../booking.service';

@Component({
  selector: 'app-servies-booking',
  standalone: false,
  templateUrl: './servies-booking.html',
  styleUrl: './servies-booking.scss',
})
export class ServiesBooking {
  constructor(private bookingService: BookingService, destroyRef: DestroyRef) {
    const observer = new ResizeObserver(() => this.fitWholeCards());
    destroyRef.onDestroy(() => observer.disconnect());
    afterRenderEffect(() => {
      this.filteredServices();
      const viewport = this.viewport()?.nativeElement;
      if (!viewport) return;
      observer.observe(viewport);
      this.fitWholeCards();
    });
    // The selected card moves to the top of the list, so bring the list back up to it.
    afterRenderEffect(() => {
      this.selectServies();
      const list = this.list()?.nativeElement;
      if (list) list.scrollTop = 0;
    });
  }

  private viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private list = viewChild<ElementRef<HTMLElement>>('list');

  /** Caps the list at the last card that fits the viewport whole, so none shows cut off. */
  private fitWholeCards() {
    const viewport = this.viewport()?.nativeElement;
    const list = this.list()?.nativeElement;
    if (!viewport || !list) return;
    list.style.maxHeight = '';
    const available = viewport.clientHeight;
    // Hidden (e.g. the other mobile section is showing): nothing to measure yet.
    if (!available) return;
    const padEnd = parseFloat(getComputedStyle(list).paddingBottom);
    let fitted = 0;
    for (const card of Array.from(list.children) as HTMLElement[]) {
      const bottom = card.offsetTop + card.offsetHeight + padEnd;
      if (bottom > available) break;
      fitted = bottom;
    }
    list.style.maxHeight = `${fitted || available}px`;
  }
  servise = signal<any[]>([]);
  selectServies = signal<any>({});
  /** Active filter tab: normal services vs. installment plans. */
  activeTab = signal<'normal' | 'installment'>('normal');

  /** Arrived with a specific service (admin share link / "Book now"): other choices are disabled. */
  locked = signal(false);
  @Input('locked')
  set lockedInput(value: boolean) {
    this.locked.set(value);
  }

  filteredServices = computed(() => {
    const installment = this.activeTab() === 'installment';
    const list = this.servise().filter((s: any) => !!s.isInstallmentPlans === installment);
    // The selected service leads the list so it's the first card seen, not buried below the fold.
    const selectedId = this.selectServies().id;
    if (!selectedId) return list;
    return [...list.filter((s: any) => s.id === selectedId), ...list.filter((s: any) => s.id !== selectedId)];
  });
  @Input()
  set dataservies(value: any) {
    this.servise.set(value);
  }

  @Input()
  set selectedService(value: any) {
    if (value?.id) {
      this.selectServies.set(value);
      // Show the tab that contains the pre-selected service (e.g. deep-linked
      // from the home page's Installment Plans tab).
      this.activeTab.set(value.isInstallmentPlans ? 'installment' : 'normal');
    }
  }

  @Output() serviesid = new EventEmitter<any>();
  /** User dropped the deep-linked service to pick another one. */
  @Output() cleared = new EventEmitter<void>();

  onClearSelection() {
    this.locked.set(false);
    this.selectServies.set({});
    this.cleared.emit();
  }

  getCurrentLanguage() {
    return this.bookingService.getCurrentLanguage();
  }
  onSelctServies(item: any) {
    if (this.locked()) return;
    this.selectServies.set(item);
    // Reflect the selection in the shared booking state immediately so the
    // summary sidebar (service name + total) updates live, before Next.
    this.bookingService.detailsservies.set(item);
    this.bookingService.getControl('serviceId')?.patchValue(item.id);
    this.bookingService.applyDateTimeRequirement(!!item.isInstallmentPlans);
  }

  onNextStep() {
    if (!this.selectServies().id) {
      this.bookingService.getControl('serviceId')?.markAsTouched();
      return;
    }
    this.serviesid.emit(this.selectServies());
  }
}

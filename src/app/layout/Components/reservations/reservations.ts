import { Component, ElementRef, OnInit, ViewChild, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Data } from '../../../core/Servies/data';
import { Seo } from '../../../core/Servies/seo';
import { BookingService } from './booking.service';

/** Booking-focused keywords — the "ready to consult a lawyer" search intent,
 *  narrower than the general practice-area list `Seo.siteKeywords` carries. */
const BOOKING_KEYWORDS: Record<'ar' | 'en', string[]> = {
  ar: [
    'استشارة قانونية',
    'استشارة محامي',
    'رقم محامي للاستشاره',
    'رقم مستشار قانوني',
    'سعر استشارة محامي',
    'استشارة محامي طلاق مجاني',
    'استشارات قانونية مجانية',
    'استشاره محامي قانوني',
    'محامي استشاره',
    'استشارة محامي أحوال شخصية',
    'استشارة قانونية عقارية',
  ],
  en: ['legal consultation jeddah'],
};

@Component({
  selector: 'app-reservations',
  standalone: false,
  templateUrl: './reservations.html',
  styleUrl: './reservations.scss',
})
export class Reservations implements OnInit {
  /** On mobile each step panel shows one section at a time: 0 = first, 1 = second. */
  mobileSection = signal<0 | 1>(0);
  /** True when the page was opened for one specific service (?serviceId=…). */
  serviceLocked = signal(false);

  constructor(
    private data: Data,
    public bookingService: BookingService,
    private route: ActivatedRoute,
    private router: Router,
    private seo: Seo,
    private translate: TranslateService,
  ) { }

  ngOnInit(): void {
    this.getData();
    this.applyMetadata();
  }

  /** Claims this route's own metadata so it wins over the home page's. */
  private applyMetadata() {
    this.translate
      .get(['BOOKING_META_TITLE', 'BOOKING_META_DESCRIPTION'])
      .subscribe((labels: Record<string, string>) => {
        this.seo.apply({
          title: labels['BOOKING_META_TITLE'],
          description: labels['BOOKING_META_DESCRIPTION'],
          canonical: this.seo.url('booking'),
          type: 'website',
          keywords: BOOKING_KEYWORDS[this.seo.uiLanguage],
          language: this.seo.uiLanguage,
        });
      });
  }

  getData() {
    this.data.getPublicData().subscribe((res: any) => {
      this.bookingService.dataservies.set(res.data.services);
      this.bookingService.workdays.set(res.data.workingDays);

      const holidayDates = res.data.holidays.map((item: any) => new Date(item.date));
      const closedDayDates = this.getClosedDayDates(res.data.workingDays);

      this.bookingService.disabledDates.set([...holidayDates, ...closedDayDates]);

      // Auto-select service if serviceId is passed via query param
      this.route.queryParams.subscribe(params => {
        const serviceId = params['serviceId'];
        const service = serviceId && res.data.services.find((s: any) => s.id === serviceId);
        this.serviceLocked.set(!!service);
        if (service) {
          this.onselectServies(service);
        }
      });
    });
  }

  private getClosedDayDates(workingDays: any[]): Date[] {
    const dayNameToIndex: { [key: string]: number } = {
      'Sunday': 0, 'Monday': 1, 'Tuesday': 2, 'Wednesday': 3,
      'Thursday': 4, 'Friday': 5, 'Saturday': 6,
    };

    const closedDayIndices = workingDays
      .filter((d: any) => !d.isOpen)
      .map((d: any) => dayNameToIndex[d.day])
      .filter((i: number) => i !== undefined);

    if (closedDayIndices.length === 0) return [];

    const dates: Date[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Generate closed dates for the next 6 months
    const end = new Date(today);
    end.setMonth(end.getMonth() + 6);

    const current = new Date(today);
    while (current <= end) {
      if (closedDayIndices.includes(current.getDay())) {
        dates.push(new Date(current));
      }
      current.setDate(current.getDate() + 1);
    }

    return dates;
  }

  onselectServies(event: any) {
    if (!event || !event.id) return;
    this.bookingService.detailsservies.set(event);
    this.bookingService.getControl('serviceId')?.patchValue(event.id);
    // Installment plans skip the date/time step — adjust validators accordingly.
    this.bookingService.applyDateTimeRequirement(!!event.isInstallmentPlans);

    const infoControls = ['clientEmail', 'name', 'phone_number'];
    let infoValid = true;
    infoControls.forEach(name => {
      const c = this.bookingService.getControl(name);
      if (c?.invalid) {
        c.markAsTouched();
        infoValid = false;
      }
    });
    if (!infoValid) return;

    this.bookingService.currentStep.set(2);
    this.mobileSection.set(0);
    setTimeout(() => this.scrollToSection(), 0);
  }

  /** Unlocks the service list and drops ?serviceId so a refresh doesn't lock it again. */
  onClearService() {
    this.bookingService.detailsservies.set({});
    this.bookingService.getControl('serviceId')?.reset('');
    this.bookingService.applyDateTimeRequirement(false);
    this.serviceLocked.set(false);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { serviceId: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      // Every NavigationEnd resets tags to site defaults; this page isn't re-created, so re-claim them.
    }).then(() => this.applyMetadata());
  }

  onPayment(valuepayment: string) {
    this.bookingService.getControl('provider')?.patchValue(valuepayment);

    // Installment plans have no date/time to validate.
    if (!this.bookingService.isInstallment()) {
      const dateCtrl = this.bookingService.getControl('date');
      const timeCtrl = this.bookingService.getControl('startTime');
      if (dateCtrl?.invalid || timeCtrl?.invalid) {
        dateCtrl?.markAsTouched();
        timeCtrl?.markAsTouched();
        return;
      }
    }

    this.bookingService.currentStep.set(3);
    this.mobileSection.set(0);
    setTimeout(() => this.scrollToSection(), 0);
  }

  EventDataClient(event: any) {
    this.bookingService.getControl('phone_number')?.patchValue(event.phone_number);
    this.bookingService.getControl('name')?.patchValue(event.name);
    this.bookingService.getControl('clientEmail')?.patchValue(event.clientEmail);
    this.goToMobileSection(1);
  }

  EventDateClient(event: any) {
    this.bookingService.getControl('date')?.patchValue(event.date);
    this.bookingService.getControl('startTime')?.patchValue(event.startTime);
    this.goToMobileSection(1);
  }

  /** Children's own "Next" buttons are only visible on mobile, so this only fires there. */
  goToMobileSection(section: 0 | 1) {
    this.mobileSection.set(section);
    setTimeout(() => this.scrollToSection(), 0);
  }
  @ViewChild('bookingSection') bookingSection!: ElementRef;

  scrollToSection() {
    if (this.bookingSection) {
      this.bookingSection.nativeElement.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }
}

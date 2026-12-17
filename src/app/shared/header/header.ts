import { Component, EventEmitter, inject, OnInit, Output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../../core/Servies/auth';
import { PwaInstallService } from '../pwa-install/pwa-install.service';
import { Data } from '../../core/Servies/data';
import { IServiceCategory } from '../../core/Models/service-category.model';

@Component({
  selector: 'app-header',
  standalone: false,
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header implements OnInit {
  @Output() EventRoute = new EventEmitter<string>();

  readonly auth = inject(Auth);
  /** Backs the always-available "install app" button in the header. */
  readonly pwa = inject(PwaInstallService);
  readonly categories = signal<IServiceCategory[]>([]);
  readonly servicesMenuOpen = signal(false);

  constructor(
    private router: Router,
    private data: Data,
  ) {}

  ngOnInit(): void {
    this.data.getServiceCategories().subscribe({
      next: (res) => this.categories.set(res?.data ?? []),
    });
  }

  onClickListActive(route: string) {
    this.EventRoute.emit(route);
    this.navigateToSection(route);
  }

  toggleServicesMenu(): void {
    this.servicesMenuOpen.update((open) => !open);
  }

  openServicesMenu(): void {
    this.servicesMenuOpen.set(true);
  }

  closeServicesMenu(): void {
    this.servicesMenuOpen.set(false);
  }

  categoryName(category: IServiceCategory): string {
    return (localStorage.getItem('Language') ?? 'ar') === 'ar'
      ? category.name_ar
      : category.name_en;
  }

  private navigateToSection(sectionId: string) {
    if (this.router.url === '/' || this.router.url.startsWith('/?')) {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      this.router.navigate(['/'], { fragment: sectionId });
    }
  }
}

import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { Data } from '../../../core/Servies/data';
import { IServiceCategory } from '../../../core/Models/service-category.model';

/** Homepage grid of the 8 fixed practice-area categories. */
@Component({
  selector: 'app-service-categories',
  standalone: false,
  templateUrl: './service-categories.html',
  styleUrl: './service-categories.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServiceCategories implements OnInit {
  categories = signal<IServiceCategory[]>([]);
  loading = signal<boolean>(true);
  readonly skeletons = Array.from({ length: 8 });

  constructor(private data: Data) {}

  ngOnInit(): void {
    this.data.get<any>('public/service-categories').subscribe({
      next: (res) => {
        this.categories.set(res?.data ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  getcuurentLangauage(): string {
    return localStorage.getItem('Language') ?? 'ar';
  }
}

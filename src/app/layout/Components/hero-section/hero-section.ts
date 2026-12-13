import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';

const INTERACTIONS = ['pointerdown', 'touchstart', 'keydown', 'scroll', 'mousemove'];

@Component({
  selector: 'app-hero-section',
  standalone: false,
  templateUrl: './hero-section.html',
  styleUrl: './hero-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush

})
export class HeroSection {
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('heroVideo');

  constructor() {
    const listeners = new AbortController();
    inject(DestroyRef).onDestroy(() => listeners.abort());

    afterNextRender(() => {
      const play = () => {
        listeners.abort();
        const video = this.video().nativeElement;
        video.muted = true; // required for script-initiated autoplay
        video.src = '/assets/Img/hero-scale.mp4';
        // Refused in data-saver / low-power modes: the poster simply stays.
        video.play().catch(() => {});
      };
      for (const event of INTERACTIONS) {
        window.addEventListener(event, play, { passive: true, signal: listeners.signal });
      }
    });
  }
}

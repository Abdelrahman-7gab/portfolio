import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { COPY, TRACE } from './content';

const SWEEP_MS = 1800;

/** Trace waterfall: a cursor sweeps through time and each span draws in as it is reached. */
@Component({
  selector: 'app-trace-waterfall',
  templateUrl: './trace-waterfall.html',
  host: {
    '[class.sweeping]': 'sweeping()',
    '[style.--n]': 'spans().length',
  },
})
export class TraceWaterfall {
  /** Becomes true once the chapter is on screen; the first sweep starts then. */
  readonly play = input(false);

  protected readonly hint = COPY.tracing.hint;
  protected readonly scale = TRACE[0].dur;
  protected readonly ticks = [0, 100, 200, 300, 400];
  protected readonly cursor = signal(0);
  protected readonly sweeping = signal(false);
  protected readonly picked = signal(3);
  protected readonly spans = computed(() =>
    TRACE.map((s) => {
      const shown = Math.max(0, Math.min(s.dur, this.cursor() - s.start));
      return {
        ...s,
        left: (s.start / this.scale) * 100,
        width: (shown / this.scale) * 100,
        on: this.cursor() >= s.start,
      };
    }),
  );

  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private frame = 0;
  private played = false;

  constructor() {
    effect(() => {
      if (this.play() && !this.played) {
        this.played = true;
        this.replay();
      }
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  protected replay() {
    if (this.still) return this.cursor.set(this.scale);
    // Linear sweep: the cursor is time, so every bar grows at the same rate. Bars skip their CSS transition meanwhile.
    cancelAnimationFrame(this.frame);
    this.sweeping.set(true);
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / SWEEP_MS);
      this.cursor.set(p * this.scale);
      if (p < 1) this.frame = requestAnimationFrame(step);
      else this.sweeping.set(false);
    };
    this.frame = requestAnimationFrame(step);
  }
}

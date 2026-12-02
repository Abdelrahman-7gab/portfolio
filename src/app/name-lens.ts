import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

type Letter = { el: HTMLElement; x: number; y: number; p: string };

/**
 * The hero name swells toward the cursor (Mona Sans weight and width axes) through each `.ch` letter's `--p`.
 * Letter centres are measured once when the pointer enters, so the swelling itself never moves the targets
 * it is measured against. They are kept in page coordinates, so scrolling while hovering does not throw them off.
 * On touch: a finger dragged along the name swells it the same way, and a tap sends a wave out from the finger.
 */
@Directive({
  selector: '[appNameLens]',
  host: {
    '(pointerenter)': 'enter($event)',
    '(pointermove)': 'move($event)',
    '(pointerleave)': 'leave($event)',
    '(pointerdown)': 'down($event)',
    '(pointerup)': 'up($event)',
    '(pointercancel)': 'off()',
  },
})
export class NameLens {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private letters: Letter[] = [];
  private frame = 0;
  private touch = { x: 0, y: 0, t: 0 };

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  protected enter(e: PointerEvent) {
    if (this.still || e.pointerType !== 'mouse') return;
    this.measure();
  }

  protected leave(e: PointerEvent) {
    if (e.pointerType === 'mouse') this.off(); // a finger also "leaves" when it lifts; that must not cut a wave short
  }

  protected down(e: PointerEvent) {
    if (this.still || e.pointerType === 'mouse') return;
    this.measure();
    this.touch = { x: e.pageX, y: e.pageY, t: e.timeStamp };
    this.move(e);
  }

  protected up(e: PointerEvent) {
    if (e.pointerType === 'mouse' || !this.letters.length) return;
    const tap =
      e.timeStamp - this.touch.t < 350 &&
      Math.hypot(e.pageX - this.touch.x, e.pageY - this.touch.y) < 12;
    if (tap) this.wave(e.pageX);
    else this.off();
  }

  protected move(e: PointerEvent) {
    if (!this.letters.length) return;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      for (const l of this.letters) {
        this.swell(l, Math.max(0, 1 - Math.hypot(e.pageX - l.x, (e.pageY - l.y) * 1.6) / 190));
      }
    });
  }

  protected off() {
    cancelAnimationFrame(this.frame);
    this.letters.forEach((l) => this.swell(l, 0));
    this.letters = [];
  }

  private measure() {
    this.letters = [...this.host.querySelectorAll<HTMLElement>('.ch')].map((el) => {
      const r = el.getBoundingClientRect();
      return { el, x: r.left + r.width / 2 + scrollX, y: r.top + r.height / 2 + scrollY, p: '0' };
    });
  }

  /** Sets one letter's swell (0-1), touching the style only when the rounded value changes. */
  private swell(l: Letter, p: number) {
    const v = p.toFixed(2);
    if (v !== l.p) l.el.style.setProperty('--p', (l.p = v));
  }

  /** A swell that travels out from x through the letters, then settles. */
  private wave(x: number) {
    cancelAnimationFrame(this.frame);
    const t0 = performance.now();
    const step = (now: number) => {
      let moving = false;
      for (const l of this.letters) {
        const k = (now - t0 - Math.abs(l.x - x) * 1.4) / 460; // the further the letter, the later it swells
        if (k < 1) moving = true;
        this.swell(l, k > 0 && k < 1 ? Math.sin(Math.PI * k) : 0);
      }
      if (moving) this.frame = requestAnimationFrame(step);
      else this.letters = [];
    };
    this.frame = requestAnimationFrame(step);
  }
}

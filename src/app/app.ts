import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CareerTrace } from './career-trace';
import {
  CHAPTERS,
  COMMITS,
  COPY,
  EDUCATION,
  LINKS,
  PAYMENTS,
  RECEIPT,
  SPANS,
  STACK,
} from './content';
import { NameLens } from './name-lens';
import type { Stage } from './stage-3d';
import { NOW, months } from './time';
import { TraceWaterfall } from './trace-waterfall';

const FIRST = SPANS[SPANS.length - 1].from; // the earliest span starts the career trace
const WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
];
const STILL =
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Decided before first paint, so the hero's two-column layout never reflows when the 3D scene arrives later.
const CAN_3D = !STILL && typeof window !== 'undefined' && 'WebGL2RenderingContext' in window;

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  imports: [NameLens, TraceWaterfall, CareerTrace],
  host: {
    '(document:keydown)': 'onKey($event)',
    '[class.has-3d]': 'has3d()',
    '[class.stage-ready]': 'stageReady()',
  },
})
export class App {
  protected readonly links = LINKS;
  protected readonly education = EDUCATION;
  protected readonly copy = COPY;
  protected readonly chapters = CHAPTERS;
  protected readonly payments = PAYMENTS;
  protected readonly stack = STACK;
  protected readonly receipt = RECEIPT;
  protected readonly receiptLabel = `Receipt since March 2024: ${RECEIPT.lines.map((l) => `${l.label} ${l.value}`).join(', ')}. ${RECEIPT.through}.`;
  protected readonly commits = COMMITS;
  protected readonly commitMax = Math.max(...COMMITS.areas.filter((a) => !a.rest).map((a) => a.n));
  protected readonly nameFirst = [...'Abdelrahman'];
  protected readonly nameLast = [...'Hegab'];
  protected readonly year = NOW[0];
  protected readonly careerStart = FIRST[0];
  private readonly yearsWorked = Math.floor(months(FIRST, NOW) / 12);
  protected readonly careerYears = WORDS[this.yearsWorked] ?? this.yearsWorked;

  protected readonly current = signal(0);
  protected readonly built = signal(new Set<string>(['hello']));
  protected readonly copied = signal<string | null>(null);
  private readonly email = viewChild<ElementRef<HTMLElement>>('email');
  protected readonly theme = signal<'dark' | 'light'>('dark');
  protected readonly has3d = signal(CAN_3D);
  protected readonly stageReady = signal(false);
  private readonly stageHost = viewChild<ElementRef<HTMLElement>>('stage');
  private stage?: Stage;

  protected readonly progress = computed(() => ((this.current() + 1) / CHAPTERS.length) * 100);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly still = STILL;

  constructor() {
    const destroy = inject(DestroyRef);
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark') this.theme.set(saved);
    } catch {}
    // The one place the theme reaches the page and the 3D scene. It is stored only when the visitor toggles it.
    effect(() => {
      const theme = this.theme();
      document.documentElement.dataset['theme'] = theme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', theme === 'dark' ? '#050608' : '#F5F6F7');
      this.stage?.setTheme(theme);
    });

    afterNextRender(() => {
      const sections = [...this.host.querySelectorAll<HTMLElement>('[data-chapter]')];
      // A chapter is current while it crosses the middle of the screen; it builds once it is a quarter visible.
      const middle = new IntersectionObserver(
        (entries) =>
          entries.forEach(
            // Read the section under the middle line directly: after a big jump the entries can arrive in any order.
            () => {
              const i = sections.findIndex((s) => {
                const r = s.getBoundingClientRect();
                return r.top <= innerHeight / 2 && r.bottom > innerHeight / 2;
              });
              if (i >= 0) this.current.set(i);
            },
          ),
        { rootMargin: '-50% 0px -50% 0px' },
      );
      const reveal = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.isIntersecting && this.build(e.target.id)),
        {
          threshold: 0.1,
        },
      );
      sections.forEach((s) => (middle.observe(s), reveal.observe(s)));
      destroy.onDestroy(() => (middle.disconnect(), reveal.disconnect(), this.stage?.dispose()));
      // The 3D scene is heavy to set up; start it once the page has settled.
      if ('requestIdleCallback' in window)
        requestIdleCallback(() => this.mountStage(), { timeout: 1500 });
      else setTimeout(() => this.mountStage(), 300);
    });
  }

  private build(id: string) {
    if (this.built().has(id)) return;
    this.built.update((s) => new Set(s).add(id));
  }

  /** Loads the 3D terminal. Without WebGL, or with reduced motion, the CSS versions stay. */
  private async mountStage() {
    const host = this.stageHost()?.nativeElement;
    if (!host || !CAN_3D) return;
    try {
      const { mountStage } = await import('./stage-3d');
      this.stage = await mountStage(host, RECEIPT);
      this.stageReady.set(true); // until now the page's own receipt stays visible in place of the 3D one
      this.stage.setTheme(this.theme());
    } catch {
      this.has3d.set(false); // WebGL failed after all: fall back to the CSS receipt and the one-column hero
    }
  }

  protected reprint() {
    this.stage?.reprint();
  }

  protected go(i: number) {
    const target = Math.max(0, Math.min(CHAPTERS.length - 1, i));
    const el = document.getElementById(CHAPTERS[target].id);
    el?.scrollIntoView({ behavior: this.still ? 'auto' : 'smooth' });
    el?.focus({ preventScroll: true }); // the next Tab continues inside the chapter
  }

  protected onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      // Keys belong to whatever has focus: no chapter steps or theme toggle from a link, button or field.
      target.closest?.('a, button, input, textarea, select, [contenteditable]')
    )
      return;
    // Only j/k and left/right step chapters. Up/down, page keys and Space keep scrolling normally, so tall chapters stay reachable.
    const next = ['ArrowRight', 'j'].includes(e.key);
    const prev = ['ArrowLeft', 'k'].includes(e.key);
    if (e.key === 't') return this.toggleTheme();
    if (!next && !prev) return;
    e.preventDefault();
    this.go(this.current() + (next ? 1 : -1));
  }

  protected toggleTheme() {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
    try {
      localStorage.setItem('theme', this.theme());
    } catch {}
  }

  protected async copyEmail() {
    try {
      await navigator.clipboard.writeText(LINKS.email);
      this.copied.set('Copied');
    } catch {
      // Clipboard blocked: select the address so the visitor can copy it themselves.
      const el = this.email()?.nativeElement;
      if (el) getSelection()?.selectAllChildren(el);
      this.copied.set('Selected, copy it yourself');
    }
    setTimeout(() => this.copied.set(null), 2400);
  }
}

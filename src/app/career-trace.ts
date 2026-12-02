import { Component, signal } from '@angular/core';
import { SPANS } from './content';
import { NOW, duration, monthYear, months, year } from './time';

const FIRST = SPANS[SPANS.length - 1].from; // the earliest span starts the career trace
// The axis runs from just before the first span to just after today.
const START = Math.floor(year(FIRST) - 0.3);
const END = year(NOW) + 0.3;

/** The career as a trace: one bar per role on a time axis, each opening into its points (an accordion). */
@Component({
  selector: 'app-career-trace',
  templateUrl: './career-trace.html',
  host: {
    '[style.--start]': 'start',
    '[style.--end]': 'end',
  },
})
export class CareerTrace {
  protected readonly start = START;
  protected readonly end = END;
  protected readonly ticks = Array.from(
    { length: NOW[0] - Math.ceil(START) + 1 },
    (_, i) => Math.ceil(START) + i,
  );
  protected readonly spans = SPANS.map((s) => ({
    ...s,
    live: !s.to,
    a: year(s.from),
    b: year(s.to ?? NOW),
    dur: duration(months(s.from, s.to ?? NOW)),
    // What a screen reader says for the role button: dates in words instead of bar positions and "2Y 9M".
    label: `${s.name}, ${s.role}, ${monthYear(s.from)} to ${s.to ? monthYear(s.to) : 'now'}`,
  }));
  protected readonly picked = signal(-1); // all roles start collapsed

  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Opens one role (closing the others). If the closing panel above pulls this role out of view, bring it back. */
  protected pick(i: number, e: Event) {
    this.picked.set(this.picked() === i ? -1 : i);
    const button = e.currentTarget as HTMLElement;
    setTimeout(
      () => button.scrollIntoView({ block: 'nearest', behavior: this.still ? 'auto' : 'smooth' }),
      this.still ? 0 : 380,
    );
  }
}

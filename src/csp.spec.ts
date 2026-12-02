import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Content-Security-Policy', () => {
  it('allows the inline theme script by its current hash', () => {
    const html = readFileSync('src/index.html', 'utf8');
    const headers = readFileSync('public/_headers', 'utf8');
    // Inline scripts that run (JSON-LD is data, so CSP does not apply to it).
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(scripts.length).toBe(1);
    const hash = createHash('sha256').update(scripts[0]).digest('base64');
    expect(headers).toContain(`'sha256-${hash}'`);
  });
});

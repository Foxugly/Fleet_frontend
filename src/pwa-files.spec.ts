import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Installable app (PWA): the web manifest, its icons and the <head> tags.
 * No service worker on purpose (docs/superpowers/specs/2026-12-11-pwa-design.md).
 */

const ROOT = process.cwd();
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf-8');

interface Icon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}
interface Manifest {
  name: string;
  short_name: string;
  display: string;
  start_url: string;
  scope: string;
  background_color: string;
  theme_color: string;
  icons: Icon[];
}

/** Width and height from a PNG's IHDR chunk (bytes 16-23). */
function pngSize(path: string): [number, number] {
  const b = readFileSync(join(ROOT, 'public', path));
  expect(b.subarray(1, 4).toString('ascii')).toBe('PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('web manifest', () => {
  const manifest = (): Manifest => JSON.parse(read('public/manifest.webmanifest')) as Manifest;

  it('declares a standalone app named Fleet at the site root', () => {
    const m = manifest();
    expect(m.name).toBe('Fleet');
    expect(m.short_name).toBe('Fleet');
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/');
    expect(m.scope).toBe('/');
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('lists icons that exist, with their real size, incl. 512 any and maskable', () => {
    const icons = manifest().icons;
    for (const icon of icons) {
      expect(existsSync(join(ROOT, 'public', icon.src)), icon.src).toBe(true);
      expect(icon.type).toBe('image/png');
      const [w, h] = pngSize(icon.src);
      expect(`${w}x${h}`, icon.src).toBe(icon.sizes);
      // Long-cached by nginx (immutable): a versioned name is the only way to change one.
      expect(icon.src, icon.src).toMatch(/-v\d+\.png$/);
    }
    expect(icons.some((i) => i.sizes === '192x192' && (i.purpose ?? 'any') === 'any')).toBe(true);
    expect(icons.some((i) => i.sizes === '512x512' && (i.purpose ?? 'any') === 'any')).toBe(true);
    expect(icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });
});

describe('index.html head', () => {
  const html = (): string => read('src/index.html');

  it('links the manifest and an apple-touch-icon that exists', () => {
    expect(html()).toContain('<link rel="manifest" href="manifest.webmanifest">');
    const apple = /<link rel="apple-touch-icon" href="([^"]+)">/.exec(html());
    expect(apple).not.toBeNull();
    expect(existsSync(join(ROOT, 'public', apple![1]))).toBe(true);
  });

  it('colours the status bar like the top bar, whatever the theme', () => {
    // The top bar is the dark chrome gradient in both themes (--chrome-bg), and the
    // in-app theme toggle does not follow the phone's setting: one colour, no media.
    const metas = html().match(/<meta name="theme-color"[^>]*>/g) ?? [];
    expect(metas).toEqual(['<meta name="theme-color" content="#0f172a">']);
    expect((JSON.parse(read('public/manifest.webmanifest')) as Manifest).theme_color).toBe('#0f172a');
  });

  it('runs full screen and uses the whole notched screen', () => {
    expect(html()).toContain('<meta name="mobile-web-app-capable" content="yes">');
    expect(html()).toContain('<meta name="apple-mobile-web-app-capable" content="yes">');
    expect(html()).toContain('<meta name="apple-mobile-web-app-title" content="Fleet">');
    expect(html()).toMatch(/<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*">/);
  });
});

describe('notched screens (viewport-fit=cover)', () => {
  it('keeps the shell clear of the notch and the home bar', () => {
    const shell = read('src/styles/_shell.scss');
    for (const side of ['left', 'right', 'bottom']) {
      expect(shell, side).toContain(`env(safe-area-inset-${side})`);
    }
  });
});

import { it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

it('builds hidden previews without listing them and removes them on a normal build', () => {
  const root = mkdtempSync(join(tmpdir(), 'feature-preview-'));
  try {
    const src = join(root, 'content');
    const out = join(root, 'data');
    mkdirSync(join(src, 'features', 'hidden'), { recursive: true });
    mkdirSync(out);
    const bi = { en: 'TODO', ru: 'TODO' };
    writeFileSync(join(src, 'features', 'index.yaml'), 'order: []');
    writeFileSync(join(src, 'features', 'hidden', 'feature.yaml'), JSON.stringify({
      id: 'hidden', title: bi, dek: bi, scenes: [{ id: 'story', kind: 'story', blocks: [{ id: 'title', role: 'title', draft: true, ...bi }], art: { generated: true, layers: [{ file: 'pending.webp', alt: '' }] } }],
    }));
    const build = (preview: string) => execFileSync(process.execPath, ['scripts/build-features.ts', src, out], { env: { ...process.env, SANKOFA_PREVIEW_FEATURES: preview } });
    build('hidden');
    expect(existsSync(join(out, 'features/hidden.json'))).toBe(true);
    expect(JSON.parse(readFileSync(join(out, 'features.json'), 'utf8')).features).toEqual([]);
    build('');
    expect(existsSync(join(out, 'features/hidden.json'))).toBe(false);
    writeFileSync(join(src, 'features', 'index.yaml'), 'order: [hidden]');
    expect(() => build('')).toThrow(); // Publication still requires real art.
  } finally { rmSync(root, { recursive: true, force: true }); }
}, 20_000);

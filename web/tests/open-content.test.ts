import { cpSync, mkdirSync, mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import YAML from 'yaml';
import { afterAll, describe, expect, it } from 'vitest';
import { isOpen, makeOpen, rules, sort, strangers } from '../scripts/open-content.ts';

const content = resolve(__dirname, '../../content');
const QUOTED = ['angel-mezzanine-cover.jpg', 'angel-stem-bass.flac', 'angel-stem-drums.flac', 'angel-stem-other.flac', 'angel-stem-vocals.flac', 'forever-changes-cover-1967.jpg'];
const tmp = mkdtempSync(join(tmpdir(), 'open-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** A small content directory with one more photograph, under the given licence (null: no record). */
function withPhoto(name: string, licence: string | null): string {
  const dir = join(tmp, name);
  for (const d of ['media', 'ledger', 'cards', 'chapters', 'features']) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'media/new.jpg'), 'x');
  writeFileSync(join(dir, 'features/index.yaml'), 'order: []\n');
  writeFileSync(join(dir, 'ledger/media.yaml'), YAML.stringify(licence ? [{ file: 'new.jpg', license: licence }] : []));
  return dir;
}

describe('the open edition', () => {
  it('leaves out the quotations, and nothing else', () => {
    const { left, unknown } = sort(content);
    expect(left).toEqual(QUOTED);
    expect(unknown).toEqual([]);
  });

  it('knows an open licence from the others', () => {
    const r = rules();
    for (const l of ['Public domain (PD-US-no notice)', 'CC0 1.0', 'CC BY-SA 3.0 de', 'No known restrictions on publication']) expect(isOpen(l, r), l).toBe(true);
    for (const l of ['CC BY-NC 4.0', 'CC BY-NC-SA 4.0', 'CC BY-ND 2.0', 'Fair use', 'All rights reserved', 'Public domain; cover quoted in a review', '']) expect(isOpen(l, r), l).toBe(false);
  });

  it('is content without the six files, and no page asks for them', () => {
    const out = join(tmp, 'open');
    makeOpen(content, out);
    for (const f of QUOTED) expect(existsSync(join(out, 'media', f)), f).toBe(false);
    expect(existsSync(join(out, 'media/udler.jpg'))).toBe(true);
    const angel = YAML.parse(readFileSync(join(out, 'features/angel/feature.yaml'), 'utf8'));
    const before = YAML.parse(readFileSync(join(content, 'features/angel/feature.yaml'), 'utf8'));
    const words = (f: { scenes: { id: string; blocks: unknown }[] }) => f.scenes.map((s) => [s.id, s.blocks]);
    expect(words(angel)).toEqual(words(before));
    expect(angel.art.map((a: { id: string }) => a.id)).toContain(angel.scenes.find((s: { id: string }) => s.id === 'beetle').photo);
    expect(YAML.parse(readFileSync(join(out, 'features/index.yaml'), 'utf8')).order).not.toContain('organized-hate');
  });

  it('leaves out a new photograph that is only quoted, and stops at one without a record', () => {
    const quoted = withPhoto('quoted', 'Album cover, quoted in a review (fair use)');
    expect(sort(quoted).left).toEqual(['new.jpg']);
    expect(() => makeOpen(withPhoto('unknown', null), join(tmp, 'unknown-out'))).toThrow('no licence on record');
  });

  it('stops when a card still shows a photograph that is left out', () => {
    const dir = withPhoto('shown', 'Fair use');
    writeFileSync(join(dir, 'cards/a.md'), '---\nid: a\nmedia: [{file: new.jpg, license: Fair use}]\n---\n');
    expect(() => makeOpen(dir, join(tmp, 'shown-out'), { ...rules(), scenes: {} })).toThrow('still name');
  });

  it('finds a quoted file in a built site, smaller copies and other formats included', () => {
    const dist = join(tmp, 'dist');
    mkdirSync(join(dist, 'media/w480'), { recursive: true });
    mkdirSync(join(dist, 'assets'));
    cpSync(join(content, 'media/udler.jpg'), join(dist, 'media/udler.jpg'));
    appendFileSync(join(dist, 'index.html'), '');
    writeFileSync(join(dist, 'media/cover-960.webp'), 'x');
    expect(strangers(content, dist)).toEqual([]);
    for (const f of ['media/angel-stem-bass.flac', 'media/w480/forever-changes-cover-1967.webp', 'media/unheard-of.jpg', 'assets/song.mp3']) {
      writeFileSync(join(dist, f), 'x');
      expect(strangers(content, dist), f).toEqual([f]);
      rmSync(join(dist, f));
    }
  });
});

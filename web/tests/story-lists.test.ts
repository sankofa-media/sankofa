import { describe, it, expect } from 'vitest';
import { validateFeature, type FeatureSource, type Scene } from '../src/features/model';
const bi = { en: 'Test', ru: 'Тест' };
const check = (extra: Partial<Scene>) => validateFeature({ id: 'test', title: bi, dek: bi, scenes: [{ id: 'one', kind: 'tree', blocks: [{ id: 'text', role: 'text', draft: true, ...bi }], ...extra }] } as FeatureSource);
const parent = { id: 'parent', name: bi, note: bi };
describe('story lists', () => {
  it('accepts bilingual places, generations and sources', () => {
    expect(check({ places: [{ id: 'village', name: bi, note: bi, x: 0, y: 100 }], people: [parent, { ...parent, id: 'child', parents: ['parent'], scene: 'one' }], sources: [{ label: bi, url: 'https://example.org/' }] })).toEqual([]);
  });
  it('rejects missing parents, cycles and unknown scenes', () => {
    expect(check({ people: [{ ...parent, parents: ['missing'] }] }).join()).toContain('unknown parent');
    expect(check({ people: [{ ...parent, parents: ['child'] }, { ...parent, id: 'child', parents: ['parent'] }] }).join()).toContain('cyclic');
    expect(check({ people: [{ ...parent, scene: 'missing' }] }).join()).toContain('unknown scene');
  });
  it('rejects invalid coordinates, duplicate ids and unsafe links', () => {
    expect(check({ places: [{ id: 'village', name: bi, note: bi, x: 101, y: 0 }] }).join()).toContain('coordinates');
    expect(check({ people: [parent, parent] }).join()).toContain('duplicate');
    expect(check({ sources: [{ label: bi, url: 'javascript:alert(1)' }] }).join()).toContain('https');
  });
});

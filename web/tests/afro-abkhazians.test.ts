import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';
import { familyRows } from '../src/features/afro-abkhazians/family';
import { validateFeature, type FeatureSource } from '../src/features/model';
const feature = (): FeatureSource => YAML.parse(readFileSync(new URL('../../content/features/afro-abkhazians/feature.yaml', import.meta.url), 'utf8'));

describe('Abash family generations', () => {
  it('keeps ancestry, spouses and the granddaughter without invented parents', () => {
    const people = feature().scenes.find(s => s.id === 'family')!.people!;
    const rows = familyRows(people).map(row => row.map(p => p.id));
    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual(['khalima']);
    expect(rows[1]).toEqual(['amber', 'sofia']);
    expect(rows[2].slice(0, 4)).toEqual(['shaaban', 'lili', 'shirin', 'liya']);
    expect(rows[3].indexOf('semyon')).toBe(rows[3].indexOf('nutsa') + 1);
    expect(rows[3].indexOf('maria')).toBe(rows[3].indexOf('shamil') + 1);
    expect(rows[4]).toEqual(['margarita', 'tanya', 'naira', 'vyacheslav']);
    expect(rows[5]).toEqual(['diana']);
    expect(people.find(p => p.id === 'diana')!.parents).toBeUndefined();
  });
  it.each([0, -1, 1.5, Infinity, 101, '6'])('rejects invalid generation %s', generation => {
    const f = feature();
    const p = f.scenes.find(s => s.id === 'family')!.people!.at(-1)!;
    p.generation = generation as number;
    expect(validateFeature(f).join('\n')).toContain('generation must be an integer');
  });
  it('rejects a generation override on known ancestry', () => {
    const f = feature();
    f.scenes.find(s => s.id === 'family')!.people![1].generation = 2;
    expect(validateFeature(f).join('\n')).toContain('generation is only allowed without parents');
  });
});

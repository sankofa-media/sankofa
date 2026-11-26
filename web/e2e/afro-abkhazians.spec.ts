import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';

const source = YAML.parse(readFileSync(new URL('../../content/features/afro-abkhazians/feature.yaml', import.meta.url), 'utf8'));

test('preview renders the skeleton and remains outside the public catalogue', async ({ page }) => {
  await page.goto('/ru/features/afro-abkhazians/');
  await expect(page.locator('.afro-abkhazians .ft-scene')).toHaveCount(source.scenes.length);
  for (const scene of source.scenes) {
    const section = page.locator(`[data-scene="${scene.id}"]`);
    await expect(section.locator('[data-block]')).toHaveCount(scene.blocks.length);
    await expect(section.locator('.aa-painting')).toHaveCount(scene.kind === 'tree' ? 0 : 1);
  }
  await expect(page.locator('.aa-photo img')).toHaveAttribute('src', /afro-abkhazians-adzyubzha/);
  await page.locator('.aa-photo').scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('.aa-photo img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.route('https://embed.music.apple.com/**', route => route.fulfill({ body: '' }));
  await page.getByRole('button', { name: '4. Радеда', exact: true }).click();
  await expect(page.locator('.aa-dock iframe')).toHaveAttribute('src', /1691528666/);
  await page.getByRole('button', { name: 'Закрыть плеер', exact: true }).click();
  await expect(page.locator('.aa-dock')).toBeHidden();
  await page.goto('/ru/features/');
  await expect(page.locator('[data-feature="afro-abkhazians"]')).toHaveCount(0);
});

test('map notes, tree navigation and system calm mode work with editorial data', async ({ page }) => {
  // The supplied skeleton deliberately has no researched lists yet.
  await page.route(/data\/(?:cache\/)?features\/afro-abkhazians[^/]*\.json/, async route => {
    const response = await route.fetch();
    const data = await response.json();
    data.scenes.find((s: { kind: string }) => s.kind === 'map').places = [
      { id: 'test-village', name: { en: 'Test village', ru: 'Тестовое село' }, x: 40, y: 50, note: { en: 'Test note', ru: 'Тестовая заметка' } },
    ];
    data.scenes.find((s: { kind: string }) => s.kind === 'tree').people = [
      { id: 'parent', name: { en: 'Parent', ru: 'Родитель' }, note: { en: 'Test', ru: 'Тест' } },
      { id: 'child', name: { en: 'Child', ru: 'Ребёнок' }, note: { en: 'Test', ru: 'Тест' }, parents: ['parent'], scene: 'question' },
    ];
    data.scenes.find((s: { kind: string }) => s.kind === 'final').sources = [
      { label: { en: 'Test source', ru: 'Тестовый источник' }, url: 'https://example.org/source' },
    ];
    await route.fulfill({ response, json: data });
  });
  await page.goto('/ru/features/afro-abkhazians/');
  await expect(page.locator('.aa-sources a')).toHaveAttribute('href', 'https://example.org/source');
  await page.locator('.aa-pin').click();
  await expect(page.locator('.aa-map-note')).toContainText('Тестовая заметка');
  await expect(page.locator('.aa-pin')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.aa-generation')).toHaveCount(2);
  await page.locator('[data-person="child"] button').click();
  await expect.poll(() => page.locator('[data-scene="question"]').evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(150);
  await page.getByRole('button', { name: 'Спокойный режим', exact: true }).click();
  await expect(page.locator('.afro-abkhazians')).toHaveClass(/aa-calm/);
  await expect.poll(() => page.locator('[data-role="figure"]').first().evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  await page.getByRole('button', { name: 'Спокойный режим', exact: true }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.afro-abkhazians')).toHaveClass(/is-calm/);
  const layer = page.locator('[data-role="figure"]').first();
  await expect.poll(() => layer.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  const transform = await layer.evaluate(el => getComputedStyle(el).transform);
  await page.locator('.ft-sheet').evaluate(el => { el.scrollTop += 150; });
  await expect.poll(() => layer.evaluate(el => getComputedStyle(el).transform)).toBe(transform);
});

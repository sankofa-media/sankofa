import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';

const source = YAML.parse(readFileSync(new URL('../../content/features/afro-abkhazians/feature.yaml', import.meta.url), 'utf8'));

test('preview renders the final text and remains outside the public catalogue', async ({ page }) => {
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
  await page.goto('/ru/features/afro-abkhazians/');
  await expect(page.locator('.aa-sources a')).toHaveCount(19);
  await expect(page.locator('.aa-sources a').first()).toHaveAttribute('href', source.scenes.find((s: { id: string }) => s.id === 'final').sources[0].url);
  await page.locator('[data-place="achandara"]').click();
  await expect(page.locator('.aa-map-note')).toContainText('северо-западнее Сухума');
  await expect(page.locator('[data-place="achandara"]')).toHaveAttribute('aria-expanded', 'true');
  for (const place of source.scenes.find((s: { id: string }) => s.id === 'kodor').places) {
    await page.locator(`[data-place="${place.id}"]`).click();
    await expect(page.locator('.aa-map-note')).toContainText(place.note.ru);
  }
  await expect(page.locator('.aa-generation')).toHaveCount(6);
  await expect(page.locator('[data-generation="6"] [data-person="diana"]')).toHaveCount(1);
  await expect(page.locator('[data-generation="2"] .aa-person')).toHaveCount(2);
  await page.locator('[data-person="nutsa"] button').click();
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

test('English text and dictionary link render without draft placeholders', async ({ page }) => {
  await page.goto('/features/afro-abkhazians/');
  await expect(page.locator('[data-scene="question"] [data-block="text-0"]')).toContainText('In the spring of 2003');
  await expect(page.locator('[data-scene="versions"]')).toContainText('Gannibal');
  await expect(page.locator('.afro-abkhazians')).not.toContainText('TODO');
  await expect(page.locator('.aa-pin')).toHaveCount(10);
  await expect(page.locator('.aa-sources a')).toHaveCount(19);
});

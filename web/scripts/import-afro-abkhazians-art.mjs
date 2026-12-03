// Import only layers declared by the story; lossy WebP keeps transparency and the page light.
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
const target = fileURLToPath(new URL('../../content/features/afro-abkhazians/', import.meta.url));
const source = resolve(process.argv[2] ?? join(homedir(), 'projects/sankofa-features/negative/v2/art'));
const feature = YAML.parse(readFileSync(join(target, 'feature.yaml'), 'utf8'));
const files = [...new Set(feature.scenes.flatMap(scene => (scene.art?.layers ?? []).map(layer => layer.file)))];
mkdirSync(join(target, 'art'), { recursive: true });
let copied = 0;
for (const file of files) {
  const input = join(source, file.replace(/\.webp$/, '.png'));
  if (!existsSync(input)) { console.log(`Pending: ${input}`); continue; }
  const result = spawnSync('cwebp', ['-quiet', '-q', '80', '-alpha_q', '85', '-m', '6', input, '-o', join(target, 'art', file)], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  copied++;
}
console.log(`Imported ${copied}/${files.length} layers.`);

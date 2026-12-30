// The open edition of the museum: the same content, with only the media that
// anybody may pass on (web/open.yaml says which licences those are).
//
//   node scripts/open-content.ts <content> <new directory>   makes the copy
//   node scripts/open-content.ts --check <content> <dist>    stops when the built
//                              site has a media file that the copy would not have
//
// A file with no licence on record stops both: nobody has looked at it yet.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

interface Rules {
  licences: string[];
  never: string[];
  files: Record<string, string>;
  scenes: Record<string, Record<string, Record<string, unknown>>>;
}
interface Feature {
  page?: string;
  art?: { id: string; file: string }[];
  scenes?: ({ id: string } & Record<string, unknown>)[];
}

const RULES = join(dirname(fileURLToPath(import.meta.url)), '..', 'open.yaml');
export const rules = (): Rules => YAML.parse(readFileSync(RULES, 'utf8')) as Rules;

const walk = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))) : [];
const parse = (file: string): unknown => {
  const text = readFileSync(file, 'utf8');
  return YAML.parse(file.endsWith('.md') ? (/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') : text);
};

export function isOpen(licence: string, r: Rules): boolean {
  return r.licences.some((l) => licence.startsWith(l)) && !r.never.some((n) => new RegExp(n, 'i').test(licence));
}

/** Every licence on record for a media file: in the ledger, and beside the file in a card or a chapter. */
export function licences(content: string): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const look = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(look);
    if (!v || typeof v !== 'object') return;
    const e = v as Record<string, unknown>;
    if (typeof e.file === 'string' && typeof e.license === 'string') found.set(e.file, (found.get(e.file) ?? new Set()).add(e.license));
    Object.values(e).forEach(look);
  };
  const ledger = join(content, 'ledger');
  const sources = [
    ...readdirSync(ledger).filter((f) => /^media.*\.yaml$/.test(f)).map((f) => join(ledger, f)),
    ...['cards', 'chapters'].flatMap((d) => walk(join(content, d)).filter((f) => /^[^.]+\.md$/.test(f)).map((f) => join(content, d, f))),
  ];
  for (const f of sources) look(parse(f));
  return found;
}

/** The media files of the content, by whether the open edition has them. */
export function sort(content: string, r = rules()): { open: string[]; left: string[]; unknown: string[] } {
  const known = licences(content);
  const features = walk(join(content, 'features')).filter((f) => /^[^/]+\/media\//.test(f)).map((f) => `features/${f.replace('/media/', '/')}`);
  const out = { open: [] as string[], left: [] as string[], unknown: [] as string[] };
  for (const file of [...walk(join(content, 'media')), ...features].sort()) {
    const on = known.get(file);
    if (on) out[[...on].every((l) => isOpen(l, r)) ? 'open' : 'left'].push(file);
    else out[file in r.files ? 'open' : 'unknown'].push(file);
  }
  return out;
}

const stop = (why: string, files: string[]): never => {
  throw new Error(`open edition: ${why}:\n  ${files.join('\n  ')}`);
};

export function makeOpen(content: string, out: string, r = rules()): string[] {
  const { left, unknown } = sort(content, r);
  if (unknown.length) stop('no licence on record', unknown);
  if (existsSync(out)) stop('the directory exists', [out]);
  cpSync(content, out, { recursive: true });
  const gone = new Set(left);
  for (const f of left) rmSync(join(out, f.startsWith('features/') ? f.replace(/^(features\/[^/]+)\//, '$1/media/') : `media/${f}`));

  const edit = <T>(file: string, change: (v: T) => T): void => writeFileSync(file, YAML.stringify(change(parse(file) as T)));
  for (const f of readdirSync(join(out, 'ledger')).filter((n) => /^media.*\.yaml$/.test(n))) {
    const file = join(out, 'ledger', f);
    if (left.some((l) => readFileSync(file, 'utf8').includes(l))) edit<{ file: string }[]>(file, (list) => list.filter((e) => !gone.has(e.file)));
  }
  const away: string[] = [];
  const features = join(out, 'features');
  for (const id of readdirSync(features).filter((d) => existsSync(join(features, d, 'feature.yaml')))) {
    const file = join(features, id, 'feature.yaml');
    const f = parse(file) as Feature;
    // Such a page is served by sankofa.black itself, so its link would lead nowhere here.
    if (f.page === 'own') away.push(id);
    const patch = r.scenes[id];
    if (!patch && !f.art?.some((a) => gone.has(a.file))) continue;
    for (const scene of Object.keys(patch ?? {})) if (!f.scenes?.some((s) => s.id === scene)) stop('open.yaml names a scene that is gone', [`${id}/${scene}`]);
    f.art = f.art?.filter((a) => !gone.has(a.file));
    f.scenes = f.scenes?.map((s) => ({ ...s, ...patch?.[s.id] }));
    writeFileSync(file, YAML.stringify(f));
  }
  edit<{ order: string[] }>(join(features, 'index.yaml'), (index) => ({ ...index, order: index.order.filter((id) => !away.includes(id)) }));

  const still = walk(out).filter((f) => /\.(md|ya?ml|json)$/.test(f) && !f.startsWith('ledger/') && left.some((l) => readFileSync(join(out, f), 'utf8').includes(l)));
  if (still.length) stop(`these still name a file that is left out (${left.join(', ')})`, still);
  return left;
}

const stem = (f: string): string => f.slice(0, f.length - extname(f).length);

/** Files of the built site that the open edition must not have. */
export function strangers(content: string, dist: string, r = rules()): string[] {
  const open = new Set(sort(content, r).open.map(stem));
  for (const f of walk(join(content, 'features'))) if (/^[^/]+\/art\//.test(f)) open.add(stem(`features/${f.replace('/art/', '/')}`));
  // build-media.ts makes the backdrop of the first screen from this photograph.
  if (open.has('hero-v0')) for (const w of [480, 960, 1600]) open.add(`cover-${w}`);
  // The site's own icons and fonts, and the previews drawn from what is in it.
  const own = /^(assets\/[^/]+\.(js|css|woff2)|social\/.*\.jpg|[^/]+\.(png|svg|jpg))$/;
  const text = /\.(html|json|xml|txt|atom|webmanifest|vtt)$/;
  return walk(dist).filter((f) => {
    // A smaller copy is media/w<width>/<file>, and most have a WebP beside them.
    const media = /^media\/(?:w\d+\/)?(.+)$/.exec(f);
    return media ? !open.has(stem(media[1])) : !own.test(f) && !text.test(f);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const check = args[0] === '--check';
  const [content, target] = check ? args.slice(1) : args;
  if (!content || !target) {
    console.error('usage: open-content.ts [--check] <content> <directory>');
    process.exit(2);
  }
  try {
    if (check) {
      const found = strangers(content, target);
      if (found.length) stop('the site has files that nobody may pass on', found);
      console.log(`open edition: every media file of ${target} is cleared`);
    } else {
      console.log(`open edition: left out ${makeOpen(content, target).map((f) => basename(f)).join(', ')}`);
    }
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}

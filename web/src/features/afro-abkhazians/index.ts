import { h } from '../../lib/dom';
import { pick } from '../../lib/i18n';
import { claim, release } from '../../lib/sound';
import { miniPlayer } from '../../views/miniPlayer';
import { Kit } from '../engine/kit';
import { isCalm, onCalm } from '../engine/calm';
import { drawing, s } from '../engine/ink';
import type { FeatureContext, FeatureInstance } from '../host';
import type { Scene } from '../model';
import { familyRows } from './family';
import { seaPath, riverPath, mapAspect } from './geography';
import '../engine/engine.css';
import './afro-abkhazians.css';

const say = (en: string, ru: string) => pick({ en, ru });
const ALBUM = 'https://melody.su/catalog/folklore/769/';
const tracks = [
  { n: 21, apple: '1691528880', en: 'Abkhaz wedding sequence', ru: 'Абхазская свадебная', artist: { en: 'Vasily Tsargush · State Folk Song Ensemble of Abkhazia', ru: 'Василий Царгуш · Государственный ансамбль народной песни Абхазии' } },
  { n: 4, apple: '1691528666', en: 'Radeda', ru: 'Радеда', artist: { en: 'Arsen Vozba · Afyrtyn', ru: 'Арсен Возба · Афыртын' } },
  { n: 12, apple: '1691528866', en: 'Wedding song', ru: 'Свадебная песня', artist: { en: 'Dzheni Shaadat · Nartaa', ru: 'Джени Шаадат · Нартаа' } },
  { n: 9, apple: '1691528682', en: 'Song of Ozbak II', ru: 'Песня Озбака II', artist: { en: 'Ferzba family, Kutol', ru: 'Семья Ферзба, Кутол' } },
];

const link = (url: string, label: string) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label);

function map(sc: Scene): HTMLElement {
  const label = (x: number, y: number, text: string) => {
    const el = s('text', { x, y });
    el.textContent = text;
    return el;
  };
  const note = h('p.aa-map-note', { role: 'status', id: `map-note-${sc.id}` });
  const canvas = drawing('0 0 100 100', 'aa-map-drawing',
    s('path', { d: seaPath, fill: '#b9d6d5' }),
    s('path', { d: riverPath, fill: 'none', stroke: '#467d90', 'stroke-width': .45 }),
    label(60, 40, say('Kodor', 'Кодор')),
    label(18, 72, say('Black Sea', 'Чёрное море')));
  canvas.setAttribute('preserveAspectRatio', 'none');
  canvas.classList.remove('ink');
  canvas.removeAttribute('aria-hidden');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', say('Lower Kodor, Sukhum and Ochamchira', 'Нижний Кодор, Сухум и Очамчира'));
  const pins = (sc.places ?? []).map(p => h('button.aa-pin', {
    type: 'button', 'data-place': p.id, style: `left:${p.x}%;top:${p.y}%`, 'aria-controls': note.id, 'aria-expanded': 'false',
    onclick: (e: Event) => {
      pins.forEach(pin => pin.setAttribute('aria-expanded', 'false'));
      (e.currentTarget as HTMLElement).setAttribute('aria-expanded', 'true');
      note.textContent = `${pick(p.name)} — ${pick(p.note)}`;
    },
  }, pick(p.name)));
  return h('div.aa-map', {}, h('div.aa-map-scroll', { tabindex: '0', 'aria-label': say('Village map', 'Карта сёл') },
    h('div.aa-map-canvas', { style: `aspect-ratio:${mapAspect}` }, canvas, ...pins)), note,
    h('p.ft-credit', {}, link('https://www.openstreetmap.org/copyright', '© OpenStreetMap contributors · ODbL')));
}

function tree(kit: Kit, sc: Scene): HTMLElement {
  const people = sc.people ?? [];
  const byId = new Map(people.map(p => [p.id, p]));
  return h('div.aa-tree', { tabindex: '0', 'aria-label': say('Family tree', 'Родословная') },
    ...familyRows(people).map((row, i) => h('ul.aa-generation', { 'data-generation': i + 1 },
      ...row.map(p => h('li.aa-person', { 'data-person': p.id },
        p.scene ? h('button.btn', { type: 'button', onclick: () => kit.goTo(p.scene) }, pick(p.name)) : h('b', {}, pick(p.name)),
        p.years ? h('small', {}, pick(p.years)) : null,
        h('p', {}, pick(p.note)),
        p.parents?.length ? h('small', {}, say('Parents: ', 'Родители: '), p.parents.map(id => pick(byId.get(id)!.name)).join(', ')) : null)))));
}

export function mount(ctx: FeatureContext): FeatureInstance {
  const kit = new Kit(ctx);
  const root = ctx.root;
  root.classList.add('afro-abkhazians');
  kit.circlePlace = () => 'hidden';
  ctx.tools.replaceChildren();
  const cleanups: (() => void)[] = [];
  const button = (en: string, ru: string, action: () => void) => h('button.btn', { type: 'button', onclick: action }, say(en, ru));
  let manualCalm = false;
  const calmButton = button('Calm mode', 'Спокойный режим', () => {
    manualCalm = !manualCalm;
    syncCalm();
  });
  const syncCalm = () => {
    const system = isCalm();
    root.classList.toggle('aa-calm', manualCalm || system);
    calmButton.setAttribute('aria-pressed', String(manualCalm || system));
    (calmButton as HTMLButtonElement).disabled = system;
  };
  ctx.tools.append(calmButton);
  cleanups.push(onCalm(syncCalm));
  syncCalm();
  // A label-linked native album player participates in the museum coordinator.
  const dock = h('aside.aa-dock', { hidden: true, 'aria-label': say('Official recording', 'Официальная запись') });
  root.append(dock);
  const closeDock = () => { dock.replaceChildren(); dock.hidden = true; root.classList.remove('aa-player-on'); release('afro-abkhazians-album'); };
  const play = (index: number) => {
    const track = tracks[index];
    if (index === 0) {
      miniPlayer().play([{ ref: 'feature:afro-abkhazians-wedding', label: pick(track.artist), rec: { source: 'youtube', kind: 'official', youtube: '6OmxlX_dg-4', title: pick(track), channel: 'Мелодия · MEL CD 3001643 / 21' } }], 0);
      return;
    }
    claim('afro-abkhazians-album', closeDock, root);
    dock.hidden = false;
    root.classList.add('aa-player-on');
    dock.replaceChildren(button('Close player', 'Закрыть плеер', closeDock),
      h('p', {}, `${pick(track.artist)} · ${pick(track)} · MEL CD 3001643 / ${track.n}`),
      h('iframe', { src: `https://embed.music.apple.com/ru/album/1691528658?i=${track.apple}`, title: pick(track), allow: 'autoplay; encrypted-media', height: '175' }),
      link(ALBUM, say('Melodiya · full album and listening services', 'Мелодия · альбом и музыкальные сервисы')));
  };
  const musicButtons = () => h('div.aa-tracks', {}, ...tracks.map((t, i) => button(`${t.n}. ${t.en}`, `${t.n}. ${t.ru}`, () => play(i))),
    h('p.ft-caption', {}, say('Music of the region, not the voices of the photographed family. Native players may require an account or offer previews.', 'Музыка края, не голоса семьи на снимке. Официальные плееры могут предлагать превью или требовать аккаунт.')),
    link(ALBUM, say('Melodiya · MEL CD 3001643', 'Мелодия · MEL CD 3001643')));
  cleanups.push(closeDock);

  for (const sc of ctx.data.scenes) {
    const after: (HTMLElement | null)[] = [];
    if (sc.kind === 'map') after.push(map(sc));
    if (sc.kind === 'tree') after.push(tree(kit, sc));
    if (sc.kind === 'music') after.push(musicButtons());
    if (sc.kind === 'photo') {
      const p = kit.photo('adzyubzha');
      if (p) after.push(h('figure.aa-photo', {},
        h('img', { src: p.src, alt: p.alt, loading: 'lazy', decoding: 'async' }),
        h('figcaption.ft-credit', {}, p.caption ?? '', ' · ', p.credit,
          p.source ? [' · ', link(p.source, say('Source', 'Источник'))] : null,
          p.license ? [' · ', link(p.license, say('Licence', 'Лицензия'))] : null)));
    }
    if (sc.kind === 'final') after.push(
      kit.generated ? h('p.ft-credit', {}, kit.ui('art-credit')) : null,
      ...ctx.data.art.filter(a => a.kind === 'photo').map(a => {
        const photo = kit.photo(a.id)!;
        return h('p.ft-credit', {}, photo.caption ?? '', ' · ', photo.credit,
          photo.source ? [' · ', link(photo.source, say('Source', 'Источник'))] : null);
      }),
      h('ul.aa-sources', {}, ...(sc.sources ?? []).map(source => h('li', {}, link(source.url, pick(source.label))))));
    const painting = sc.kind === 'tree' ? null : kit.art(sc)?.el ?? h('div.ft-art');
    if (painting) {
      painting.classList.add('aa-painting');
      painting.querySelectorAll('img').forEach(img => img.addEventListener('error', () => { img.hidden = true; }));
    }
    root.append(kit.section(sc, { stage: painting, after, screens: sc.kind === 'tree' ? 1 : 2 }));
  }
  kit.start(ctx.scene);
  return { goTo: id => kit.goTo(id), current: () => kit.current(), dispose() { cleanups.forEach(fn => fn()); kit.dispose(); } };
}

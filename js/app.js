import { Queue } from './queue.js';
import { Store } from './store.js';
import { Player } from './player.js';
import { parseLink, formatTime, search, details, fromLink } from './youtube.js';

const $ = id => document.getElementById(id);

// Création d'éléments : les textes passent toujours par textContent, jamais par du HTML.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(x => x != null && x !== false));
  return n;
}

const PATHS = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  heart: 'M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20z',
  list: 'M4 6h11M4 12h11M4 18h7M19 9v8m0-8 2 1m-2 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  queue: 'M4 6h16M4 12h16M4 18h16',
  search: 'M16 16l4 4M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13z',
  gear: 'M4 7h9m4 0h3M4 17h3m4 0h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  prev: 'M7 5v14M19 5 9 12l10 7z',
  next: 'M17 5v14M5 5l10 7-10 7z',
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  shuffle: 'M4 7h3l10 10h3m-3-3 3 3-3 3M4 17h3l3-3m4-4 3-3h3m-3-3 3 3-3 3',
  repeat: 'M5 11V9a2 2 0 0 1 2-2h12m-3-3 3 3-3 3M19 13v2a2 2 0 0 1-2 2H5m3 3-3-3 3-3',
  out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  volume: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6',
};
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('i-' + name);
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', PATHS[name]);
  s.append(p);
  return s;
}
const iconBtn = (name, label, onclick, props = {}) =>
  el('button', { type: 'button', class: 'icon', 'aria-label': label, title: label, onclick, ...props }, icon(name));

// ---------- État ----------
let storage;
try { storage = window.localStorage; storage.getItem('x'); }
catch { storage = { getItem: () => null, setItem() { throw new Error(); } }; }

const store = new Store(storage);
store.onSaveError = () => toast('Impossible d’enregistrer sur cet appareil. Exporte tes playlists depuis les réglages.');
const queue = new Queue();
const results = new Map(); // recherches déjà faites : revenir en arrière n'en consomme pas
let failures = 0;
let waitingForScreen = false;
let editing = false;
let dragging = false;

const player = new Player('yt', {
  state(playing) {
    if (playing) failures = 0;
    document.body.classList.toggle('playing', playing);
    drawPlayButton();
    wakeLock(playing);
  },
  ended() { advance(); },
  unplayable() {
    const t = queue.current;
    failures++;
    if (failures >= 5 || queue.items.length < 2) return toast(`« ${t?.title} » ne peut pas être lu hors de YouTube.`);
    toast(`« ${t?.title} » ne peut pas être lu hors de YouTube. Titre suivant.`);
    advance({ auto: false });
  },
  fatal(msg) { toast(msg); },
});
player.setVolume(store.data.volume);

// ---------- Lecture ----------
// Pas d'enchaînement quand la page est cachée : YouTube demande que la vidéo soit visible.
function advance({ auto = true } = {}) {
  if (document.hidden) { waitingForScreen = { auto }; return; }
  const t = queue.next({ auto });
  if (t) start(t); else drawQueue();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (player.playing) wakeLock(true);
  if (waitingForScreen) { const w = waitingForScreen; waitingForScreen = false; advance(w); }
});

function start(track) {
  waitingForScreen = false;
  document.body.classList.remove('no-track');
  store.addHistory(track);
  player.load(track.id);
  document.title = `${track.title} · Platine`;
  drawBar();
  drawQueue();
  markCurrent();
}
function playList(tracks, i = 0) {
  const ok = tracks.filter(t => !t.gone);
  const at = Math.max(0, ok.indexOf(tracks[i]));
  if (ok.length) { failures = 0; start(queue.load(ok, at)); }
}
function skip() {
  failures = 0;
  const t = queue.next();
  if (t) start(t); else toast('C’est le dernier titre de la file.');
}
function back() {
  if (!queue.current) return;
  failures = 0;
  if (player.time > 4) return player.seek(0);
  start(queue.prev());
}
function enqueue(track, where) {
  const was = queue.current;
  queue[where](track);
  if (!was) start(queue.current);
  else { drawQueue(); toast(where === 'addNext' ? 'Ce titre passera ensuite.' : 'Ajouté à la file d’attente.'); }
}

let lock = null;
async function wakeLock(on) {
  try {
    if (on && !document.hidden && (!lock || lock.released)) {
      const l = await navigator.wakeLock?.request('screen');
      if (player.playing) lock = l; else l?.release();
    }
    if (!on) { lock?.release(); lock = null; }
  } catch { /* non pris en charge ou économie d'énergie */ }
}

// ---------- Messages et panneau ----------
let toastTimer;
function toast(msg, action) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(el('span', {}, msg),
    action ? el('button', { type: 'button', onclick: () => { action.run(); hide(); } }, action.label) : '');
  const hide = () => $('toast').classList.remove('on');
  $('toast').classList.add('on');
  toastTimer = setTimeout(hide, action ? 8000 : 4500);
}

let sheetFrom = null;
function openSheet(title, ...kids) {
  sheetFrom = document.activeElement;
  $('toast').classList.remove('on');
  $('sheet').replaceChildren(
    el('div', { class: 'sheet-head' }, el('h2', { id: 'sheet-title' }, title), iconBtn('close', 'Fermer', closeSheet)), ...kids);
  $('sheet').hidden = false;
  $('sheet').querySelector('button:not(.icon), input')?.focus();
}
function closeSheet() {
  if ($('sheet').hidden) return;
  $('sheet').hidden = true;
  if (sheetFrom?.isConnected) sheetFrom.focus();
}

function trackSheet(track) {
  const act = fn => () => { closeSheet(); fn(); };
  const add = p => toast(store.addToPlaylist(p.id, track) ? `Ajouté à « ${p.name} ».` : `Déjà dans « ${p.name} ».`);
  openSheet(track.title,
    el('div', { class: 'menu' },
      el('button', { type: 'button', onclick: act(() => enqueue(track, 'addNext')) }, icon('next'), 'Lire ensuite'),
      el('button', { type: 'button', onclick: act(() => enqueue(track, 'addLast')) }, icon('queue'), 'Ajouter à la file'),
      el('button', { type: 'button', onclick: act(() => { store.toggleFavorite(track); refresh(); }) }, icon('heart'), store.isFavorite(track.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'),
      el('a', { href: 'https://www.youtube.com/watch?v=' + track.id, target: '_blank', rel: 'noopener' }, icon('out'), 'Ouvrir sur YouTube')),
    el('h3', {}, 'Ajouter à une playlist'),
    el('div', { class: 'menu' }, store.data.playlists.map(p =>
      el('button', { type: 'button', onclick: act(() => { add(p); refresh(); }) }, icon('list'), p.name))),
    nameForm('Nouvelle playlist', 'Créer et ajouter', name => {
      const p = store.createPlaylist(name);
      if (p) { closeSheet(); add(p); refresh(); }
    }));
}

function nameForm(label, button, run, value = '') {
  const input = el('input', { type: 'text', 'aria-label': label, placeholder: label, maxlength: '80', value, required: true });
  return el('form', { class: 'inline', onsubmit: e => { e.preventDefault(); run(input.value); } },
    input, el('button', { type: 'submit', class: 'btn' }, button));
}

// ---------- Composants ----------
function heart(track) {
  const on = store.isFavorite(track.id);
  return iconBtn('heart', on ? 'Retirer des favoris' : 'Ajouter aux favoris', () => {
    store.toggleFavorite(track);
    refresh();
  }, { 'aria-pressed': String(on), 'data-k': 'fav-' + track.id });
}

function row(track, i, tracks, extra) {
  return el('li', { class: 'row' + (track.gone ? ' gone' : ''), 'data-id': track.id },
    el('button', { type: 'button', class: 'track', disabled: !!track.gone, onclick: () => playList(tracks, i) },
      el('span', { class: 'thumb' }, el('img', { src: `https://i.ytimg.com/vi/${track.id}/mqdefault.jpg`, alt: '', loading: 'lazy', onerror: e => e.target.remove() })),
      el('span', { class: 'names' }, el('b', {}, track.title), el('small', {}, track.gone ? 'N’est plus disponible' : track.artist))),
    el('span', { class: 'dur' }, track.duration ? formatTime(track.duration) : ''),
    extra ?? [heart(track), iconBtn('plus', 'Ajouter à…', () => trackSheet(track))]);
}
const rows = (tracks, extra) => el('ol', { class: 'rows' }, tracks.map((t, i) => row(t, i, tracks, extra?.(t, i))));
const blank = (title, text, ...more) => el('div', { class: 'blank' }, el('h2', {}, title), el('p', {}, text), ...more);

const count = n => `${n} titre${n > 1 ? 's' : ''}`;
function head(title, tracks, ...more) {
  return el('div', { class: 'head' }, el('h1', {}, title),
    tracks?.length ? el('p', {}, count(tracks.length)) : '',
    el('div', { class: 'actions' },
      tracks?.length ? el('button', { type: 'button', class: 'btn main', onclick: () => playList(tracks) }, icon('play'), 'Lire') : '', ...more));
}
const playlistCards = () => el('ul', { class: 'cards' }, store.data.playlists.map(p =>
  el('li', {}, el('a', { href: '#/playlist/' + p.id },
    el('span', { class: 'cover' }, p.tracks.slice(0, 4).map(t => el('img', { src: `https://i.ytimg.com/vi/${t.id}/mqdefault.jpg`, alt: '', loading: 'lazy' }))),
    el('b', {}, p.name), el('small', {}, count(p.tracks.length))))));

// ---------- Pages ----------
const ext = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
const privacy = () => [
  el('p', {}, 'Platine est une app personnelle, sans lien avec YouTube ou Google. Elle utilise les services API de YouTube : en l’utilisant, tu acceptes les ', ext('https://www.youtube.com/t/terms', 'conditions d’utilisation de YouTube'), '.'),
  el('p', {}, 'Tes playlists, favoris, historique et clé restent sur cet appareil. Tes recherches et tes lectures sont envoyées à YouTube, qui peut déposer des cookies et afficher des publicités. Voir les ', ext('https://policies.google.com/privacy', 'règles de confidentialité de Google'), '.')];

const pages = {
  bienvenue() {
    return [el('div', { class: 'welcome' }, el('h1', {}, 'Bienvenue sur Platine'),
      el('p', {}, 'Cherche des morceaux sur YouTube, range-les en playlists et écoute-les à la suite.'),
      ...privacy(),
      el('button', { type: 'button', class: 'btn main', onclick: () => { store.accept(); refresh(); } }, 'J’accepte et je commence'))];
  },

  accueil() {
    const { history, favorites, playlists, apiKey } = store.data;
    const out = [];
    if (!apiKey) out.push(el('div', { class: 'note' },
      el('p', {}, el('b', {}, 'Active la recherche. '), 'Il te faut une clé Google gratuite. En attendant, colle un lien YouTube dans la barre du haut : il se lit sans clé.'),
      el('a', { class: 'btn', href: '#/reglages' }, 'Ajouter ma clé')));
    if (playlists.length) out.push(el('h2', {}, 'Tes playlists'), playlistCards());
    if (history.length) out.push(el('h2', {}, 'Écoutés récemment'), rows(history.slice(0, 12)));
    else if (favorites.length) out.push(el('h2', {}, 'Tes favoris'), rows(favorites.slice(0, 12)));
    if (!history.length && !favorites.length && !playlists.length)
      out.push(blank('Choisis ton premier titre', 'Cherche un morceau ou colle un lien YouTube. Tes écoutes et tes playlists apparaîtront ici.'));
    return [el('h1', { class: 'page-title' }, 'Accueil'), ...out];
  },

  recherche(q) {
    const box = el('div', {}, el('p', { class: 'wait', role: 'status' }, 'Recherche en cours…'));
    const id = parseLink(q);
    const run = async () => {
      try {
        if (!results.has(q)) results.set(q, id ? [await fromLink(id)] : await search(q, store.data.apiKey));
        const list = results.get(q);
        box.replaceChildren(list.length ? rows(list) : blank('Aucun résultat', 'Essaie avec moins de mots, ou vérifie l’orthographe.'));
        markCurrent();
      } catch (e) {
        if (!e.code) console.error(e);
        box.replaceChildren(blank('La recherche n’a pas abouti', e.code ? e.message : 'Une erreur est survenue. Réessaie dans un instant.',
          ['no-key', 'bad-key'].includes(e.code) ? el('a', { class: 'btn', href: '#/reglages' }, 'Ouvrir les réglages')
            : el('button', { type: 'button', class: 'btn', onclick: refresh }, 'Réessayer')));
      }
    };
    if (results.has(q)) box.replaceChildren(results.get(q).length ? rows(results.get(q)) : blank('Aucun résultat', 'Essaie avec moins de mots, ou vérifie l’orthographe.'));
    else run();
    return [el('h1', { class: 'page-title' }, id ? 'Lien YouTube' : `Résultats pour « ${q} »`), el('p', { class: 'source' }, 'Source : YouTube'), box];
  },

  favoris() {
    const f = store.data.favorites;
    return [head('Favoris', f), f.length ? rows(f) : blank('Pas encore de favoris', 'Touche le cœur à côté d’un titre pour le retrouver ici.')];
  },

  playlists() {
    return [head('Playlists'),
      nameForm('Nom de la nouvelle playlist', 'Créer', name => {
        const p = store.createPlaylist(name);
        if (p) location.hash = '#/playlist/' + p.id;
      }),
      store.data.playlists.length ? playlistCards() : blank('Pas encore de playlist', 'Donne un nom à ta première playlist ci-dessus.')];
  },

  playlist(id) {
    const p = store.playlist(id);
    if (!p) return [blank('Cette playlist n’existe plus', 'Elle a peut-être été supprimée.', el('a', { class: 'btn', href: '#/playlists' }, 'Voir mes playlists'))];
    const edit = (t, i) => [
      iconBtn('up', `Monter ${t.title}`, () => { store.moveTrack(id, i, -1); refresh(); }, { disabled: i === 0, 'data-k': 'up-' + t.id }),
      iconBtn('down', `Descendre ${t.title}`, () => { store.moveTrack(id, i, 1); refresh(); }, { disabled: i === p.tracks.length - 1, 'data-k': 'down-' + t.id }),
      iconBtn('close', `Retirer ${t.title}`, () => { store.removeFromPlaylist(id, t.id); refresh(); })];
    return [
      head(p.name, p.tracks, el('button', { type: 'button', class: 'btn', 'aria-pressed': String(editing), 'data-k': 'edit', onclick: () => { editing = !editing; refresh(); } }, editing ? 'Terminé' : 'Modifier')),
      editing ? el('div', { class: 'edit' },
        nameForm('Nom de la playlist', 'Renommer', name => { store.renamePlaylist(id, name); refresh(); toast('Playlist renommée.'); }, p.name),
        el('button', { type: 'button', class: 'btn danger', onclick: () => {
          const undo = store.deletePlaylist(id);
          editing = false;
          location.hash = '#/playlists';
          toast(`« ${p.name} » supprimée.`, { label: 'Annuler', run: () => { undo(); refresh(); } });
        } }, 'Supprimer la playlist')) : '',
      p.tracks.length ? rows(p.tracks, editing ? edit : null) : blank('Cette playlist est vide', 'Cherche un titre, puis touche + pour l’ajouter ici.')];
  },

  file() { return [el('h1', { class: 'page-title' }, 'File d’attente'), queueContent()]; },

  reglages() {
    const key = el('input', { id: 'key', type: 'password', autocomplete: 'off', spellcheck: 'false', value: store.data.apiKey, placeholder: 'AIza…' });
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      if (!file.files[0]) return;
      try { store.importJSON(await file.files[0].text()); refresh(); toast('Sauvegarde importée. Rien n’a été écrasé.'); }
      catch (e) { toast(e.message); }
      file.value = '';
    } });
    return [
      el('h1', { class: 'page-title' }, 'Réglages'),
      el('section', { class: 'set' }, el('h2', {}, 'Clé Google'),
        el('p', {}, 'Elle sert uniquement à la recherche et reste sur cet appareil.'),
        el('form', { class: 'inline', onsubmit: e => {
          e.preventDefault(); store.setKey(key.value); results.clear(); refresh();
          toast(store.data.apiKey ? 'Clé enregistrée.' : 'Clé retirée.');
        } }, el('label', { for: 'key', class: 'sr' }, 'Clé Google'), key, el('button', { type: 'submit', class: 'btn main' }, 'Enregistrer')),
        el('details', {}, el('summary', {}, 'Comment obtenir ma clé ?'), el('ol', {},
          el('li', {}, 'Ouvre la ', ext('https://console.cloud.google.com/', 'console Google Cloud'), ' et crée un projet.'),
          el('li', {}, 'Dans la bibliothèque d’API, active « YouTube Data API v3 ».'),
          el('li', {}, 'Dans « Identifiants », crée une clé API.'),
          el('li', {}, 'Limite-la à « YouTube Data API v3 » et au site ', el('code', {}, location.origin + '/*'), '.'),
          el('li', {}, 'Colle-la ci-dessus.')))),
      el('section', { class: 'set' }, el('h2', {}, 'Sauvegarde'),
        el('p', {}, 'Tes playlists n’existent que sur cet appareil. Exporte-les pour les garder ou les transférer. La clé n’est pas incluse.'),
        el('div', { class: 'actions' },
          el('button', { type: 'button', class: 'btn', onclick: exportFile }, 'Exporter'),
          el('button', { type: 'button', class: 'btn', onclick: () => file.click() }, 'Importer'), file)),
      el('section', { class: 'set' }, el('h2', {}, 'Historique'),
        el('button', { type: 'button', class: 'btn', onclick: () => { store.clearHistory(); toast('Historique effacé.'); } }, 'Effacer l’historique')),
      el('section', { class: 'set legal' }, el('h2', {}, 'À propos et confidentialité'), ...privacy())];
  },
};

function exportFile() {
  const url = URL.createObjectURL(new Blob([store.exportJSON()], { type: 'application/json' }));
  const a = el('a', { href: url, download: `platine-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------- Affichage ----------
function route() {
  const [, page = '', ...rest] = location.hash.split('/');
  if (!store.data.accepted) return { page: 'bienvenue', arg: '' };
  let arg = rest.join('/');
  try { arg = decodeURIComponent(arg); } catch { /* lien mal formé : gardé tel quel */ }
  const known = Object.hasOwn(pages, page) && page !== 'bienvenue' && (page !== 'recherche' || arg);
  return { page: known ? page : 'accueil', arg };
}

// Redessine la page sans perdre le focus clavier.
function refresh() {
  const k = document.activeElement?.dataset?.k;
  const { page, arg } = route();
  $('view').replaceChildren(...pages[page](arg).filter(Boolean));
  document.body.classList.toggle('welcome-on', page === 'bienvenue');
  drawNav(); drawBar(); markCurrent();
  if (k) document.querySelector(`[data-k="${CSS.escape(k)}"]:not(:disabled)`)?.focus();
}
function navigate() {
  editing = false;
  closeSheet();
  refresh();
  const { page, arg } = route();
  $('q').value = page === 'recherche' ? arg : '';
  $('view').scrollTop = 0;
}

function drawNav() {
  const { page, arg } = route();
  const link = (p, ic, text, cls) => el('a', { href: '#/' + p, class: cls, 'aria-current': page === (p || 'accueil') ? 'page' : null }, icon(ic), el('span', {}, text));
  $('nav').replaceChildren(
    el('div', { class: 'brand' }, el('img', { src: 'icons/icon.svg', alt: '' }), 'Platine'),
    link('', 'home', 'Accueil'), link('favoris', 'heart', 'Favoris'), link('playlists', 'list', 'Playlists'), link('file', 'queue', 'File', 'only-small'),
    el('div', { class: 'mine' }, store.data.playlists.map(p =>
      el('a', { href: '#/playlist/' + p.id, 'aria-current': page === 'playlist' && arg === p.id ? 'page' : null }, p.name))));
}

function queueContent() {
  const up = queue.upcoming;
  if (!up.length) return el('p', { class: 'quiet' }, queue.current ? 'Rien après ce titre.' : 'Lance un titre pour remplir la file.');
  return el('ol', { class: 'rows' }, up.map((t, i) => {
    const r = row(t, i, up, iconBtn('close', `Retirer ${t.title}`, () => { queue.removeUpcoming(i); drawQueue(); }));
    const b = r.querySelector('.track');
    b.replaceWith(el('button', { type: 'button', class: 'track', onclick: () => { failures = 0; start(queue.jumpUpcoming(i)); } }, ...b.childNodes));
    return r;
  }));
}
function drawQueue() {
  $('queue').replaceChildren(el('h2', {}, 'À suivre'), queueContent());
  if (route().page === 'file') refresh();
}

function markCurrent() {
  for (const r of document.querySelectorAll('#view .row')) {
    const on = route().page !== 'file' && r.dataset.id === queue.current?.id;
    r.classList.toggle('on', on);
    if (on) r.querySelector('.track').setAttribute('aria-current', 'true');
    else r.querySelector('.track').removeAttribute('aria-current');
  }
}

const seek = el('input', { type: 'range', min: '0', max: '1', value: '0', step: '1', 'aria-label': 'Position dans le titre', disabled: true,
  oninput: () => { dragging = true; drawTime(+seek.value); },
  onchange: () => { player.seek(+seek.value); dragging = false; } });
const now = el('span', { class: 'time' }, '0:00');
const total = el('span', { class: 'time' }, '0:00');
const playBtn = iconBtn('play', 'Lire', () => (queue.current && !player.yt && !player.creating ? start(queue.current) : player.toggle()), { class: 'icon big' });
const volume = el('input', { type: 'range', min: '0', max: '100', 'aria-label': 'Volume', value: String(store.data.volume),
  oninput: () => { player.setVolume(+volume.value); fill(volume); }, onchange: () => store.setVolume(+volume.value) });
const fill = r => r.style.setProperty('--p', `${(r.value / (r.max || 1)) * 100}%`);

function drawTime(t) {
  now.textContent = formatTime(t);
  seek.setAttribute('aria-valuetext', formatTime(t));
  fill(seek);
}
function drawPlayButton() {
  const label = player.playing ? 'Pause' : 'Lire';
  playBtn.replaceChildren(icon(player.playing ? 'pause' : 'play'));
  playBtn.setAttribute('aria-label', label); playBtn.title = label;
}
function drawBar() {
  const t = queue.current;
  const rep = { off: 'Répétition désactivée', all: 'Répéter toute la file', one: 'Répéter ce titre' }[queue.repeat];
  playBtn.disabled = !t;
  $('bar').replaceChildren(
    el('div', { class: 'playing-now' },
      el('span', { class: 'names' }, el('b', {}, t?.title ?? 'Aucun titre en cours'), el('small', {}, t?.artist ?? '')),
      t ? heart(t) : '', t ? iconBtn('plus', 'Ajouter le titre en cours à…', () => trackSheet(t)) : ''),
    el('div', { class: 'controls' },
      iconBtn('shuffle', 'Lecture aléatoire', () => { queue.setShuffle(!queue.shuffle); drawBar(); drawQueue(); focusKey('shuf'); }, { 'aria-pressed': String(queue.shuffle), 'data-k': 'shuf' }),
      iconBtn('prev', 'Titre précédent', back, { disabled: !t, 'data-k': 'prev' }), playBtn,
      iconBtn('next', 'Titre suivant', skip, { disabled: !t, 'data-k': 'next' }),
      el('button', { type: 'button', class: 'icon rep', 'aria-label': rep, title: rep, 'aria-pressed': String(queue.repeat !== 'off'), 'data-k': 'rep',
        onclick: () => { queue.repeat = { off: 'all', all: 'one', one: 'off' }[queue.repeat]; drawBar(); focusKey('rep'); } },
      icon('repeat'), queue.repeat === 'one' ? el('i', {}, '1') : '')),
    el('div', { class: 'seek' }, now, seek, total),
    el('div', { class: 'volume' }, icon('volume'), volume));
}
const focusKey = k => document.querySelector(`[data-k="${k}"]`)?.focus();

setInterval(() => {
  if (!player.yt || dragging) return;
  const d = player.duration;
  seek.disabled = !d;
  seek.max = Math.max(1, Math.floor(d));
  seek.value = player.time;
  total.textContent = formatTime(d);
  drawTime(player.time);
}, 500);

// ---------- Infos gardées moins de 30 jours ----------
async function refreshOld() {
  const ids = store.staleIds().slice(0, 500);
  const { apiKey } = store.data;
  if (!ids.length || !navigator.onLine) return;
  try {
    if (apiKey) {
      for (let i = 0; i < ids.length; i += 50) {
        const part = ids.slice(i, i + 50);
        const got = await details(part, apiKey);
        const ok = new Set(got.map(t => t.id));
        store.updateTracks([...got, ...part.filter(id => !ok.has(id)).map(id => ({ id, title: 'Vidéo supprimée', artist: '', gone: true, updated: Date.now() }))]);
      }
    } else {
      for (const id of ids.slice(0, 50)) {
        try { const { duration, ...t } = await fromLink(id); store.updateTracks([t]); }
        catch (e) {
          if (e.code !== 'unavailable') throw e;
          store.updateTracks([{ id, title: 'Vidéo indisponible', artist: '', gone: true, updated: Date.now() }]);
        }
      }
    }
  } catch { /* nouvel essai au prochain démarrage */ }
}

// ---------- Démarrage ----------
$('search').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (!q || !store.data.accepted) return;
  const hash = '#/recherche/' + encodeURIComponent(q);
  if (location.hash === hash) refresh(); else location.hash = hash;
  $('q').blur();
});
$('search').querySelector('button').append(icon('search'));
$('settings-link').append(icon('gear'));
addEventListener('hashchange', navigate);
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
  if (e.key === ' ' && !e.target.closest('input, button, a, summary, textarea')) { e.preventDefault(); player.toggle(); }
});
fill(volume); fill(seek);
navigate();
drawQueue();
refreshOld();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Accès aux informations YouTube (recherche, détails, liens).
const API = 'https://www.googleapis.com/youtube/v3/';

const MESSAGES = {
  'no-key': 'Ajoute ta clé Google dans les réglages pour chercher des titres.',
  'bad-key': 'Google refuse ta clé. Vérifie-la dans les réglages, ainsi que ses restrictions.',
  quota: 'Tu as atteint la limite de recherches du jour. Elle se réinitialise vers 9 h, heure de Paris. Tes playlists et les liens collés marchent toujours.',
  offline: 'YouTube ne répond pas. Vérifie ta connexion, puis réessaie.',
  unavailable: 'Cette vidéo est introuvable, privée ou non lisible hors de YouTube.',
  other: 'YouTube a renvoyé une erreur. Réessaie dans un instant.',
};

export class YTError extends Error {
  constructor(code) { super(MESSAGES[code]); this.code = code; }
}

export function parseLink(text) {
  let s = text.trim();
  if (/\s/.test(s) || !/youtu/i.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com')
    id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/]+)/)?.[1];
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export function parseDuration(iso = '') {
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
}

export function formatTime(sec) {
  sec = Math.floor(Number.isFinite(sec) && sec > 0 ? sec : 0);
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const cleanArtist = s => (s ?? '').replace(/ - Topic$/, '');

async function get(url, fetchFn) {
  let r;
  try { r = await fetchFn(url); } catch { throw new YTError('offline'); }
  return r;
}

async function api(path, params, key, fetchFn) {
  const r = await get(`${API}${path}?${new URLSearchParams({ ...params, key })}`, fetchFn);
  const body = await r.json().catch(() => ({}));
  if (r.ok) return body;
  const reason = body.error?.errors?.[0]?.reason ?? '';
  if (/quota|rateLimit/i.test(reason) || r.status === 429) throw new YTError('quota');
  if (r.status === 401 || r.status === 403 || /api key/i.test(body.error?.message ?? '')) throw new YTError('bad-key');
  throw new YTError('other');
}

// Jusqu'à 50 vidéos par appel. Les vidéos supprimées sont absentes du résultat.
export async function details(ids, key, fetchFn = fetch) {
  const { items = [] } = await api('videos', { part: 'snippet,contentDetails,status', id: ids.join(','), maxResults: 50 }, key, fetchFn);
  return items.map(v => ({
    id: v.id,
    title: v.snippet.title,
    artist: cleanArtist(v.snippet.channelTitle),
    duration: parseDuration(v.contentDetails?.duration),
    updated: Date.now(),
    ...(v.status?.embeddable === false ? { gone: true } : {}),
  }));
}

export async function search(q, key, fetchFn = fetch) {
  if (!key) throw new YTError('no-key');
  const { items = [] } = await api('search', { part: 'id', type: 'video', videoEmbeddable: 'true', videoCategoryId: '10', maxResults: 25, q }, key, fetchFn);
  const ids = items.map(i => i.id.videoId).filter(Boolean);
  if (!ids.length) return [];
  const byId = new Map((await details(ids, key, fetchFn)).map(t => [t.id, t]));
  return ids.map(id => byId.get(id)).filter(t => t && !t.gone);
}

export async function fromLink(id, fetchFn = fetch) {
  const url = 'https://www.youtube.com/watch?v=' + id;
  const r = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, fetchFn);
  if (!r.ok) throw new YTError(r.status >= 500 ? 'other' : 'unavailable');
  const d = await r.json();
  return { id, title: d.title, artist: cleanArtist(d.author_name), duration: 0, updated: Date.now() };
}

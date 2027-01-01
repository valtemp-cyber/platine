// Playlists, favoris, historique et réglages, gardés sur l'appareil.
const KEY = 'platine';
const MONTH = 30 * 864e5;
const ID = /^[\w-]{11}$/;

const empty = () => ({ accepted: false, apiKey: '', volume: 80, favorites: [], playlists: [], history: [] });
const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = v => (Number.isFinite(v) && v > 0 ? v : 0);

function cleanTracks(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list
    .filter(t => t && ID.test(t.id) && !seen.has(t.id) && seen.add(t.id))
    .map(t => ({ id: t.id, title: str(t.title) || 'Titre inconnu', artist: str(t.artist), duration: num(t.duration), updated: num(t.updated), ...(t.gone ? { gone: true } : {}) }));
}

function cleanPlaylists(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(p => p && typeof p.name === 'string' && p.name.trim())
    .map(p => ({ id: str(p.id, 60) || newId(), name: str(p.name.trim(), 80), tracks: cleanTracks(p.tracks) }));
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export class Store {
  constructor(storage) {
    this.storage = storage;
    this.onSaveError = () => {};
    this.data = empty();
    let raw = null;
    try {
      raw = storage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        this.data = {
          accepted: d.accepted === true,
          apiKey: str(d.apiKey),
          volume: Number.isFinite(d.volume) ? Math.min(100, Math.max(0, d.volume)) : 80,
          favorites: cleanTracks(d.favorites),
          playlists: cleanPlaylists(d.playlists),
          history: cleanTracks(d.history),
        };
      }
    } catch {
      try { if (raw) storage.setItem(KEY + '-abime', raw); } catch { /* stockage indisponible */ }
    }
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); }
    catch { this.onSaveError(); }
  }

  accept() { this.data.accepted = true; this.save(); }
  setKey(k) { this.data.apiKey = k.trim(); this.save(); }
  setVolume(v) { this.data.volume = v; this.save(); }

  isFavorite(id) { return this.data.favorites.some(t => t.id === id); }
  toggleFavorite(track) {
    const on = !this.isFavorite(track.id);
    if (on) this.data.favorites.unshift({ ...track });
    else this.data.favorites = this.data.favorites.filter(t => t.id !== track.id);
    this.save();
    return on;
  }

  playlist(id) { return this.data.playlists.find(p => p.id === id) ?? null; }
  createPlaylist(name) {
    name = name.trim().slice(0, 80);
    if (!name) return null;
    const p = { id: newId(), name, tracks: [] };
    this.data.playlists.push(p);
    this.save();
    return p;
  }
  renamePlaylist(id, name) {
    name = name.trim().slice(0, 80);
    if (!name) return;
    this.playlist(id).name = name;
    this.save();
  }
  deletePlaylist(id) {
    const i = this.data.playlists.findIndex(p => p.id === id);
    const [p] = this.data.playlists.splice(i, 1);
    this.save();
    return () => { this.data.playlists.splice(i, 0, p); this.save(); };
  }
  addToPlaylist(id, track) {
    const p = this.playlist(id);
    if (p.tracks.some(t => t.id === track.id)) return false;
    p.tracks.push({ ...track });
    this.save();
    return true;
  }
  removeFromPlaylist(id, trackId) {
    const p = this.playlist(id);
    p.tracks = p.tracks.filter(t => t.id !== trackId);
    this.save();
  }
  moveTrack(id, i, delta) {
    const { tracks } = this.playlist(id);
    const j = i + delta;
    if (j < 0 || j >= tracks.length) return;
    [tracks[i], tracks[j]] = [tracks[j], tracks[i]];
    this.save();
  }

  addHistory(track) {
    this.data.history = [{ ...track }, ...this.data.history.filter(t => t.id !== track.id)].slice(0, 50);
    this.save();
  }
  clearHistory() { this.data.history = []; this.save(); }

  exportJSON() {
    const { favorites, playlists, history } = this.data;
    return JSON.stringify({ app: 'platine', version: 1, favorites, playlists, history }, null, 2);
  }
  importJSON(text) {
    let d;
    try { d = JSON.parse(text); } catch { /* traité juste après */ }
    if (d?.app !== 'platine') throw new Error('Ce fichier n’est pas une sauvegarde Platine.');
    this.data.favorites = cleanTracks([...this.data.favorites, ...cleanTracks(d.favorites)]);
    this.data.history = cleanTracks([...this.data.history, ...cleanTracks(d.history)]).slice(0, 50);
    for (const p of cleanPlaylists(d.playlists)) {
      const mine = this.playlist(p.id);
      if (mine) mine.tracks = cleanTracks([...mine.tracks, ...p.tracks]);
      else this.data.playlists.push(p);
    }
    this.save();
  }

  #lists() { return [this.data.favorites, this.data.history, ...this.data.playlists.map(p => p.tracks)]; }
  staleIds(now = Date.now()) {
    return [...new Set(this.#lists().flat().filter(t => now - t.updated > MONTH).map(t => t.id))];
  }
  updateTracks(fresh) {
    const byId = new Map(fresh.map(t => [t.id, t]));
    for (const t of this.#lists().flat()) {
      const f = byId.get(t.id);
      if (f) { delete t.gone; Object.assign(t, f); }
    }
    this.save();
  }
}

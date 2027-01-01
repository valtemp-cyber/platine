import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
const mem = (init = {}) => { const d = { ...init }; return { d, getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const t = id => ({ id: id.padEnd(11, '_'), title: id, artist: 'x', duration: 10, updated: 1 });

test('les données survivent au rechargement', () => {
  const m = mem(); const s = new Store(m);
  const p = s.createPlaylist('  Sport '); s.addToPlaylist(p.id, t('a')); s.toggleFavorite(t('b'));
  const r = new Store(m);
  assert.equal(r.playlist(p.id).name, 'Sport');
  assert.equal(r.playlist(p.id).tracks.length, 1);
  assert.ok(r.isFavorite(t('b').id));
});
test('nom vide refusé, doublon dans une playlist ignoré', () => {
  const s = new Store(mem());
  assert.equal(s.createPlaylist('  '), null);
  const p = s.createPlaylist('A');
  assert.equal(s.addToPlaylist(p.id, t('a')), true);
  assert.equal(s.addToPlaylist(p.id, t('a')), false);
  s.renamePlaylist(p.id, ''); assert.equal(s.playlist(p.id).name, 'A');
});
test('réordonner sans dépasser les bords', () => {
  const s = new Store(mem()); const p = s.createPlaylist('A');
  ['a', 'b', 'c'].forEach(x => s.addToPlaylist(p.id, t(x)));
  s.moveTrack(p.id, 2, -1); s.moveTrack(p.id, 0, -1);
  assert.equal(s.playlist(p.id).tracks.map(x => x.title).join(''), 'acb');
});
test('supprimer puis restaurer une playlist à sa place', () => {
  const s = new Store(mem()); const a = s.createPlaylist('A'); s.createPlaylist('B');
  const undo = s.deletePlaylist(a.id);
  assert.equal(s.data.playlists.length, 1);
  undo(); assert.equal(s.data.playlists[0].name, 'A');
});
test('historique sans doublon, limité à 50', () => {
  const s = new Store(mem());
  for (let i = 0; i < 60; i++) s.addHistory(t('h' + i));
  s.addHistory(t('h30'));
  assert.equal(s.data.history.length, 50);
  assert.equal(s.data.history[0].title, 'h30');
});
test('l’export ne contient jamais la clé', () => {
  const s = new Store(mem()); s.setKey('SECRET');
  assert.ok(!s.exportJSON().includes('SECRET'));
});
test('l’import fusionne sans rien écraser et garde la clé', () => {
  const a = new Store(mem()); const p = a.createPlaylist('A'); a.addToPlaylist(p.id, t('a')); a.toggleFavorite(t('f'));
  const json = a.exportJSON();
  a.addToPlaylist(p.id, t('b')); a.setKey('K');
  a.importJSON(json); a.importJSON(json);
  assert.equal(a.data.playlists.length, 1);
  assert.equal(a.playlist(p.id).tracks.length, 2);
  assert.equal(a.data.favorites.length, 1);
  assert.equal(a.data.apiKey, 'K');
});
test('un fichier invalide est refusé sans rien changer', () => {
  const s = new Store(mem()); s.createPlaylist('A');
  for (const bad of ['pas du json', '[]', 'null', '{"app":"autre"}']) assert.throws(() => s.importJSON(bad), /sauvegarde/);
  s.importJSON(JSON.stringify({ app: 'platine', favorites: [null, { id: '<script>' }], playlists: [{ name: 5 }, null] }));
  assert.equal(s.data.favorites.length, 0);
  assert.equal(s.data.playlists.length, 1);
});
test('données locales abîmées : copie conservée et démarrage propre', () => {
  const m = mem({ platine: '{cassé' }); const s = new Store(m);
  assert.equal(s.data.playlists.length, 0);
  assert.equal(m.d['platine-abime'], '{cassé');
});
test('stockage plein : signalé, pas de plantage', () => {
  const m = mem(); m.setItem = () => { throw new Error('quota'); };
  const s = new Store(m); let failed = 0; s.onSaveError = () => failed++;
  s.createPlaylist('A'); assert.equal(failed, 1);
});
test('infos de plus de 30 jours repérées puis mises à jour partout', () => {
  const s = new Store(mem()); const p = s.createPlaylist('A'); s.addToPlaylist(p.id, t('a')); s.toggleFavorite(t('a'));
  const now = 40 * 864e5;
  assert.deepEqual(s.staleIds(now), [t('a').id]);
  s.updateTracks([{ ...t('a'), title: 'Neuf', updated: now }]);
  assert.equal(s.playlist(p.id).tracks[0].title, 'Neuf');
  assert.equal(s.data.favorites[0].title, 'Neuf');
  assert.deepEqual(s.staleIds(now), []);
});

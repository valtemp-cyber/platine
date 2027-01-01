import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLink, parseDuration, formatTime, search, fromLink } from '../js/youtube.js';
const ID = 'M7lc1UVf-VE';
const res = (status, body) => ({ ok: status < 400, status, json: async () => body });

test('reconnaît les formes de liens YouTube', () => {
  for (const u of [`https://www.youtube.com/watch?v=${ID}&list=RD1&t=3`, `https://youtu.be/${ID}?si=x`, `youtube.com/shorts/${ID}`, `https://music.youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?app=m&v=${ID}`, ` https://www.youtube.com/live/${ID} `])
    assert.equal(parseLink(u), ID, u);
});
test('une recherche normale ou un autre site n’est pas un lien', () => {
  for (const u of ['daft punk', 'AC/DC', 'https://evil.com/watch?v=' + ID, 'https://youtube.com.evil.com/watch?v=' + ID, 'https://www.youtube.com/playlist?list=PL1', '']) assert.equal(parseLink(u), null, u);
});
test('durées', () => {
  assert.equal(parseDuration('PT1H2M3S'), 3723);
  assert.equal(parseDuration('PT45S'), 45);
  assert.equal(parseDuration('P0D'), 0);
  assert.equal(formatTime(3723), '1:02:03');
  assert.equal(formatTime(72.9), '1:12');
  assert.equal(formatTime(NaN), '0:00');
});
test('recherche : ordre gardé, durée ajoutée, titres non intégrables exclus', async () => {
  const f = async url => url.includes('/search?')
    ? res(200, { items: [{ id: { videoId: 'b' } }, { id: { videoId: 'a' } }, { id: { videoId: 'c' } }] })
    : res(200, { items: [
      { id: 'a', snippet: { title: 'L’été & toi', channelTitle: 'Zed - Topic' }, contentDetails: { duration: 'PT1M' }, status: { embeddable: true } },
      { id: 'b', snippet: { title: 'B', channelTitle: 'B' }, contentDetails: { duration: 'PT2M' }, status: { embeddable: true } },
      { id: 'c', snippet: { title: 'C', channelTitle: 'C' }, contentDetails: { duration: 'PT2M' }, status: { embeddable: false } }] });
  const r = await search('x & y', 'K', f);
  assert.deepEqual(r.map(t => t.id), ['b', 'a']);
  assert.equal(r[1].artist, 'Zed'); assert.equal(r[1].duration, 60);
});
test('erreurs traduites', async () => {
  const err = reason => async () => res(403, { error: { errors: [{ reason }], message: reason } });
  await assert.rejects(search('x', '', null), e => e.code === 'no-key');
  await assert.rejects(search('x', 'K', err('quotaExceeded')), e => e.code === 'quota');
  await assert.rejects(search('x', 'K', err('forbidden')), e => e.code === 'bad-key');
  await assert.rejects(search('x', 'K', async () => res(400, { error: { errors: [{ reason: 'badRequest' }], message: 'API key not valid.' } })), e => e.code === 'bad-key');
  await assert.rejects(search('x', 'K', async () => { throw new TypeError('net'); }), e => e.code === 'offline');
});
test('lien : infos sans clé, vidéo introuvable signalée', async () => {
  const t = await fromLink(ID, async () => res(200, { title: 'T', author_name: 'A' }));
  assert.equal(t.title, 'T'); assert.equal(t.id, ID);
  await assert.rejects(fromLink(ID, async () => res(404, {})), e => e.code === 'unavailable');
});

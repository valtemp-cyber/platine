import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../js/queue.js';
const T = (...ids) => ids.map(id => ({ id }));
const ids = q => q.items.map(t => t.id).join('');

test('avance puis s’arrête en fin de liste', () => {
  const q = new Queue(); q.load(T('a', 'b'), 0);
  assert.equal(q.next().id, 'b');
  assert.equal(q.next(), null);
  assert.equal(q.current.id, 'b');
});
test('répéter tout boucle, précédent aussi', () => {
  const q = new Queue(); q.load(T('a', 'b'), 1); q.repeat = 'all';
  assert.equal(q.next().id, 'a');
  assert.equal(q.prev().id, 'b');
});
test('répéter un titre : rejoue en auto, mais le bouton suivant avance', () => {
  const q = new Queue(); q.load(T('a', 'b'), 0); q.repeat = 'one';
  assert.equal(q.next({ auto: true }).id, 'a');
  assert.equal(q.next().id, 'b');
});
test('l’aléatoire garde le titre en cours et rend l’ordre initial', () => {
  const q = new Queue(() => 0); q.load(T('a', 'b', 'c', 'd'), 1);
  q.setShuffle(true);
  assert.equal(q.current.id, 'b');
  assert.equal(q.items.length, 4);
  assert.equal([...ids(q)].sort().join(''), 'abcd');
  assert.notEqual(ids(q), 'abcd');
  q.setShuffle(false);
  assert.equal(ids(q), 'abcd');
  assert.equal(q.current.id, 'b');
});
test('charger avec l’aléatoire actif commence par le titre choisi', () => {
  const q = new Queue(() => 0); q.setShuffle(true); q.load(T('a', 'b', 'c'), 2);
  assert.equal(q.current.id, 'c');
  assert.equal(q.upcoming.length, 2);
});
test('ajouter ensuite / à la fin, avec doublons', () => {
  const q = new Queue(); q.load(T('a', 'b'), 0);
  q.addNext({ id: 'a' }); q.addLast({ id: 'z' });
  assert.equal(ids(q), 'aabz');
  q.setShuffle(true); q.setShuffle(false);
  assert.equal(ids(q), 'aabz');
  assert.equal(q.index, 0);
});
test('ajouter à une file vide la rend jouable', () => {
  const q = new Queue(); q.addLast({ id: 'a' });
  assert.equal(q.current.id, 'a');
});
test('retirer un titre à venir et sauter à un titre', () => {
  const q = new Queue(); q.load(T('a', 'b', 'c'), 0);
  q.removeUpcoming(0);
  assert.equal(ids(q), 'ac');
  assert.equal(q.jumpUpcoming(0).id, 'c');
});
test('modifier la file ne modifie pas la liste d’origine', () => {
  const src = T('a', 'b'); const q = new Queue(); q.load(src, 0);
  q.addLast({ id: 'c' }); assert.equal(src.length, 2);
});

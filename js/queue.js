// File d'attente : ordre de lecture, aléatoire, répétition.
export class Queue {
  constructor(random = Math.random) {
    this.random = random;
    this.items = [];
    this.original = [];
    this.index = -1;
    this.shuffle = false;
    this.repeat = 'off'; // off | all | one
  }

  get current() { return this.items[this.index] ?? null; }
  get upcoming() { return this.items.slice(this.index + 1); }

  load(tracks, start = 0) {
    // Copies : un même titre peut figurer deux fois dans la file.
    this.items = tracks.map(t => ({ ...t }));
    this.original = [...this.items];
    this.index = this.items.length ? start : -1;
    if (this.shuffle) this.#mix();
    return this.current;
  }

  next({ auto = false } = {}) {
    if (!this.items.length) return null;
    if (auto && this.repeat === 'one') return this.current;
    if (this.index < this.items.length - 1) this.index++;
    else if (this.repeat === 'all') this.index = 0;
    else return null;
    return this.current;
  }

  prev() {
    if (this.index > 0) this.index--;
    else if (this.repeat === 'all') this.index = this.items.length - 1;
    return this.current;
  }

  setShuffle(on) {
    if (on === this.shuffle) return;
    this.shuffle = on;
    if (!this.items.length) return;
    if (on) return this.#mix();
    const cur = this.current;
    this.items = [...this.original];
    this.index = this.items.indexOf(cur);
  }

  addNext(track) {
    const t = { ...track };
    this.original.splice(this.original.indexOf(this.current) + 1, 0, t);
    this.items.splice(this.index + 1, 0, t);
    if (this.index < 0) this.index = 0;
  }

  addLast(track) {
    const t = { ...track };
    this.original.push(t);
    this.items.push(t);
    if (this.index < 0) this.index = 0;
  }

  removeUpcoming(i) {
    const [t] = this.items.splice(this.index + 1 + i, 1);
    if (t) this.original.splice(this.original.indexOf(t), 1);
  }

  jumpUpcoming(i) {
    this.index = Math.min(this.index + 1 + i, this.items.length - 1);
    return this.current;
  }

  #mix() {
    const cur = this.current;
    const rest = this.original.filter(t => t !== cur);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    this.items = [cur, ...rest];
    this.index = 0;
  }
}

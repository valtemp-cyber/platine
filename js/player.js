// Lecteur officiel YouTube. La vidéo reste toujours visible, avec ses commandes et ses publicités.
let apiReady;
function loadApi() {
  apiReady ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const fail = () => { s.remove(); apiReady = null; reject(new Error('YouTube ne répond pas. Vérifie ta connexion, puis réessaie.')); };
    const timer = setTimeout(fail, 15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(); };
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { clearTimeout(timer); fail(); };
    document.head.append(s);
  });
  return apiReady;
}

export class Player {
  // on : { state(playing), ended(), unplayable(), fatal(message) }
  constructor(elementId, on) {
    this.elementId = elementId;
    this.on = on;
    this.yt = null;
    this.creating = null;
    this.wanted = null;
    this.playing = false;
    this.volume = 80;
  }

  async load(id) {
    this.wanted = id;
    if (this.yt) return this.yt.loadVideoById(id);
    try {
      await (this.creating ??= this.#create());
      if (this.wanted) this.yt.loadVideoById(this.wanted);
    } catch (e) {
      this.creating = null;
      this.on.fatal(e.message);
    }
  }

  async #create() {
    await loadApi();
    await new Promise(resolve => {
      const yt = new YT.Player(this.elementId, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => { this.yt = yt; yt.setVolume(this.volume); resolve(); },
          onStateChange: e => this.#state(e.data),
          onError: e => this.#error(e.data),
        },
      });
    });
  }

  #state(s) {
    const was = this.playing;
    if (s === 1) this.playing = true;
    else if (s === 0 || s === 2 || s === 5) this.playing = false;
    if (was !== this.playing) this.on.state(this.playing);
    if (s === 0) this.on.ended();
  }

  #error(code) {
    this.playing = false;
    this.on.state(false);
    // 2, 100, 101, 150 : vidéo invalide, supprimée ou non intégrable. Le reste vient de la page ou du navigateur.
    if ([2, 100, 101, 150].includes(code)) this.on.unplayable();
    else this.on.fatal(`YouTube n’a pas pu lire cette vidéo (erreur ${code}).`);
  }

  toggle() { if (this.yt) this.playing ? this.yt.pauseVideo() : this.yt.playVideo(); }
  seek(s) { this.yt?.seekTo(s, true); }
  setVolume(v) { this.volume = v; this.yt?.unMute(); this.yt?.setVolume(v); }
  get time() { return this.yt?.getCurrentTime?.() ?? 0; }
  get duration() { return this.yt?.getDuration?.() ?? 0; }
}

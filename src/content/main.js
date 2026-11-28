(() => {
  const Fent = globalThis.Fent;

  const PLAYER_ID = 'movie_player';
  const CAPTION_CONTAINER = '.ytp-caption-window-container';
  const CONTROL_BAR = '.ytp-chrome-bottom';
  /** Events of the video after which the captions no longer follow the ones before: a seek, another video. */
  const VIDEO_JUMPS = ['seeking', 'emptied'];

  const translations = new Fent.TranslationClient();
  let settings = Fent.settings.load();
  /** How many words of subtitles to show at once. Until the settings are loaded it is 0: what YouTube shows. */
  let subtitleWords = 0;
  const useSettings = (loaded) => {
    settings = Promise.resolve(loaded);
    subtitleWords = loaded.subtitleWords;
    session?.sync();
  };
  settings.then(useSettings);
  Fent.settings.onChange(useSettings);

  /** Mirrors the captions of one YouTube player into a Fent overlay inside that player. */
  class PlayerSession {
    constructor(player) {
      this.player = player;
      this.controlBar = null;
      this.reader = new Fent.CaptionReader();
      this.history = new Fent.CaptionHistory();
      this.detector = new Fent.LanguageDetector();
      this.overlay = new Fent.Overlay({ translate: (text) => this.translate(text) });

      this.captionObserver = new MutationObserver((records) => {
        if (records.some((record) => this.concernsCaptions(record))) this.sync();
      });
      this.captionObserver.observe(player, { childList: true, subtree: true, characterData: true });

      this.resizeObserver = new ResizeObserver(() => this.measureControlBar());
      this.resizeObserver.observe(player);

      this.onVideoJump = this.onVideoJump.bind(this);
      // Media events do not bubble; capturing hears them from whichever video element the player uses.
      for (const type of VIDEO_JUMPS) player.addEventListener(type, this.onVideoJump, true);

      this.sync();
    }

    destroy() {
      this.captionObserver.disconnect();
      this.resizeObserver.disconnect();
      for (const type of VIDEO_JUMPS) this.player.removeEventListener(type, this.onVideoJump, true);
      this.overlay.destroy();
    }

    concernsCaptions({ target }) {
      // Children of the player itself: the caption container or our overlay being added or removed.
      if (target === this.player) return true;
      const element = target instanceof Element ? target : target.parentElement;
      return Boolean(element?.closest(CAPTION_CONTAINER));
    }

    sync() {
      if (this.overlay.root.parentElement !== this.player) this.player.append(this.overlay.root);

      const container = this.player.querySelector(CAPTION_CONTAINER);
      const { lines, language } = container ? this.reader.read(container) : { lines: [], language: null };
      this.detector.observe(language, lines);
      this.history.update(lines, language);
      const earlier = this.history.linesBefore(subtitleWords);
      this.overlay.setLines([...earlier, ...lines], earlier.length);
    }

    onVideoJump() {
      this.history.forget();
      this.sync();
    }

    /** Tells the stylesheet how tall YouTube's control bar is, so the subtitles sit just above it. */
    measureControlBar() {
      const controlBar = this.player.querySelector(CONTROL_BAR);
      if (controlBar !== this.controlBar) {
        if (this.controlBar) this.resizeObserver.unobserve(this.controlBar);
        if (controlBar) this.resizeObserver.observe(controlBar);
        this.controlBar = controlBar;
      }
      if (controlBar) {
        this.overlay.root.style.setProperty('--fent-controls-height', `${controlBar.offsetHeight}px`);
      } else {
        this.overlay.root.style.removeProperty('--fent-controls-height');
      }
    }

    async translate(text) {
      const [source, { targetLanguage }] = await Promise.all([this.detector.detect(), settings]);
      return translations.translate(text, source, targetLanguage);
    }
  }

  let session = null;
  const playerFinder = new MutationObserver(() => connect());

  /**
   * YouTube is a single-page app: the player may only appear after
   * navigating from the home page to a video, without any page load.
   */
  function connect() {
    const player = document.getElementById(PLAYER_ID);
    if (player !== (session?.player ?? null)) {
      session?.destroy();
      session = player ? new PlayerSession(player) : null;
    }
    if (session) {
      playerFinder.disconnect();
    } else {
      playerFinder.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  document.addEventListener('yt-navigate-finish', connect);
  connect();
})();

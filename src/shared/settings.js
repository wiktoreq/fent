(() => {
  const Fent = (globalThis.Fent ??= {});

  /** The browser's own language if Google Translate supports it, otherwise English. */
  const defaultTargetLanguage = () => {
    const code = Fent.toTranslateLanguage(chrome.i18n.getUILanguage());
    return Fent.isTargetLanguage(code) ? code : 'en';
  };

  /**
   * The numbers of subtitle words that can be shown at once, as `[words, name]`.
   * 0 shows the subtitles as YouTube does; with a number, earlier lines stay
   * on screen until that many words are shown.
   */
  Fent.SUBTITLE_WORD_CHOICES = [
    [0, 'As YouTube shows them'],
    [15, 'At least 15 words'],
    [20, 'At least 20 words'],
    [30, 'At least 30 words'],
    [40, 'At least 40 words'],
    [50, 'At least 50 words'],
  ];

  const NAMES = ['targetLanguage', 'subtitleWords', 'apiKey'];

  const withDefaults = (stored) => ({
    targetLanguage: Fent.isTargetLanguage(stored.targetLanguage) ? stored.targetLanguage : defaultTargetLanguage(),
    subtitleWords: Fent.SUBTITLE_WORD_CHOICES.some(([words]) => words === stored.subtitleWords) ? stored.subtitleWords : 0,
    apiKey: typeof stored.apiKey === 'string' ? stored.apiKey : '',
  });

  Fent.settings = {
    /** @returns {Promise<{targetLanguage: string, subtitleWords: number, apiKey: string}>} */
    async load() {
      return withDefaults(await chrome.storage.local.get(NAMES));
    },

    save(changes) {
      return chrome.storage.local.set(changes);
    },

    /** Calls `listener` with the full, up to date settings whenever one of them changes. */
    onChange(listener) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (!NAMES.some((name) => name in changes)) return;
        Fent.settings.load().then(listener);
      });
    },
  };
})();

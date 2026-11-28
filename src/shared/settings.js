(() => {
  const Fent = (globalThis.Fent ??= {});

  /** The browser's own language if Google Translate supports it, otherwise English. */
  const defaultTargetLanguage = () => {
    const code = Fent.toTranslateLanguage(chrome.i18n.getUILanguage());
    return Fent.isTargetLanguage(code) ? code : 'en';
  };

  const withDefaults = (stored) => ({
    targetLanguage: Fent.isTargetLanguage(stored.targetLanguage) ? stored.targetLanguage : defaultTargetLanguage(),
    apiKey: typeof stored.apiKey === 'string' ? stored.apiKey : '',
  });

  Fent.settings = {
    /** @returns {Promise<{targetLanguage: string, apiKey: string}>} */
    async load() {
      return withDefaults(await chrome.storage.local.get(['targetLanguage', 'apiKey']));
    },

    save(changes) {
      return chrome.storage.local.set(changes);
    },

    /** Calls `listener` with the full, up to date settings whenever one of them changes. */
    onChange(listener) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (!('targetLanguage' in changes) && !('apiKey' in changes)) return;
        Fent.settings.load().then(listener);
      });
    },
  };
})();

(() => {
  const Fent = (globalThis.Fent ??= {});

  const MAX_CACHED_TRANSLATIONS = 2000;

  /** Asks the background service worker for translations and remembers the answers. */
  class TranslationClient {
    constructor() {
      this.cache = new Map();
    }

    /**
     * @param {string} text
     * @param {string} source Google Translate language code, or "auto"
     * @param {string} target Google Translate language code
     * @returns {Promise<string>}
     */
    async translate(text, source, target) {
      const key = [source, target, text].join('\n');
      const cached = this.cache.get(key);
      if (cached !== undefined) return cached;

      let response;
      try {
        response = await chrome.runtime.sendMessage({ type: 'fent:translate', text, source, target });
      } catch {
        // Happens when the extension was updated or reloaded while this tab stayed open.
        throw new Error('Fent was updated or reloaded. Reload this page to keep translating.');
      }
      if (!response?.ok) throw new Error(response?.error ?? 'Translation failed.');

      if (this.cache.size >= MAX_CACHED_TRANSLATIONS) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(key, response.translation);
      return response.translation;
    }
  }

  Fent.TranslationClient = TranslationClient;
})();

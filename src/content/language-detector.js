(() => {
  const Fent = (globalThis.Fent ??= {});

  /** How much recent subtitle text to keep for guessing the language. */
  const MAX_SAMPLE_LINES = 12;

  /**
   * Works out which language the subtitles are in, so that single words are
   * translated from the right language ("pain" is bread in French, not pain).
   */
  class LanguageDetector {
    constructor() {
      this.captionLanguage = null;
      this.recentLines = [];
    }

    /**
     * @param {string | null} captionLanguage language tag YouTube gives for the displayed caption track
     * @param {string[]} lines the subtitle lines currently displayed
     */
    observe(captionLanguage, lines) {
      if (lines.length === 0) return;
      this.captionLanguage = captionLanguage;

      for (const line of lines) {
        const last = this.recentLines[this.recentLines.length - 1];
        if (last && line.startsWith(last)) this.recentLines.pop();
        if (!this.recentLines.includes(line)) this.recentLines.push(line);
      }
      this.recentLines.splice(0, this.recentLines.length - MAX_SAMPLE_LINES);
    }

    /**
     * The subtitle language as a Google Translate code: the language of the
     * caption track when YouTube states it, otherwise the language the
     * browser recognises in the recent subtitles, otherwise "auto" (Google
     * then guesses from the clicked words alone).
     */
    async detect() {
      if (this.captionLanguage) return Fent.toTranslateLanguage(this.captionLanguage);
      try {
        const result = await chrome.i18n.detectLanguage(this.recentLines.join('\n'));
        if (result.isReliable && result.languages[0]) return Fent.toTranslateLanguage(result.languages[0].language);
      } catch {
        // Fall through to Google's own detection.
      }
      return 'auto';
    }
  }

  Fent.LanguageDetector = LanguageDetector;
})();

(() => {
  const Fent = (globalThis.Fent ??= {});

  /*
   * The DOM YouTube's player builds for the captions it displays:
   *
   *   div.ytp-caption-window-container
   *     div.caption-window[lang]            one per block of captions on screen
   *       span.captions-text
   *         span.caption-visual-line        one per displayed line
   *           span.ytp-caption-segment      the text
   */
  const WINDOW = '.caption-window';
  const LINE = '.caption-visual-line';
  const SEGMENT = '.ytp-caption-segment';
  /** Set on a window of auto-generated captions while its lines scroll up to make room for a new one. */
  const ROLLING_CLASS = 'ytp-rollup-mode';

  const cleanText = (element) =>
    element.textContent
      .replace(/[\u200b\u200e\u200f\ufeff]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  /** Reads the subtitles YouTube currently displays in a player. */
  class CaptionReader {
    constructor() {
      /** Number of lines each caption window showed the last time it was not scrolling. */
      this.settledLineCounts = new WeakMap();
    }

    /**
     * @param {Element} container YouTube's `.ytp-caption-window-container`
     * @returns {{lines: string[], language: string | null}} the displayed lines, top to bottom, and the
     *   language tag of the caption track (null when YouTube does not say)
     */
    read(container) {
      const lines = [];
      let language = null;

      for (const captionWindow of container.querySelectorAll(WINDOW)) {
        // Segments holding an element instead of text are YouTube's own
        // hints ("Click [gear icon] for settings"), not subtitles.
        if (captionWindow.querySelector(`${SEGMENT} > *`)) continue;

        let lineElements = captionWindow.querySelectorAll(LINE);
        if (lineElements.length === 0) lineElements = captionWindow.querySelectorAll(SEGMENT);
        let texts = Array.from(lineElements, cleanText).filter(Boolean);
        if (texts.length === 0) continue;

        // While a window scrolls, the line leaving at the top is still in
        // the DOM. Drop it right away rather than showing an extra line
        // for the duration of YouTube's animation.
        const settled = this.settledLineCounts.get(captionWindow);
        if (!captionWindow.classList.contains(ROLLING_CLASS)) {
          this.settledLineCounts.set(captionWindow, texts.length);
        } else if (settled && texts.length > settled) {
          texts = texts.slice(-settled);
        }

        lines.push(...texts);
        language ??= captionWindow.getAttribute('lang') || null;
      }
      return { lines, language };
    }
  }

  Fent.CaptionReader = CaptionReader;
})();

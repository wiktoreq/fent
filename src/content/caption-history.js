(() => {
  const Fent = (globalThis.Fent ??= {});

  /** Enough for the largest number of words to show: a line holds at least one, bar the odd line of symbols only. */
  const MAX_EARLIER_LINES = 60;

  const countWords = (text) => Fent.tokenize(text).filter((token) => token.isWord).length;

  /**
   * Remembers the caption lines that left YouTube's screen, so that they can
   * stay displayed above the current ones and a sentence that YouTube splits
   * over several captions can be read in one piece. Holds no DOM.
   */
  class CaptionHistory {
    constructor() {
      /** The lines YouTube displays, top to bottom: `{text, stale}`; a stale line is not kept when it leaves. */
      this.current = [];
      /** The texts of the lines that left the screen, oldest first. */
      this.earlier = [];
      this.language = null;
    }

    /**
     * @param {string[]} texts the lines YouTube displays now, top to bottom
     * @param {string | null} language the language tag of their caption track
     */
    update(texts, language) {
      if (texts.length > 0) {
        // Another caption track was picked: what it says does not follow what the previous one said.
        if (language !== this.language) this.forget();
        this.language = language;
      }

      const pool = [...this.current];
      const take = (matches) => {
        const index = pool.findIndex(matches);
        return index === -1 ? null : pool.splice(index, 1)[0];
      };

      const unchanged = texts.map((text) => take((candidate) => candidate.text === text));
      const added = [];
      this.current = texts.map((text, i) => {
        // Auto-generated captions grow word by word, so a longer text starting the same way is still that line.
        const line = unchanged[i] ?? take((candidate) => text.startsWith(candidate.text));
        if (!line) {
          added.push(text);
          return { text, stale: false };
        }
        line.text = text;
        return line;
      });

      this.earlier.push(...pool.filter((line) => !line.stale).map((line) => line.text));
      // YouTube takes its captions away and draws them again, for one when the player changes size.
      // Lines that come back are on screen once, not also as earlier lines.
      while (this.earlier.length > 0 && added.some((text) => text.startsWith(this.earlier.at(-1)))) this.earlier.pop();
      this.earlier.splice(0, this.earlier.length - MAX_EARLIER_LINES);
    }

    /**
     * The video jumped to another moment or another video started: the
     * captions from here on do not follow the ones seen so far.
     */
    forget() {
      this.earlier = [];
      for (const line of this.current) line.stale = true;
    }

    /**
     * The earlier lines to display above the current ones, oldest first:
     * whole lines, as many as it takes to have `wordCount` words on screen.
     * None while YouTube displays no captions.
     *
     * @param {number} wordCount
     * @returns {string[]}
     */
    linesBefore(wordCount) {
      if (this.current.length === 0) return [];
      let words = this.current.reduce((sum, line) => sum + countWords(line.text), 0);
      let first = this.earlier.length;
      while (first > 0 && words < wordCount) words += countWords(this.earlier[--first]);
      return this.earlier.slice(first);
    }
  }

  Fent.CaptionHistory = CaptionHistory;
})();

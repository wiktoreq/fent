(() => {
  const Fent = (globalThis.Fent ??= {});

  /**
   * One line of subtitles: its tokens plus the "spans" of consecutive tokens
   * that belong to a phrase the user asked to translate. Holds no DOM; the
   * overlay renders it.
   *
   * A span is `{phrase, line, start, end, original, translation}` where
   * `start` and `end` are token indexes (inclusive) and `translation` is
   * this line's share of the phrase's translation, null while loading.
   * `Fent.Subtitles` creates and removes spans.
   */
  class SubtitleLine {
    constructor(text) {
      this.text = '';
      this.tokens = [];
      this.spans = [];
      this.update(text);
    }

    /** Auto-generated captions grow word by word, so a longer text starting the same way is still this line. */
    canBecome(text) {
      return text.startsWith(this.text);
    }

    /**
     * Replaces the text, keeping the leading tokens (and the spans over
     * them) that did not change. Returns the spans whose words changed.
     */
    update(text) {
      if (text === this.text) return [];
      const tokens = Fent.tokenize(text);
      let kept = 0;
      while (
        kept < tokens.length &&
        kept < this.tokens.length &&
        tokens[kept].text === this.tokens[kept].text &&
        tokens[kept].isWord === this.tokens[kept].isWord
      ) {
        tokens[kept] = this.tokens[kept];
        kept++;
      }
      this.text = text;
      this.tokens = tokens;

      const changed = this.spans.filter((span) => span.end >= kept);
      this.spans = this.spans.filter((span) => span.end < kept);
      return changed;
    }

    /** The text of tokens `start..end`. */
    textOf(start, end) {
      return this.tokens
        .slice(start, end + 1)
        .map((token) => token.text)
        .join('');
    }

    /** What to display, in order: `{index}` for a plain token, `{span}` for a translated run of tokens. */
    parts() {
      const parts = [];
      for (let index = 0; index < this.tokens.length; index++) {
        const span = this.spans.find((candidate) => candidate.start === index);
        if (span) {
          parts.push({ span });
          index = span.end;
        } else {
          parts.push({ index });
        }
      }
      return parts;
    }
  }

  Fent.SubtitleLine = SubtitleLine;
})();

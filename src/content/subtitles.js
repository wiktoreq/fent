(() => {
  const Fent = (globalThis.Fent ??= {});

  /**
   * Divides a translation over the lines its phrase spans, cutting between
   * words so that each line gets a share in proportion to `weights` (the
   * lengths of the original text on each line).
   *
   * @param {string} translation
   * @param {number[]} weights
   * @returns {string[]} one piece per weight; pieces are empty when the translation has too few words
   */
  function splitTranslation(translation, weights) {
    if (weights.length === 1) return [translation];

    const spaced = /\s/.test(translation.trim());
    // Languages written without spaces can be cut between any two tokens.
    const units = spaced ? translation.trim().split(/\s+/) : Fent.tokenize(translation).map((token) => token.text);
    const separator = spaced ? ' ' : '';
    const totalLength = units.reduce((sum, unit) => sum + unit.length, 0);
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

    let next = 0;
    let takenLength = 0;
    let takenWeight = 0;
    return weights.map((weight, i) => {
      takenWeight += weight;
      const goal = (totalLength * takenWeight) / totalWeight;
      const piecesAfter = weights.length - i - 1;
      const first = next;
      while (next < units.length) {
        const isEmpty = next === first;
        const endsNearerGoal = takenLength + units[next].length / 2 <= goal;
        const leavesEnough = units.length - next > piecesAfter;
        if (piecesAfter > 0 && !isEmpty && !(endsNearerGoal && leavesEnough)) break;
        takenLength += units[next].length;
        next++;
      }
      return units.slice(first, next).join(separator);
    });
  }

  /**
   * The subtitle lines on screen and the phrases the user asked to
   * translate. Holds no DOM; the overlay renders it.
   *
   * A phrase is `{spans, original, translation}`: a run of consecutive
   * words that is translated as one. It has one span per line it runs over
   * (see `Fent.SubtitleLine`); `translation` is null while loading.
   */
  class Subtitles {
    constructor() {
      /** @type {InstanceType<typeof Fent.SubtitleLine>[]} */
      this.lines = [];
      this.phrases = new Set();
    }

    /**
     * Makes `texts` the lines on screen, top to bottom, reusing a line (and
     * with it the user's translations) when its text is unchanged or has grown.
     */
    setLines(texts) {
      const pool = [...this.lines];
      const take = (matches) => {
        const index = pool.findIndex(matches);
        return index === -1 ? null : pool.splice(index, 1)[0];
      };

      const unchanged = texts.map((text) => take((candidate) => candidate.text === text));
      this.lines = texts.map((text, i) => {
        const line = unchanged[i] ?? take((candidate) => candidate.canBecome(text));
        if (!line) return new Fent.SubtitleLine(text);
        for (const span of line.update(text)) this.drop(span);
        return line;
      });
      for (const line of pool) {
        for (const span of [...line.spans]) this.drop(span);
      }
    }

    /** Where token `index` of `line` comes in reading order, counting from the first token on screen. */
    position(line, index) {
      let position = index;
      for (const other of this.lines) {
        if (other === line) return position;
        position += other.tokens.length;
      }
      return -1;
    }

    /**
     * Starts a phrase of all the words from `from` to `to`, whichever comes
     * first; each is `{line, start, end}`, a run of tokens of one line. The
     * new phrase takes in the phrases it overlaps or directly follows or
     * precedes, so that neighbouring words are translated together.
     */
    select(from, to) {
      let start = Math.min(this.position(from.line, from.start), this.position(to.line, to.start));
      let end = Math.max(this.position(from.line, from.end), this.position(to.line, to.end));

      const tokens = this.lines.flatMap((line) => line.tokens);
      const extent = (phrase) => ({
        start: Math.min(...phrase.spans.map((span) => this.position(span.line, span.start))),
        end: Math.max(...phrase.spans.map((span) => this.position(span.line, span.end))),
      });
      for (let grown = true; grown; ) {
        grown = false;
        const wordBefore = tokens.findLastIndex((token, position) => position < start && token.isWord);
        const wordAfter = tokens.findIndex((token, position) => position > end && token.isWord);
        const reachStart = wordBefore === -1 ? start : wordBefore;
        const reachEnd = wordAfter === -1 ? end : wordAfter;
        for (const phrase of this.phrases) {
          const taken = extent(phrase);
          if (taken.end < reachStart || taken.start > reachEnd) continue;
          start = Math.min(start, taken.start);
          end = Math.max(end, taken.end);
          this.remove(phrase);
          grown = true;
        }
      }

      const phrase = { spans: [], original: '', translation: null };
      for (const line of this.lines) {
        const lineStart = this.position(line, 0);
        const first = Math.max(start - lineStart, 0);
        const last = Math.min(end - lineStart, line.tokens.length - 1);
        if (first > last) continue;
        const span = { phrase, line, start: first, end: last, original: line.textOf(first, last), translation: null };
        line.spans.push(span);
        phrase.spans.push(span);
      }
      phrase.original = phrase.spans
        .map((span) => span.original.trim())
        .filter(Boolean)
        .join(' ');
      this.phrases.add(phrase);
      return phrase;
    }

    /** Brings the words of `phrase` back to the original. */
    remove(phrase) {
      for (const span of phrase.spans) span.line.spans = span.line.spans.filter((other) => other !== span);
      phrase.spans = [];
      this.phrases.delete(phrase);
    }

    has(phrase) {
      return this.phrases.has(phrase);
    }

    /**
     * The original text from the first to the last word in a phrase, as the
     * subtitles spell it, with a space where it goes on to the next line.
     * Null when no word is in a phrase, or when a word that is in none
     * comes between them: the words of the phrases are then not one run.
     */
    selectedText() {
      const tokens = this.lines.flatMap((line) =>
        line.tokens.map((token, index) => ({
          line,
          token,
          selected: line.spans.some((span) => span.start <= index && index <= span.end),
        })),
      );
      const isSelectedWord = ({ token, selected }) => token.isWord && selected;
      const first = tokens.findIndex(isSelectedWord);
      const last = tokens.findLastIndex(isSelectedWord);
      if (first === -1) return null;

      const run = tokens.slice(first, last + 1);
      if (run.some(({ token, selected }) => token.isWord && !selected)) return null;
      return this.lines
        .map((line) =>
          run
            .filter((entry) => entry.line === line)
            .map(({ token }) => token.text)
            .join('')
            .trim(),
        )
        .filter(Boolean)
        .join(' ');
    }

    /** Shows `translation` in place of the words of `phrase`, divided over the lines the phrase runs over. */
    setTranslation(phrase, translation) {
      phrase.translation = translation;
      const pieces = splitTranslation(
        translation,
        phrase.spans.map((span) => span.original.length),
      );
      phrase.spans.forEach((span, i) => {
        span.translation = pieces[i];
      });
    }

    /** The words of `span` left the screen or changed. */
    drop(span) {
      const { phrase } = span;
      if (!this.phrases.has(phrase)) return;
      // A translation still on its way is for the whole phrase and cannot be shown on what is left of it.
      if (phrase.translation === null) {
        this.remove(phrase);
        return;
      }
      span.line.spans = span.line.spans.filter((other) => other !== span);
      phrase.spans = phrase.spans.filter((other) => other !== span);
      if (phrase.spans.length === 0) this.phrases.delete(phrase);
    }
  }

  Fent.splitTranslation = splitTranslation;
  Fent.Subtitles = Subtitles;
})();

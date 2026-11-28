(() => {
  const Fent = (globalThis.Fent ??= {});

  /**
   * One line of subtitles: its tokens plus the "groups" of consecutive tokens
   * the user has asked to translate. Holds no DOM; the overlay renders it.
   *
   * A group is `{start, end, original, translation}` where `start` and `end`
   * are token indexes (inclusive) and `translation` is null while loading.
   */
  class SubtitleLine {
    constructor(text) {
      this.text = '';
      this.tokens = [];
      this.groups = [];
      this.update(text);
    }

    /** Auto-generated captions grow word by word, so a longer text starting the same way is still this line. */
    canBecome(text) {
      return text.startsWith(this.text);
    }

    /** Replaces the text, keeping the leading tokens (and their translations) that did not change. */
    update(text) {
      if (text === this.text) return;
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
      this.groups = this.groups.filter((group) => group.end < kept);
    }

    /** Starts translating tokens `start..end`, swallowing any group they overlap. */
    addGroup(start, end) {
      for (const other of this.groups) {
        if (other.end < start || other.start > end) continue;
        start = Math.min(start, other.start);
        end = Math.max(end, other.end);
      }
      this.groups = this.groups.filter((other) => other.end < start || other.start > end);

      const original = this.tokens
        .slice(start, end + 1)
        .map((token) => token.text)
        .join('');
      const group = { start, end, original, translation: null };
      this.groups.push(group);
      return group;
    }

    removeGroup(group) {
      this.groups = this.groups.filter((other) => other !== group);
    }

    hasGroup(group) {
      return this.groups.includes(group);
    }

    /** What to display, in order: `{index}` for a plain token, `{group}` for a translated run of tokens. */
    parts() {
      const parts = [];
      for (let index = 0; index < this.tokens.length; index++) {
        const group = this.groups.find((candidate) => candidate.start === index);
        if (group) {
          parts.push({ group });
          index = group.end;
        } else {
          parts.push({ index });
        }
      }
      return parts;
    }
  }

  /**
   * Turns the previous lines into the lines for `texts`, reusing a line (and
   * with it the user's translations) when its text is unchanged or has grown.
   */
  Fent.reconcileLines = (previousLines, texts) => {
    const pool = [...previousLines];
    const take = (matches) => {
      const index = pool.findIndex(matches);
      return index === -1 ? null : pool.splice(index, 1)[0];
    };

    const unchanged = texts.map((text) => take((candidate) => candidate.text === text));
    return texts.map((text, i) => {
      const line = unchanged[i] ?? take((candidate) => candidate.canBecome(text));
      if (!line) return new SubtitleLine(text);
      line.update(text);
      return line;
    });
  };

  Fent.SubtitleLine = SubtitleLine;
})();

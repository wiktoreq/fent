(() => {
  const Fent = (globalThis.Fent ??= {});

  // Locale independent on purpose: the same segmenter splits French on spaces
  // and punctuation and finds word boundaries in Japanese, Chinese or Thai.
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

  /** Hyphens and apostrophes that glue two words into one: "peut-être", "est-ce". */
  const JOINER = /^[-\u2010\u2011'\u2019]$/;

  /**
   * Splits a subtitle line into clickable words and the text between them.
   * Joining the `text` of all tokens gives back the original line.
   *
   * @param {string} line
   * @returns {{text: string, isWord: boolean}[]}
   */
  Fent.tokenize = (line) => {
    const segments = [...segmenter.segment(line)];
    const tokens = [];

    for (let i = 0; i < segments.length; i++) {
      const { segment, isWordLike } = segments[i];
      const previous = tokens[tokens.length - 1];

      if (isWordLike) {
        tokens.push({ text: segment, isWord: true });
      } else if (previous?.isWord && JOINER.test(segment) && segments[i + 1]?.isWordLike) {
        previous.text += segment + segments[i + 1].segment;
        i++;
      } else if (previous && !previous.isWord) {
        previous.text += segment;
      } else {
        tokens.push({ text: segment, isWord: false });
      }
    }
    return tokens;
  };
})();

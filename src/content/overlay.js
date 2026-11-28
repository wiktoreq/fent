(() => {
  const Fent = (globalThis.Fent ??= {});

  const EARLIER_LINE_CLASS = 'fent-line--earlier';
  const WORD_CLASS = 'fent-word';
  const HOVER_CLASS = 'fent-word--hover';
  const SELECTING_CLASS = 'fent-word--selecting';
  const LOADING_CLASS = 'fent-word--loading';
  const TRANSLATED_CLASS = 'fent-word--translated';
  const ERROR_CLASS = 'fent-word--error';

  /** Mouse events YouTube's player would otherwise treat as play/pause, fullscreen or seek gestures. */
  const PLAYER_GESTURES = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'];

  /** Elements the keyboard types into; a copy made while one has the focus is about its own text. */
  const TEXT_FIELD = 'input, textarea';

  const createElement = (tag, className) => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };

  /**
   * The subtitles Fent draws over the video. Every word can be clicked to
   * translate it and clicked again to bring the original back. Dragging
   * from one word to another, on the same line or not, translates all the
   * words between them together as a phrase. The translated words count as
   * selected: copying (Ctrl+C) copies their original text.
   */
  class Overlay {
    /** @param {{translate: (text: string) => Promise<string>}} options */
    constructor({ translate }) {
      this.translate = translate;
      this.subtitles = new Fent.Subtitles();
      /** How many of the lines, from the top, are earlier ones that YouTube no longer displays. */
      this.earlierCount = 0;
      /** Line → the element showing it. */
      this.lineElements = new Map();
      /** Token or span → the node showing it. */
      this.nodes = new WeakMap();
      /** Clickable element → `{line, start, end, span}`: the tokens of the line it stands for. */
      this.targets = new WeakMap();
      /** The selection being dragged: `{anchor, focus}`, the targets it started on and reached. */
      this.drag = null;
      /** The phrase under the pointer. */
      this.hovered = null;

      this.root = createElement('div', 'fent-overlay');
      this.box = createElement('div', 'fent-subtitles');
      this.box.hidden = true;
      this.root.append(this.box);

      for (const type of PLAYER_GESTURES) this.box.addEventListener(type, (event) => event.stopPropagation());
      this.box.addEventListener('mousedown', (event) => this.onMouseDown(event));
      this.box.addEventListener('mouseover', (event) => this.onMouseOver(event));
      this.box.addEventListener('mouseleave', () => this.setHovered(null));
      this.onMouseUp = this.onMouseUp.bind(this);
      this.onCopy = this.onCopy.bind(this);
      document.addEventListener('copy', this.onCopy);
    }

    destroy() {
      this.endDrag();
      document.removeEventListener('copy', this.onCopy);
      this.root.remove();
    }

    /**
     * Shows `texts` as the subtitle lines, top to bottom. The first
     * `earlierCount` of them are earlier lines, kept on screen above the
     * ones YouTube displays now.
     */
    setLines(texts, earlierCount = 0) {
      const previous = this.subtitles.lines;
      const unchanged =
        earlierCount === this.earlierCount &&
        texts.length === previous.length &&
        texts.every((text, i) => text === previous[i].text);
      if (unchanged) return;

      this.earlierCount = earlierCount;
      this.subtitles.setLines(texts);
      const { lines } = this.subtitles;
      for (const line of previous) {
        if (!lines.includes(line)) this.lineElements.delete(line);
      }
      if (this.drag && !lines.includes(this.drag.anchor.line)) this.endDrag();
      if (this.drag && !lines.includes(this.drag.focus.line)) this.drag.focus = this.drag.anchor;

      this.renderLines();
      this.box.replaceChildren(...lines.map((line) => this.lineElements.get(line)));
      this.box.hidden = lines.length === 0;
    }

    renderLines() {
      this.subtitles.lines.forEach((line, i) => this.renderLine(line, i < this.earlierCount));
      this.paintSelection();
    }

    renderLine(line, isEarlier) {
      let element = this.lineElements.get(line);
      if (!element) {
        element = createElement('div', 'fent-line');
        element.dir = 'auto';
        this.lineElements.set(line, element);
      }
      element.classList.toggle(EARLIER_LINE_CLASS, isEarlier);
      const nodes = line.parts().map((part) => (part.span ? this.spanNode(part.span) : this.tokenNode(line, part.index)));
      element.replaceChildren(...nodes.filter(Boolean));
    }

    tokenNode(line, index) {
      const token = line.tokens[index];
      let node = this.nodes.get(token);
      if (!node) {
        if (token.isWord) {
          node = createElement('span', WORD_CLASS);
          node.textContent = token.text;
          this.targets.set(node, { line, start: index, end: index, span: null });
        } else {
          node = document.createTextNode(token.text);
        }
        this.nodes.set(token, node);
      }
      return node;
    }

    /** The node for one line's share of a phrase; null when the translation left nothing to show on this line. */
    spanNode(span) {
      let node = this.nodes.get(span);
      if (!node) {
        node = createElement('span', WORD_CLASS);
        this.targets.set(node, { line: span.line, start: span.start, end: span.end, span });
        this.nodes.set(span, node);
      }
      const translated = span.translation !== null;
      node.textContent = translated ? span.translation : span.original;
      node.classList.toggle(LOADING_CLASS, !translated);
      node.classList.toggle(TRANSLATED_CLASS, translated);
      return node.textContent ? node : null;
    }

    paintSelection() {
      const range = this.drag ? this.dragRange() : null;
      for (const [line, element] of this.lineElements) {
        for (const child of element.children) {
          const target = this.targets.get(child);
          const selected =
            range !== null &&
            this.subtitles.position(line, target.end) >= range.start &&
            this.subtitles.position(line, target.start) <= range.end;
          child.classList.toggle(SELECTING_CLASS, selected);
        }
      }
    }

    /** The reading-order positions of the first and last token between the two ends of the drag. */
    dragRange() {
      const { anchor, focus } = this.drag;
      return {
        start: Math.min(
          this.subtitles.position(anchor.line, anchor.start),
          this.subtitles.position(focus.line, focus.start),
        ),
        end: Math.max(this.subtitles.position(anchor.line, anchor.end), this.subtitles.position(focus.line, focus.end)),
      };
    }

    /** Highlights every line's share of the phrase under the pointer, since a click restores all of it. */
    setHovered(phrase) {
      if (phrase === this.hovered) return;
      for (const span of this.hovered?.spans ?? []) this.nodes.get(span)?.classList.remove(HOVER_CLASS);
      for (const span of phrase?.spans ?? []) this.nodes.get(span)?.classList.add(HOVER_CLASS);
      this.hovered = phrase;
    }

    targetAt(node) {
      const element = node instanceof Element ? node.closest(`.${WORD_CLASS}`) : null;
      return (element && this.targets.get(element)) ?? null;
    }

    onMouseDown(event) {
      if (event.button !== 0) return;
      const target = this.targetAt(event.target);
      if (!target) return;
      // Keeps the browser from starting a text selection or a native drag.
      event.preventDefault();
      this.drag = { anchor: target, focus: target };
      // The button may be released anywhere, also outside the subtitles.
      window.addEventListener('mouseup', this.onMouseUp, true);
      this.paintSelection();
    }

    onMouseOver(event) {
      const target = this.targetAt(event.target);
      this.setHovered(target?.span?.phrase ?? null);
      if (!this.drag || !target || target === this.drag.focus) return;
      this.drag.focus = target;
      this.paintSelection();
    }

    onMouseUp(event) {
      if (!this.drag) return;
      // The selection ends on the word the button was released on, or the last one the pointer crossed.
      const { anchor } = this.drag;
      const focus = this.targetAt(event.target) ?? this.drag.focus;
      this.endDrag();
      if (!this.box.contains(event.target)) this.swallowNextClick();

      const phrase = anchor.span?.phrase;
      if (phrase && phrase === focus.span?.phrase && this.subtitles.has(phrase)) {
        this.subtitles.remove(phrase);
        this.renderLines();
      } else {
        this.translateRange(anchor, focus);
      }
    }

    /**
     * Releasing a drag outside the subtitles makes the browser fire a click
     * on the player itself, which YouTube would take as play/pause.
     */
    swallowNextClick() {
      const swallow = (event) => event.stopPropagation();
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true));
    }

    endDrag() {
      if (!this.drag) return;
      this.drag = null;
      window.removeEventListener('mouseup', this.onMouseUp, true);
      this.paintSelection();
    }

    /**
     * Puts the original text of the translated words on the clipboard when
     * they form one run. Otherwise, and whenever the page has something of
     * its own to copy, the browser copies as usual.
     */
    onCopy(event) {
      if (event.defaultPrevented || this.pageHasSomethingToCopy()) return;
      // Translations of a player that is not displayed cannot be seen, so they are not what the user means.
      if (this.box.getClientRects().length === 0) return;
      const text = this.subtitles.selectedText();
      if (text === null) return;
      event.clipboardData.setData('text/plain', text);
      event.preventDefault();
    }

    /** Whether text is selected on the page or the keyboard is in a text field. */
    pageHasSomethingToCopy() {
      if (!document.getSelection().isCollapsed) return true;
      let focused = document.activeElement;
      while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
      return Boolean(focused?.matches(TEXT_FIELD) || focused?.isContentEditable);
    }

    async translateRange(from, to) {
      const phrase = this.subtitles.select(from, to);
      const tokens = phrase.spans.flatMap((span) => span.line.tokens.slice(span.start, span.end + 1));
      this.clearError(tokens);
      this.renderLines();

      let translation = null;
      let failure = null;
      try {
        translation = await this.translate(phrase.original);
      } catch (error) {
        failure = error;
      }
      // The user clicked the words again, or they left the screen, before the answer arrived.
      if (!this.subtitles.has(phrase)) return;

      if (failure) {
        this.subtitles.remove(phrase);
        this.renderLines();
        this.flashError(tokens, failure.message);
      } else {
        this.subtitles.setTranslation(phrase, translation);
        this.renderLines();
      }
    }

    /** Briefly highlights the words of a failed translation; the reason shows as their tooltip. */
    flashError(tokens, message) {
      for (const node of this.wordNodes(tokens)) {
        node.title = message;
        node.classList.add(ERROR_CLASS);
        node.addEventListener('animationend', () => node.classList.remove(ERROR_CLASS), { once: true });
      }
    }

    clearError(tokens) {
      for (const node of this.wordNodes(tokens)) {
        node.removeAttribute('title');
        node.classList.remove(ERROR_CLASS);
      }
    }

    wordNodes(tokens) {
      return tokens.map((token) => this.nodes.get(token)).filter((node) => node instanceof Element);
    }
  }

  Fent.Overlay = Overlay;
})();

(() => {
  const Fent = (globalThis.Fent ??= {});

  const WORD_CLASS = 'fent-word';
  const SELECTING_CLASS = 'fent-word--selecting';
  const LOADING_CLASS = 'fent-word--loading';
  const TRANSLATED_CLASS = 'fent-word--translated';
  const ERROR_CLASS = 'fent-word--error';

  /** Mouse events YouTube's player would otherwise treat as play/pause, fullscreen or seek gestures. */
  const PLAYER_GESTURES = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'];

  const createElement = (tag, className) => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };

  /**
   * The subtitles Fent draws over the video. Every word can be clicked to
   * translate it and clicked again to bring the original back; dragging
   * across several words of a line translates them together as a phrase.
   */
  class Overlay {
    /** @param {{translate: (text: string) => Promise<string>}} options */
    constructor({ translate }) {
      this.translate = translate;
      /** @type {InstanceType<typeof Fent.SubtitleLine>[]} */
      this.lines = [];
      /** Line → the element showing it. */
      this.lineElements = new Map();
      /** Token or group → the node showing it. */
      this.nodes = new WeakMap();
      /** Clickable element → `{line, start, end, group}`: the tokens of the line it stands for. */
      this.targets = new WeakMap();
      /** The selection being dragged: `{line, anchor, focus}` where anchor and focus are targets. */
      this.drag = null;

      this.root = createElement('div', 'fent-overlay');
      this.box = createElement('div', 'fent-subtitles');
      this.box.hidden = true;
      this.root.append(this.box);

      for (const type of PLAYER_GESTURES) this.box.addEventListener(type, (event) => event.stopPropagation());
      this.box.addEventListener('mousedown', (event) => this.onMouseDown(event));
      this.box.addEventListener('mouseover', (event) => this.onMouseOver(event));
      this.onMouseUp = this.onMouseUp.bind(this);
    }

    destroy() {
      this.endDrag();
      this.root.remove();
    }

    /** Shows `texts` as the current subtitle lines, top to bottom. */
    setLines(texts) {
      const unchanged = texts.length === this.lines.length && texts.every((text, i) => text === this.lines[i].text);
      if (unchanged) return;

      const lines = Fent.reconcileLines(this.lines, texts);
      for (const line of this.lines) {
        if (lines.includes(line)) continue;
        this.lineElements.delete(line);
        if (this.drag?.line === line) this.endDrag();
      }
      this.lines = lines;

      for (const line of lines) this.renderLine(line);
      this.box.replaceChildren(...lines.map((line) => this.lineElements.get(line)));
      this.box.hidden = lines.length === 0;
    }

    renderLine(line) {
      let element = this.lineElements.get(line);
      if (!element) {
        element = createElement('div', 'fent-line');
        element.dir = 'auto';
        this.lineElements.set(line, element);
      }
      element.replaceChildren(
        ...line.parts().map((part) => (part.group ? this.groupNode(line, part.group) : this.tokenNode(line, part.index))),
      );
      this.paintSelection(line);
    }

    tokenNode(line, index) {
      const token = line.tokens[index];
      let node = this.nodes.get(token);
      if (!node) {
        if (token.isWord) {
          node = createElement('span', WORD_CLASS);
          node.textContent = token.text;
          this.targets.set(node, { line, start: index, end: index, group: null });
        } else {
          node = document.createTextNode(token.text);
        }
        this.nodes.set(token, node);
      }
      return node;
    }

    groupNode(line, group) {
      let node = this.nodes.get(group);
      if (!node) {
        node = createElement('span', WORD_CLASS);
        this.targets.set(node, { line, start: group.start, end: group.end, group });
        this.nodes.set(group, node);
      }
      const translated = group.translation !== null;
      node.textContent = translated ? group.translation : group.original;
      node.classList.toggle(LOADING_CLASS, !translated);
      node.classList.toggle(TRANSLATED_CLASS, translated);
      return node;
    }

    paintSelection(line) {
      const element = this.lineElements.get(line);
      if (!element) return;
      const range = this.drag?.line === line ? this.dragRange() : null;
      for (const child of element.children) {
        const target = this.targets.get(child);
        child.classList.toggle(SELECTING_CLASS, range !== null && target.end >= range.start && target.start <= range.end);
      }
    }

    dragRange() {
      const { anchor, focus } = this.drag;
      return { start: Math.min(anchor.start, focus.start), end: Math.max(anchor.end, focus.end) };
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
      this.drag = { line: target.line, anchor: target, focus: target };
      // The button may be released anywhere, also outside the subtitles.
      window.addEventListener('mouseup', this.onMouseUp, true);
      this.paintSelection(target.line);
    }

    onMouseOver(event) {
      if (!this.drag) return;
      const target = this.targetAt(event.target);
      if (!target || target.line !== this.drag.line || target === this.drag.focus) return;
      this.drag.focus = target;
      this.paintSelection(target.line);
    }

    onMouseUp(event) {
      if (!this.drag) return;
      const { line, anchor, focus } = this.drag;
      const range = this.dragRange();
      this.endDrag();
      if (!this.box.contains(event.target)) this.swallowNextClick();

      if (anchor === focus && anchor.group && line.hasGroup(anchor.group)) {
        line.removeGroup(anchor.group);
        this.renderLine(line);
      } else {
        this.translateRange(line, range.start, range.end);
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
      const { line } = this.drag;
      this.drag = null;
      window.removeEventListener('mouseup', this.onMouseUp, true);
      this.paintSelection(line);
    }

    async translateRange(line, start, end) {
      const group = line.addGroup(start, end);
      this.clearError(line, group);
      this.renderLine(line);

      let translation = null;
      let failure = null;
      try {
        translation = await this.translate(group.original);
      } catch (error) {
        failure = error;
      }
      // The user clicked the words again, or the line left the screen, before the answer arrived.
      if (!this.lines.includes(line) || !line.hasGroup(group)) return;

      if (failure) {
        line.removeGroup(group);
        this.renderLine(line);
        this.flashError(line, group, failure.message);
      } else {
        group.translation = translation;
        this.renderLine(line);
      }
    }

    /** Briefly highlights the words of a failed translation; the reason shows as their tooltip. */
    flashError(line, group, message) {
      for (const node of this.wordNodes(line, group)) {
        node.title = message;
        node.classList.add(ERROR_CLASS);
        node.addEventListener('animationend', () => node.classList.remove(ERROR_CLASS), { once: true });
      }
    }

    clearError(line, group) {
      for (const node of this.wordNodes(line, group)) {
        node.removeAttribute('title');
        node.classList.remove(ERROR_CLASS);
      }
    }

    wordNodes(line, group) {
      return line.tokens
        .slice(group.start, group.end + 1)
        .map((token) => this.nodes.get(token))
        .filter((node) => node instanceof Element);
    }
  }

  Fent.Overlay = Overlay;
})();

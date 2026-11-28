import assert from 'node:assert/strict';
import { test } from 'node:test';

import '../src/content/tokenizer.js';
import '../src/content/subtitle-line.js';

const { SubtitleLine, reconcileLines } = globalThis.Fent;

/** Renders a line the way the overlay does: translated groups in [brackets], loading ones in (parentheses). */
const display = (line) =>
  line
    .parts()
    .map((part) => {
      if (!part.group) return line.tokens[part.index].text;
      return part.group.translation === null ? `(${part.group.original})` : `[${part.group.translation}]`;
    })
    .join('');

// Token indexes for "Il fait beau aujourd'hui": Il=0, fait=2, beau=4, aujourd'hui=6.

test('a group replaces its words with the translation and can be removed again', () => {
  const line = new SubtitleLine("Il fait beau aujourd'hui");
  const group = line.addGroup(4, 4);
  assert.equal(group.original, 'beau');
  assert.equal(display(line), "Il fait (beau) aujourd'hui");

  group.translation = 'beautiful';
  assert.equal(display(line), "Il fait [beautiful] aujourd'hui");

  line.removeGroup(group);
  assert.equal(line.hasGroup(group), false);
  assert.equal(display(line), "Il fait beau aujourd'hui");
});

test('a group over several words includes the text between them', () => {
  const line = new SubtitleLine("Il fait beau aujourd'hui");
  const group = line.addGroup(0, 4);
  assert.equal(group.original, 'Il fait beau');
  group.translation = 'The weather is nice';
  assert.equal(display(line), "[The weather is nice] aujourd'hui");
});

test('a new group swallows the groups it overlaps', () => {
  const line = new SubtitleLine("Il fait beau aujourd'hui");
  const first = line.addGroup(0, 2);
  const last = line.addGroup(6, 6);
  last.translation = 'today';

  const merged = line.addGroup(2, 4);
  assert.equal(merged.original, 'Il fait beau');
  assert.equal(line.hasGroup(first), false);
  assert.equal(line.hasGroup(last), true);
  assert.equal(display(line), '(Il fait beau) [today]');
});

test('a growing line keeps its translations', () => {
  const line = new SubtitleLine('Il fait');
  const group = line.addGroup(2, 2);
  group.translation = 'makes';
  const firstToken = line.tokens[0];

  assert.equal(line.canBecome('Il fait beau'), true);
  line.update('Il fait beau');
  assert.equal(line.tokens[0], firstToken);
  assert.equal(display(line), 'Il [makes] beau');
});

test('a translation is dropped when its words change', () => {
  const line = new SubtitleLine('Il est peut');
  const group = line.addGroup(4, 4);
  group.translation = 'can';

  line.update('Il est peut-être là');
  assert.equal(line.hasGroup(group), false);
  assert.equal(display(line), 'Il est peut-être là');
});

test('reconcileLines reuses unchanged and growing lines and replaces the rest', () => {
  const [top, bottom] = reconcileLines([], ['Bonjour à tous', 'Je']);
  const group = top.addGroup(0, 0);

  // The bottom line grows.
  let lines = reconcileLines([top, bottom], ['Bonjour à tous', 'Je suis']);
  assert.deepEqual(lines, [top, bottom]);
  assert.equal(bottom.text, 'Je suis');

  // The captions roll up: the bottom line moves to the top, a new one starts.
  lines = reconcileLines(lines, ['Je suis content', 'de']);
  assert.equal(lines[0], bottom);
  assert.equal(lines[0].text, 'Je suis content');
  assert.notEqual(lines[1], top);
  assert.equal(lines[1].text, 'de');

  assert.equal(top.hasGroup(group), true);
});

test('reconcileLines prefers an identical line over one that merely starts the same', () => {
  const [short, long] = reconcileLines([], ['Oui', 'Oui, mais non']);
  const lines = reconcileLines([short, long], ['Oui, mais non']);
  assert.equal(lines[0], long);
});

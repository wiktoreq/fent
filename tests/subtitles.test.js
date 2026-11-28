import assert from 'node:assert/strict';
import { test } from 'node:test';

import '../src/content/tokenizer.js';
import '../src/content/subtitle-line.js';
import '../src/content/subtitles.js';

const { Subtitles, splitTranslation } = globalThis.Fent;

const subtitlesOf = (...texts) => {
  const subtitles = new Subtitles();
  subtitles.setLines(texts);
  return subtitles;
};

/** The `nth` occurrence of `word` on screen, as an end for `select`. */
const word = (subtitles, text, nth = 0) => {
  const found = subtitles.lines
    .flatMap((line) => line.tokens.map((token, index) => ({ line, start: index, end: index, token })))
    .filter(({ token }) => token.isWord && token.text === text);
  assert.ok(found[nth], `no word "${text}" on screen`);
  return found[nth];
};

const select = (subtitles, from, to = from) => subtitles.select(word(subtitles, from), word(subtitles, to));

/** Renders the lines the way the overlay does: translations in [brackets], loading phrases in (parentheses). */
const display = (subtitles) =>
  subtitles.lines.map((line) =>
    line
      .parts()
      .map((part) => {
        if (!part.span) return line.tokens[part.index].text;
        return part.span.translation === null ? `(${part.span.original})` : `[${part.span.translation}]`;
      })
      .join(''),
  );

test('a phrase replaces its words with the translation and can be removed again', () => {
  const subtitles = subtitlesOf("Il fait beau aujourd'hui");
  const phrase = select(subtitles, 'beau');
  assert.equal(phrase.original, 'beau');
  assert.deepEqual(display(subtitles), ["Il fait (beau) aujourd'hui"]);

  subtitles.setTranslation(phrase, 'beautiful');
  assert.deepEqual(display(subtitles), ["Il fait [beautiful] aujourd'hui"]);

  subtitles.remove(phrase);
  assert.equal(subtitles.has(phrase), false);
  assert.deepEqual(display(subtitles), ["Il fait beau aujourd'hui"]);
});

test('a phrase runs from one word to the other, whichever was picked first', () => {
  for (const [from, to] of [
    ['Il', 'beau'],
    ['beau', 'Il'],
  ]) {
    const subtitles = subtitlesOf("Il fait beau aujourd'hui");
    const phrase = select(subtitles, from, to);
    assert.equal(phrase.original, 'Il fait beau');
    subtitles.setTranslation(phrase, 'The weather is nice');
    assert.deepEqual(display(subtitles), ["[The weather is nice] aujourd'hui"]);
  }
});

test('a phrase can run over several lines', () => {
  const subtitles = subtitlesOf('Bonjour à tous, aujourd’hui on va parler', 'de la cuisine française', 'et du pain.');
  const phrase = select(subtitles, 'pain', 'parler');
  assert.equal(phrase.original, 'parler de la cuisine française et du pain');
  assert.deepEqual(display(subtitles), [
    'Bonjour à tous, aujourd’hui on va (parler)',
    '(de la cuisine française)',
    '(et du pain).',
  ]);

  subtitles.setTranslation(phrase, 'talk about French cuisine and bread');
  assert.deepEqual(display(subtitles), [
    'Bonjour à tous, aujourd’hui on va [talk]',
    '[about French cuisine]',
    '[and bread].',
  ]);

  subtitles.remove(phrase);
  assert.deepEqual(display(subtitles), ['Bonjour à tous, aujourd’hui on va parler', 'de la cuisine française', 'et du pain.']);
});

test('punctuation at a line break is translated with the phrase', () => {
  const subtitles = subtitlesOf('Oui, bien sûr,', '« mais non ».');
  assert.equal(select(subtitles, 'sûr', 'mais').original, 'sûr, « mais');
});

test('a new phrase takes in the phrases it overlaps', () => {
  const subtitles = subtitlesOf("Il fait beau aujourd'hui, non");
  const first = select(subtitles, 'Il', 'fait');
  const last = select(subtitles, 'non');
  subtitles.setTranslation(last, 'right');

  const merged = select(subtitles, 'fait', 'beau');
  assert.equal(merged.original, 'Il fait beau');
  assert.equal(subtitles.has(first), false);
  assert.equal(subtitles.has(last), true);
  assert.deepEqual(display(subtitles), ["(Il fait beau) aujourd'hui, [right]"]);
});

test('words picked next to each other are translated together', () => {
  const subtitles = subtitlesOf('de la cuisine française et du pain.');
  subtitles.setTranslation(select(subtitles, 'cuisine'), 'kitchen');

  const two = select(subtitles, 'française');
  assert.equal(two.original, 'cuisine française');
  subtitles.setTranslation(two, 'French cuisine');

  const three = select(subtitles, 'la');
  assert.equal(three.original, 'la cuisine française');
  subtitles.setTranslation(three, 'French cuisine');
  assert.deepEqual(display(subtitles), ['de [French cuisine] et du pain.']);

  // "du" is not next to the phrase: "et" is between them.
  const apart = select(subtitles, 'du');
  assert.equal(apart.original, 'du');
  assert.equal(subtitles.has(three), true);

  // "et" joins the phrases on both of its sides.
  assert.equal(select(subtitles, 'et').original, 'la cuisine française et du');
  assert.equal(subtitles.phrases.size, 1);
});

test('the last word of a line and the first word of the next are next to each other', () => {
  const subtitles = subtitlesOf('on va parler,', 'de la cuisine');
  subtitles.setTranslation(select(subtitles, 'parler'), 'speak');
  const phrase = select(subtitles, 'de');
  assert.equal(phrase.original, 'parler, de');
  assert.deepEqual(display(subtitles), ['on va (parler,)', '(de) la cuisine']);
});

test('a growing line keeps its translations', () => {
  const subtitles = subtitlesOf('Il fait');
  subtitles.setTranslation(select(subtitles, 'fait'), 'makes');
  const [line] = subtitles.lines;
  const firstToken = line.tokens[0];

  subtitles.setLines(['Il fait beau']);
  assert.equal(subtitles.lines[0], line);
  assert.equal(line.tokens[0], firstToken);
  assert.deepEqual(display(subtitles), ['Il [makes] beau']);
});

test('a translation is dropped when its words change', () => {
  const subtitles = subtitlesOf('Il est peut');
  const phrase = select(subtitles, 'peut');
  subtitles.setTranslation(phrase, 'can');

  subtitles.setLines(['Il est peut-être là']);
  assert.equal(subtitles.has(phrase), false);
  assert.deepEqual(display(subtitles), ['Il est peut-être là']);
});

test('lines are reused when unchanged or growing and replaced otherwise', () => {
  const subtitles = subtitlesOf('Bonjour à tous', 'Je');
  const [top, bottom] = subtitles.lines;
  const phrase = select(subtitles, 'Bonjour');
  subtitles.setTranslation(phrase, 'Hello');

  // The bottom line grows.
  subtitles.setLines(['Bonjour à tous', 'Je suis']);
  assert.deepEqual(subtitles.lines, [top, bottom]);
  assert.equal(bottom.text, 'Je suis');
  assert.equal(subtitles.has(phrase), true);

  // The captions roll up: the bottom line moves to the top, a new one starts.
  subtitles.setLines(['Je suis content', 'de']);
  assert.equal(subtitles.lines[0], bottom);
  assert.equal(subtitles.lines[0].text, 'Je suis content');
  assert.notEqual(subtitles.lines[1], top);
  assert.equal(subtitles.has(phrase), false);
});

test('an identical line is preferred over one that merely starts the same', () => {
  const subtitles = subtitlesOf('Oui', 'Oui, mais non');
  const long = subtitles.lines[1];
  subtitles.setLines(['Oui, mais non']);
  assert.equal(subtitles.lines[0], long);
});

test('what is left of a phrase stays translated when one of its lines leaves the screen', () => {
  const subtitles = subtitlesOf('on va parler', 'de la cuisine');
  const phrase = select(subtitles, 'parler', 'la');
  subtitles.setTranslation(phrase, 'talk about the');
  assert.deepEqual(display(subtitles), ['on va [talk about]', '[the] cuisine']);

  subtitles.setLines(['de la cuisine', 'française']);
  assert.equal(subtitles.has(phrase), true);
  assert.deepEqual(display(subtitles), ['[the] cuisine', 'française']);

  // What is left still joins with a word picked next to it.
  assert.equal(select(subtitles, 'cuisine').original, 'de la cuisine');
});

test('a phrase still being translated is given up when one of its lines leaves the screen', () => {
  const subtitles = subtitlesOf('on va parler', 'de la cuisine');
  const phrase = select(subtitles, 'parler', 'la');

  subtitles.setLines(['de la cuisine', 'française']);
  assert.equal(subtitles.has(phrase), false);
  assert.deepEqual(display(subtitles), ['de la cuisine', 'française']);
});

test('the words picked next to each other are selected as the subtitles spell them', () => {
  const subtitles = subtitlesOf('I was heading out, you know');
  assert.equal(subtitles.selectedText(), null);

  select(subtitles, 'was');
  assert.equal(subtitles.selectedText(), 'was');

  // Translating changes what is shown, not what is selected.
  subtitles.setTranslation(select(subtitles, 'heading'), 'me dirigeais');
  assert.equal(subtitles.selectedText(), 'was heading');

  select(subtitles, 'you');
  assert.equal(subtitles.selectedText(), null);

  // "out" closes the gap; the comma inside the run is kept, the one after "know" is not part of it.
  select(subtitles, 'out');
  assert.equal(subtitles.selectedText(), 'was heading out, you');
});

test('nothing is selected when another word is between the picked words', () => {
  const subtitles = subtitlesOf('I was heading out');
  const was = select(subtitles, 'was');
  const out = select(subtitles, 'out');
  assert.equal(subtitles.selectedText(), null);

  subtitles.remove(was);
  assert.equal(subtitles.selectedText(), 'out');
  subtitles.remove(out);
  assert.equal(subtitles.selectedText(), null);
});

test('the text between selected words keeps its spacing and punctuation', () => {
  const subtitles = subtitlesOf('« Qu’est-ce que c’est ? » dit-il… non');
  select(subtitles, 'Qu’est-ce', 'dit-il');
  assert.equal(subtitles.selectedText(), 'Qu’est-ce que c’est ? » dit-il');
});

test('selected words on neighbouring lines are joined by a space', () => {
  const subtitles = subtitlesOf('Oui, bien sûr,', '« mais non ».');
  select(subtitles, 'sûr');
  select(subtitles, 'mais');
  assert.equal(subtitles.phrases.size, 1);
  assert.equal(subtitles.selectedText(), 'sûr, « mais');

  const apart = subtitlesOf('on va parler', 'de la cuisine');
  select(apart, 'va');
  select(apart, 'de');
  assert.equal(apart.selectedText(), null);
});

test('the selection is what is left on screen of the picked words', () => {
  const subtitles = subtitlesOf('Oui, bien sûr,', '« mais non ».', 'Alors');
  subtitles.setTranslation(select(subtitles, 'sûr', 'mais'), 'sure, but');
  subtitles.setTranslation(select(subtitles, 'Alors'), 'So');
  assert.equal(subtitles.selectedText(), null);

  // The line between the two phrases leaves: no word separates them any more.
  subtitles.setLines(['Oui, bien sûr,', 'Alors']);
  assert.equal(subtitles.phrases.size, 2);
  assert.equal(subtitles.selectedText(), 'sûr, Alors');

  subtitles.setLines(['Alors', 'on y va']);
  assert.equal(subtitles.selectedText(), 'Alors');
});

test('punctuation around what is left of a phrase is not selected', () => {
  const subtitles = subtitlesOf('Oui, bien sûr,', '« mais non ».');
  subtitles.setTranslation(select(subtitles, 'sûr', 'mais'), 'sure, but');

  subtitles.setLines(['« mais non ».', 'Alors']);
  assert.deepEqual(display(subtitles), ['[but] non ».', 'Alors']);
  assert.equal(subtitles.selectedText(), 'mais');
});

test('splitTranslation divides a translation over lines in proportion to the original', () => {
  assert.deepEqual(splitTranslation('kitchen', [7]), ['kitchen']);
  assert.deepEqual(splitTranslation("we're going to talk about French cuisine", [12, 23]), [
    "we're going to",
    'talk about French cuisine',
  ]);
  assert.deepEqual(splitTranslation('one two three four five six', [10, 10, 10]), ['one two', 'three four', 'five six']);
});

test('splitTranslation gives every line a word while there are enough words', () => {
  assert.deepEqual(splitTranslation('Unfortunately no', [3, 20]), ['Unfortunately', 'no']);
  assert.deepEqual(splitTranslation('a b extraordinarily', [10, 10, 10]), ['a', 'b', 'extraordinarily']);
  assert.deepEqual(splitTranslation('Hello', [5, 5]), ['Hello', '']);
});

test('splitTranslation cuts between any two words in languages written without spaces', () => {
  const pieces = splitTranslation('今日は料理について話します', [10, 10]);
  assert.equal(pieces.length, 2);
  assert.equal(pieces.join(''), '今日は料理について話します');
  assert.ok(pieces.every((piece) => piece.length > 0));
});

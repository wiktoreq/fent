import assert from 'node:assert/strict';
import { test } from 'node:test';

import '../src/content/tokenizer.js';

const { tokenize } = globalThis.Fent;
const words = (line) =>
  tokenize(line)
    .filter((token) => token.isWord)
    .map((token) => token.text);

test('splits a line into words and the text between them', () => {
  assert.deepEqual(tokenize('Bonjour, tout le monde !'), [
    { text: 'Bonjour', isWord: true },
    { text: ', ', isWord: false },
    { text: 'tout', isWord: true },
    { text: ' ', isWord: false },
    { text: 'le', isWord: true },
    { text: ' ', isWord: false },
    { text: 'monde', isWord: true },
    { text: ' !', isWord: false },
  ]);
});

test('joining the tokens gives back the line', () => {
  for (const line of ['- Qu’est-ce que c’est ?', '«Oui», dit-il… (rires)', '  3,5 % des gens  ', '私は学生です。']) {
    assert.equal(
      tokenize(line)
        .map((token) => token.text)
        .join(''),
      line,
    );
  }
});

test('keeps elisions and hyphenated words together', () => {
  assert.deepEqual(words("Aujourd'hui, j'ai vu l’homme."), ["Aujourd'hui", "j'ai", 'vu', 'l’homme']);
  assert.deepEqual(words("Peut-être qu'est-ce un arc-en-ciel ?"), ['Peut-être', "qu'est-ce", 'un', 'arc-en-ciel']);
});

test('does not treat dashes used as punctuation as part of a word', () => {
  assert.deepEqual(words('-Salut ! - Ça va ?'), ['Salut', 'Ça', 'va']);
  assert.deepEqual(words('oui - non'), ['oui', 'non']);
});

test('finds words in languages written without spaces', () => {
  const japanese = words('私は学生です');
  assert.ok(japanese.length > 1);
  assert.equal(japanese.join(''), '私は学生です');
});

test('returns no tokens for an empty line', () => {
  assert.deepEqual(tokenize(''), []);
});

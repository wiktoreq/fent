import assert from 'node:assert/strict';
import { test } from 'node:test';

import '../src/content/tokenizer.js';
import '../src/content/subtitle-line.js';
import '../src/content/subtitles.js';
import '../src/content/caption-history.js';

const { CaptionHistory, Subtitles } = globalThis.Fent;

/**
 * Plays `captions`, each the lines YouTube displays at one moment, and
 * returns what is displayed after each of them when `wordCount` words are
 * asked for: the earlier lines, then " | ", then YouTube's.
 */
const play = (wordCount, captions, history = new CaptionHistory()) =>
  captions.map((lines) => {
    history.update(lines, 'fr');
    const earlier = history.linesBefore(wordCount);
    return earlier.length > 0 ? `${earlier.join(' / ')} | ${lines.join(' / ')}` : lines.join(' / ');
  });

/** A sentence that an uploaded caption track spreads over three captions, with a pause after the second. */
const UPLOADED = [
  ['Quand je suis arrivé à Paris,'],
  ['je ne connaissais personne', 'et je ne parlais pas'],
  [],
  ['un mot de français.'],
  ['Alors,'],
];

test('without a number of words, only the lines YouTube displays are shown', () => {
  assert.deepEqual(play(0, UPLOADED), [
    'Quand je suis arrivé à Paris,',
    'je ne connaissais personne / et je ne parlais pas',
    '',
    'un mot de français.',
    'Alors,',
  ]);
});

test('earlier lines stay above the current ones until enough words are shown', () => {
  assert.deepEqual(play(15, UPLOADED), [
    'Quand je suis arrivé à Paris,',
    'Quand je suis arrivé à Paris, | je ne connaissais personne / et je ne parlais pas',
    '',
    // 4 words + 5 + 4 are not 15 yet, so the first caption stays too.
    'Quand je suis arrivé à Paris, / je ne connaissais personne / et je ne parlais pas | un mot de français.',
    // 1 word + 4 + 5 + 4 = 14: the first caption is still needed.
    'Quand je suis arrivé à Paris, / je ne connaissais personne / et je ne parlais pas / un mot de français. | Alors,',
  ]);
});

test('earlier lines are kept whole, so more words than asked for can be shown', () => {
  const [, , , fourth, fifth] = play(10, UPLOADED);
  // 4 + 5 words are not 10; with the whole line before them there are 13.
  assert.equal(fourth, 'je ne connaissais personne / et je ne parlais pas | un mot de français.');
  // 1 + 4 + 5 words are 10: enough.
  assert.equal(fifth, 'et je ne parlais pas / un mot de français. | Alors,');
});

test('captions that already hold enough words are shown as they are', () => {
  const [, second] = play(5, UPLOADED);
  assert.equal(second, 'je ne connaissais personne / et je ne parlais pas');
});

test('nothing is shown while YouTube displays no captions', () => {
  const history = new CaptionHistory();
  history.update(['Quand je suis arrivé à Paris,'], 'fr');
  history.update([], null);
  assert.deepEqual(history.linesBefore(50), []);
});

test('auto-generated captions: a line that grows and rolls up is one line', () => {
  assert.deepEqual(
    play(12, [
      ['quand je suis'],
      ['quand je suis arrivé à Paris'],
      ['quand je suis arrivé à Paris', 'je'],
      ['quand je suis arrivé à Paris', 'je ne connaissais'],
      // The top line scrolls away while the bottom one is still growing.
      ['je ne connaissais personne et', 'je'],
      ['je ne connaissais personne et', 'je ne parlais pas un mot'],
      ['je ne parlais pas un mot de français', 'alors'],
    ]),
    [
      'quand je suis',
      'quand je suis arrivé à Paris',
      'quand je suis arrivé à Paris / je',
      'quand je suis arrivé à Paris / je ne connaissais',
      'quand je suis arrivé à Paris | je ne connaissais personne et / je',
      'quand je suis arrivé à Paris | je ne connaissais personne et / je ne parlais pas un mot',
      'je ne connaissais personne et | je ne parlais pas un mot de français / alors',
    ],
  );
});

test('the oldest line leaves as soon as the lines after it hold enough words', () => {
  assert.deepEqual(play(6, [['un deux trois'], ['quatre cinq six'], ['sept huit neuf'], ['dix']]), [
    'un deux trois',
    'un deux trois | quatre cinq six',
    'quatre cinq six | sept huit neuf',
    'quatre cinq six / sept huit neuf | dix',
  ]);
});

test('lines that YouTube takes away and draws again are not shown twice', () => {
  assert.deepEqual(
    play(20, [
      ['Quand je suis arrivé à Paris,'],
      ['je ne connaissais personne', 'et je ne'],
      [],
      ['je ne connaissais personne', 'et je ne parlais pas'],
    ]),
    [
      'Quand je suis arrivé à Paris,',
      'Quand je suis arrivé à Paris, | je ne connaissais personne / et je ne',
      '',
      'Quand je suis arrivé à Paris, | je ne connaissais personne / et je ne parlais pas',
    ],
  );
});

test('a caption that is repeated later is shown again', () => {
  assert.deepEqual(play(20, [['La la la'], ['Oh oh'], ['La la la']]), [
    'La la la',
    'La la la | Oh oh',
    'La la la / Oh oh | La la la',
  ]);
});

test('the lines before a jump of the video are forgotten', () => {
  const history = new CaptionHistory();
  play(20, [['Quand je suis arrivé à Paris,'], ['je ne connaissais personne']], history);

  // The caption displayed during the jump is still on screen when the jump is noticed.
  history.forget();
  assert.deepEqual(history.linesBefore(20), []);
  assert.deepEqual(play(20, [['je ne connaissais personne'], ['Dix ans plus tard,'], ['tout a changé.']], history), [
    'je ne connaissais personne',
    'Dix ans plus tard,',
    'Dix ans plus tard, | tout a changé.',
  ]);
});

test('the lines of another caption track are forgotten', () => {
  const history = new CaptionHistory();
  history.update(['Quand je suis arrivé à Paris,'], 'fr');
  history.update(['je ne connaissais personne'], 'fr');
  history.update([], null);
  assert.deepEqual(history.earlier, ['Quand je suis arrivé à Paris,', 'je ne connaissais personne']);

  history.update(['I did not know anyone'], 'en');
  assert.deepEqual(history.linesBefore(20), []);
  history.update(['and I did not speak'], 'en');
  assert.deepEqual(history.linesBefore(20), ['I did not know anyone']);
});

test('words are counted in languages written without spaces', () => {
  // The second caption is several words, although it has no space: nothing is added to it.
  assert.deepEqual(play(2, [['こんにちは'], ['今日は料理について話します']]), ['こんにちは', '今日は料理について話します']);
});

test('no more than the last lines are remembered', () => {
  const history = new CaptionHistory();
  for (let i = 0; i < 200; i++) history.update([`ligne ${i}`], 'fr');
  assert.ok(history.earlier.length < 100);
  assert.equal(history.earlier.at(-1), 'ligne 198');
});

test('translations stay on a line that goes on as an earlier line, and it is still copied with the current ones', () => {
  const history = new CaptionHistory();
  const subtitles = new Subtitles();
  const show = (lines) => {
    history.update(lines, 'fr');
    subtitles.setLines([...history.linesBefore(15), ...lines]);
  };
  const word = (text) => {
    const line = subtitles.lines.find((candidate) => candidate.tokens.some((token) => token.text === text));
    const index = line.tokens.findIndex((token) => token.text === text);
    return { line, start: index, end: index };
  };

  show(['je ne connaissais personne', 'et je ne parlais pas']);
  const phrase = subtitles.select(word('parlais'), word('pas'));
  subtitles.setTranslation(phrase, 'did not speak');

  show(['un mot de français.']);
  assert.equal(subtitles.has(phrase), true);
  assert.deepEqual(
    subtitles.lines.map((line) => line.text),
    ['je ne connaissais personne', 'et je ne parlais pas', 'un mot de français.'],
  );

  // A phrase can start on an earlier line and end on a current one.
  subtitles.select(word('un'), word('mot'));
  assert.equal(subtitles.phrases.size, 1);
  assert.equal(subtitles.selectedText(), 'parlais pas un mot');
});

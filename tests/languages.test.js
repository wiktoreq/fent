import assert from 'node:assert/strict';
import { test } from 'node:test';

import '../src/shared/languages.js';

const { TARGET_LANGUAGES, toTranslateLanguage, isTargetLanguage } = globalThis.Fent;

test('reduces regional language tags to the language', () => {
  assert.equal(toTranslateLanguage('fr'), 'fr');
  assert.equal(toTranslateLanguage('fr-CA'), 'fr');
  assert.equal(toTranslateLanguage('pt-BR'), 'pt');
  assert.equal(toTranslateLanguage('en_US'), 'en');
  assert.equal(toTranslateLanguage('FR'), 'fr');
});

test('tells simplified and traditional Chinese apart', () => {
  assert.equal(toTranslateLanguage('zh'), 'zh-CN');
  assert.equal(toTranslateLanguage('zh-Hans'), 'zh-CN');
  assert.equal(toTranslateLanguage('zh-CN'), 'zh-CN');
  assert.equal(toTranslateLanguage('zh-Hant'), 'zh-TW');
  assert.equal(toTranslateLanguage('zh-TW'), 'zh-TW');
  assert.equal(toTranslateLanguage('zh-HK'), 'zh-TW');
});

test('maps codes Google Translate names differently', () => {
  assert.equal(toTranslateLanguage('he'), 'iw');
  assert.equal(toTranslateLanguage('fil'), 'tl');
  assert.equal(toTranslateLanguage('nb-NO'), 'no');
});

test('falls back to automatic detection for unusable tags', () => {
  for (const tag of [null, undefined, '', '  ', 'und', '123', 'x-klingon']) {
    assert.equal(toTranslateLanguage(tag), 'auto');
  }
});

test('the target language list has unique codes and is sorted by name', () => {
  const codes = TARGET_LANGUAGES.map(([code]) => code);
  assert.equal(new Set(codes).size, codes.length);

  const names = TARGET_LANGUAGES.map(([, name]) => name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en')));

  assert.equal(isTargetLanguage('en'), true);
  assert.equal(isTargetLanguage('auto'), false);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseCloudResponse, parseWebResponse, translate } from '../src/background/translate.js';

/** A fetch stand-in that records the request and answers with `body`. */
function fakeFetch(body, status = 200) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: new URL(url), init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return { fetchImpl, calls };
}

test('parses the web endpoint response, joining sentences', () => {
  const data = [
    [
      ['Hello. ', 'Bonjour. ', null, null, 10],
      ['How are you?', 'Ça va ?', null, null, 10],
    ],
    null,
    'fr',
  ];
  assert.equal(parseWebResponse(data), 'Hello. How are you?');
  assert.throws(() => parseWebResponse({ unexpected: true }), /Unexpected response/);
});

test('parses the Cloud Translation API response', () => {
  assert.equal(parseCloudResponse({ data: { translations: [{ translatedText: 'bread' }] } }), 'bread');
  assert.throws(() => parseCloudResponse({ data: {} }), /Unexpected response/);
});

test('without an API key, asks the web endpoint for the given languages', async () => {
  const { fetchImpl, calls } = fakeFetch([[['bread', 'pain', null, null, 10]], null, 'fr']);
  const translation = await translate({ text: 'pain', source: 'fr', target: 'en' }, fetchImpl);

  assert.equal(translation, 'bread');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.origin + calls[0].url.pathname, 'https://translate.googleapis.com/translate_a/single');
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), {
    client: 'gtx',
    sl: 'fr',
    tl: 'en',
    dt: 't',
    q: 'pain',
  });
});

test('with an API key, calls the Cloud Translation API', async () => {
  const { fetchImpl, calls } = fakeFetch({ data: { translations: [{ translatedText: 'bread' }] } });
  const translation = await translate({ text: 'pain', source: 'fr', target: 'en', apiKey: 'secret' }, fetchImpl);

  assert.equal(translation, 'bread');
  assert.equal(calls[0].url.href, 'https://translation.googleapis.com/language/translate/v2');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['X-Goog-Api-Key'], 'secret');
  assert.deepEqual(JSON.parse(calls[0].init.body), { q: 'pain', source: 'fr', target: 'en', format: 'text' });
});

test('lets the Cloud Translation API detect the language when the source is "auto"', async () => {
  const { fetchImpl, calls } = fakeFetch({ data: { translations: [{ translatedText: 'bread' }] } });
  await translate({ text: 'pain', source: 'auto', target: 'en', apiKey: 'secret' }, fetchImpl);
  assert.equal('source' in JSON.parse(calls[0].init.body), false);
});

test('reports the reason given by the Cloud Translation API', async () => {
  const { fetchImpl } = fakeFetch({ error: { code: 400, message: 'API key not valid.' } }, 400);
  await assert.rejects(
    translate({ text: 'pain', target: 'en', apiKey: 'wrong' }, fetchImpl),
    /Google Cloud Translation API error: API key not valid\./,
  );
});

test('explains rate limiting by the web endpoint', async () => {
  const { fetchImpl } = fakeFetch('Too many requests', 429);
  await assert.rejects(translate({ text: 'pain', target: 'en' }, fetchImpl), /limiting requests/);
});

test('reports other HTTP errors, network failures and empty translations', async () => {
  await assert.rejects(translate({ text: 'pain', target: 'en' }, fakeFetch('oops', 500).fetchImpl), /HTTP 500/);

  const offline = async () => {
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(translate({ text: 'pain', target: 'en' }, offline), /Could not reach Google Translate/);

  const empty = fakeFetch([[['', 'pain']], null, 'fr']).fetchImpl;
  await assert.rejects(translate({ text: 'pain', target: 'en' }, empty), /no translation/);
});

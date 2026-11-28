const WEB_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const CLOUD_ENDPOINT = 'https://translation.googleapis.com/language/translate/v2';
const REQUEST_TIMEOUT_MS = 10000;

/**
 * Translates `text` with Google Translate.
 *
 * Without an API key this uses the keyless endpoint behind Google Translate's
 * own web clients. With a key it uses the official Cloud Translation API.
 *
 * @param {{text: string, source?: string, target: string, apiKey?: string}} request
 *   `source` is a Google Translate language code, or "auto" to let Google detect it.
 * @returns {Promise<string>} the translated text
 */
export async function translate({ text, source = 'auto', target, apiKey = '' }, fetchImpl = fetch) {
  const translation = apiKey
    ? await translateWithCloudApi({ text, source, target, apiKey }, fetchImpl)
    : await translateWithWebEndpoint({ text, source, target }, fetchImpl);
  if (!translation.trim()) throw new Error('Google Translate returned no translation.');
  return translation;
}

async function translateWithWebEndpoint({ text, source, target }, fetchImpl) {
  const query = new URLSearchParams({ client: 'gtx', sl: source, tl: target, dt: 't', q: text });
  const response = await request(fetchImpl, `${WEB_ENDPOINT}?${query}`);
  if (response.status === 429) {
    throw new Error(
      'Google Translate is limiting requests right now. Try again later, or add a Google Cloud API key in the Fent options.',
    );
  }
  if (!response.ok) throw new Error(`Google Translate request failed (HTTP ${response.status}).`);
  return parseWebResponse(await readJson(response));
}

async function translateWithCloudApi({ text, source, target, apiKey }, fetchImpl) {
  const body = { q: text, target, format: 'text' };
  if (source !== 'auto') body.source = source;
  const response = await request(fetchImpl, CLOUD_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
    body: JSON.stringify(body),
  });
  const data = await readJson(response);
  if (!response.ok) {
    const reason = data?.error?.message ?? `HTTP ${response.status}`;
    throw new Error(`Google Cloud Translation API error: ${reason}`);
  }
  return parseCloudResponse(data);
}

/** Response shape: [[[translated, original, ...], ...sentences], null, detectedSource, ...] */
export function parseWebResponse(data) {
  const sentences = data?.[0];
  if (!Array.isArray(sentences)) throw new Error('Unexpected response from Google Translate.');
  return sentences.map((sentence) => sentence?.[0] ?? '').join('');
}

/** Response shape: {data: {translations: [{translatedText, detectedSourceLanguage?}]}} */
export function parseCloudResponse(data) {
  const translated = data?.data?.translations?.[0]?.translatedText;
  if (typeof translated !== 'string') throw new Error('Unexpected response from the Google Cloud Translation API.');
  return translated;
}

async function request(fetchImpl, url, init = {}) {
  try {
    return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    if (error?.name === 'TimeoutError') throw new Error('Google Translate took too long to answer.');
    throw new Error('Could not reach Google Translate. Check your internet connection.');
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

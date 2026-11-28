import '../shared/languages.js';
import '../shared/settings.js';
import { translate } from './translate.js';

const { settings } = globalThis.Fent;

/*
 * Translation requests are made here rather than in the content script so
 * they are not subject to the YouTube page's CORS and CSP rules.
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'fent:translate') return false;

  settings
    .load()
    .then(({ apiKey }) => translate({ text: message.text, source: message.source, target: message.target, apiKey }))
    .then(
      (translation) => sendResponse({ ok: true, translation }),
      (error) => sendResponse({ ok: false, error: error.message }),
    );
  return true;
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

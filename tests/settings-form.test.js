import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as nextTick } from 'node:timers/promises';

import '../src/shared/languages.js';
import '../src/shared/settings.js';
import { connectSettingsForm } from '../src/shared/settings-form.js';

const { TARGET_LANGUAGES, SUBTITLE_WORD_CHOICES } = globalThis.Fent;

globalThis.Option = class {
  constructor(text, value) {
    Object.assign(this, { text, value });
  }
};

/** Stands in for a `<select>` or an `<input>`. */
class FakeControl extends EventTarget {
  #value = '';
  options = [];

  get value() {
    return this.#value;
  }

  /** A control holds text, whatever it is given. */
  set value(value) {
    this.#value = String(value);
  }

  append(...options) {
    this.options.push(...options);
  }

  /** What the browser does when the user picks or types `value`. */
  change(value) {
    this.value = value;
    this.dispatchEvent(new Event('change'));
  }
}

const fakeStatus = () => ({ textContent: '', offsetWidth: 0, classList: { add() {}, remove() {} } });

/** Installs a `chrome` stand-in holding `stored`, shared by every form connected afterwards. */
function fakeBrowser(stored = {}) {
  const listeners = [];
  globalThis.chrome = {
    i18n: { getUILanguage: () => 'en-US' },
    storage: {
      local: {
        get: async (names) => Object.fromEntries(names.filter((name) => name in stored).map((name) => [name, stored[name]])),
        set: async (changes) => {
          Object.assign(stored, changes);
          for (const listener of listeners) listener(changes, 'local');
        },
      },
      onChanged: { addListener: (listener) => listeners.push(listener) },
    },
  };
  return stored;
}

/** A page with a control for each of `names`, connected to the settings. */
async function connectPage(...names) {
  const controls = Object.fromEntries(names.map((name) => [name, new FakeControl()]));
  const status = fakeStatus();
  await connectSettingsForm(controls, status);
  return { ...controls, status };
}

test('shows the stored settings and offers every target language', async () => {
  fakeBrowser({ targetLanguage: 'pl', apiKey: 'secret' });
  const { targetLanguage, apiKey } = await connectPage('targetLanguage', 'apiKey');

  assert.equal(targetLanguage.value, 'pl');
  assert.equal(apiKey.value, 'secret');
  assert.deepEqual(
    targetLanguage.options.map(({ value, text }) => [value, text]),
    TARGET_LANGUAGES,
  );
});

test('saves a setting when its control changes', async () => {
  const stored = fakeBrowser({ targetLanguage: 'pl' });
  const { targetLanguage, apiKey, status } = await connectPage('targetLanguage', 'apiKey');

  targetLanguage.change('de');
  apiKey.change('  secret ');
  await nextTick();

  assert.deepEqual(stored, { targetLanguage: 'de', apiKey: 'secret' });
  assert.equal(status.textContent, 'Saved');
});

test('says so when a setting could not be saved', async () => {
  fakeBrowser();
  const { targetLanguage, status } = await connectPage('targetLanguage');
  chrome.storage.local.set = async () => {
    throw new Error('disk full');
  };

  targetLanguage.change('de');
  await nextTick();

  assert.equal(status.textContent, 'Could not save: disk full');
});

test('a setting changed on one page shows on the other, both ways', async () => {
  fakeBrowser({ targetLanguage: 'pl' });
  const popup = await connectPage('targetLanguage');
  const options = await connectPage('targetLanguage', 'apiKey');

  popup.targetLanguage.change('de');
  await nextTick();
  assert.equal(options.targetLanguage.value, 'de');

  options.targetLanguage.change('es');
  await nextTick();
  assert.equal(popup.targetLanguage.value, 'es');
});

test('a change made elsewhere keeps what is being typed into another control', async () => {
  fakeBrowser({ targetLanguage: 'pl', apiKey: 'secret' });
  const popup = await connectPage('targetLanguage');
  const options = await connectPage('targetLanguage', 'apiKey');

  options.apiKey.value = 'half-typed';
  popup.targetLanguage.change('de');
  await nextTick();

  assert.equal(options.targetLanguage.value, 'de');
  assert.equal(options.apiKey.value, 'half-typed');
});

test('shows the stored number of subtitle words and offers every choice', async () => {
  fakeBrowser({ subtitleWords: 30 });
  const { subtitleWords } = await connectPage('subtitleWords');

  assert.equal(subtitleWords.value, '30');
  assert.deepEqual(
    subtitleWords.options.map(({ value, text }) => [value, text]),
    SUBTITLE_WORD_CHOICES,
  );
});

test('subtitles are shown as YouTube shows them until a number of words is chosen', async () => {
  for (const stored of [{}, { subtitleWords: 7 }, { subtitleWords: '30' }]) {
    fakeBrowser(stored);
    const { subtitleWords } = await connectPage('subtitleWords');
    assert.equal(subtitleWords.value, '0');
  }
});

test('the number of subtitle words is saved as a number and shows on the other page', async () => {
  const stored = fakeBrowser();
  const popup = await connectPage('targetLanguage', 'subtitleWords');
  const options = await connectPage('targetLanguage', 'subtitleWords', 'apiKey');

  popup.subtitleWords.change('40');
  await nextTick();
  assert.deepEqual(stored, { subtitleWords: 40 });
  assert.equal(options.subtitleWords.value, '40');

  options.subtitleWords.change('0');
  await nextTick();
  assert.deepEqual(stored, { subtitleWords: 0 });
  assert.equal(popup.subtitleWords.value, '0');
});

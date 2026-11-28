import { connectSettingsForm } from '../shared/settings-form.js';

document.getElementById('open-options').addEventListener('click', (event) => {
  // Unlike following the link, this goes to the options page that is already open, if there is one.
  event.preventDefault();
  chrome.runtime.openOptionsPage();
});

await connectSettingsForm(
  {
    targetLanguage: document.getElementById('target-language'),
    subtitleWords: document.getElementById('subtitle-words'),
  },
  document.getElementById('status'),
);

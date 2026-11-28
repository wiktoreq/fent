import { connectSettingsForm } from '../shared/settings-form.js';

await connectSettingsForm(
  {
    targetLanguage: document.getElementById('target-language'),
    subtitleWords: document.getElementById('subtitle-words'),
    apiKey: document.getElementById('api-key'),
  },
  document.getElementById('status'),
);

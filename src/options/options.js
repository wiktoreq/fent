import { connectSettingsForm } from '../shared/settings-form.js';

await connectSettingsForm(
  {
    targetLanguage: document.getElementById('target-language'),
    apiKey: document.getElementById('api-key'),
  },
  document.getElementById('status'),
);

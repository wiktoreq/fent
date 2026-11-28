const { TARGET_LANGUAGES, settings } = globalThis.Fent;

const targetLanguage = document.getElementById('target-language');
const apiKey = document.getElementById('api-key');
const status = document.getElementById('status');

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.remove('status--saved', 'status--error');
  // Reading the layout restarts the fade animation when saving twice in a row.
  void status.offsetWidth;
  status.classList.add(isError ? 'status--error' : 'status--saved');
}

async function save(changes) {
  try {
    await settings.save(changes);
    showStatus('Saved');
  } catch (error) {
    showStatus(`Could not save: ${error.message}`, true);
  }
}

for (const [code, name] of TARGET_LANGUAGES) targetLanguage.add(new Option(name, code));

const current = await settings.load();
targetLanguage.value = current.targetLanguage;
apiKey.value = current.apiKey;

targetLanguage.addEventListener('change', () => save({ targetLanguage: targetLanguage.value }));
apiKey.addEventListener('change', () => save({ apiKey: apiKey.value.trim() }));

const { TARGET_LANGUAGES, SUBTITLE_WORD_CHOICES, settings } = globalThis.Fent;

/**
 * Connects the settings controls of a page (the options page or the popup) to the stored settings:
 * each control shows its setting, saves it when the user changes it and follows changes made elsewhere.
 *
 * @param {{targetLanguage?: HTMLSelectElement, subtitleWords?: HTMLSelectElement, apiKey?: HTMLInputElement}} controls
 *   the control of each setting the page offers
 * @param {HTMLElement} status where "Saved" and save errors are shown
 */
export async function connectSettingsForm(controls, status) {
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

  let shown = {};
  function show(current) {
    for (const [name, control] of Object.entries(controls)) {
      // A setting that did not change keeps its control as it is, with whatever is being typed into it.
      if (current[name] !== shown[name]) control.value = current[name];
    }
    shown = current;
  }

  controls.targetLanguage?.append(...TARGET_LANGUAGES.map(([code, name]) => new Option(name, code)));
  controls.subtitleWords?.append(...SUBTITLE_WORD_CHOICES.map(([words, name]) => new Option(name, words)));
  show(await settings.load());
  settings.onChange(show);

  for (const [name, control] of Object.entries(controls)) {
    control.addEventListener('change', () => {
      const value = control.value.trim();
      // A control holds text, also for a setting that is a number.
      save({ [name]: typeof shown[name] === 'number' ? Number(value) : value });
    });
  }
}

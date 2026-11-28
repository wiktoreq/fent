# Fent

A browser extension for learning languages (French, for a start) from YouTube videos.

Fent shows YouTube's subtitles as clickable text. Click a word to see it translated in place, click it again to bring the original back.

## What it does

- Works with whatever subtitles YouTube is showing: uploaded tracks, auto-generated ones and auto-translated ones.
- **Click a word** to translate it. **Click it again** to get the original back.
- **Drag from one word to another** to translate everything between them together as a phrase, also when the two words are on different lines. Click the phrase to get the original back.
- A word you pick **right next to a translation** joins it: the words are translated again together, so you can build up a phrase one click at a time.
- **Press Ctrl+C** (Cmd+C on a Mac) to copy the words you translated, in the original language and spelled as in the subtitles, as long as they follow one another.
- **Show more words at once**: YouTube often splits a sentence over several captions. Choose a number of words and the earlier lines stay on screen above the current ones, so the sentence can be read, translated and copied in one piece.
- The language of the subtitles is recognised automatically; you only choose the language to translate **into**.
- Translations come from Google Translate.

## Install

Fent is a Chrome extension (Manifest V3) for Chrome, Edge, Brave and other Chromium browsers, version 105 or newer. There is nothing to build.

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the repository folder (the one containing `manifest.json`).
5. Reload any YouTube tabs that were already open.

## Use

1. Open a video on `youtube.com` and turn subtitles on with the **CC** button. If the video has no French track, pick one in the player's settings: **Subtitles/CC → Auto-translate → French**.
2. Click a word in the subtitles, or press on one word and release on another to translate everything between them.
3. Click the translation to see the original again.
4. Press **Ctrl+C** (**Cmd+C** on a Mac) to copy the original words of your translation, for example to look them up in a dictionary.

The translated words are what Ctrl+C copies, so they have to be one run of words: with an untranslated word between two translations nothing is copied. A run that goes on to the next line is copied with a space between the lines. Text you selected on the page yourself, and text fields you are typing in, are copied as usual.

Pausing the video (space bar) makes words easier to click. Clicking the subtitles never pauses or resumes the video.

A word that could not be translated flashes red; hover it to read why.

### Showing more words at once

With a number chosen for **Subtitle words shown at once**, a caption that leaves YouTube's screen stays in Fent's subtitles as an earlier line:

- Earlier lines are kept whole, the way YouTube showed them. The oldest one leaves as soon as the lines after it hold the chosen number of words, so a few more words than that can be on screen, and fewer only when less has been said.
- Earlier lines work like the current ones: click or drag to translate, also from an earlier line into a current one, and Ctrl+C copies a run of translated words wherever its lines are.
- It works with uploaded and with auto-generated captions. Auto-generated captions scroll line by line; the lines that scrolled away stay above the two YouTube shows.
- Fent shows only words YouTube has displayed already, never the ones still to come. While YouTube shows no captions, during a silence for one, Fent shows none either; the earlier lines are back with the next caption.
- The earlier lines are forgotten when you seek, when another video starts and when you pick another caption track, since the captions after that do not follow them.

## Options

Click the Fent toolbar icon to choose the language to translate into and how many subtitle words are shown at once in a small popup. Everything else is on the options page: follow **All options** in the popup, or open the extension's **Options** from `chrome://extensions`.

| Option | Meaning |
| --- | --- |
| Translate words into | The language translations are shown in. Defaults to your browser's language. Changes apply immediately, without reloading YouTube. In the popup and on the options page. |
| Subtitle words shown at once | **As YouTube shows them** (the default) shows the captions YouTube is displaying and nothing else. With **At least 15**, **20**, **30**, **40** or **50 words**, the lines that came before stay on screen above them, slightly dimmed, until that many words are shown. Changes apply immediately, without reloading YouTube. In the popup and on the options page. |
| Google Cloud Translation API key | Optional. Without a key Fent uses Google Translate's public web endpoint, which needs no setup but may refuse requests if you make very many. With a [Cloud Translation API key](https://cloud.google.com/translate/docs/setup) Fent uses the official Cloud Translation API and your own quota. The key is stored on your computer only. |

## Changing the look

Every design value lives in the `design/` folder as a CSS custom property. Edit a value, then press the reload button of the extension on `chrome://extensions` and reload the YouTube tab.

| File | Contains |
| --- | --- |
| `design/colors.css` | Subtitle text and background colours, the colour of earlier lines, hover, translated-word and error colours, options page and popup palette (light and dark) |
| `design/fonts.css` | Font families, weights, line heights, subtitle font size and its limits |
| `design/sizes.css` | Subtitle width and position, spacing, corner radii, underline shape, options page and popup dimensions |
| `design/motion.css` | Transition and animation durations and easings |

For example, to make translated words green and the subtitles larger:

```css
/* design/colors.css */
--fent-word-translated-text-color: #7dff9b;

/* design/fonts.css */
--fent-subtitle-font-size-fluid: 5cqh; /* 5% of the player height */
--fent-subtitle-font-size-max: 64px;
```

The files `src/content/overlay.css`, `src/options/options.css` and `src/popup/popup.css` only describe structure and refer to these values, so they normally need no changes.

## How it works

- A content script watches the captions YouTube renders inside the player and mirrors them into Fent's own subtitle box, hiding YouTube's. Reading the rendered captions means every kind of track works and stays in sync with playback, with no subtitle downloads.
- The caption lines that leave YouTube's screen are remembered, in the page only, and shown again above the current ones for as long as the chosen number of words asks for. This needs no access to the caption track itself, which is why it works for every kind of track.
- The subtitle language is taken from the caption track YouTube reports. If YouTube does not report one, the language is detected from the last few subtitle lines; as a last resort Google Translate detects it.
- Translation requests are made by the background service worker and cached per page.
- Copying answers the browser's `copy` event, which Ctrl+C, Cmd+C and the browser's Edit menu all fire. Fent needs no permission to read or write the clipboard.

Fent is written in plain JavaScript and CSS without a build step or dependencies: browsers run extension scripts natively, the work is a few DOM updates per caption change, and the time to a translation is the network request to Google.

```
manifest.json
design/            design values (colours, fonts, sizes, motion)
icons/
src/
  background/      service worker, Google Translate requests
  content/         caption reading and history, subtitle overlay, language detection
  options/         options page
  popup/           popup of the toolbar icon
  shared/          language list, settings storage, settings form of the options page and the popup
tests/             unit tests
```

## Development

```
npm test
```

runs the unit tests with Node's built-in test runner (Node 22 or newer; nothing to install).

## Limitations

- Chromium browsers only.
- Works in the main player on `www.youtube.com`; not in Shorts, embedded players on other sites or YouTube Music.

# Vocab Sidekick

A zero-build-step Chrome Extension (Manifest V3) for learning English vocabulary in context while reading articles (e.g., *The Guardian*). Highlight any word, right-click it, and analyze its translation, register, conversational naturalness, and everyday alternative in the Chrome Side Panel using Gemini.

## Load Unpacked in Chrome

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `vocab-sidekick` folder.
4. Click the extension icon to open the Side Panel, go to the **Settings** tab, and enter your **Gemini API key** and **Native Language**.
5. Highlight any word on an article, right-click it, and select **Analyze "<word>" with Vocab Sidekick**.

## Swapping to a REST Backend

The storage layer (`src/storage/`) exposes a uniform async interface (`list()`, `save(entry)`, `remove(id)`). By default it persists to `chrome.storage.local`.

To switch to a REST API backend (`GET /vocab`, `POST /vocab`, `DELETE /vocab/:id`), edit `src/storage/index.js`:

```js
import { createApiAdapter } from "./apiAdapter.js";

export const vocabStore = createApiAdapter({
  baseUrl: "https://api.example.com",
  authToken: "YOUR_TOKEN",
});
```

Remember to add your backend origin to `host_permissions` in `manifest.json` if needed.

## Push to GitHub

```bash
cd vocab-sidekick
gh repo create vocab-sidekick --private --source=. --remote=origin --push
```

Or add an existing remote manually:

```bash
git remote add origin git@github.com:<your-username>/vocab-sidekick.git
git branch -M main
git push -u origin main
```

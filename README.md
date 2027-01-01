# Vocab Sidekick

A zero-build-step Chrome Extension (Manifest V3) for learning English vocabulary in context while reading articles (e.g., *The Guardian*). Highlight any word, right-click it, and analyze its translation, register, conversational naturalness, and everyday alternative in the Chrome Side Panel using Gemini.

## Load Unpacked in Chrome

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `vocab-sidekick` folder.
4. Click the extension icon to open the Side Panel, go to the **Settings** tab, and enter your **Gemini API key** and **Native Language**.
5. Highlight any word on an article, right-click it, and select **Analyze "<word>" with Vocab Sidekick**.

## Supabase Sync & Mobile PWA

The repository includes a zero-build-step mobile **Progressive Web App** in `pwa/` and a Supabase sync adapter in `src/storage/supabaseAdapter.js`.

### 1. Set up Supabase
1. Create a Supabase project and run `supabase/schema.sql` in the **SQL Editor** to create the `vocab_entries` table and RLS policies.
2. Create an email/password user in **Authentication → Users** (or sign up via the PWA).
3. Replace the placeholders in:
   - `src/config/supabase.js` (`url`, `anonKey`, `email`, `password`) — enables automatic Supabase sync in the Chrome extension (while placeholders remain, it uses `chrome.storage.local`).
   - `pwa/config.js` (`url`, `anonKey`) — connects the mobile PWA (while placeholders remain, the PWA runs in local Demo Mode with sample words).

### 2. Preview & Install the Mobile PWA
Serve the `pwa/` folder locally (or deploy it to GitHub Pages / Netlify / Vercel):

```bash
cd pwa && python3 -m http.server 8080
```

Open on your phone and tap **Share → Add to Home Screen** (iOS Safari) or **Install app** (Android Chrome).

## Swapping to a Custom REST Backend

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

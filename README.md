# Vocab Sidekick

A zero-build-step Chrome Extension (Manifest V3) for learning English vocabulary in context while reading articles (e.g., *The Guardian*). Highlight any word, right-click it, and analyze its translation, register, conversational naturalness, and everyday alternative in the Chrome Side Panel using Gemini.

## Load Unpacked in Chrome

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `vocab-sidekick` folder.
4. Click the extension icon to open the Side Panel, go to the **Settings** tab, and enter your **Gemini API key** and **Native Language**.
5. Highlight any word on an article, right-click it, and select **Analyze "<word>" with Vocab Sidekick**.

## Supabase Sync & Hosting the Mobile PWA (GitHub Pages)

The repository includes a zero-build-step mobile **Progressive Web App** in `pwa/` with **SM-2 Spaced Repetition** (`Again`, `Good`, `Easy`) that syncs with the Chrome extension via Supabase.

### 1. Set up Supabase (free tier)
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor → New query**, paste the contents of `supabase/schema.sql`, and click **Run**.
   - This creates `vocab_entries` (including spaced-repetition fields `srs_reps`, `srs_interval`, `srs_ease`, `srs_next_review`) and Row Level Security policies so each user can only access their own words.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **anon public key** (safe to include in frontend code because RLS protects all rows).
4. Paste both values into `src/config/supabase.js` and `pwa/config.js`.

### 2. Host the PWA on GitHub Pages (simplest)
1. Push this repo to GitHub (public repo for free GitHub Pages, or private on Pro):
   ```bash
   cd vocab-sidekick
   gh repo create vocab-sidekick --public --source=. --remote=origin --push
   ```
2. On GitHub, open **Settings → Pages**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `master` (or `main`) and folder `/ (root)` → **Save**.
3. Wait ~1 minute. Your mobile PWA will be live at:
   `https://<your-username>.github.io/vocab-sidekick/pwa/`
   *(Alternatively, connect the repo on [vercel.com](https://vercel.com) and set **Root Directory** to `pwa` for a root-level URL like `https://vocab-sidekick.vercel.app`.)*

### 3. Sign in on Extension & Phone
- **Chrome Extension**: Open Settings (gear icon) → switch **Storage & Account** to **Cloud account** → click **Create Account** (or **Sign In**). Prefer no account? Leave it on **Local only** to keep everything in `chrome.storage.local`.
- **Phone**: Open `https://<your-username>.github.io/vocab-sidekick/pwa/` in Safari (iOS) or Chrome (Android), tap **Share → Add to Home Screen** (or **Install app**), then sign in under the **Account** tab with the same email & password.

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

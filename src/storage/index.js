import { chromeAdapter } from "./chromeAdapter.js";
import { createSupabaseAdapter } from "./supabaseAdapter.js";
import { SUPABASE_CONFIG, isSupabaseConfigured } from "../config/supabase.js";

const SETTINGS_KEY = "vocab_settings";

export const supabaseAdapter = createSupabaseAdapter(SUPABASE_CONFIG);

async function resolveAdapter() {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  const mode = result[SETTINGS_KEY]?.storageMode || "local";
  if (mode === "cloud" && isSupabaseConfigured(SUPABASE_CONFIG)) {
    return supabaseAdapter;
  }
  return chromeAdapter;
}

// Dynamically routes to Chrome local storage (Local mode) or Supabase (Account mode).
export const vocabStore = {
  async list() {
    const adapter = await resolveAdapter();
    return adapter.list();
  },
  async save(entry) {
    const adapter = await resolveAdapter();
    return adapter.save(entry);
  },
  async update(id, patch) {
    const adapter = await resolveAdapter();
    return adapter.update(id, patch);
  },
  async remove(id) {
    const adapter = await resolveAdapter();
    return adapter.remove(id);
  },
};

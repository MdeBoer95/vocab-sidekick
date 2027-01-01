import { chromeAdapter } from "./chromeAdapter.js";
import { createSupabaseAdapter } from "./supabaseAdapter.js";
import { SUPABASE_CONFIG, isSupabaseConfigured } from "../config/supabase.js";
// import { createApiAdapter } from "./apiAdapter.js";

// Automatically uses Supabase once credentials are filled in src/config/supabase.js;
// otherwise falls back to chrome.storage.local.
export const vocabStore = isSupabaseConfigured(SUPABASE_CONFIG)
  ? createSupabaseAdapter(SUPABASE_CONFIG)
  : chromeAdapter;

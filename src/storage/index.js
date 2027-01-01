import { chromeAdapter } from "./chromeAdapter.js";
import { createSupabaseAdapter } from "./supabaseAdapter.js";
import { SUPABASE_CONFIG, isSupabaseConfigured as checkSupabaseConfigured } from "../config/supabase.js";

const STORAGE_MODE_KEY = "vocab_storage_mode";

export const supabaseAdapter = createSupabaseAdapter(SUPABASE_CONFIG);

export const supabaseAuth = {
  getStoredSession: () => supabaseAdapter.getStoredSession(),
  signIn: (email, password) => supabaseAdapter.signIn(email, password),
  signUp: (email, password) => supabaseAdapter.signUp(email, password),
  signOut: () => supabaseAdapter.signOut(),
};

export function isSupabaseConfigured() {
  return checkSupabaseConfigured(SUPABASE_CONFIG);
}

export async function getStorageMode() {
  const result = await chrome.storage.local.get(STORAGE_MODE_KEY);
  return result[STORAGE_MODE_KEY] === "cloud" ? "cloud" : "local";
}

export async function setStorageMode(mode) {
  const normalized = mode === "cloud" ? "cloud" : "local";
  await chrome.storage.local.set({ [STORAGE_MODE_KEY]: normalized });
  return normalized;
}

async function resolveAdapter() {
  const mode = await getStorageMode();
  if (mode === "cloud" && isSupabaseConfigured()) {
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

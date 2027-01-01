// Replace these placeholders with your Supabase project URL and public anon key.
// While placeholders are present, the PWA runs in local Demo Mode so you can preview it immediately.
export const SUPABASE_CONFIG = {
  url: "https://YOUR_PROJECT_REF.supabase.co",
  anonKey: "YOUR_SUPABASE_ANON_KEY",
};

export function isSupabaseConfigured() {
  return Boolean(
    SUPABASE_CONFIG.url &&
      !SUPABASE_CONFIG.url.includes("YOUR_PROJECT_REF") &&
      SUPABASE_CONFIG.anonKey &&
      !SUPABASE_CONFIG.anonKey.includes("YOUR_SUPABASE_ANON_KEY")
  );
}

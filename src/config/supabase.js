// Replace these placeholders with your Supabase project URL and public anon key.
// Users sign in with email & password inside Extension Settings or the Mobile PWA.
export const SUPABASE_CONFIG = {
  url: "https://YOUR_PROJECT_REF.supabase.co",
  anonKey: "YOUR_SUPABASE_ANON_KEY",
};

export function isSupabaseConfigured(config = SUPABASE_CONFIG) {
  return Boolean(
    config.url &&
      !config.url.includes("YOUR_PROJECT_REF") &&
      config.anonKey &&
      !config.anonKey.includes("YOUR_SUPABASE_ANON_KEY")
  );
}

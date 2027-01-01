// Replace these placeholders with your Supabase project URL and public anon key.
// While placeholders are present, the PWA runs in local Demo Mode so you can preview it immediately.
export const SUPABASE_CONFIG = {
  url: "https://cmmnxkenqybtvzwftbga.supabase.co",
  anonKey: "sb_publishable_MMqzSm-goHyqCU6tITS8zw_EUVbgDGT",
};

export function isSupabaseConfigured() {
  return Boolean(
    SUPABASE_CONFIG.url &&
      !SUPABASE_CONFIG.url.includes("YOUR_PROJECT_REF") &&
      SUPABASE_CONFIG.anonKey &&
      !SUPABASE_CONFIG.anonKey.includes("YOUR_SUPABASE_ANON_KEY")
  );
}

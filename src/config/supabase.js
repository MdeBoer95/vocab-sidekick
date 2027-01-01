// Fill in your Supabase project details to enable cloud sync with the mobile PWA.
// While these placeholders remain unchanged, the extension uses chrome.storage.local.
export const SUPABASE_CONFIG = {
  url: "https://YOUR_PROJECT_REF.supabase.co",
  anonKey: "YOUR_SUPABASE_ANON_KEY",
  email: "YOUR_SUPABASE_USER_EMAIL",
  password: "YOUR_SUPABASE_USER_PASSWORD",
};

export function isSupabaseConfigured(config = SUPABASE_CONFIG) {
  return Boolean(
    config.url &&
      !config.url.includes("YOUR_PROJECT_REF") &&
      config.anonKey &&
      !config.anonKey.includes("YOUR_SUPABASE_ANON_KEY") &&
      config.email &&
      !config.email.includes("YOUR_SUPABASE_USER_EMAIL") &&
      config.password &&
      !config.password.includes("YOUR_SUPABASE_USER_PASSWORD")
  );
}

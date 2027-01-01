import { SUPABASE_CONFIG, isSupabaseConfigured } from "./config.js";

const SESSION_KEY = "vs_pwa_supabase_session";
const DEMO_VOCAB_KEY = "vs_pwa_demo_vocab";

const SAMPLE_DEMO_ENTRIES = [
  {
    id: "demo-1",
    word: "bolster",
    translation: "stärken / untermauern",
    register: "journalistic",
    naturalInConvo: false,
    everydayAlternative: "boost / back up",
    nuance: "Common in news articles for strengthening an argument, economy, or confidence.",
    otherMeanings: ["Nackenrolle / Polster (noun)"],
    relevantExcerpt: "...hopes the new policy will bolster consumer confidence...",
    sentence: "The minister hopes the new policy will bolster consumer confidence ahead of winter.",
    sentenceTranslation: "...hofft, dass die neue Politik das Verbrauchervertrauen stärkt...",
    url: "https://www.theguardian.com",
    title: "Sample Article",
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: "demo-2",
    word: "caveat",
    translation: "Vorbehalt / Einschränkung",
    register: "formal",
    naturalInConvo: true,
    everydayAlternative: "catch / one thing to keep in mind",
    nuance: "Used in both journalism and smart workplace conversations to add an important warning.",
    otherMeanings: ["rechtlicher Einspruch (legal)"],
    relevantExcerpt: "...comes with one major caveat for commuters...",
    sentence: "The rail pass discount comes with one major caveat for peak-hour commuters.",
    sentenceTranslation: "...ist für Pendler mit einem großen Vorbehalt verbunden...",
    url: "https://www.theguardian.com",
    title: "Sample Article",
    createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
  },
  {
    id: "demo-3",
    word: "ubiquitous",
    translation: "allgegenwärtig",
    register: "formal",
    naturalInConvo: false,
    everydayAlternative: "everywhere",
    nuance: "Sounds slightly literary or journalistic; in casual speech people usually just say 'everywhere'.",
    otherMeanings: [],
    relevantExcerpt: "...specialty coffee shops have become ubiquitous across the district...",
    sentence: "Independent specialty coffee shops have become ubiquitous across the district.",
    sentenceTranslation: "...Spezialitäten-Cafés sind im gesamten Viertel allgegenwärtig geworden...",
    url: "https://www.theguardian.com",
    title: "Sample Article",
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
  },
];

function rowToEntry(row) {
  return {
    id: row.id,
    word: row.word || "",
    translation: row.translation || "",
    register: row.register || "",
    naturalInConvo: Boolean(row.natural_in_convo),
    everydayAlternative: row.everyday_alternative || "",
    nuance: row.nuance || "",
    otherMeanings: Array.isArray(row.other_meanings) ? row.other_meanings : [],
    relevantExcerpt: row.relevant_excerpt || "",
    sentence: row.sentence || "",
    sentenceTranslation: row.sentence_translation || "",
    url: row.url || "",
    title: row.title || "",
    createdAt: row.created_at || new Date().toISOString(),
    srsReps: Number(row.srs_reps) || 0,
    srsInterval: Number(row.srs_interval) || 0,
    srsEase: Number(row.srs_ease) || 2.5,
    srsNextReview: row.srs_next_review || null,
  };
}

function baseUrl() {
  return SUPABASE_CONFIG.url.replace(/\/+$/, "");
}

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session?.access_token) return null;
    return session;
  } catch {
    return null;
  }
}

function saveSession(data) {
  const nowSec = Math.floor(Date.now() / 1000);
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || "",
    expires_at: nowSec + (data.expires_in || 3600),
    user: data.user || null,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

async function ensureFreshSession() {
  const session = getStoredSession();
  if (!session) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (session.expires_at > nowSec + 60) {
    return session;
  }
  if (!session.refresh_token) {
    clearSession();
    return null;
  }
  const res = await fetch(`${baseUrl()}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_CONFIG.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  if (!res.ok) {
    clearSession();
    return null;
  }
  const data = await res.json();
  return saveSession(data);
}

export async function signInWithPassword(email, password) {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase placeholders are not configured yet in pwa/config.js.");
  }
  const res = await fetch(`${baseUrl()}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_CONFIG.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error_description || data.msg || `Sign-in failed (${res.status})`);
  }
  return saveSession(data);
}

export async function signUpWithPassword(email, password) {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase placeholders are not configured yet in pwa/config.js.");
  }
  const res = await fetch(`${baseUrl()}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_CONFIG.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error_description || data.msg || `Sign-up failed (${res.status})`);
  }
  if (data.access_token) {
    return { session: saveSession(data), needsConfirmation: false };
  }
  return { session: null, needsConfirmation: true };
}

export async function signOut() {
  const session = getStoredSession();
  clearSession();
  if (session?.access_token && isSupabaseConfigured()) {
    fetch(`${baseUrl()}/auth/v1/logout`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${session.access_token}`,
      },
    }).catch(() => {});
  }
}

function getDemoEntries() {
  try {
    const raw = localStorage.getItem(DEMO_VOCAB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  localStorage.setItem(DEMO_VOCAB_KEY, JSON.stringify(SAMPLE_DEMO_ENTRIES));
  return [...SAMPLE_DEMO_ENTRIES];
}

export async function listVocab() {
  if (!isSupabaseConfigured()) {
    return { entries: getDemoEntries(), mode: "demo" };
  }
  const session = await ensureFreshSession();
  if (!session) {
    return { entries: [], mode: "signed_out" };
  }
  const res = await fetch(
    `${baseUrl()}/rest/v1/vocab_entries?select=*&order=created_at.desc`,
    {
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${session.access_token}`,
      },
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch vocabulary (${res.status})`);
  }
  const rows = await res.json();
  return {
    entries: Array.isArray(rows) ? rows.map(rowToEntry) : [],
    mode: "supabase",
  };
}

export async function removeVocab(id) {
  if (!isSupabaseConfigured()) {
    const updated = getDemoEntries().filter((e) => e.id !== id);
    localStorage.setItem(DEMO_VOCAB_KEY, JSON.stringify(updated));
    return true;
  }
  const session = await ensureFreshSession();
  if (!session) throw new Error("Not signed in");
  const res = await fetch(
    `${baseUrl()}/rest/v1/vocab_entries?id=eq.${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${session.access_token}`,
      },
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to delete entry (${res.status})`);
  }
  return true;
}

export async function updateVocab(id, patch) {
  if (!isSupabaseConfigured()) {
    const entries = getDemoEntries();
    const idx = entries.findIndex((e) => e.id === id);
    if (idx !== -1) {
      entries[idx] = { ...entries[idx], ...patch };
      localStorage.setItem(DEMO_VOCAB_KEY, JSON.stringify(entries));
      return entries[idx];
    }
    return null;
  }
  const session = await ensureFreshSession();
  if (!session) throw new Error("Not signed in");

  const body = {};
  if (patch.srsReps !== undefined) body.srs_reps = patch.srsReps;
  if (patch.srsInterval !== undefined) body.srs_interval = patch.srsInterval;
  if (patch.srsEase !== undefined) body.srs_ease = patch.srsEase;
  if (patch.srsNextReview !== undefined) body.srs_next_review = patch.srsNextReview;

  const res = await fetch(
    `${baseUrl()}/rest/v1/vocab_entries?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to update entry (${res.status})`);
  }
  const rows = await res.json();
  return rows[0] ? rowToEntry(rows[0]) : null;
}

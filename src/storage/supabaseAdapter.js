const SESSION_CACHE_KEY = "vocab_supabase_session";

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
    srsReps: Number.isFinite(row.srs_reps) ? row.srs_reps : 0,
    srsInterval: Number.isFinite(row.srs_interval) ? row.srs_interval : 0,
    srsEase: Number.isFinite(row.srs_ease) ? row.srs_ease : 2.5,
    srsNextReview: row.srs_next_review || null,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function entryToRow(entry, userId) {
  return {
    user_id: userId,
    word: entry.word || "",
    translation: entry.translation || "",
    register: entry.register || "",
    natural_in_convo: Boolean(entry.naturalInConvo),
    everyday_alternative: entry.everydayAlternative || "",
    nuance: entry.nuance || "",
    other_meanings: Array.isArray(entry.otherMeanings) ? entry.otherMeanings : [],
    relevant_excerpt: entry.relevantExcerpt || "",
    sentence: entry.sentence || "",
    sentence_translation: entry.sentenceTranslation || "",
    url: entry.url || "",
    title: entry.title || "",
    srs_reps: entry.srsReps ?? 0,
    srs_interval: entry.srsInterval ?? 0,
    srs_ease: entry.srsEase ?? 2.5,
    srs_next_review: entry.srsNextReview ?? null,
  };
}

function patchToRow(patch) {
  const row = {};
  if ("srsReps" in patch) row.srs_reps = patch.srsReps;
  if ("srsInterval" in patch) row.srs_interval = patch.srsInterval;
  if ("srsEase" in patch) row.srs_ease = patch.srsEase;
  if ("srsNextReview" in patch) row.srs_next_review = patch.srsNextReview;
  return row;
}

export function createSupabaseAdapter({ url, anonKey }) {
  const baseUrl = url.replace(/\/+$/, "");

  async function saveSession(data) {
    const nowSec = Math.floor(Date.now() / 1000);
    const session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || "",
      expires_at: nowSec + (data.expires_in || 3600),
      user: data.user || null,
    };
    await chrome.storage.local.set({ [SESSION_CACHE_KEY]: session });
    return session;
  }

  async function getStoredSession() {
    const cached = await chrome.storage.local.get(SESSION_CACHE_KEY);
    return cached[SESSION_CACHE_KEY] || null;
  }

  async function clearSession() {
    await chrome.storage.local.remove(SESSION_CACHE_KEY);
  }

  async function ensureSession() {
    const session = await getStoredSession();
    if (!session?.access_token) {
      throw new Error("Sign in to your Supabase account in Settings to sync.");
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at > nowSec + 60) {
      return session;
    }
    if (!session.refresh_token) {
      await clearSession();
      throw new Error("Session expired. Please sign in again in Settings.");
    }
    const res = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (!res.ok) {
      await clearSession();
      throw new Error("Session expired. Please sign in again in Settings.");
    }
    const data = await res.json();
    return saveSession(data);
  }

  async function authHeaders() {
    const session = await ensureSession();
    return {
      session,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
    };
  }

  return {
    getStoredSession,

    async signIn(email, password) {
      const res = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error_description || data.msg || `Sign-in failed (${res.status})`);
      }
      return saveSession(data);
    },

    async signUp(email, password) {
      const res = await fetch(`${baseUrl}/auth/v1/signup`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error_description || data.msg || `Sign-up failed (${res.status})`);
      }
      if (data.access_token) {
        return { session: await saveSession(data), needsConfirmation: false };
      }
      return { session: null, needsConfirmation: true };
    },

    async signOut() {
      const session = await getStoredSession();
      await clearSession();
      if (session?.access_token) {
        fetch(`${baseUrl}/auth/v1/logout`, {
          method: "POST",
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${session.access_token}`,
          },
        }).catch(() => {});
      }
    },

    async list() {
      const session = await getStoredSession();
      if (!session?.access_token) return [];
      const { headers } = await authHeaders();
      const res = await fetch(
        `${baseUrl}/rest/v1/vocab_entries?select=*&order=created_at.desc`,
        { headers }
      );
      if (!res.ok) {
        throw new Error(`Supabase list failed (${res.status})`);
      }
      const rows = await res.json();
      return Array.isArray(rows) ? rows.map(rowToEntry) : [];
    },

    async save(entry) {
      const { session, headers } = await authHeaders();
      const res = await fetch(`${baseUrl}/rest/v1/vocab_entries`, {
        method: "POST",
        headers: {
          ...headers,
          Prefer: "return=representation",
        },
        body: JSON.stringify(entryToRow(entry, session.user.id)),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Supabase save failed (${res.status}): ${errText}`);
      }
      const [inserted] = await res.json();
      return rowToEntry(inserted);
    },

    async update(id, patch) {
      const { headers } = await authHeaders();
      const res = await fetch(
        `${baseUrl}/rest/v1/vocab_entries?id=eq.${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: {
            ...headers,
            Prefer: "return=representation",
          },
          body: JSON.stringify(patchToRow(patch)),
        }
      );
      if (!res.ok) {
        throw new Error(`Supabase update failed (${res.status})`);
      }
      const [updated] = await res.json();
      return updated ? rowToEntry(updated) : null;
    },

    async remove(id) {
      const { headers } = await authHeaders();
      const res = await fetch(
        `${baseUrl}/rest/v1/vocab_entries?id=eq.${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers,
        }
      );
      if (!res.ok) {
        throw new Error(`Supabase delete failed (${res.status})`);
      }
      return true;
    },
  };
}

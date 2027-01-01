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
  };
}

export function createSupabaseAdapter({ url, anonKey, email, password }) {
  const baseUrl = url.replace(/\/+$/, "");

  async function getSession() {
    const cached = await chrome.storage.local.get(SESSION_CACHE_KEY);
    const session = cached[SESSION_CACHE_KEY];
    const nowSec = Math.floor(Date.now() / 1000);

    if (session?.access_token && session?.user?.id && session.expires_at > nowSec + 60) {
      return session;
    }

    const res = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase auth failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const newSession = {
      access_token: data.access_token,
      expires_at: nowSec + (data.expires_in || 3600),
      user: data.user,
    };
    await chrome.storage.local.set({ [SESSION_CACHE_KEY]: newSession });
    return newSession;
  }

  async function authHeaders() {
    const session = await getSession();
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
    async list() {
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

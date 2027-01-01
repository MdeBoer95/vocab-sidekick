export function createApiAdapter({ baseUrl, authToken } = {}) {
  if (!baseUrl) {
    throw new Error("createApiAdapter requires a baseUrl.");
  }

  const base = baseUrl.replace(/\/+$/, "");

  function buildHeaders() {
    const headers = {
      "Content-Type": "application/json",
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  }

  async function request(path, options = {}) {
    const response = await fetch(`${base}${path}`, {
      ...options,
      headers: {
        ...buildHeaders(),
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `API request failed (${response.status} ${response.statusText})${
          errorText ? `: ${errorText}` : ""
        }`
      );
    }

    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  return {
    async list() {
      const data = await request("/vocab", { method: "GET" });
      return Array.isArray(data) ? data : [];
    },

    async save(entry) {
      return request("/vocab", {
        method: "POST",
        body: JSON.stringify(entry),
      });
    },

    async remove(id) {
      await request(`/vocab/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      return true;
    },
  };
}

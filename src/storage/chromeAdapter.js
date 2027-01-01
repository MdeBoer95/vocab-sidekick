const STORAGE_KEY = "vocab_entries";

export const chromeAdapter = {
  async list() {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : [];
  },

  async save(entry) {
    const entries = await this.list();
    const newEntry = {
      ...entry,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    const updated = [newEntry, ...entries];
    await chrome.storage.local.set({ [STORAGE_KEY]: updated });
    return newEntry;
  },

  async remove(id) {
    const entries = await this.list();
    const updated = entries.filter((item) => item.id !== id);
    await chrome.storage.local.set({ [STORAGE_KEY]: updated });
    return true;
  },
};

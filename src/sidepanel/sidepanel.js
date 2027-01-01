import { vocabStore } from "../storage/index.js";
import { analyzeWord } from "../services/gemini.js";

const SETTINGS_KEY = "vocab_settings";
const FONT_SIZE_KEY = "vocab_font_size";
const DEFAULT_FONT_SIZE = 15.5;
const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 22;
const FONT_STEP = 1.5;

const DEFAULT_SETTINGS = {
  apiKey: "",
  nativeLanguage: "Spanish",
};

const state = {
  settings: { ...DEFAULT_SETTINGS },
  fontSize: DEFAULT_FONT_SIZE,
  savedEntries: [],
  currentResult: null,
  lastLookupTimestamp: 0,
};

// DOM elements
const fontDecBtn = document.getElementById("font-dec-btn");
const fontIncBtn = document.getElementById("font-inc-btn");
const tabButtons = document.querySelectorAll(".tab-btn");
const tabPanels = {
  analyze: document.getElementById("panel-analyze"),
  saved: document.getElementById("panel-saved"),
  settings: document.getElementById("panel-settings"),
};

const savedCountBadge = document.getElementById("saved-count");
const savedSummary = document.getElementById("saved-summary");
const savedEmpty = document.getElementById("saved-empty");
const savedList = document.getElementById("saved-list");
const exportJsonBtn = document.getElementById("export-json-btn");

const analyzeEmpty = document.getElementById("analyze-empty");
const analyzeLoading = document.getElementById("analyze-loading");
const loadingText = document.getElementById("loading-text");
const analyzeError = document.getElementById("analyze-error");
const errorMessage = document.getElementById("error-message");
const errorSettingsBtn = document.getElementById("error-settings-btn");

const resultCard = document.getElementById("result-card");
const resWord = document.getElementById("res-word");
const resNaturalBadge = document.getElementById("res-natural-badge");
const resRegister = document.getElementById("res-register");
const resTranslationLabel = document.getElementById("res-translation-label");
const resTranslation = document.getElementById("res-translation");
const resAltBlock = document.getElementById("res-alt-block");
const resAlt = document.getElementById("res-alt");
const resNuance = document.getElementById("res-nuance");
const resOtherMeaningsBlock = document.getElementById("res-other-meanings-block");
const resOtherMeanings = document.getElementById("res-other-meanings");
const resSentence = document.getElementById("res-sentence");
const resSourceLink = document.getElementById("res-source-link");
const saveVocabBtn = document.getElementById("save-vocab-btn");

const settingsForm = document.getElementById("settings-form");
const apiKeyInput = document.getElementById("api-key-input");
const nativeLangInput = document.getElementById("native-lang-input");
const settingsStatus = document.getElementById("settings-status");

function switchTab(tabName) {
  tabButtons.forEach((btn) => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  Object.entries(tabPanels).forEach(([name, panel]) => {
    panel.classList.toggle("active", name === tabName);
  });
}

function isSafeHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function renderHighlightedSentence(container, sentence, word) {
  container.textContent = "";
  if (!sentence) {
    return;
  }

  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = escaped ? sentence.match(new RegExp(escaped, "i")) : null;

  if (!match || match.index === undefined) {
    container.textContent = sentence;
    return;
  }

  const before = sentence.slice(0, match.index);
  const hit = sentence.slice(match.index, match.index + match[0].length);
  const after = sentence.slice(match.index + match[0].length);

  if (before) container.appendChild(document.createTextNode(before));
  const mark = document.createElement("mark");
  mark.textContent = hit;
  container.appendChild(mark);
  if (after) container.appendChild(document.createTextNode(after));
}

function showAnalyzeState(view) {
  analyzeEmpty.classList.toggle("hidden", view !== "empty");
  analyzeLoading.classList.toggle("hidden", view !== "loading");
  analyzeError.classList.toggle("hidden", view !== "error");
  resultCard.classList.toggle("hidden", view !== "result");
}

function renderAnalysisResult(lookup, analysis) {
  state.currentResult = {
    word: lookup.word,
    sentence: lookup.sentence,
    url: lookup.url || "",
    title: lookup.title || "",
    nativeLanguage: state.settings.nativeLanguage,
    ...analysis,
  };

  resWord.textContent = lookup.word;

  if (analysis.naturalInConvo) {
    resNaturalBadge.textContent = "Natural in conversation";
    resNaturalBadge.className = "pill pill-natural";
  } else {
    resNaturalBadge.textContent = "Formal / Journalistic";
    resNaturalBadge.className = "pill pill-formal";
  }

  resRegister.textContent = analysis.register || "neutral";
  resTranslationLabel.textContent = `Translation (${state.settings.nativeLanguage})`;
  resTranslation.textContent = analysis.translation;

  const alt = (analysis.everydayAlternative || "").trim();
  if (alt && alt.toLowerCase() !== lookup.word.toLowerCase()) {
    resAlt.textContent = alt;
    resAltBlock.classList.remove("hidden");
  } else {
    resAltBlock.classList.add("hidden");
  }

  resNuance.textContent = analysis.nuance;

  resOtherMeanings.textContent = "";
  const otherMeanings = Array.isArray(analysis.otherMeanings)
    ? analysis.otherMeanings
    : [];
  if (otherMeanings.length > 0) {
    for (const meaning of otherMeanings) {
      const li = document.createElement("li");
      li.textContent = meaning;
      resOtherMeanings.appendChild(li);
    }
    resOtherMeaningsBlock.classList.remove("hidden");
  } else {
    resOtherMeaningsBlock.classList.add("hidden");
  }

  renderHighlightedSentence(resSentence, lookup.sentence, lookup.word);

  if (lookup.url && isSafeHttpUrl(lookup.url)) {
    resSourceLink.href = lookup.url;
    resSourceLink.textContent = lookup.title || lookup.url;
    resSourceLink.classList.remove("hidden");
  } else {
    resSourceLink.classList.add("hidden");
  }

  saveVocabBtn.disabled = false;
  saveVocabBtn.textContent = "Save to Vocab";

  showAnalyzeState("result");
}

async function handleLookup(lookup) {
  if (!lookup || !lookup.word) {
    return;
  }

  if (lookup.timestamp && lookup.timestamp === state.lastLookupTimestamp) {
    return;
  }
  state.lastLookupTimestamp = lookup.timestamp || Date.now();

  switchTab("analyze");
  loadingText.textContent = `Analyzing "${lookup.word}"...`;
  showAnalyzeState("loading");

  try {
    const analysis = await analyzeWord({
      word: lookup.word,
      sentence: lookup.sentence || lookup.word,
      apiKey: state.settings.apiKey,
      nativeLanguage: state.settings.nativeLanguage,
    });
    renderAnalysisResult(lookup, analysis);
  } catch (err) {
    const msg = err?.message || "Failed to analyze word.";
    errorMessage.textContent = msg;
    const isKeyError = msg.toLowerCase().includes("api key");
    errorSettingsBtn.classList.toggle("hidden", !isKeyError);
    showAnalyzeState("error");
  } finally {
    chrome.storage.session.remove("pendingLookup").catch(() => {});
  }
}

function renderSavedList() {
  const entries = state.savedEntries;
  const count = entries.length;

  savedCountBadge.textContent = String(count);
  savedSummary.textContent = `${count} saved ${count === 1 ? "word" : "words"}`;
  exportJsonBtn.disabled = count === 0;
  savedEmpty.classList.toggle("hidden", count > 0);
  savedList.textContent = "";

  for (const entry of entries) {
    const li = document.createElement("li");
    li.className = "saved-item";

    const top = document.createElement("div");
    top.className = "saved-item-top";

    const left = document.createElement("div");
    const wordEl = document.createElement("h3");
    wordEl.className = "saved-word";
    wordEl.textContent = entry.word;

    const badges = document.createElement("div");
    badges.className = "badges";
    const natPill = document.createElement("span");
    natPill.className = entry.naturalInConvo
      ? "pill pill-natural"
      : "pill pill-formal";
    natPill.textContent = entry.naturalInConvo ? "Natural" : "Formal";
    badges.appendChild(natPill);

    if (entry.register) {
      const regPill = document.createElement("span");
      regPill.className = "pill pill-neutral";
      regPill.textContent = entry.register;
      badges.appendChild(regPill);
    }

    left.appendChild(wordEl);
    left.appendChild(badges);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn btn-danger-ghost";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", async () => {
      await vocabStore.remove(entry.id);
      await refreshSavedEntries();
    });

    top.appendChild(left);
    top.appendChild(deleteBtn);
    li.appendChild(top);

    const transEl = document.createElement("p");
    transEl.className = "saved-translation";
    transEl.textContent = entry.translation || "";
    li.appendChild(transEl);

    if (entry.everydayAlternative) {
      const altEl = document.createElement("p");
      altEl.className = "saved-alt";
      altEl.textContent = `Everyday: ${entry.everydayAlternative}`;
      li.appendChild(altEl);
    }

    if (Array.isArray(entry.otherMeanings) && entry.otherMeanings.length > 0) {
      const otherEl = document.createElement("p");
      otherEl.className = "saved-other-meanings";
      otherEl.textContent = `Other meanings: ${entry.otherMeanings.join(" · ")}`;
      li.appendChild(otherEl);
    }

    if (entry.sentence) {
      const sentEl = document.createElement("p");
      sentEl.className = "saved-sentence";
      sentEl.textContent = `"${entry.sentence}"`;
      li.appendChild(sentEl);
    }

    const footer = document.createElement("div");
    footer.className = "saved-footer";

    if (entry.url && isSafeHttpUrl(entry.url)) {
      const link = document.createElement("a");
      link.className = "source-link";
      link.href = entry.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = entry.title || new URL(entry.url).hostname;
      footer.appendChild(link);
    } else {
      footer.appendChild(document.createElement("span"));
    }

    const dateEl = document.createElement("span");
    dateEl.textContent = entry.createdAt
      ? new Date(entry.createdAt).toLocaleDateString()
      : "";
    footer.appendChild(dateEl);

    li.appendChild(footer);
    savedList.appendChild(li);
  }
}

async function refreshSavedEntries() {
  try {
    state.savedEntries = await vocabStore.list();
    renderSavedList();
  } catch (err) {
    console.error("Failed to load saved entries:", err);
  }
}

function applyFontSize(size, persist = false) {
  const clamped = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, size));
  state.fontSize = clamped;
  document.documentElement.style.setProperty("--base-font-size", `${clamped}px`);
  fontDecBtn.disabled = clamped <= MIN_FONT_SIZE;
  fontIncBtn.disabled = clamped >= MAX_FONT_SIZE;

  if (persist) {
    chrome.storage.local.set({ [FONT_SIZE_KEY]: clamped }).catch(() => {});
  }
}

async function loadSettings() {
  const result = await chrome.storage.local.get([SETTINGS_KEY, FONT_SIZE_KEY]);
  state.settings = {
    ...DEFAULT_SETTINGS,
    ...(result[SETTINGS_KEY] || {}),
  };
  apiKeyInput.value = state.settings.apiKey;
  nativeLangInput.value = state.settings.nativeLanguage;

  const storedFontSize = Number(result[FONT_SIZE_KEY]);
  applyFontSize(
    Number.isFinite(storedFontSize) && storedFontSize > 0
      ? storedFontSize
      : DEFAULT_FONT_SIZE
  );
}

// Event Listeners
fontDecBtn.addEventListener("click", () => {
  applyFontSize(state.fontSize - FONT_STEP, true);
});

fontIncBtn.addEventListener("click", () => {
  applyFontSize(state.fontSize + FONT_STEP, true);
});

document.addEventListener("keydown", (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) {
    return;
  }
  if (event.key === "=" || event.key === "+") {
    event.preventDefault();
    applyFontSize(state.fontSize + FONT_STEP, true);
  } else if (event.key === "-") {
    event.preventDefault();
    applyFontSize(state.fontSize - FONT_STEP, true);
  } else if (event.key === "0") {
    event.preventDefault();
    applyFontSize(DEFAULT_FONT_SIZE, true);
  }
});

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

errorSettingsBtn.addEventListener("click", () => switchTab("settings"));

saveVocabBtn.addEventListener("click", async () => {
  if (!state.currentResult) {
    return;
  }

  saveVocabBtn.disabled = true;
  saveVocabBtn.textContent = "Saving...";

  try {
    await vocabStore.save(state.currentResult);
    await refreshSavedEntries();
    saveVocabBtn.textContent = "Saved";
  } catch (err) {
    saveVocabBtn.disabled = false;
    saveVocabBtn.textContent = "Save to Vocab";
    errorMessage.textContent = err?.message || "Failed to save word.";
    errorSettingsBtn.classList.add("hidden");
    analyzeError.classList.remove("hidden");
  }
});

exportJsonBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state.savedEntries, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vocab-sidekick-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const updated = {
    apiKey: apiKeyInput.value.trim(),
    nativeLanguage: nativeLangInput.value.trim() || DEFAULT_SETTINGS.nativeLanguage,
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: updated });
  state.settings = updated;

  settingsStatus.textContent = "Settings saved.";
  setTimeout(() => {
    settingsStatus.textContent = "";
  }, 2000);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "session" && changes.pendingLookup?.newValue) {
    handleLookup(changes.pendingLookup.newValue);
  }
});

// Initialize
async function init() {
  await Promise.all([loadSettings(), refreshSavedEntries()]);

  const sessionData = await chrome.storage.session.get("pendingLookup");
  if (sessionData.pendingLookup) {
    await handleLookup(sessionData.pendingLookup);
  }
}

init();

import {
  vocabStore,
  getStorageMode,
  setStorageMode,
  supabaseAuth,
  isSupabaseConfigured,
} from "../storage/index.js";
import { analyzeWord } from "../services/gemini.js";
import {
  isDueForReview,
  computeNextReview,
  formatIntervalLabel,
} from "../services/srs.js";

const SETTINGS_KEY = "vocab_settings";
const FONT_SIZE_KEY = "vocab_font_size";
const SESSION_CARDS_KEY = "analyzeCards";
const MAX_SESSION_CARDS = 25;
const DEFAULT_FONT_SIZE = 15.5;
const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 22;
const FONT_STEP = 1.5;

const DEFAULT_SETTINGS = {
  apiKey: "",
  nativeLanguage: "German",
};

const state = {
  settings: { ...DEFAULT_SETTINGS },
  fontSize: DEFAULT_FONT_SIZE,
  activeTab: "analyze",
  lastNonSettingsTab: "analyze",
  savedEntries: [],
  expandedSavedIds: new Set(),
  analyzeCards: [],
  lastLookupTimestamp: 0,
  quiz: {
    active: false,
    deck: [],
    index: 0,
    mode: "recall",
    revealed: false,
    correct: 0,
    missed: [],
  },
};

// DOM elements
const greetingTextEl = document.getElementById("greeting-text");
const fontDecBtn = document.getElementById("font-dec-btn");
const fontIncBtn = document.getElementById("font-inc-btn");
const settingsToggleBtn = document.getElementById("settings-toggle-btn");
const tabButtons = document.querySelectorAll(".tab-btn");
const tabPanels = {
  analyze: document.getElementById("panel-analyze"),
  saved: document.getElementById("panel-saved"),
  quiz: document.getElementById("panel-quiz"),
  settings: document.getElementById("panel-settings"),
};

const quizEmpty = document.getElementById("quiz-empty");
const quizSetup = document.getElementById("quiz-setup");
const quizAvailableText = document.getElementById("quiz-available-text");
const quizCountSelect = document.getElementById("quiz-count-select");
const quizModeSelect = document.getElementById("quiz-mode-select");
const quizStartBtn = document.getElementById("quiz-start-btn");
const quizActive = document.getElementById("quiz-active");
const quizProgressText = document.getElementById("quiz-progress-text");
const quizScoreText = document.getElementById("quiz-score-text");
const quizProgressBar = document.getElementById("quiz-progress-bar");
const quizPromptArea = document.getElementById("quiz-prompt-area");
const quizClozeInputRow = document.getElementById("quiz-cloze-input-row");
const quizAnswerInput = document.getElementById("quiz-answer-input");
const quizCheckBtn = document.getElementById("quiz-check-btn");
const quizFeedback = document.getElementById("quiz-feedback");
const quizAnswerArea = document.getElementById("quiz-answer-area");
const quizRevealBtn = document.getElementById("quiz-reveal-btn");
const quizGradeActions = document.getElementById("quiz-grade-actions");
const quizAgainBtn = document.getElementById("quiz-again-btn");
const quizGoodBtn = document.getElementById("quiz-good-btn");
const quizEasyBtn = document.getElementById("quiz-easy-btn");
const quizAgainHint = document.getElementById("quiz-again-hint");
const quizGoodHint = document.getElementById("quiz-good-hint");
const quizEasyHint = document.getElementById("quiz-easy-hint");
const quizSummary = document.getElementById("quiz-summary");
const quizFinalScore = document.getElementById("quiz-final-score");
const quizMissedSection = document.getElementById("quiz-missed-section");
const quizMissedList = document.getElementById("quiz-missed-list");
const quizRetryMissedBtn = document.getElementById("quiz-retry-missed-btn");
const quizRestartBtn = document.getElementById("quiz-restart-btn");

const savedCountBadge = document.getElementById("saved-count");
const savedSummary = document.getElementById("saved-summary");
const savedEmpty = document.getElementById("saved-empty");
const savedList = document.getElementById("saved-list");
const exportJsonBtn = document.getElementById("export-json-btn");

const analyzeToolbar = document.getElementById("analyze-toolbar");
const analyzeSummary = document.getElementById("analyze-summary");
const clearAnalyzeBtn = document.getElementById("clear-analyze-btn");
const analyzeEmpty = document.getElementById("analyze-empty");
const analyzeList = document.getElementById("analyze-list");

const settingsForm = document.getElementById("settings-form");
const apiKeyInput = document.getElementById("api-key-input");
const nativeLangInput = document.getElementById("native-lang-input");
const settingsStatus = document.getElementById("settings-status");

const modeLocalBtn = document.getElementById("mode-local-btn");
const modeCloudBtn = document.getElementById("mode-cloud-btn");
const modeHelpText = document.getElementById("mode-help-text");
const cloudAuthSection = document.getElementById("cloud-auth-section");
const cloudPlaceholderNote = document.getElementById("cloud-placeholder-note");
const cloudAuthForm = document.getElementById("cloud-auth-form");
const cloudEmailInput = document.getElementById("cloud-email-input");
const cloudPasswordInput = document.getElementById("cloud-password-input");
const cloudSignupBtn = document.getElementById("cloud-signup-btn");
const cloudConnectedBox = document.getElementById("cloud-connected-box");
const cloudUserEmail = document.getElementById("cloud-user-email");
const cloudSyncBtn = document.getElementById("cloud-sync-btn");
const cloudSignoutBtn = document.getElementById("cloud-signout-btn");
const cloudAuthStatus = document.getElementById("cloud-auth-status");

function switchTab(tabName) {
  state.activeTab = tabName;
  if (tabName !== "settings") {
    state.lastNonSettingsTab = tabName;
  }

  tabButtons.forEach((btn) => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  const isSettings = tabName === "settings";
  settingsToggleBtn.classList.toggle("active", isSettings);
  settingsToggleBtn.setAttribute("aria-pressed", String(isSettings));

  Object.entries(tabPanels).forEach(([name, panel]) => {
    panel.classList.toggle("active", name === tabName);
  });

  if (tabName === "quiz" && !state.quiz.active) {
    syncQuizSetupView();
  }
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

function persistAnalyzeCards() {
  const toStore = state.analyzeCards
    .filter((card) => card.status === "ready")
    .slice(0, MAX_SESSION_CARDS);
  chrome.storage.session.set({ [SESSION_CARDS_KEY]: toStore }).catch(() => {});
}

function removeAnalyzeCard(cardId) {
  state.analyzeCards = state.analyzeCards.filter((card) => card.id !== cardId);
  persistAnalyzeCards();
  renderAnalyzeList();
}

function createField(labelText) {
  const div = document.createElement("div");
  div.className = "field";
  const label = document.createElement("span");
  label.className = "field-label";
  label.textContent = labelText;
  div.appendChild(label);
  return div;
}

function appendWordDetailFields(container, data) {
  const {
    word,
    sentence,
    url,
    title,
    nativeLanguage,
    translation,
    everydayAlternative,
    nuance,
    otherMeanings,
    relevantExcerpt,
    sentenceTranslation,
  } = data;

  const transField = createField(
    `Translation (${nativeLanguage || state.settings.nativeLanguage})`
  );
  const transText = document.createElement("p");
  transText.className = "translation-text";
  transText.textContent = translation || "";
  transField.appendChild(transText);
  container.appendChild(transField);

  const excerptText = (relevantExcerpt || sentence || "").trim();
  if (excerptText || sentenceTranslation) {
    const contextField = createField("In context");
    const pair = document.createElement("div");
    pair.className = "context-pair";

    if (excerptText) {
      const enEl = document.createElement("p");
      enEl.className = "context-en";
      renderHighlightedSentence(enEl, excerptText, word || "");
      pair.appendChild(enEl);
    }

    if (sentenceTranslation) {
      const deEl = document.createElement("p");
      deEl.className = "context-de";
      deEl.textContent = sentenceTranslation;
      pair.appendChild(deEl);
    }

    contextField.appendChild(pair);
    container.appendChild(contextField);
  }

  const alt = (everydayAlternative || "").trim();
  if (alt && alt.toLowerCase() !== (word || "").toLowerCase()) {
    const altField = createField("Everyday alternative");
    const altText = document.createElement("p");
    altText.className = "alt-text";
    altText.textContent = alt;
    altField.appendChild(altText);
    container.appendChild(altField);
  }

  if (nuance) {
    const nuanceField = createField("Nuance");
    const nuanceText = document.createElement("p");
    nuanceText.className = "body-text";
    nuanceText.textContent = nuance;
    nuanceField.appendChild(nuanceText);
    container.appendChild(nuanceField);
  }

  const meanings = Array.isArray(otherMeanings) ? otherMeanings : [];
  if (meanings.length > 0) {
    const otherField = createField("Other meanings");
    const ul = document.createElement("ul");
    ul.className = "other-meanings-list";
    for (const meaning of meanings) {
      const li = document.createElement("li");
      li.textContent = meaning;
      ul.appendChild(li);
    }
    otherField.appendChild(ul);
    container.appendChild(otherField);
  }

  if (url && isSafeHttpUrl(url)) {
    const sourceWrap = document.createElement("div");
    sourceWrap.className = "field";
    const link = document.createElement("a");
    link.className = "source-link";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = title || url;
    sourceWrap.appendChild(link);
    container.appendChild(sourceWrap);
  }
}

function buildAnalyzeCardElement(card) {
  const article = document.createElement("article");
  article.className = "card";

  const header = document.createElement("div");
  header.className = "card-header";

  const topRow = document.createElement("div");
  topRow.className = "card-top-row";

  const heading = document.createElement("h2");
  heading.className = "word-heading";
  heading.textContent = card.lookup.word;

  const dismissBtn = document.createElement("button");
  dismissBtn.type = "button";
  dismissBtn.className = "dismiss-btn";
  dismissBtn.title = "Dismiss card";
  dismissBtn.setAttribute("aria-label", `Dismiss ${card.lookup.word}`);
  dismissBtn.textContent = "×";
  dismissBtn.addEventListener("click", () => removeAnalyzeCard(card.id));

  topRow.appendChild(heading);
  topRow.appendChild(dismissBtn);
  header.appendChild(topRow);

  if (card.status === "loading") {
    article.appendChild(header);
    const loading = document.createElement("div");
    loading.className = "card-loading";
    const spinner = document.createElement("div");
    spinner.className = "spinner";
    spinner.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.textContent = `Analyzing "${card.lookup.word}"...`;
    loading.appendChild(spinner);
    loading.appendChild(text);
    article.appendChild(loading);
    return article;
  }

  if (card.status === "error") {
    article.appendChild(header);
    const errBox = document.createElement("div");
    errBox.className = "error-box";
    errBox.setAttribute("role", "alert");
    const msg = document.createElement("p");
    msg.textContent = card.error || "Failed to analyze word.";
    errBox.appendChild(msg);

    if ((card.error || "").toLowerCase().includes("api key")) {
      const settingsBtn = document.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.className = "btn btn-secondary";
      settingsBtn.textContent = "Open Settings";
      settingsBtn.addEventListener("click", () => switchTab("settings"));
      errBox.appendChild(settingsBtn);
    }
    article.appendChild(errBox);
    return article;
  }

  const { analysis, lookup } = card;

  const badges = document.createElement("div");
  badges.className = "badges";
  const natBadge = document.createElement("span");
  if (analysis.naturalInConvo) {
    natBadge.textContent = "Natural in conversation";
    natBadge.className = "pill pill-natural";
  } else {
    natBadge.textContent = "Formal / Journalistic";
    natBadge.className = "pill pill-formal";
  }
  const regBadge = document.createElement("span");
  regBadge.className = "pill pill-neutral";
  regBadge.textContent = analysis.register || "neutral";
  badges.appendChild(natBadge);
  badges.appendChild(regBadge);
  header.appendChild(badges);
  article.appendChild(header);

  appendWordDetailFields(article, {
    word: lookup.word,
    sentence: lookup.sentence,
    url: lookup.url,
    title: lookup.title,
    nativeLanguage: card.nativeLanguage || state.settings.nativeLanguage,
    ...analysis,
  });

  const actions = document.createElement("div");
  actions.className = "card-actions";
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn btn-primary";
  saveBtn.disabled = Boolean(card.saved);
  saveBtn.textContent = card.saved ? "Saved" : "Save to Vocab";

  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";
    try {
      await vocabStore.save({
        word: lookup.word,
        sentence: lookup.sentence,
        url: lookup.url || "",
        title: lookup.title || "",
        nativeLanguage: card.nativeLanguage || state.settings.nativeLanguage,
        ...analysis,
      });
      await refreshSavedEntries();
      removeAnalyzeCard(card.id);
    } catch (err) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save to Vocab";
      console.error("Failed to save word:", err);
    }
  });

  actions.appendChild(saveBtn);
  article.appendChild(actions);

  return article;
}

function renderAnalyzeList() {
  const count = state.analyzeCards.length;
  analyzeToolbar.classList.toggle("hidden", count === 0);
  analyzeEmpty.classList.toggle("hidden", count > 0);
  analyzeSummary.textContent = `${count} ${count === 1 ? "word" : "words"}`;
  analyzeList.textContent = "";

  for (const card of state.analyzeCards) {
    analyzeList.appendChild(buildAnalyzeCardElement(card));
  }
}

async function handleLookup(lookup) {
  if (!lookup || !lookup.word) {
    return;
  }

  if (lookup.timestamp && lookup.timestamp === state.lastLookupTimestamp) {
    return;
  }
  state.lastLookupTimestamp = lookup.timestamp || Date.now();

  const card = {
    id: crypto.randomUUID(),
    status: "loading",
    lookup: {
      word: lookup.word,
      sentence: lookup.sentence || lookup.word,
      url: lookup.url || "",
      title: lookup.title || "",
    },
    nativeLanguage: state.settings.nativeLanguage,
    analysis: null,
    error: null,
    saved: false,
  };

  state.analyzeCards.unshift(card);
  switchTab("analyze");
  renderAnalyzeList();

  chrome.storage.session.remove("pendingLookup").catch(() => {});

  try {
    const analysis = await analyzeWord({
      word: card.lookup.word,
      sentence: card.lookup.sentence,
      apiKey: state.settings.apiKey,
      nativeLanguage: card.nativeLanguage,
    });
    card.status = "ready";
    card.analysis = analysis;
    persistAnalyzeCards();
  } catch (err) {
    card.status = "error";
    card.error = err?.message || "Failed to analyze word.";
  }

  renderAnalyzeList();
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
    const isExpanded = state.expandedSavedIds.has(entry.id);
    const li = document.createElement("li");
    li.className = "saved-item";

    const top = document.createElement("div");
    top.className = "saved-item-top";

    const left = document.createElement("div");

    const titleRow = document.createElement("div");
    titleRow.className = "saved-item-title-row";
    const chevron = document.createElement("span");
    chevron.className = "saved-chevron";
    chevron.textContent = isExpanded ? "▾" : "▸";
    const wordEl = document.createElement("h3");
    wordEl.className = "saved-word";
    wordEl.textContent = entry.word;
    titleRow.appendChild(chevron);
    titleRow.appendChild(wordEl);

    const badges = document.createElement("div");
    badges.className = "badges";
    const natPill = document.createElement("span");
    natPill.className = entry.naturalInConvo
      ? "pill pill-natural"
      : "pill pill-formal";
    natPill.textContent = entry.naturalInConvo
      ? "Natural in conversation"
      : "Formal / Journalistic";
    badges.appendChild(natPill);

    if (entry.register) {
      const regPill = document.createElement("span");
      regPill.className = "pill pill-neutral";
      regPill.textContent = entry.register;
      badges.appendChild(regPill);
    }

    left.appendChild(titleRow);
    left.appendChild(badges);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn btn-danger-ghost";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", async (event) => {
      event.stopPropagation();
      state.expandedSavedIds.delete(entry.id);
      await vocabStore.remove(entry.id);
      await refreshSavedEntries();
    });

    top.appendChild(left);
    top.appendChild(deleteBtn);
    li.appendChild(top);

    if (!isExpanded) {
      const transEl = document.createElement("p");
      transEl.className = "saved-translation";
      transEl.textContent = entry.translation || "";
      li.appendChild(transEl);
    } else {
      const details = document.createElement("div");
      details.className = "saved-details";
      appendWordDetailFields(details, entry);

      if (entry.createdAt) {
        const footer = document.createElement("div");
        footer.className = "saved-footer";
        const dateEl = document.createElement("span");
        dateEl.textContent = `Saved ${new Date(entry.createdAt).toLocaleDateString()}`;
        footer.appendChild(dateEl);
        details.appendChild(footer);
      }

      li.appendChild(details);
    }

    li.addEventListener("click", (event) => {
      if (event.target.closest("a, button")) {
        return;
      }
      if (state.expandedSavedIds.has(entry.id)) {
        state.expandedSavedIds.delete(entry.id);
      } else {
        state.expandedSavedIds.add(entry.id);
      }
      renderSavedList();
    });

    savedList.appendChild(li);
  }
}

async function refreshSavedEntries() {
  try {
    state.savedEntries = await vocabStore.list();
    renderSavedList();
    if (!state.quiz.active) {
      syncQuizSetupView();
    }
  } catch (err) {
    console.error("Failed to load saved entries:", err);
  }
}

// Quiz
function shuffleArray(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function showQuizScreen(screen) {
  quizEmpty.classList.toggle("hidden", screen !== "empty");
  quizSetup.classList.toggle("hidden", screen !== "setup");
  quizActive.classList.toggle("hidden", screen !== "active");
  quizSummary.classList.toggle("hidden", screen !== "summary");
}

function syncQuizSetupView() {
  const total = state.savedEntries.length;
  if (total === 0) {
    showQuizScreen("empty");
    return;
  }
  const dueCount = state.savedEntries.filter(isDueForReview).length;
  quizAvailableText.textContent = `${dueCount} due today · ${total} saved ${
    total === 1 ? "word" : "words"
  } total.`;
  showQuizScreen("setup");
}

function maskWordInSentence(sentence, word) {
  if (!sentence || !word) {
    return sentence || "_____";
  }
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "ig");
  return regex.test(sentence) ? sentence.replace(regex, "_____") : `${sentence} (_____)`;
}

function startQuiz(entries, mode) {
  if (!entries.length) {
    syncQuizSetupView();
    return;
  }
  state.quiz = {
    active: true,
    deck: shuffleArray(entries),
    index: 0,
    mode,
    revealed: false,
    correct: 0,
    missed: [],
  };
  showQuizScreen("active");
  renderQuizCard();
}

function renderQuizCard() {
  const { deck, index, mode, correct, missed } = state.quiz;
  const entry = deck[index];
  if (!entry) {
    renderQuizSummary();
    return;
  }

  state.quiz.revealed = false;
  quizProgressText.textContent = `Card ${index + 1} of ${deck.length}`;
  quizScoreText.textContent = `${correct} ✓ · ${missed.length} ✗`;
  quizProgressBar.style.width = `${(index / deck.length) * 100}%`;

  quizPromptArea.textContent = "";
  quizAnswerArea.textContent = "";
  quizAnswerArea.classList.add("hidden");
  quizFeedback.textContent = "";
  quizFeedback.className = "quiz-feedback hidden";
  quizRevealBtn.classList.remove("hidden");
  quizGradeActions.classList.add("hidden");

  if (mode === "cloze") {
    const label = document.createElement("span");
    label.className = "field-label";
    label.textContent = "Fill in the missing English word";
    quizPromptArea.appendChild(label);

    const quote = document.createElement("blockquote");
    quote.className = "sentence-quote";
    quote.textContent = maskWordInSentence(entry.sentence, entry.word);
    quizPromptArea.appendChild(quote);

    if (entry.translation) {
      const hint = document.createElement("p");
      hint.className = "translation-text";
      hint.textContent = `Meaning: ${entry.translation}`;
      quizPromptArea.appendChild(hint);
    }

    quizAnswerInput.value = "";
    quizClozeInputRow.classList.remove("hidden");
    quizAnswerInput.focus();
  } else {
    quizClozeInputRow.classList.add("hidden");

    const label = document.createElement("span");
    label.className = "field-label";
    label.textContent = "What does this mean in context?";
    quizPromptArea.appendChild(label);

    const heading = document.createElement("h2");
    heading.className = "word-heading";
    heading.textContent = entry.word;
    quizPromptArea.appendChild(heading);

    if (entry.sentence) {
      const quote = document.createElement("blockquote");
      quote.className = "sentence-quote";
      renderHighlightedSentence(quote, entry.sentence, entry.word);
      quizPromptArea.appendChild(quote);
    }
  }
}

function revealQuizAnswer() {
  if (state.quiz.revealed) {
    return;
  }
  const entry = state.quiz.deck[state.quiz.index];
  if (!entry) {
    return;
  }

  state.quiz.revealed = true;
  quizAnswerArea.textContent = "";

  if (state.quiz.mode === "cloze") {
    const wordField = createField("Word");
    const wordText = document.createElement("p");
    wordText.className = "word-heading";
    wordText.textContent = entry.word;
    wordField.appendChild(wordText);
    quizAnswerArea.appendChild(wordField);
  }

  const transField = createField("Translation");
  const transText = document.createElement("p");
  transText.className = "translation-text";
  transText.textContent = entry.translation || "—";
  transField.appendChild(transText);
  quizAnswerArea.appendChild(transField);

  if (entry.everydayAlternative) {
    const altField = createField("Everyday alternative");
    const altText = document.createElement("p");
    altText.className = "alt-text";
    altText.textContent = entry.everydayAlternative;
    altField.appendChild(altText);
    quizAnswerArea.appendChild(altField);
  }

  if (entry.nuance) {
    const nuanceField = createField("Nuance");
    const nuanceText = document.createElement("p");
    nuanceText.className = "body-text";
    nuanceText.textContent = entry.nuance;
    nuanceField.appendChild(nuanceText);
    quizAnswerArea.appendChild(nuanceField);
  }

  if (entry.sentenceTranslation) {
    const sentTrans = document.createElement("p");
    sentTrans.className = "sentence-translation";
    sentTrans.textContent = `DE: ${entry.sentenceTranslation}`;
    quizAnswerArea.appendChild(sentTrans);
  }

  quizAgainHint.textContent = formatIntervalLabel(computeNextReview(entry, "again").srsInterval);
  quizGoodHint.textContent = formatIntervalLabel(computeNextReview(entry, "good").srsInterval);
  quizEasyHint.textContent = formatIntervalLabel(computeNextReview(entry, "easy").srsInterval);

  quizAnswerArea.classList.remove("hidden");
  quizRevealBtn.classList.add("hidden");
  quizGradeActions.classList.remove("hidden");
}

function checkClozeInput() {
  const entry = state.quiz.deck[state.quiz.index];
  if (!entry) {
    return;
  }
  const guess = quizAnswerInput.value.trim().toLowerCase();
  const target = (entry.word || "").trim().toLowerCase();

  if (!guess) {
    revealQuizAnswer();
    return;
  }

  if (guess === target) {
    quizFeedback.textContent = `Exact match: "${entry.word}"`;
    quizFeedback.className = "quiz-feedback correct";
  } else {
    quizFeedback.textContent = `You typed "${quizAnswerInput.value.trim()}" — answer is "${entry.word}"`;
    quizFeedback.className = "quiz-feedback incorrect";
  }
  revealQuizAnswer();
}

async function gradeQuizCard(rating) {
  const entry = state.quiz.deck[state.quiz.index];
  if (!entry) {
    return;
  }

  const srsPatch = computeNextReview(entry, rating);
  Object.assign(entry, srsPatch);

  if (rating === "again") {
    state.quiz.missed.push(entry);
  } else {
    state.quiz.correct += 1;
  }

  if (entry.id) {
    try {
      await vocabStore.update(entry.id, srsPatch);
    } catch {
      // Keep session moving even if offline/sync fails temporarily.
    }
  }

  state.quiz.index += 1;
  if (state.quiz.index >= state.quiz.deck.length) {
    renderQuizSummary();
  } else {
    renderQuizCard();
  }
}

function renderQuizSummary() {
  const { deck, correct, missed } = state.quiz;
  state.quiz.active = false;
  quizProgressBar.style.width = "100%";

  const pct = deck.length ? Math.round((correct / deck.length) * 100) : 0;
  quizFinalScore.textContent = `${correct} / ${deck.length} (${pct}%)`;

  quizMissedList.textContent = "";
  if (missed.length > 0) {
    for (const entry of missed) {
      const li = document.createElement("li");
      li.textContent = `${entry.word} — ${entry.translation || ""}`;
      quizMissedList.appendChild(li);
    }
    quizMissedSection.classList.remove("hidden");
    quizRetryMissedBtn.classList.remove("hidden");
  } else {
    quizMissedSection.classList.add("hidden");
    quizRetryMissedBtn.classList.add("hidden");
  }

  showQuizScreen("summary");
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

settingsToggleBtn.addEventListener("click", () => {
  if (state.activeTab === "settings") {
    switchTab(state.lastNonSettingsTab || "analyze");
  } else {
    switchTab("settings");
  }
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

clearAnalyzeBtn.addEventListener("click", () => {
  state.analyzeCards = [];
  persistAnalyzeCards();
  renderAnalyzeList();
});

function setCloudStatus(text, isError = false) {
  cloudAuthStatus.textContent = text;
  cloudAuthStatus.classList.toggle("error", Boolean(isError));
}

async function syncStorageSettingsUI() {
  const mode = await getStorageMode();
  const isCloud = mode === "cloud";

  modeLocalBtn.classList.toggle("active", !isCloud);
  modeCloudBtn.classList.toggle("active", isCloud);
  cloudAuthSection.classList.toggle("hidden", !isCloud);

  if (!isCloud) {
    modeHelpText.textContent = "Saved locally in Chrome. No account required.";
    return;
  }

  modeHelpText.textContent =
    "Synced to your Supabase account so you can study on your phone.";

  const configured = isSupabaseConfigured();
  cloudPlaceholderNote.classList.toggle("hidden", configured);

  if (!configured) {
    cloudAuthForm.classList.add("hidden");
    cloudConnectedBox.classList.add("hidden");
    return;
  }

  const session = await supabaseAuth.getStoredSession();
  const isSignedIn = Boolean(session?.access_token);
  cloudAuthForm.classList.toggle("hidden", isSignedIn);
  cloudConnectedBox.classList.toggle("hidden", !isSignedIn);

  if (isSignedIn) {
    cloudUserEmail.textContent = `Signed in as ${session.user?.email || "your account"}`;
  }
}

async function selectStorageMode(mode) {
  await setStorageMode(mode);
  setCloudStatus("");
  await syncStorageSettingsUI();
  try {
    await refreshSavedEntries();
  } catch (err) {
    setCloudStatus(err.message || "Sign in to load cloud vocabulary.", true);
  }
}

modeLocalBtn.addEventListener("click", () => selectStorageMode("local"));
modeCloudBtn.addEventListener("click", () => selectStorageMode("cloud"));

cloudAuthForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setCloudStatus("Signing in...");
  try {
    await supabaseAuth.signIn(
      cloudEmailInput.value.trim(),
      cloudPasswordInput.value
    );
    cloudPasswordInput.value = "";
    setCloudStatus("Signed in and synced.");
    await syncStorageSettingsUI();
    await refreshSavedEntries();
  } catch (err) {
    setCloudStatus(err.message || "Sign in failed.", true);
  }
});

cloudSignupBtn.addEventListener("click", async () => {
  const email = cloudEmailInput.value.trim();
  const password = cloudPasswordInput.value;
  if (!email || !password) {
    setCloudStatus("Enter email and password first.", true);
    return;
  }
  setCloudStatus("Creating account...");
  try {
    const res = await supabaseAuth.signUp(email, password);
    cloudPasswordInput.value = "";
    if (res?.session?.access_token) {
      setCloudStatus("Account created & signed in.");
      await syncStorageSettingsUI();
      await refreshSavedEntries();
    } else {
      setCloudStatus("Account created! Confirm your email, then sign in.");
    }
  } catch (err) {
    setCloudStatus(err.message || "Sign up failed.", true);
  }
});

cloudSyncBtn.addEventListener("click", async () => {
  setCloudStatus("Syncing...");
  try {
    await refreshSavedEntries();
    setCloudStatus("Synced.");
  } catch (err) {
    setCloudStatus(err.message || "Sync failed.", true);
  }
});

cloudSignoutBtn.addEventListener("click", async () => {
  await supabaseAuth.signOut();
  setCloudStatus("Signed out.");
  await syncStorageSettingsUI();
  state.savedEntries = [];
  renderSavedList();
});

quizStartBtn.addEventListener("click", () => {
  const countVal = quizCountSelect.value;
  let pool;
  if (countVal === "due") {
    pool = state.savedEntries.filter(isDueForReview);
    if (pool.length === 0) {
      quizAvailableText.textContent =
        "All caught up for today! Choose 'Most recent' or 'All' for extra practice.";
      return;
    }
  } else if (countVal === "all") {
    pool = state.savedEntries;
  } else {
    pool = state.savedEntries.slice(0, Number(countVal));
  }
  startQuiz(pool, quizModeSelect.value);
});

quizRevealBtn.addEventListener("click", revealQuizAnswer);
quizCheckBtn.addEventListener("click", checkClozeInput);
quizAnswerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    checkClozeInput();
  }
});
quizAgainBtn.addEventListener("click", () => gradeQuizCard("again"));
quizGoodBtn.addEventListener("click", () => gradeQuizCard("good"));
quizEasyBtn.addEventListener("click", () => gradeQuizCard("easy"));
quizRetryMissedBtn.addEventListener("click", () => {
  startQuiz(state.quiz.missed, state.quiz.mode);
});
quizRestartBtn.addEventListener("click", syncQuizSetupView);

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
function extractFirstNameFromEmail(email) {
  if (!email || typeof email !== "string") return "";
  const localPart = email.split("@")[0] || "";
  const firstToken = localPart
    .split(/[._\-+\d]+/)
    .find((part) => part.length >= 2 && /^[a-zA-Z]+$/.test(part));
  if (!firstToken) return "";
  return firstToken.charAt(0).toUpperCase() + firstToken.slice(1).toLowerCase();
}

async function loadGreeting() {
  if (!greetingTextEl) return;
  try {
    const userInfo = await new Promise((resolve) => {
      if (!chrome.identity?.getProfileUserInfo) {
        resolve(null);
        return;
      }
      chrome.identity.getProfileUserInfo({ accountStatus: "ANY" }, (info) => {
        if (chrome.runtime.lastError) {
          resolve(null);
        } else {
          resolve(info || null);
        }
      });
    });
    const firstName = extractFirstNameFromEmail(userInfo?.email);
    greetingTextEl.textContent = firstName ? `Hello ${firstName}` : "Hello";
  } catch {
    greetingTextEl.textContent = "Hello";
  }
}

async function init() {
  await Promise.all([loadSettings(), syncStorageSettingsUI(), loadGreeting()]);
  try {
    await refreshSavedEntries();
  } catch {
    // Cloud mode may be selected while signed out; Settings shows sign-in prompt.
  }

  const sessionData = await chrome.storage.session.get([
    "pendingLookup",
    SESSION_CARDS_KEY,
  ]);

  if (Array.isArray(sessionData[SESSION_CARDS_KEY])) {
    state.analyzeCards = sessionData[SESSION_CARDS_KEY];
    renderAnalyzeList();
  }

  if (sessionData.pendingLookup) {
    await handleLookup(sessionData.pendingLookup);
  }
}

init();

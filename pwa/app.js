import { isSupabaseConfigured } from "./config.js";
import {
  getStoredSession,
  listVocab,
  removeVocab,
  updateVocab,
  signInWithPassword,
  signOut,
  signUpWithPassword,
} from "./supabase.js";
import {
  isDueForReview,
  computeNextReview,
  formatIntervalLabel,
} from "./srs.js";

const state = {
  entries: [],
  mode: "demo",
  activeView: "study",
  searchQuery: "",
  expandedIds: new Set(),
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

// Elements
const greetingEl = document.getElementById("pwa-greeting");
const syncBtn = document.getElementById("sync-btn");
const syncDot = document.getElementById("sync-dot");
const syncLabel = document.getElementById("sync-label");
const navButtons = document.querySelectorAll(".nav-btn");
const navVocabCount = document.getElementById("nav-vocab-count");
const views = {
  study: document.getElementById("view-study"),
  vocab: document.getElementById("view-vocab"),
  account: document.getElementById("view-account"),
};

// Study elements
const studyEmpty = document.getElementById("study-empty");
const studyEmptyHint = document.getElementById("study-empty-hint");
const studySetup = document.getElementById("study-setup");
const studyAvailableText = document.getElementById("study-available-text");
const studyCountSelect = document.getElementById("study-count-select");
const studyModeSelect = document.getElementById("study-mode-select");
const studyStartBtn = document.getElementById("study-start-btn");
const studyActive = document.getElementById("study-active");
const studyProgressText = document.getElementById("study-progress-text");
const studyScoreText = document.getElementById("study-score-text");
const studyProgressBar = document.getElementById("study-progress-bar");
const studyPromptArea = document.getElementById("study-prompt-area");
const studyClozeRow = document.getElementById("study-cloze-row");
const studyAnswerInput = document.getElementById("study-answer-input");
const studyCheckBtn = document.getElementById("study-check-btn");
const studyFeedback = document.getElementById("study-feedback");
const studyAnswerArea = document.getElementById("study-answer-area");
const studyRevealBtn = document.getElementById("study-reveal-btn");
const studyGradeActions = document.getElementById("study-grade-actions");
const studyAgainBtn = document.getElementById("study-again-btn");
const studyGoodBtn = document.getElementById("study-good-btn");
const studyEasyBtn = document.getElementById("study-easy-btn");
const studyAgainHint = document.getElementById("study-again-hint");
const studyGoodHint = document.getElementById("study-good-hint");
const studyEasyHint = document.getElementById("study-easy-hint");
const studySummary = document.getElementById("study-summary");
const studyFinalScore = document.getElementById("study-final-score");
const studyMissedSection = document.getElementById("study-missed-section");
const studyMissedList = document.getElementById("study-missed-list");
const studyRetryBtn = document.getElementById("study-retry-btn");
const studyRestartBtn = document.getElementById("study-restart-btn");

// Vocab elements
const vocabSearch = document.getElementById("vocab-search");
const vocabEmpty = document.getElementById("vocab-empty");
const vocabList = document.getElementById("vocab-list");

// Account elements
const placeholderBanner = document.getElementById("supabase-placeholder-banner");
const accountSignedOut = document.getElementById("account-signed-out");
const accountSignedIn = document.getElementById("account-signed-in");
const accountEmailEl = document.getElementById("account-email");
const authForm = document.getElementById("auth-form");
const authEmailInput = document.getElementById("auth-email");
const authPasswordInput = document.getElementById("auth-password");
const authSignupBtn = document.getElementById("auth-signup-btn");
const authStatus = document.getElementById("auth-status");
const accountRefreshBtn = document.getElementById("account-refresh-btn");
const accountSignoutBtn = document.getElementById("account-signout-btn");

function extractFirstNameFromEmail(email) {
  if (!email || typeof email !== "string") return "";
  const localPart = email.split("@")[0] || "";
  const firstToken = localPart
    .split(/[._\-+\d]+/)
    .find((part) => part.length >= 2 && /^[a-zA-Z]+$/.test(part));
  if (!firstToken) return "";
  return firstToken.charAt(0).toUpperCase() + firstToken.slice(1).toLowerCase();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function renderHighlightedSentence(container, sentence, word) {
  container.textContent = "";
  if (!sentence) return;
  if (!word) {
    container.textContent = sentence;
    return;
  }
  const regex = new RegExp(`(${escapeRegExp(word)})`, "gi");
  const parts = sentence.split(regex);
  for (const part of parts) {
    if (part.toLowerCase() === word.toLowerCase()) {
      const mark = document.createElement("mark");
      mark.textContent = part;
      container.appendChild(mark);
    } else {
      container.appendChild(document.createTextNode(part));
    }
  }
}

function appendWordDetailFields(container, entry) {
  const transField = document.createElement("div");
  transField.className = "field";
  const transLabel = document.createElement("span");
  transLabel.className = "field-label";
  transLabel.textContent = "Translation";
  const transText = document.createElement("p");
  transText.className = "translation-text";
  transText.textContent = entry.translation || "—";
  transField.append(transLabel, transText);
  container.appendChild(transField);

  const excerpt = entry.relevantExcerpt || entry.sentence || "";
  if (excerpt || entry.sentenceTranslation) {
    const ctxField = document.createElement("div");
    ctxField.className = "field";
    const ctxLabel = document.createElement("span");
    ctxLabel.className = "field-label";
    ctxLabel.textContent = "In context";
    const pair = document.createElement("div");
    pair.className = "context-pair";

    if (excerpt) {
      const en = document.createElement("p");
      en.className = "context-en";
      renderHighlightedSentence(en, excerpt, entry.word);
      pair.appendChild(en);
    }
    if (entry.sentenceTranslation) {
      const de = document.createElement("p");
      de.className = "context-de";
      de.textContent = `DE: ${entry.sentenceTranslation}`;
      pair.appendChild(de);
    }
    ctxField.append(ctxLabel, pair);

    if (entry.url && isSafeHttpUrl(entry.url)) {
      const link = document.createElement("a");
      link.className = "source-link";
      link.href = entry.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = entry.title || entry.url;
      ctxField.appendChild(link);
    }
    container.appendChild(ctxField);
  }

  if (entry.everydayAlternative) {
    const altField = document.createElement("div");
    altField.className = "field";
    const altLabel = document.createElement("span");
    altLabel.className = "field-label";
    altLabel.textContent = "Everyday alternative";
    const altText = document.createElement("p");
    altText.className = "alt-text";
    altText.textContent = entry.everydayAlternative;
    altField.append(altLabel, altText);
    container.appendChild(altField);
  }

  if (entry.nuance) {
    const nuanceField = document.createElement("div");
    nuanceField.className = "field";
    const nuanceLabel = document.createElement("span");
    nuanceLabel.className = "field-label";
    nuanceLabel.textContent = "Nuance";
    const nuanceText = document.createElement("p");
    nuanceText.className = "body-text";
    nuanceText.textContent = entry.nuance;
    nuanceField.append(nuanceLabel, nuanceText);
    container.appendChild(nuanceField);
  }

  if (Array.isArray(entry.otherMeanings) && entry.otherMeanings.length > 0) {
    const otherField = document.createElement("div");
    otherField.className = "field";
    const otherLabel = document.createElement("span");
    otherLabel.className = "field-label";
    otherLabel.textContent = "Other meanings";
    const ul = document.createElement("ul");
    ul.className = "other-meanings-list";
    for (const m of entry.otherMeanings) {
      const li = document.createElement("li");
      li.textContent = m;
      ul.appendChild(li);
    }
    otherField.append(otherLabel, ul);
    container.appendChild(otherField);
  }
}

function switchView(name) {
  state.activeView = name;
  for (const btn of navButtons) {
    btn.classList.toggle("active", btn.dataset.view === name);
  }
  for (const [key, section] of Object.entries(views)) {
    section.classList.toggle("active", key === name);
  }
  if (name === "study" && !state.quiz.active) {
    renderStudySetup();
  }
}

function updateHeaderAndAccount() {
  const configured = isSupabaseConfigured();
  const session = getStoredSession();
  const email = session?.user?.email || "";
  const firstName = extractFirstNameFromEmail(email);

  greetingEl.textContent = firstName ? `Hello ${firstName}` : "Hello";
  placeholderBanner.classList.toggle("hidden", configured);

  if (configured && session) {
    syncDot.classList.add("synced");
    syncLabel.textContent = "Synced";
    accountSignedOut.classList.add("hidden");
    accountSignedIn.classList.remove("hidden");
    accountEmailEl.textContent = email || "Signed in";
  } else if (configured) {
    syncDot.classList.remove("synced");
    syncLabel.textContent = "Sign in";
    accountSignedOut.classList.remove("hidden");
    accountSignedIn.classList.add("hidden");
  } else {
    syncDot.classList.remove("synced");
    syncLabel.textContent = "Demo";
    accountSignedOut.classList.remove("hidden");
    accountSignedIn.classList.add("hidden");
  }
}

async function refreshVocab() {
  try {
    const result = await listVocab();
    state.entries = result.entries;
    state.mode = result.mode;
    navVocabCount.textContent = String(state.entries.length);
    updateHeaderAndAccount();
    renderVocabList();
    if (!state.quiz.active) {
      renderStudySetup();
    }
  } catch (err) {
    syncLabel.textContent = "Error";
    authStatus.textContent = err.message;
    authStatus.classList.add("error");
  }
}

function renderVocabList() {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = q
    ? state.entries.filter(
        (e) =>
          (e.word || "").toLowerCase().includes(q) ||
          (e.translation || "").toLowerCase().includes(q) ||
          (e.sentence || "").toLowerCase().includes(q)
      )
    : state.entries;

  vocabEmpty.classList.toggle("hidden", filtered.length > 0);
  vocabList.textContent = "";

  for (const entry of filtered) {
    const isExpanded = state.expandedIds.has(entry.id);
    const li = document.createElement("li");
    li.className = "saved-item";

    const top = document.createElement("div");
    top.className = "saved-item-top";

    const left = document.createElement("div");
    const titleRow = document.createElement("div");
    titleRow.className = "saved-item-title-row";

    const chev = document.createElement("span");
    chev.className = "saved-chevron";
    chev.textContent = isExpanded ? "▾" : "▸";

    const wordEl = document.createElement("h3");
    wordEl.className = "saved-word";
    wordEl.textContent = entry.word;

    titleRow.append(chev, wordEl);
    left.appendChild(titleRow);

    const badges = document.createElement("div");
    badges.className = "badges";
    const natPill = document.createElement("span");
    natPill.className = `pill ${entry.naturalInConvo ? "pill-natural" : "pill-formal"}`;
    natPill.textContent = entry.naturalInConvo ? "Natural" : "Formal / Literary";
    badges.appendChild(natPill);
    if (entry.register) {
      const regPill = document.createElement("span");
      regPill.className = "pill pill-neutral";
      regPill.textContent = entry.register;
      badges.appendChild(regPill);
    }
    left.appendChild(badges);

    const delBtn = document.createElement("button");
    delBtn.className = "btn btn-danger-ghost";
    delBtn.type = "button";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await removeVocab(entry.id);
      state.expandedIds.delete(entry.id);
      await refreshVocab();
    });

    top.append(left, delBtn);
    li.appendChild(top);

    if (!isExpanded) {
      const tr = document.createElement("p");
      tr.className = "saved-translation";
      tr.textContent = entry.translation || "—";
      li.appendChild(tr);
    } else {
      const details = document.createElement("div");
      details.className = "saved-details";
      appendWordDetailFields(details, entry);
      li.appendChild(details);
    }

    li.addEventListener("click", () => {
      if (state.expandedIds.has(entry.id)) {
        state.expandedIds.delete(entry.id);
      } else {
        state.expandedIds.add(entry.id);
      }
      renderVocabList();
    });

    vocabList.appendChild(li);
  }
}

// Quiz Engine
function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function renderStudySetup() {
  studyActive.classList.add("hidden");
  studySummary.classList.add("hidden");

  if (state.entries.length === 0) {
    studySetup.classList.add("hidden");
    studyEmpty.classList.remove("hidden");
    studyEmptyHint.textContent =
      state.mode === "signed_out"
        ? "Open the Account tab below to sign in to Supabase and load your saved words."
        : "Save words from the Chrome extension and they will sync here automatically.";
    return;
  }

  studyEmpty.classList.add("hidden");
  studySetup.classList.remove("hidden");
  const dueCount = state.entries.filter(isDueForReview).length;
  studyAvailableText.textContent = `${dueCount} due today · ${state.entries.length} saved ${
    state.entries.length === 1 ? "word" : "words"
  } total.`;
}

function startStudy(deck, mode) {
  state.quiz = {
    active: true,
    deck: shuffle(deck),
    index: 0,
    mode,
    revealed: false,
    correct: 0,
    missed: [],
  };
  studySetup.classList.add("hidden");
  studySummary.classList.add("hidden");
  studyEmpty.classList.add("hidden");
  studyActive.classList.remove("hidden");
  renderStudyCard();
}

function renderStudyCard() {
  const { deck, index, mode, correct } = state.quiz;
  const entry = deck[index];
  if (!entry) {
    renderStudySummary();
    return;
  }

  studyProgressText.textContent = `Card ${index + 1} of ${deck.length}`;
  studyScoreText.textContent = `Score: ${correct}/${index}`;
  studyProgressBar.style.width = `${(index / deck.length) * 100}%`;

  studyPromptArea.textContent = "";
  studyAnswerArea.textContent = "";
  studyAnswerArea.classList.add("hidden");
  studyFeedback.classList.add("hidden");
  studyFeedback.className = "quiz-feedback hidden";
  studyRevealBtn.classList.remove("hidden");
  studyGradeActions.classList.add("hidden");
  state.quiz.revealed = false;

  if (mode === "cloze") {
    const label = document.createElement("span");
    label.className = "field-label";
    label.textContent = "Fill in the blank";

    const ctx = document.createElement("div");
    ctx.className = "context-pair";
    const en = document.createElement("p");
    en.className = "context-en";
    const sourceText = entry.relevantExcerpt || entry.sentence || "";
    if (sourceText && entry.word) {
      const blanked = sourceText.replace(new RegExp(escapeRegExp(entry.word), "gi"), "______");
      en.textContent = blanked;
    } else {
      en.textContent = `Translate into English: ${entry.translation}`;
    }
    ctx.appendChild(en);
    if (entry.sentenceTranslation) {
      const de = document.createElement("p");
      de.className = "context-de";
      de.textContent = `DE: ${entry.sentenceTranslation}`;
      ctx.appendChild(de);
    }

    studyPromptArea.append(label, ctx);
    studyClozeRow.classList.remove("hidden");
    studyAnswerInput.value = "";
    studyAnswerInput.focus();
  } else {
    const label = document.createElement("span");
    label.className = "field-label";
    label.textContent = "What does this mean?";
    const heading = document.createElement("h2");
    heading.className = "word-heading";
    heading.textContent = entry.word;
    studyPromptArea.append(label, heading);

    if (entry.relevantExcerpt || entry.sentence) {
      const ctx = document.createElement("div");
      ctx.className = "context-pair";
      const en = document.createElement("p");
      en.className = "context-en";
      renderHighlightedSentence(en, entry.relevantExcerpt || entry.sentence, entry.word);
      ctx.appendChild(en);
      studyPromptArea.appendChild(ctx);
    }
    studyClozeRow.classList.add("hidden");
  }
}

function revealStudyAnswer() {
  if (state.quiz.revealed) return;
  const entry = state.quiz.deck[state.quiz.index];
  state.quiz.revealed = true;
  studyAnswerArea.textContent = "";

  if (state.quiz.mode === "cloze") {
    const w = document.createElement("h3");
    w.className = "word-heading";
    w.textContent = entry.word;
    studyAnswerArea.appendChild(w);
  }
  appendWordDetailFields(studyAnswerArea, entry);
  studyAgainHint.textContent = formatIntervalLabel(computeNextReview(entry, "again").srsInterval);
  studyGoodHint.textContent = formatIntervalLabel(computeNextReview(entry, "good").srsInterval);
  studyEasyHint.textContent = formatIntervalLabel(computeNextReview(entry, "easy").srsInterval);
  studyAnswerArea.classList.remove("hidden");
  studyRevealBtn.classList.add("hidden");
  studyGradeActions.classList.remove("hidden");
}

function checkClozeAnswer() {
  const entry = state.quiz.deck[state.quiz.index];
  const guess = studyAnswerInput.value.trim().toLowerCase();
  const target = (entry.word || "").trim().toLowerCase();
  if (!guess) return;

  studyFeedback.classList.remove("hidden", "correct", "incorrect");
  if (guess === target) {
    studyFeedback.classList.add("correct");
    studyFeedback.textContent = `Spot on! "${entry.word}"`;
  } else {
    studyFeedback.classList.add("incorrect");
    studyFeedback.textContent = `Not quite — answer is "${entry.word}"`;
  }
  revealStudyAnswer();
}

async function gradeCard(rating) {
  const entry = state.quiz.deck[state.quiz.index];
  if (!entry) return;

  const srsPatch = computeNextReview(entry, rating);
  Object.assign(entry, srsPatch);

  if (rating === "again") {
    state.quiz.missed.push(entry);
  } else {
    state.quiz.correct += 1;
  }

  if (entry.id) {
    try {
      await updateVocab(entry.id, srsPatch);
    } catch {
      // Continue study session even if offline.
    }
  }

  state.quiz.index += 1;
  renderStudyCard();
}

function renderStudySummary() {
  state.quiz.active = false;
  studyActive.classList.add("hidden");
  studySummary.classList.remove("hidden");
  const total = state.quiz.deck.length;
  const pct = total ? Math.round((state.quiz.correct / total) * 100) : 0;
  studyFinalScore.textContent = `${state.quiz.correct} / ${total} (${pct}%)`;

  studyMissedList.textContent = "";
  if (state.quiz.missed.length > 0) {
    studyMissedSection.classList.remove("hidden");
    studyRetryBtn.classList.remove("hidden");
    for (const entry of state.quiz.missed) {
      const li = document.createElement("li");
      li.textContent = `${entry.word} — ${entry.translation}`;
      studyMissedList.appendChild(li);
    }
  } else {
    studyMissedSection.classList.add("hidden");
    studyRetryBtn.classList.add("hidden");
  }
}

// Event listeners
for (const btn of navButtons) {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
}

syncBtn.addEventListener("click", () => {
  if (isSupabaseConfigured() && !getStoredSession()) {
    switchView("account");
  } else {
    refreshVocab();
  }
});

vocabSearch.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderVocabList();
});

studyStartBtn.addEventListener("click", () => {
  const val = studyCountSelect.value;
  let deck;
  if (val === "due") {
    deck = state.entries.filter(isDueForReview);
    if (deck.length === 0) {
      studyAvailableText.textContent =
        "All caught up for today! Choose 'Most recent' or 'All' for extra practice.";
      return;
    }
  } else if (val === "all") {
    deck = state.entries;
  } else {
    deck = state.entries.slice(0, Number(val));
  }
  startStudy(deck, studyModeSelect.value);
});

studyRevealBtn.addEventListener("click", revealStudyAnswer);
studyCheckBtn.addEventListener("click", checkClozeAnswer);
studyAnswerInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    checkClozeAnswer();
  }
});
studyAgainBtn.addEventListener("click", () => gradeCard("again"));
studyGoodBtn.addEventListener("click", () => gradeCard("good"));
studyEasyBtn.addEventListener("click", () => gradeCard("easy"));
studyRetryBtn.addEventListener("click", () =>
  startStudy(state.quiz.missed, state.quiz.mode)
);
studyRestartBtn.addEventListener("click", renderStudySetup);

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authStatus.textContent = "Signing in...";
  authStatus.classList.remove("error");
  try {
    await signInWithPassword(authEmailInput.value.trim(), authPasswordInput.value);
    authPasswordInput.value = "";
    authStatus.textContent = "Signed in!";
    await refreshVocab();
    switchView("study");
  } catch (err) {
    authStatus.textContent = err.message;
    authStatus.classList.add("error");
  }
});

authSignupBtn.addEventListener("click", async () => {
  const email = authEmailInput.value.trim();
  const password = authPasswordInput.value;
  if (!email || !password) {
    authStatus.textContent = "Enter an email and password first.";
    authStatus.classList.add("error");
    return;
  }
  authStatus.textContent = "Creating account...";
  authStatus.classList.remove("error");
  try {
    const res = await signUpWithPassword(email, password);
    if (res.needsConfirmation) {
      authStatus.textContent = "Account created! Check your email to confirm, then sign in.";
    } else {
      authStatus.textContent = "Account created and signed in!";
      await refreshVocab();
      switchView("study");
    }
  } catch (err) {
    authStatus.textContent = err.message;
    authStatus.classList.add("error");
  }
});

accountRefreshBtn.addEventListener("click", refreshVocab);
accountSignoutBtn.addEventListener("click", async () => {
  await signOut();
  await refreshVocab();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

refreshVocab();

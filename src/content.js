(() => {
  if (window.__vocabSidekickLoaded) {
    return;
  }
  window.__vocabSidekickLoaded = true;

  const BLOCK_TAGS = new Set([
  "P",
  "DIV",
  "LI",
  "BLOCKQUOTE",
  "ARTICLE",
  "SECTION",
  "MAIN",
  "TD",
  "TH",
  "DD",
  "DT",
  "FIGCAPTION",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
]);

function findBlockAncestor(node, minLength) {
  let current =
    node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  let fallback = null;

  while (current && current !== document.body) {
    if (BLOCK_TAGS.has(current.tagName)) {
      fallback = fallback || current;
      const textLen = (current.textContent || "").replace(/\s+/g, " ").trim().length;
      if (textLen > minLength + 5) {
        return current;
      }
    }
    current = current.parentElement;
  }

  return fallback || document.body;
}

function normalizeWhitespace(text) {
  return text.replace(/\s+/g, " ").trim();
}

function extractSurroundingSentence(selection) {
  const rawWord = selection.toString().replace(/\s+/g, " ").trim();
  if (!rawWord || selection.rangeCount === 0) {
    return "";
  }

  const range = selection.getRangeAt(0);
  const block = findBlockAncestor(range.commonAncestorContainer, rawWord.length);
  if (!block) {
    return rawWord;
  }

  // Collapse HTML source newlines/indentation into single spaces before scanning.
  const normFull = (block.textContent || "").replace(/\s+/g, " ");
  if (!normFull.trim()) {
    return rawWord;
  }

  let approxStart = -1;
  try {
    const preRange = document.createRange();
    preRange.selectNodeContents(block);
    preRange.setEnd(range.startContainer, range.startOffset);
    approxStart = preRange.toString().replace(/\s+/g, " ").length;
  } catch {
    approxStart = -1;
  }

  let selectionStart = -1;
  if (approxStart >= 0) {
    selectionStart = normFull.indexOf(rawWord, Math.max(0, approxStart - 4));
  }
  if (selectionStart < 0) {
    selectionStart = normFull.indexOf(rawWord);
  }
  if (selectionStart < 0) {
    return normalizeWhitespace(normFull);
  }

  const selectionEnd = Math.min(normFull.length, selectionStart + rawWord.length);

  // Scan backward to the nearest sentence boundary (. ! ? followed by space).
  let start = 0;
  for (let i = selectionStart - 1; i >= 0; i--) {
    const ch = normFull[i];
    if (
      (ch === "." || ch === "!" || ch === "?") &&
      /\s/.test(normFull[i + 1] || "")
    ) {
      start = i + 1;
      break;
    }
  }

  // Scan forward to the nearest sentence boundary.
  let end = normFull.length;
  for (let i = selectionEnd; i < normFull.length; i++) {
    const ch = normFull[i];
    if (ch === "." || ch === "!" || ch === "?") {
      const next = normFull[i + 1] || "";
      if (!next || /[\s"'”’)\]]/.test(next)) {
        end = i + 1;
        if (next && /["'”’)\]]/.test(next)) {
          end = i + 2;
        }
        break;
      }
    }
  }

  const sentence = normalizeWhitespace(normFull.slice(start, end));
  return sentence || rawWord;
}

let lastContext = null;

function captureCurrentContext() {
  const selection = window.getSelection();
  const word = selection ? selection.toString().replace(/\s+/g, " ").trim() : "";
  if (!word) {
    return null;
  }
  const sentence = extractSurroundingSentence(selection) || word;
  return {
    word,
    sentence,
    url: window.location.href,
    title: document.title,
  };
}

document.addEventListener(
  "contextmenu",
  () => {
    const ctx = captureCurrentContext();
    if (ctx) {
      lastContext = ctx;
    }
  },
  true
);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "GET_SELECTION_CONTEXT") {
    return;
  }

  const current = captureCurrentContext();
  if (current) {
    lastContext = current;
    sendResponse(current);
    return;
  }

  if (lastContext) {
    sendResponse(lastContext);
    return;
  }

  sendResponse({
    word: "",
    sentence: "",
    url: window.location.href,
    title: document.title,
  });
});
})();

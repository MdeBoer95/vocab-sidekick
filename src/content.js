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

function findBlockAncestor(node) {
  let current =
    node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;

  while (current && current !== document.body) {
    if (BLOCK_TAGS.has(current.tagName)) {
      return current;
    }
    current = current.parentElement;
  }

  return document.body;
}

function normalizeWhitespace(text) {
  return text.replace(/\s+/g, " ").trim();
}

function extractSurroundingSentence(selection) {
  const rawWord = selection.toString().trim();
  if (!rawWord || selection.rangeCount === 0) {
    return "";
  }

  const range = selection.getRangeAt(0);
  const block = findBlockAncestor(range.commonAncestorContainer);
  if (!block) {
    return rawWord;
  }

  const fullText = block.textContent || "";
  if (!fullText.trim()) {
    return rawWord;
  }

  let selectionStart = -1;
  try {
    const preRange = document.createRange();
    preRange.selectNodeContents(block);
    preRange.setEnd(range.startContainer, range.startOffset);
    selectionStart = preRange.toString().length;
  } catch {
    selectionStart = fullText.indexOf(rawWord);
  }

  if (selectionStart < 0) {
    return normalizeWhitespace(fullText);
  }

  const selectionEnd = Math.min(
    fullText.length,
    selectionStart + range.toString().length
  );

  // Scan backward to the nearest sentence boundary or line break.
  let start = 0;
  for (let i = selectionStart - 1; i >= 0; i--) {
    const ch = fullText[i];
    if (ch === "\n") {
      start = i + 1;
      break;
    }
    if ((ch === "." || ch === "!" || ch === "?") && /\s/.test(fullText[i + 1] || "")) {
      start = i + 1;
      break;
    }
  }

  // Scan forward to the nearest sentence boundary or line break.
  let end = fullText.length;
  for (let i = selectionEnd; i < fullText.length; i++) {
    const ch = fullText[i];
    if (ch === "\n") {
      end = i;
      break;
    }
    if (ch === "." || ch === "!" || ch === "?") {
      const next = fullText[i + 1] || "";
      if (!next || /[\s"'”’)\]]/.test(next)) {
        end = i + 1;
        // Include closing quote or bracket if immediately following punctuation.
        if (next && /["'”’)\]]/.test(next)) {
          end = i + 2;
        }
        break;
      }
    }
  }

  const sentence = normalizeWhitespace(fullText.slice(start, end));
  return sentence || rawWord;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "GET_SELECTION_CONTEXT") {
    return;
  }

  const selection = window.getSelection();
  const word = selection ? selection.toString().trim() : "";
  const sentence = selection ? extractSurroundingSentence(selection) : "";

  sendResponse({
    word,
    sentence: sentence || word,
    url: window.location.href,
    title: document.title,
  });
});

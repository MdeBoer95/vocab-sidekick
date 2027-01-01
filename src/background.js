const MENU_ID = "vocab-sidekick-analyze";

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(console.error);

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(console.error);

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Analyze "%s" with Vocab Sidekick',
      contexts: ["selection"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) {
    return;
  }

  // Open side panel synchronously inside the user gesture handler.
  chrome.sidePanel.open({ tabId: tab.id }).catch(console.error);

  const fallback = {
    word: (info.selectionText || "").trim(),
    sentence: (info.selectionText || "").trim(),
    url: tab.url || info.pageUrl || "",
    title: tab.title || "",
  };

  (async () => {
    let payload = fallback;
    const frameOpts =
      typeof info.frameId === "number" ? { frameId: info.frameId } : undefined;

    async function requestContext() {
      return chrome.tabs.sendMessage(
        tab.id,
        { type: "GET_SELECTION_CONTEXT" },
        frameOpts
      );
    }

    try {
      let response;
      try {
        response = await requestContext();
      } catch {
        // Content script may not be injected yet (e.g. tab opened before extension reload).
        const target =
          typeof info.frameId === "number"
            ? { tabId: tab.id, frameIds: [info.frameId] }
            : { tabId: tab.id };
        await chrome.scripting.executeScript({
          target,
          files: ["src/content.js"],
        });
        response = await requestContext();
      }

      if (response && response.word) {
        payload = {
          word: response.word.trim(),
          sentence: (response.sentence || response.word).trim(),
          url: response.url || fallback.url,
          title: response.title || fallback.title,
        };
      }
    } catch {
      // Restricted page (e.g. chrome:// or Chrome Web Store); use fallback.
    }

    if (!payload.word) {
      return;
    }

    await chrome.storage.session.set({
      pendingLookup: {
        ...payload,
        timestamp: Date.now(),
      },
    });
  })();
});

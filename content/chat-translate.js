(function (root) {
  "use strict";

  const BUBBLE_SELECTOR = [
    "[data-message-author-role]",
    "[data-testid*='conversation-turn']",
    "[data-testid*='message']",
    "[class*='chat-bubble']",
    "[class*='message-bubble']",
    "[class*='message-content']",
    "[class*='Message_content']",
    "[role='listitem']"
  ].join(",");
  const MIN_TEXT_LENGTH = 3;
  const MAX_TEXT_LENGTH = 1800;
  const state = {
    active: false,
    observer: null,
    queue: [],
    timer: null,
    inFlight: false,
    savedNodes: new WeakMap(),
    processedText: new WeakMap(),
    translating: new WeakSet()
  };

  function isVisible(el) {
    if (!el || !el.isConnected || el.closest(".vie-overlay, .vie-web-pill, .vie-web-trans, #vie-manga-toolbar, [aria-hidden='true']")) return false;
    const style = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    return !style || (style.display !== "none" && style.visibility !== "hidden");
  }

  function textFor(el) {
    return String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function collectBubbles(doc = typeof document !== "undefined" ? document : null) {
    if (!doc?.body) return [];
    const candidates = [...doc.querySelectorAll(BUBBLE_SELECTOR)];
    const selected = [];
    const selectorParts = BUBBLE_SELECTOR.split(",");
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const text = textFor(el);
      if (text.length < MIN_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) continue;
      if (/^(?:edit message|copy|delete|retry|regenerate|thumbs? (?:up|down))$/i.test(text)) continue;
      if (state.processedText.get(el) === text || state.translating.has(el)) continue;
      // Pick the smallest matching bubble so nested message wrappers aren't translated twice.
      const hasNestedBubble = el.querySelector?.(selectorParts.map((s) => s.trim()).join(","));
      if (hasNestedBubble) continue;
      selected.push({ el, text });
    }
    return selected;
  }

  function enqueueNewBubbles(doc = typeof document !== "undefined" ? document : null) {
    if (!state.active) return;
    for (const item of collectBubbles(doc)) {
      state.translating.add(item.el);
      state.queue.push(item);
    }
    if (state.queue.length && !state.timer) {
      state.timer = setTimeout(() => {
        state.timer = null;
        flushQueue();
      }, 120);
    }
  }

  function applyTranslation(item, translated, doc) {
    const { el, text } = item;
    if (!translated || !el.isConnected || textFor(el) !== text) return false;
    if (!state.savedNodes.has(el)) {
      state.savedNodes.set(el, [...el.childNodes].map((node) => node.cloneNode(true)));
    }
    const computed = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    const replacement = doc.createElement("span");
    replacement.className = "vie-chat-translation";
    replacement.lang = "vi";
    replacement.textContent = translated;
    if (computed) {
      replacement.style.fontFamily = computed.fontFamily;
      replacement.style.fontSize = computed.fontSize;
      replacement.style.fontWeight = computed.fontWeight;
      replacement.style.fontStyle = computed.fontStyle;
      replacement.style.lineHeight = computed.lineHeight;
      replacement.style.letterSpacing = computed.letterSpacing;
      replacement.style.color = computed.color;
    }
    el.replaceChildren(replacement);
    el.dataset.vieChatTranslated = "1";
    state.processedText.set(el, text);
    return true;
  }

  async function flushQueue() {
    if (!state.active || state.inFlight || !state.queue.length) return;
    state.inFlight = true;
    const batch = state.queue.splice(0, 8);
    try {
      const response = await new Promise((resolve) => {
        if (!chrome?.runtime?.sendMessage) return resolve(null);
        chrome.runtime.sendMessage({ type: "TRANSLATE_PAGE_BATCH", texts: batch.map((item) => item.text) }, (result) => {
          if (chrome.runtime.lastError) return resolve(null);
          resolve(result || null);
        });
      });
      const results = response?.results || {};
      for (const item of batch) {
        const translated = String(results[item.text] || "").trim();
        if (translated) applyTranslation(item, translated, document);
        else state.processedText.delete(item.el);
        state.translating.delete(item.el);
      }
    } catch {
      for (const item of batch) state.translating.delete(item.el);
    } finally {
      state.inFlight = false;
      if (state.active && state.queue.length) state.timer = setTimeout(() => { state.timer = null; flushQueue(); }, 100);
    }
  }

  function restoreTranslations(doc = typeof document !== "undefined" ? document : null) {
    if (!doc) return;
    doc.querySelectorAll("[data-vie-chat-translated='1']").forEach((el) => {
      const original = state.savedNodes.get(el);
      if (original) el.replaceChildren(...original.map((node) => node.cloneNode(true)));
      delete el.dataset.vieChatTranslated;
      state.processedText.delete(el);
    });
  }

  function enable() {
    if (state.active || typeof document === "undefined") return { ok: true, active: true };
    state.active = true;
    enqueueNewBubbles();
    if (typeof MutationObserver !== "undefined" && document.body) {
      state.observer = new MutationObserver(() => enqueueNewBubbles());
      state.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    return { ok: true, active: true };
  }

  function disable() {
    state.active = false;
    state.queue = [];
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    state.observer?.disconnect();
    state.observer = null;
    restoreTranslations();
    return { ok: true, active: false };
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === "TOGGLE_WEBPAGE_TRANSLATE" || msg?.type === "TOGGLE_CHAT_TRANSLATE") {
        const result = state.active ? disable() : enable();
        sendResponse(result);
        return false;
      }
      if (msg?.type === "GET_CHAT_TRANSLATE_STATE") {
        sendResponse({ ok: true, active: state.active });
        return false;
      }
    });
  }

  root.VieChatTranslate = { enable, disable, isActive: () => state.active, collectBubbles };
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

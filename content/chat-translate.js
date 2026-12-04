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
    if (!el || !el.isConnected || el.closest(".vie-overlay, .vie-web-pill, .vie-web-trans, .vie-chat-bilingual-card, #vie-manga-toolbar, #vie-mobile-dock, [aria-hidden='true']")) return false;
    const style = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    return !style || (style.display !== "none" && style.visibility !== "hidden");
  }

  function textFor(el) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll?.(".vie-chat-bilingual-card, .vie-chat-composer-btn")?.forEach((n) => n.remove());
    return String(clone.innerText || clone.textContent || "").replace(/\s+/g, " ").trim();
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

  function applyTranslation(item, translated, doc, isError = false) {
    const { el, text } = item;
    if (!el.isConnected) return false;
    if (!isError && (!translated || textFor(el) !== text)) return false;

    el.querySelectorAll(":scope > .vie-chat-bilingual-card").forEach((c) => c.remove());

    const card = doc.createElement("div");
    card.className = isError ? "vie-chat-bilingual-card is-error" : "vie-chat-bilingual-card vie-chat-translation";
    card.lang = "vi";

    if (isError) {
      const msgSpan = doc.createElement("span");
      msgSpan.textContent = "⚠️ Chưa dịch được tin nhắn này";
      const retryBtn = doc.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "vie-chat-retry-btn";
      retryBtn.textContent = "↻ Thử lại";
      retryBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        card.remove();
        state.processedText.delete(el);
        state.translating.add(el);
        state.queue.push({ el, text: textFor(el) });
        flushQueue();
      });
      card.append(msgSpan, retryBtn);
    } else {
      card.textContent = translated;
      state.processedText.set(el, text);
    }

    el.appendChild(card);
    el.dataset.vieChatTranslated = "1";
    return true;
  }

  function attachComposerHelpers(doc = typeof document !== "undefined" ? document : null) {
    if (!state.active || !doc?.body) return;
    const inputs = doc.querySelectorAll(
      '[contenteditable="true"][role="textbox"], textarea[placeholder*="Message"], textarea[placeholder*="Nhắn"], input[placeholder*="Message"]'
    );
    inputs.forEach((inp) => {
      if (inp.dataset.vieComposerBound || inp.closest(".vie-overlay, #vie-manga-toolbar")) return;
      const parent = inp.parentElement;
      if (!parent || parent.querySelector(":scope > .vie-chat-composer-btn")) return;
      inp.dataset.vieComposerBound = "1";
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "vie-chat-composer-btn";
      btn.textContent = "🐸 Dịch ô nhập";
      btn.title = "Dịch nội dung đang gõ để trả lời nhanh";
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const isValInput = inp.tagName === "TEXTAREA" || inp.tagName === "INPUT";
        const raw = String(isValInput ? inp.value : inp.innerText || inp.textContent || "").trim();
        if (!raw || !chrome?.runtime?.sendMessage) return;
        const prevLabel = btn.textContent;
        btn.textContent = "⏳...";
        chrome.runtime.sendMessage({ type: "TRANSLATE", text: raw, targetLangOverride: "en" }, (res) => {
          btn.textContent = prevLabel;
          const out = String(res?.vi || "").trim();
          if (!chrome.runtime.lastError && out) {
            if (isValInput) {
              inp.value = out;
              inp.dispatchEvent(new Event("input", { bubbles: true }));
            } else {
              inp.textContent = out;
              inp.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
        });
      });
      parent.appendChild(btn);
    });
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
        if (translated) applyTranslation(item, translated, document, false);
        else {
          state.processedText.delete(item.el);
          applyTranslation(item, "", document, true);
        }
        state.translating.delete(item.el);
      }
    } catch {
      for (const item of batch) {
        state.translating.delete(item.el);
        applyTranslation(item, "", document, true);
      }
    } finally {
      state.inFlight = false;
      if (state.active && state.queue.length) state.timer = setTimeout(() => { state.timer = null; flushQueue(); }, 100);
    }
  }

  function restoreTranslations(doc = typeof document !== "undefined" ? document : null) {
    if (!doc) return;
    doc.querySelectorAll(".vie-chat-bilingual-card, .vie-chat-composer-btn").forEach((el) => el.remove());
    doc.querySelectorAll("[data-vie-chat-translated='1']").forEach((el) => {
      delete el.dataset.vieChatTranslated;
      state.processedText.delete(el);
    });
    doc.querySelectorAll("[data-vie-composer-bound='1']").forEach((el) => {
      delete el.dataset.vieComposerBound;
    });
  }

  function enable() {
    if (state.active || typeof document === "undefined") return { ok: true, active: true };
    state.active = true;
    enqueueNewBubbles();
    attachComposerHelpers();
    if (typeof MutationObserver !== "undefined" && document.body) {
      state.observer = new MutationObserver(() => {
        enqueueNewBubbles();
        attachComposerHelpers();
      });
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

  function toggle() {
    return state.active ? disable() : enable();
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === "TOGGLE_CHAT_TRANSLATE") {
        const result = toggle();
        sendResponse(result);
        return false;
      }
      if (msg?.type === "GET_CHAT_TRANSLATE_STATE") {
        sendResponse({ ok: true, active: state.active });
        return false;
      }
    });
  }

  root.VieChatTranslate = { enable, disable, toggle, isActive: () => state.active, collectBubbles };
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

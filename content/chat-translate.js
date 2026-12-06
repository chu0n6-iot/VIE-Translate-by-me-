(function (root) {
  "use strict";

  const BUBBLE_SELECTOR = [
    "yt-live-chat-text-message-renderer #message",
    "yt-live-chat-paid-message-renderer #message",
    "[data-a-target='chat-line-message-body']",
    ".chat-line__message-container .message",
    "[id^='message-content-']",
    ".translatable-message",
    "[data-testid='msg-container'] .selectable-text",
    "[data-scope='messages_table'] [dir='auto']",
    "[data-message-author-role]",
    "[data-testid*='conversation-turn']",
    "[data-testid*='message']",
    "[class*='chat-bubble']",
    "[class*='message-bubble']",
    "[class*='message-content']",
    "[class*='Message_content']",
    "[role='listitem']"
  ].join(",");
  const MIN_TEXT_LENGTH = 2;
  const MAX_TEXT_LENGTH = 1800;
  const state = {
    active: false,
    observer: null,
    queue: [],
    timer: null,
    inFlight: false,
    translatedCount: 0,
    pillEl: null,
    savedNodes: new WeakMap(),
    processedText: new WeakMap(),
    translating: new WeakSet()
  };

  function isVisible(el) {
    if (!el || !el.isConnected || el.closest(".vie-overlay, .vie-web-pill, .vie-web-trans, .vie-chat-bilingual-card, .vie-chat-pill, #vie-manga-toolbar, #vie-mobile-dock, .vie-player-panel, [aria-hidden='true']")) return false;
    const style = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    return !style || (style.display !== "none" && style.visibility !== "hidden");
  }

  function textFor(el) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll?.(".vie-chat-bilingual-card, .vie-chat-composer-btn")?.forEach((n) => n.remove());
    return String(clone.innerText || clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function isSkippableChatNoise(text) {
    const s = String(text || "").trim();
    if (!s) return true;
    // Skip pure numbers, symbols, mentions, or standalone URLs
    if (/^(?:https?:\/\/\S+|@\S+|[\d\s.,!?;:()\-+/*=@#$%^&[\]{}<>~`_|\\]+)$/i.test(s)) return true;
    if (/^(?:edit message|copy|delete|retry|regenerate|thumbs? (?:up|down))$/i.test(s)) return true;
    return false;
  }

  function updateChatPill(doc = typeof document !== "undefined" ? document : null) {
    if (!doc?.body) return;
    if (!state.active) {
      state.pillEl?.remove();
      state.pillEl = null;
      return;
    }
    // Only display the chat status pill in frames that actually have chat bubbles (or top frame if no child chat frame)
    const hasBubbles = state.translatedCount > 0 || state.queue.length > 0 || Boolean(doc.querySelector(BUBBLE_SELECTOR));
    if (!hasBubbles && typeof window !== "undefined" && window.top && window.top !== window.self) return;

    if (!state.pillEl || !state.pillEl.isConnected) {
      const pill = doc.createElement("div");
      pill.id = "vie-chat-pill";
      pill.className = "vie-chat-pill";
      pill.innerHTML = `<span class="vie-chat-pill-status">💬 Đang dịch khung chat...</span><button type="button" class="vie-chat-pill-close" title="Tắt dịch khung chat">✕</button>`;
      pill.querySelector(".vie-chat-pill-close")?.addEventListener("click", (e) => {
        e.stopPropagation();
        disable();
        try {
          chrome?.runtime?.sendMessage?.({
            type: "RELAY_TAB_FRAMES",
            payload: { type: "SET_CHAT_TRANSLATE", active: false }
          }, () => void chrome.runtime?.lastError);
        } catch {}
      });
      doc.body.appendChild(pill);
      state.pillEl = pill;
    }
    const statusEl = state.pillEl.querySelector(".vie-chat-pill-status");
    if (statusEl) {
      statusEl.textContent = state.translatedCount > 0
        ? `💬 Đang dịch chat (${state.translatedCount} tin)`
        : state.inFlight || state.queue.length > 0
        ? "💬 Đang dịch tin nhắn..."
        : "💬 Đang theo dõi khung chat";
    }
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
      if (isSkippableChatNoise(text)) continue;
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
    updateChatPill(doc);
  }

  function applyTranslation(item, translated, doc, isError = false) {
    const { el, text } = item;
    if (!el.isConnected) return false;
    if (!isError && (!translated || textFor(el) !== text)) return false;

    // Skip duplicating card when message is already in the target language
    if (!isError && translated.trim().toLowerCase() === text.trim().toLowerCase()) {
      state.processedText.set(el, text);
      return false;
    }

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
      state.translatedCount++;
    }

    el.appendChild(card);
    el.dataset.vieChatTranslated = "1";
    updateChatPill(doc);
    return true;
  }

  function attachComposerHelpers(doc = typeof document !== "undefined" ? document : null) {
    if (!state.active || !doc?.body) return;
    const inputs = doc.querySelectorAll(
      'yt-live-chat-text-input-field-renderer #input[contenteditable="true"], [contenteditable="true"][role="textbox"], textarea[placeholder*="Message"], textarea[placeholder*="Nhắn"], input[placeholder*="Message"]'
    );
    inputs.forEach((inp) => {
      if (inp.dataset.vieComposerBound || inp.closest(".vie-overlay, #vie-manga-toolbar, .vie-player-panel")) return;
      const parent = inp.parentElement;
      if (!parent || parent.querySelector(":scope > .vie-chat-composer-btn")) return;
      inp.dataset.vieComposerBound = "1";
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "vie-chat-composer-btn";
      btn.textContent = "🐸 Dịch ô nhập";
      btn.title = "Dịch nội dung đang gõ sang tiếng Anh để trả lời nhanh";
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
      updateChatPill();
      if (state.active && state.queue.length) state.timer = setTimeout(() => { state.timer = null; flushQueue(); }, 100);
    }
  }

  function restoreTranslations(doc = typeof document !== "undefined" ? document : null) {
    if (!doc) return;
    doc.querySelectorAll(".vie-chat-bilingual-card, .vie-chat-composer-btn, #vie-chat-pill").forEach((el) => el.remove());
    state.pillEl = null;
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
    state.translatedCount = 0;
    enqueueNewBubbles();
    attachComposerHelpers();
    updateChatPill();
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
    state.translatedCount = 0;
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
      if (msg?.type === "SET_CHAT_TRANSLATE") {
        const result = msg.active ? enable() : disable();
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

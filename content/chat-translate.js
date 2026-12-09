(function (root) {
  "use strict";

  const BUBBLE_SELECTOR = [
    "yt-live-chat-text-message-renderer #message",
    "yt-live-chat-paid-message-renderer #message",
    "[data-a-target='chat-line-message-body']",
    ".chat-line__message-container .message",
    "[id^='message-content-']",
    "[class*='messageContent']",
    ".translatable-message",
    "[data-testid='msg-container'] .selectable-text",
    "[data-scope='messages_table'] [dir='auto']",
    "[data-message-author-role]",
    "[data-testid*='conversation-turn']",
    "[data-testid*='message']",
    "[class*='chat-bubble']",
    "[class*='message-bubble']",
    "[class*='message-content']",
    "[class*='Message_content']"
  ].join(",");

  const OWN_UI_SELECTOR =
    ".vie-overlay, .vie-web-pill, .vie-web-trans, .vie-chat-bilingual-card, .vie-chat-pill, #vie-chat-pill, .vie-chat-composer-wrap, .vie-chat-composer-btn, .vie-chat-lang-btn, .vie-chat-lang-menu, .vie-chat-retry-btn, #vie-manga-toolbar, #vie-mobile-dock, .vie-player-panel";

  const REPLY_LANG_OPTIONS = [
    { code: "en", label: "EN", name: "Tiếng Anh" },
    { code: "ja", label: "JA", name: "Tiếng Nhật" },
    { code: "ko", label: "KO", name: "Tiếng Hàn" },
    { code: "zh-CN", label: "ZH-CN", name: "Tiếng Trung" },
    { code: "fr", label: "FR", name: "Tiếng Pháp" },
    { code: "vi", label: "VI", name: "Tiếng Việt" }
  ];

  const MIN_TEXT_LENGTH = 2;
  const MAX_TEXT_LENGTH = 1800;
  const state = {
    active: false,
    targetLang: "vi",
    chatReplyLang: "en",
    observer: null,
    mutationTimer: null,
    retranslateTimer: null,
    queue: [],
    timer: null,
    inFlight: false,
    translatedCount: 0,
    pillEl: null,
    savedNodes: new WeakMap(),
    processedText: new WeakMap(),
    translating: new WeakSet()
  };

  function getReplyLangMeta(code) {
    const found = REPLY_LANG_OPTIONS.find((o) => o.code.toLowerCase() === String(code || "").toLowerCase());
    return found || REPLY_LANG_OPTIONS[0];
  }

  function syncSettingsSnapshot(s) {
    if (!s || typeof s !== "object") return;
    if (s.targetLang) state.targetLang = s.targetLang;
    if (s.chatReplyLang) {
      state.chatReplyLang = getReplyLangMeta(s.chatReplyLang).code;
      refreshComposerButtons();
    }
  }

  function initSettingsSync() {
    if (root.VieStorage?.getSettings) {
      root.VieStorage.getSettings().then(syncSettingsSnapshot).catch(() => {});
    } else if (typeof chrome !== "undefined" && chrome.storage?.local?.get) {
      try {
        chrome.storage.local.get({ targetLang: "vi", chatReplyLang: "en" }, syncSettingsSnapshot);
      } catch {}
    }

    const handleChanges = (changes, area) => {
      if (area && area !== "local") return;
      if (!changes || typeof changes !== "object") return;
      if ("chatReplyLang" in changes && changes.chatReplyLang?.newValue) {
        state.chatReplyLang = getReplyLangMeta(changes.chatReplyLang.newValue).code;
        refreshComposerButtons();
      }
      if ("targetLang" in changes && changes.targetLang?.newValue) {
        state.targetLang = changes.targetLang.newValue;
      }
      if (
        "targetLang" in changes ||
        "translationStyle" in changes ||
        "provider" in changes ||
        "customGlossary" in changes
      ) {
        if (state.active) {
          scheduleRetranslateAll();
        }
      }
    };

    if (root.VieStorage?.onChanged) {
      root.VieStorage.onChanged((changes) => handleChanges(changes, "local"));
    } else if (typeof chrome !== "undefined" && chrome.storage?.onChanged?.addListener) {
      chrome.storage.onChanged.addListener(handleChanges);
    }
  }

  function scheduleRetranslateAll() {
    if (!state.active || typeof document === "undefined") return;
    if (state.retranslateTimer) clearTimeout(state.retranslateTimer);
    state.retranslateTimer = setTimeout(() => {
      state.retranslateTimer = null;
      if (!state.active) return;
      if (state.timer) {
        clearTimeout(state.timer);
        state.timer = null;
      }
      state.queue = [];
      state.translatedCount = 0;
      state.processedText = new WeakMap();
      state.translating = new WeakSet();
      document.querySelectorAll?.(".vie-chat-bilingual-card")?.forEach((el) => el.remove());
      document.querySelectorAll?.("[data-vie-chat-translated='1']")?.forEach((el) => {
        delete el.dataset.vieChatTranslated;
      });
      enqueueNewBubbles(document);
    }, 80);
  }

  function isOwnMutationNode(node) {
    if (!node) return false;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return false;
    if (el.id === "vie-chat-pill") return true;
    const cls = typeof el.className === "string" ? el.className : "";
    if (/\bvie-chat-(?:pill|bilingual-card|composer-wrap|composer-btn|lang-btn|lang-menu|retry-btn)\b/.test(cls)) {
      return true;
    }
    return Boolean(el.closest?.(OWN_UI_SELECTOR));
  }

  function hasExternalDomMutation(mutations) {
    if (!Array.isArray(mutations) || mutations.length === 0) return true;
    return mutations.some((m) => {
      if (isOwnMutationNode(m.target)) return false;
      const added = m.addedNodes ? Array.from(m.addedNodes) : [];
      const removed = m.removedNodes ? Array.from(m.removedNodes) : [];
      if (added.length > 0 && added.every(isOwnMutationNode) && removed.length === 0) return false;
      if (removed.length > 0 && removed.every(isOwnMutationNode) && added.length === 0) return false;
      return true;
    });
  }

  function isVisible(el) {
    if (
      !el ||
      !el.isConnected ||
      el.closest(
        `${OWN_UI_SELECTOR}, nav, aside, [role='navigation'], [role='tablist'], [role='tree'], [aria-hidden='true']`
      )
    ) {
      return false;
    }
    const style = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    return !style || (style.display !== "none" && style.visibility !== "hidden");
  }

  function textFor(el) {
    const clone = el.cloneNode(true);
    clone
      .querySelectorAll?.(
        ".vie-chat-bilingual-card, .vie-chat-composer-wrap, .vie-chat-composer-btn, .vie-chat-lang-btn, .vie-chat-lang-menu"
      )
      ?.forEach((n) => n.remove());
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
        broadcastChatStateToFrames(false);
      });
      doc.body.appendChild(pill);
      state.pillEl = pill;
    }
    const statusEl = state.pillEl.querySelector(".vie-chat-pill-status");
    const nextText = state.translatedCount > 0
      ? `💬 Đang dịch chat (${state.translatedCount} tin)`
      : state.inFlight || state.queue.length > 0
      ? "💬 Đang dịch tin nhắn..."
      : "💬 Đang theo dõi khung chat";
    if (statusEl && statusEl.textContent !== nextText) {
      statusEl.textContent = nextText;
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
    card.lang = state.targetLang || "vi";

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
      if (typeof card.append === "function") {
        card.append(msgSpan, retryBtn);
      } else {
        card.appendChild(msgSpan);
        card.appendChild(retryBtn);
      }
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

  function writeTranslatedToComposer(inp, out, doc = typeof document !== "undefined" ? document : null) {
    if (!inp || !out) return;
    const tag = String(inp.tagName || "").toUpperCase();
    const isValInput = tag === "TEXTAREA" || tag === "INPUT";
    if (isValInput) {
      let nativeSetter = null;
      try {
        const view = doc?.defaultView || (typeof window !== "undefined" ? window : root);
        const proto =
          tag === "TEXTAREA"
            ? view?.HTMLTextAreaElement?.prototype || (typeof HTMLTextAreaElement !== "undefined" ? HTMLTextAreaElement.prototype : null)
            : view?.HTMLInputElement?.prototype || (typeof HTMLInputElement !== "undefined" ? HTMLInputElement.prototype : null);
        if (proto) {
          nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set || null;
        }
        if (!nativeSetter) {
          const ownProto = Object.getPrototypeOf(inp);
          nativeSetter = ownProto ? Object.getOwnPropertyDescriptor(ownProto, "value")?.set : null;
        }
      } catch {}
      if (nativeSetter) {
        nativeSetter.call(inp, out);
      } else {
        inp.value = out;
      }
      inp.dispatchEvent?.(new Event("input", { bubbles: true }));
      inp.dispatchEvent?.(new Event("change", { bubbles: true }));
      return;
    }

    // Contenteditable editors (Discord Slate.js, Messenger Lexical, YouTube Live Chat)
    const beforeText = String(inp.innerText || inp.textContent || "");
    try {
      inp.focus?.();
    } catch {}

    try {
      const win = doc?.defaultView || (typeof window !== "undefined" ? window : null);
      const sel = win?.getSelection?.();
      if (sel && typeof doc?.createRange === "function") {
        const range = doc.createRange();
        range.selectNodeContents(inp);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch {}

    let execSucceeded = false;
    try {
      if (typeof doc?.execCommand === "function") {
        execSucceeded = Boolean(doc.execCommand("insertText", false, out));
      }
    } catch {}

    const afterExecText = String(inp.innerText || inp.textContent || "");
    if (!execSucceeded && afterExecText === beforeText) {
      inp.textContent = out;
      inp.dispatchEvent?.(new Event("input", { bubbles: true }));
    }
  }

  function refreshComposerButtons(doc = typeof document !== "undefined" ? document : null) {
    if (!doc?.querySelectorAll) return;
    const meta = getReplyLangMeta(state.chatReplyLang);
    doc.querySelectorAll(".vie-chat-composer-wrap").forEach((wrap) => {
      const mainBtn = wrap.querySelector?.(".vie-chat-composer-btn");
      if (mainBtn && mainBtn.dataset.loading !== "1") {
        const nextMain = `🐸 Dịch gửi: ${meta.label}`;
        if (mainBtn.textContent !== nextMain) mainBtn.textContent = nextMain;
        mainBtn.title = `Dịch nội dung đang gõ sang ${meta.name} (${meta.label}) để gửi đi`;
      }
      const langBtn = wrap.querySelector?.(".vie-chat-lang-btn");
      if (langBtn) {
        const nextLangLabel = `${meta.label} ▾`;
        if (langBtn.textContent !== nextLangLabel) langBtn.textContent = nextLangLabel;
      }
      wrap.querySelectorAll?.("[data-reply-lang]")?.forEach((optBtn) => {
        optBtn.classList?.toggle?.("is-active", optBtn.dataset.replyLang === meta.code);
      });
    });
  }

  function setChatReplyLang(nextCode, doc = typeof document !== "undefined" ? document : null) {
    const meta = getReplyLangMeta(nextCode);
    state.chatReplyLang = meta.code;
    refreshComposerButtons(doc);
    if (root.VieStorage?.setSettings) {
      root.VieStorage.setSettings({ chatReplyLang: meta.code });
    } else if (typeof chrome !== "undefined" && chrome.storage?.local?.set) {
      try {
        chrome.storage.local.set({ chatReplyLang: meta.code });
      } catch {}
    }
  }

  function attachComposerHelpers(doc = typeof document !== "undefined" ? document : null) {
    if (!state.active || !doc?.body) return;
    const inputs = doc.querySelectorAll(
      'yt-live-chat-text-input-field-renderer #input[contenteditable="true"], [contenteditable="true"][role="textbox"], textarea[placeholder*="Message"], textarea[placeholder*="Nhắn"], input[placeholder*="Message"]'
    );
    inputs.forEach((inp) => {
      if (inp.dataset.vieComposerBound || inp.closest(".vie-overlay, #vie-manga-toolbar, .vie-player-panel")) return;
      const parent = inp.parentElement;
      if (!parent || parent.querySelector(":scope > .vie-chat-composer-wrap, :scope > .vie-chat-composer-btn")) return;
      inp.dataset.vieComposerBound = "1";

      const meta = getReplyLangMeta(state.chatReplyLang);
      const wrap = doc.createElement("span");
      wrap.className = "vie-chat-composer-wrap";
      wrap.addEventListener?.("mousedown", (e) => {
        // Keep cursor & selection alive inside Slate.js / Lexical editor
        e.preventDefault();
      });

      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "vie-chat-composer-btn";
      btn.textContent = `🐸 Dịch gửi: ${meta.label}`;
      btn.title = `Dịch nội dung đang gõ sang ${meta.name} (${meta.label}) để gửi đi`;

      const langBtn = doc.createElement("button");
      langBtn.type = "button";
      langBtn.className = "vie-chat-lang-btn";
      langBtn.textContent = `${meta.label} ▾`;
      langBtn.title = "Chọn ngôn ngữ đích khi dịch ô nhập (EN / JA / KO / ZH-CN / FR / VI)";

      const menu = doc.createElement("span");
      menu.className = "vie-chat-lang-menu";
      if (menu.style) menu.style.display = "none";

      REPLY_LANG_OPTIONS.forEach((opt) => {
        const chip = doc.createElement("button");
        chip.type = "button";
        chip.className = `vie-chat-lang-chip${opt.code === meta.code ? " is-active" : ""}`;
        if (chip.dataset) chip.dataset.replyLang = opt.code;
        chip.textContent = opt.label;
        chip.title = `Dịch ô nhập sang ${opt.name}`;
        chip.addEventListener?.("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (menu.style) menu.style.display = "none";
          setChatReplyLang(opt.code, doc);
        });
        menu.appendChild?.(chip);
      });

      langBtn.addEventListener?.("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey || !menu.style) {
          const curIdx = REPLY_LANG_OPTIONS.findIndex((o) => o.code === state.chatReplyLang);
          const nextOpt = REPLY_LANG_OPTIONS[(curIdx + 1) % REPLY_LANG_OPTIONS.length];
          setChatReplyLang(nextOpt.code, doc);
          return;
        }
        menu.style.display = menu.style.display === "none" ? "inline-flex" : "none";
      });

      btn.addEventListener?.("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (menu.style) menu.style.display = "none";
        const tag = String(inp.tagName || "").toUpperCase();
        const isValInput = tag === "TEXTAREA" || tag === "INPUT";
        const raw = String(isValInput ? inp.value : inp.innerText || inp.textContent || "").trim();
        if (!raw || !chrome?.runtime?.sendMessage) return;
        const targetOverride = getReplyLangMeta(state.chatReplyLang).code;
        if (btn.dataset) btn.dataset.loading = "1";
        btn.textContent = "⏳...";
        chrome.runtime.sendMessage({ type: "TRANSLATE", text: raw, targetLangOverride: targetOverride }, (res) => {
          if (btn.dataset) delete btn.dataset.loading;
          const latestMeta = getReplyLangMeta(state.chatReplyLang);
          btn.textContent = `🐸 Dịch gửi: ${latestMeta.label}`;
          const out = String(res?.vi || "").trim();
          if (!chrome.runtime.lastError && out) {
            writeTranslatedToComposer(inp, out, doc);
          }
        });
      });

      wrap.appendChild?.(btn);
      wrap.appendChild?.(langBtn);
      wrap.appendChild?.(menu);
      parent.appendChild(wrap);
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
    doc
      .querySelectorAll(
        ".vie-chat-bilingual-card, .vie-chat-composer-wrap, .vie-chat-composer-btn, .vie-chat-lang-btn, .vie-chat-lang-menu, #vie-chat-pill"
      )
      .forEach((el) => el.remove());
    state.pillEl = null;
    doc.querySelectorAll("[data-vie-chat-translated='1']").forEach((el) => {
      delete el.dataset.vieChatTranslated;
      state.processedText.delete(el);
    });
    doc.querySelectorAll("[data-vie-composer-bound='1']").forEach((el) => {
      delete el.dataset.vieComposerBound;
    });
  }

  function broadcastChatStateToFrames(active) {
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          {
            type: "RELAY_TAB_FRAMES",
            payload: { type: "SET_CHAT_TRANSLATE", active: Boolean(active) }
          },
          () => void chrome.runtime?.lastError
        );
      }
    } catch {}
    try {
      if (typeof document !== "undefined" && document.querySelectorAll) {
        document.querySelectorAll("iframe").forEach((frame) => {
          try {
            frame.contentWindow?.postMessage?.({ type: "VIE_CHAT_SYNC_STATE", active: Boolean(active) }, "*");
          } catch {}
        });
      }
    } catch {}
  }

  function enable() {
    if (state.active || typeof document === "undefined") return { ok: true, active: true };
    state.active = true;
    state.translatedCount = 0;
    enqueueNewBubbles();
    attachComposerHelpers();
    updateChatPill();
    if (typeof MutationObserver !== "undefined" && document.body) {
      state.observer = new MutationObserver((mutations) => {
        if (!state.active) return;
        if (!hasExternalDomMutation(mutations)) return;
        if (state.mutationTimer) clearTimeout(state.mutationTimer);
        state.mutationTimer = setTimeout(() => {
          state.mutationTimer = null;
          if (!state.active) return;
          enqueueNewBubbles();
          attachComposerHelpers();
        }, 120);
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
    if (state.mutationTimer) clearTimeout(state.mutationTimer);
    state.mutationTimer = null;
    if (state.retranslateTimer) clearTimeout(state.retranslateTimer);
    state.retranslateTimer = null;
    state.observer?.disconnect();
    state.observer = null;
    restoreTranslations();
    return { ok: true, active: false };
  }

  function toggle() {
    const res = state.active ? disable() : enable();
    if (typeof window === "undefined" || !window.top || window.top === window.self) {
      broadcastChatStateToFrames(res.active);
    }
    return res;
  }

  initSettingsSync();

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("message", (e) => {
      const data = e?.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "VIE_CHAT_SYNC_REQ") {
        if (state.active) {
          try {
            e.source?.postMessage?.({ type: "VIE_CHAT_SYNC_STATE", active: true }, "*");
          } catch {}
        }
      } else if (data.type === "VIE_CHAT_SYNC_STATE") {
        if (data.active) enable();
        else disable();
      }
    });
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
      if (msg?.type === "SYNC_CHAT_FRAME_REQUEST") {
        if (state.active && (typeof window === "undefined" || !window.top || window.top === window.self)) {
          broadcastChatStateToFrames(true);
        }
        sendResponse?.({ ok: true, active: state.active });
        return false;
      }
      if (msg?.type === "GET_CHAT_TRANSLATE_STATE") {
        sendResponse({ ok: true, active: state.active });
        return false;
      }
    });
  }

  // Late-loading child iframes (e.g. YouTube Live Chat iframe) ask top frame if Chat Translate is already active
  if (typeof window !== "undefined" && window.top && window.top !== window.self) {
    try {
      window.top.postMessage({ type: "VIE_CHAT_SYNC_REQ" }, "*");
    } catch {}
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          { type: "RELAY_TAB_FRAMES", payload: { type: "SYNC_CHAT_FRAME_REQUEST" } },
          () => void chrome.runtime?.lastError
        );
      }
    } catch {}
  }

  root.VieChatTranslate = {
    enable,
    disable,
    toggle,
    isActive: () => state.active,
    collectBubbles,
    writeTranslatedToComposer,
    setChatReplyLang
  };
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

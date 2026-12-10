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
    hasActiveChildFrame: false,
    observer: null,
    io: null,
    ioMap: new WeakMap(),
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

  let outsideClickBound = false;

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
    if (/\bvie-chat-(?:pill|bilingual-card|composer-wrap|composer-btn|lang-btn|lang-menu|retry-btn|copy-btn)\b/.test(cls)) {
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
        `${OWN_UI_SELECTOR}, nav, [role='navigation'], [role='tablist'], [role='tree'], [aria-hidden='true']`
      )
    ) {
      return false;
    }
    const style = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
    return !style || (style.display !== "none" && style.visibility !== "hidden");
  }

  function extractChatContent(el) {
    const clone = el.cloneNode(true);
    clone
      .querySelectorAll?.(
        ".vie-chat-bilingual-card, .vie-chat-composer-wrap, .vie-chat-composer-btn, .vie-chat-lang-btn, .vie-chat-lang-menu, .vie-chat-copy-btn"
      )
      ?.forEach((n) => n.remove());

    // Convert <img alt="..."> emojis into their alt text
    clone.querySelectorAll?.("img")?.forEach((img) => {
      const alt = img.getAttribute?.("alt") || "";
      const txt = (el.ownerDocument || document).createTextNode(alt);
      img.replaceWith(txt);
    });

    const tokens = [];
    // Mask <pre> and <code> blocks with ⟦i⟧
    clone.querySelectorAll?.("pre, code")?.forEach((node) => {
      if (node.parentElement && node.parentElement.closest("pre, code")) return;
      const rawCode = String(node.textContent || "");
      if (!rawCode) return;
      const idx = tokens.length;
      tokens.push(rawCode);
      const placeholder = (el.ownerDocument || document).createTextNode(` ⟦${idx}⟧ `);
      node.replaceWith(placeholder);
    });

    // Preserve <br> as newline
    clone.querySelectorAll?.("br")?.forEach((br) => {
      br.replaceWith((el.ownerDocument || document).createTextNode("\n"));
    });

    let raw = String(clone.textContent || clone.innerText || "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    // Mask URLs and @mentions
    raw = raw.replace(/(https?:\/\/\S+|@[A-Za-z0-9_.-]+)/g, (match) => {
      const idx = tokens.length;
      tokens.push(match);
      return `⟦${idx}⟧`;
    });

    return { text: raw, tokens };
  }

  function textFor(el) {
    return extractChatContent(el).text;
  }

  function restoreChatTokens(text, tokens) {
    if (!tokens || !tokens.length) return text;
    return String(text || "").replace(/⟦\s*(\d+)\s*⟧/g, (_m, num) => {
      const idx = Number(num);
      return idx >= 0 && idx < tokens.length ? tokens[idx] : _m;
    });
  }

  function isSkippableChatNoise(text) {
    const s = String(text || "").trim();
    if (!s) return true;
    const withoutTokens = s.replace(/⟦\d+⟧/g, "").trim();
    if (!withoutTokens && /⟦\d+⟧/.test(s)) return true;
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
    const isTopFrame = typeof window === "undefined" || !window.top || window.top === window.self;
    const hasBubbles = state.translatedCount > 0 || state.queue.length > 0 || Boolean(doc.querySelector(BUBBLE_SELECTOR));
    if (!hasBubbles && !isTopFrame) return;
    if (isTopFrame && state.hasActiveChildFrame && !hasBubbles) {
      state.pillEl?.remove();
      state.pillEl = null;
      return;
    }

    if (!isTopFrame && hasBubbles) {
      try {
        window.top.postMessage({ type: "VIE_CHAT_ACTIVE_FRAME", active: true }, "*");
      } catch {}
    }

    if (!state.pillEl || !state.pillEl.isConnected) {
      const pill = doc.createElement("div");
      pill.id = "vie-chat-pill";
      pill.className = "vie-chat-pill";
      // Non-blocking top-right dock so bottom-right Send/Emoji controls stay unobstructed
      pill.style.top = "12px";
      pill.style.right = "12px";
      pill.style.bottom = "auto";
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
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const { text, tokens } = extractChatContent(el);
      if (text.length < MIN_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) continue;
      if (isSkippableChatNoise(text)) continue;
      if (state.processedText.get(el) === text || state.translating.has(el)) continue;
      // Pick the smallest matching bubble, ignoring interactive/action toolbars
      const nestedMatches = el.querySelectorAll ? [...el.querySelectorAll(BUBBLE_SELECTOR)] : [];
      const hasNestedBubble = nestedMatches.some(
        (n) =>
          n !== el &&
          !n.closest?.("button, [data-testid*='action'], [role='toolbar'], .vie-chat-bilingual-card")
      );
      if (hasNestedBubble) continue;
      selected.push({ el, text, tokens });
    }
    return selected;
  }

  function scheduleQueueFlush() {
    if (state.queue.length && !state.timer) {
      state.timer = setTimeout(() => {
        state.timer = null;
        flushQueue();
      }, 120);
    }
  }

  function enqueueNewBubbles(doc = typeof document !== "undefined" ? document : null) {
    if (!state.active) return;
    const items = collectBubbles(doc);
    for (const item of items) {
      state.translating.add(item.el);
      if (state.io) {
        state.ioMap.set(item.el, item);
        state.io.observe(item.el);
      } else {
        state.queue.push(item);
      }
    }
    scheduleQueueFlush();
    updateChatPill(doc);
  }

  function applyTranslation(item, translated, doc, isError = false) {
    const { el, text, tokens } = item;
    if (!el.isConnected) return false;

    // Clear stale cards BEFORE any early return (recycled DOM nodes)
    el.querySelectorAll(":scope > .vie-chat-bilingual-card").forEach((c) => c.remove());

    if (!isError && (!translated || textFor(el) !== text)) return false;

    const restored = isError ? "" : restoreChatTokens(translated, tokens);

    // Skip duplicating card when message is already in the target language
    if (!isError && restored.trim().toLowerCase() === restoreChatTokens(text, tokens).trim().toLowerCase()) {
      state.processedText.set(el, text);
      return false;
    }

    const card = doc.createElement("div");
    card.className = isError ? "vie-chat-bilingual-card is-error" : "vie-chat-bilingual-card vie-chat-translation";
    card.lang = state.targetLang || "vi";
    card.style.whiteSpace = "pre-wrap";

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
        const latest = extractChatContent(el);
        state.queue.push({ el, text: latest.text, tokens: latest.tokens });
        flushQueue();
      });
      if (typeof card.append === "function") {
        card.append(msgSpan, retryBtn);
      } else {
        card.appendChild(msgSpan);
        card.appendChild(retryBtn);
      }
    } else {
      card.textContent = restored;
      state.processedText.set(el, text);
      state.translatedCount++;
    }

    el.appendChild(card);
    el.dataset.vieChatTranslated = "1";
    updateChatPill(doc);
    return true;
  }

  function writeTranslatedToComposer(inp, out, doc = typeof document !== "undefined" ? document : null) {
    if (!inp || !out) return false;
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
      return true;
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
      // Do NOT clobber rich Slate/Lexical nodes with inp.textContent = out
      return false;
    }
    return true;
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
    });
    doc.querySelectorAll?.(".vie-chat-lang-menu [data-reply-lang]")?.forEach((optBtn) => {
      optBtn.classList?.toggle?.("is-active", optBtn.dataset.replyLang === meta.code);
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

  function isSearchInput(inp) {
    if (!inp) return false;
    const type = String(inp.getAttribute?.("type") || inp.type || "").toLowerCase();
    if (type === "search") return true;
    const role = String(inp.getAttribute?.("role") || "").toLowerCase();
    if (role === "searchbox") return true;
    if (inp.closest?.("[role='search']")) return true;
    const label = String(inp.getAttribute?.("aria-label") || "");
    const ph = String(inp.getAttribute?.("placeholder") || "");
    if (/\b(?:search|tìm)\b/i.test(label) || /\b(?:search|tìm)\b/i.test(ph)) return true;
    return false;
  }

  function closeAllLangMenus(doc = typeof document !== "undefined" ? document : null) {
    doc?.querySelectorAll?.(".vie-chat-lang-menu")?.forEach((m) => {
      if (m.style) m.style.display = "none";
    });
  }

  function positionPortaledLangMenu(menu, anchorBtn) {
    if (!menu?.style || !anchorBtn?.getBoundingClientRect) return;
    const r = anchorBtn.getBoundingClientRect();
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 720;
    menu.style.position = "fixed";
    menu.style.zIndex = "2147483647";
    menu.style.display = "inline-flex";
    const mw = menu.offsetWidth || 220;
    const mh = menu.offsetHeight || 36;
    const left = Math.max(8, Math.min(r.left, vw - mw - 8));
    const top = r.top - mh - 6 >= 8 ? r.top - mh - 6 : Math.min(vh - mh - 8, r.bottom + 6);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    menu.style.bottom = "auto";
    menu.style.right = "auto";
  }

  function attachComposerHelpers(doc = typeof document !== "undefined" ? document : null) {
    if (!state.active || !doc?.body) return;

    if (!outsideClickBound && typeof doc.addEventListener === "function") {
      outsideClickBound = true;
      doc.addEventListener("click", (e) => {
        const target = e.target;
        if (target?.closest?.(".vie-chat-lang-menu, .vie-chat-lang-btn")) return;
        closeAllLangMenus(doc);
      });
    }

    const inputs = doc.querySelectorAll(
      'yt-live-chat-text-input-field-renderer #input[contenteditable="true"], .input-message-input[contenteditable="true"], [contenteditable="true"][role="textbox"], textarea[placeholder*="message" i], textarea[placeholder*="nhắn" i], input[placeholder*="message" i]'
    );
    inputs.forEach((inp) => {
      if (inp.dataset.vieComposerBound || inp.closest(".vie-overlay, #vie-manga-toolbar, .vie-player-panel")) return;
      if (isSearchInput(inp)) return;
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

      const copyFallbackBtn = doc.createElement("button");
      copyFallbackBtn.type = "button";
      copyFallbackBtn.className = "vie-chat-copy-btn";
      copyFallbackBtn.style.display = "none";
      copyFallbackBtn.textContent = "📋 Copy bản dịch";

      const langBtn = doc.createElement("button");
      langBtn.type = "button";
      langBtn.className = "vie-chat-lang-btn";
      langBtn.textContent = `${meta.label} ▾`;
      langBtn.title = "Chọn ngôn ngữ đích khi dịch ô nhập (EN / JA / KO / ZH-CN / FR / VI)";

      const menu = doc.createElement("span");
      menu.className = "vie-chat-lang-menu vie-chat-lang-portaled";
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
        const wasOpen = menu.style.display !== "none";
        closeAllLangMenus(doc);
        if (!wasOpen) {
          positionPortaledLangMenu(menu, langBtn);
        }
      });

      let lastFallbackOut = "";
      copyFallbackBtn.addEventListener?.("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!lastFallbackOut) return;
        try {
          navigator.clipboard?.writeText?.(lastFallbackOut);
          copyFallbackBtn.textContent = "✅ Đã copy!";
          setTimeout(() => {
            copyFallbackBtn.style.display = "none";
            copyFallbackBtn.textContent = "📋 Copy bản dịch";
          }, 1800);
        } catch {}
      });

      btn.addEventListener?.("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (menu.style) menu.style.display = "none";
        copyFallbackBtn.style.display = "none";
        const tag = String(inp.tagName || "").toUpperCase();
        const isValInput = tag === "TEXTAREA" || tag === "INPUT";
        const rawInfo = isValInput
          ? { text: String(inp.value || "").trim(), tokens: [] }
          : extractChatContent(inp);
        const raw = rawInfo.text;
        if (!raw || !chrome?.runtime?.sendMessage) return;
        const targetOverride = getReplyLangMeta(state.chatReplyLang).code;
        if (btn.dataset) btn.dataset.loading = "1";
        btn.textContent = "⏳...";
        chrome.runtime.sendMessage({ type: "TRANSLATE", text: raw, targetLangOverride: targetOverride }, (res) => {
          if (btn.dataset) delete btn.dataset.loading;
          const latestMeta = getReplyLangMeta(state.chatReplyLang);
          btn.textContent = `🐸 Dịch gửi: ${latestMeta.label}`;
          const outRaw = String(res?.vi || "").trim();
          const out = restoreChatTokens(outRaw, rawInfo.tokens);
          if (!chrome.runtime.lastError && out) {
            const wrote = writeTranslatedToComposer(inp, out, doc);
            if (!wrote) {
              lastFallbackOut = out;
              copyFallbackBtn.style.display = "inline-flex";
            }
          }
        });
      });

      wrap.appendChild?.(btn);
      wrap.appendChild?.(copyFallbackBtn);
      wrap.appendChild?.(langBtn);
      (doc.body || wrap).appendChild?.(menu);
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
        if (translated) {
          applyTranslation(item, translated, document, false);
        } else {
          // Mark failed (el, text) so only manual retry re-queues it
          state.processedText.set(item.el, item.text);
          applyTranslation(item, "", document, true);
        }
        state.translating.delete(item.el);
      }
    } catch {
      for (const item of batch) {
        state.translating.delete(item.el);
        state.processedText.set(item.el, item.text);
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
        ".vie-chat-bilingual-card, .vie-chat-composer-wrap, .vie-chat-composer-btn, .vie-chat-lang-btn, .vie-chat-lang-menu, .vie-chat-copy-btn, #vie-chat-pill"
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
    state.ioMap = new WeakMap();
    if (typeof IntersectionObserver !== "undefined") {
      state.io = new IntersectionObserver(
        (entries) => {
          if (!state.active) return;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const item = state.ioMap.get(entry.target);
            state.io?.unobserve(entry.target);
            if (item) {
              state.ioMap.delete(entry.target);
              state.queue.push(item);
            }
          }
          scheduleQueueFlush();
        },
        { rootMargin: "200px 0px" }
      );
    }
    enqueueNewBubbles();
    attachComposerHelpers();
    updateChatPill();
    if (typeof MutationObserver !== "undefined" && document.body) {
      state.observer = new MutationObserver((mutations) => {
        if (!state.active) return;
        if (!hasExternalDomMutation(mutations)) return;
        // Bounded max-wait throttle (150ms) so continuous streams never starve
        if (!state.mutationTimer) {
          state.mutationTimer = setTimeout(() => {
            state.mutationTimer = null;
            if (!state.active) return;
            enqueueNewBubbles();
            attachComposerHelpers();
          }, 150);
        }
      });
      state.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    return { ok: true, active: true };
  }

  function disable() {
    state.active = false;
    state.hasActiveChildFrame = false;
    state.queue = [];
    state.translatedCount = 0;
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    if (state.mutationTimer) clearTimeout(state.mutationTimer);
    state.mutationTimer = null;
    if (state.retranslateTimer) clearTimeout(state.retranslateTimer);
    state.retranslateTimer = null;
    state.io?.disconnect();
    state.io = null;
    state.ioMap = new WeakMap();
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
      } else if (data.type === "VIE_CHAT_ACTIVE_FRAME") {
        if (typeof window === "undefined" || !window.top || window.top === window.self) {
          state.hasActiveChildFrame = Boolean(data.active);
          updateChatPill();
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

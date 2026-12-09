/**
 * VIE-Translate — Translate Toad AI
 * content/webpage.js — Immersive Full-Page Bilingual Web Translator (Viewport-lazy via IntersectionObserver)
 */

(function (root) {
  "use strict";

  const BLOCK_SELECTOR =
    "p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, td, th, dd, #content-text, [data-testid='tweetText'], div[slot='comment'] p, div[slot='comment'], [id$='-post-rtjson-content'] p, [id$='-post-rtjson-content']";
  const SKIP_ANCESTOR_SELECTOR = [
    ".vie-overlay",
    ".vie-web-trans",
    ".vie-web-pill",
    ".vie-chat-pill",
    ".vie-chat-bilingual-card",
    ".vie-player-panel",
    "#vie-mobile-dock",
    "#vie-selection-bubble",
    "#vie-manga-toolbar",
    ".vie-manga-wrapper",
    "script",
    "style",
    "noscript",
    "svg",
    "canvas",
    "code",
    "pre",
    "kbd",
    "nav",
    "header",
    "footer",
    "button",
    "input",
    "textarea",
    "select",
    "[contenteditable='true']",
    "[aria-hidden='true']"
  ].join(", ");

  const VIETNAMESE_DIACRITICS_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/g;

  const state = {
    active: false,
    hidden: false,
    targetLang: "vi",
    totalBlocks: 0,
    translatedCount: 0,
    attemptedCount: 0,
    failedCount: 0,
    failedItems: [],
    observer: null,
    retranslateTimer: null,
    queue: [],
    flushTimer: null,
    inFlight: false,
    processedBlocks: new WeakSet(),
    pillEl: null
  };

  function isLikelyVietnamese(text) {
    const s = String(text || "").trim();
    if (!s) return false;
    const matches = s.match(VIETNAMESE_DIACRITICS_RE);
    if (!matches || matches.length < 3) return false;
    const ratio = matches.length / Math.max(1, s.replace(/\s+/g, "").length);
    return ratio >= 0.08;
  }

  function extractDirectListItemText(liEl) {
    if (!liEl || !liEl.childNodes || typeof liEl.childNodes[Symbol.iterator] !== "function") {
      return "";
    }
    const parts = [];
    const NESTED_BLOCK_TAGS = new Set(["UL", "OL", "LI", "DL", "P", "DIV", "BLOCKQUOTE", "PRE", "TABLE", "H1", "H2", "H3", "H4", "H5", "H6"]);
    for (const child of liEl.childNodes) {
      if (!child) continue;
      if (child.nodeType === 3) {
        parts.push(child.textContent || "");
      } else if (child.nodeType === 1) {
        const tag = String(child.tagName || "").toUpperCase();
        if (NESTED_BLOCK_TAGS.has(tag)) continue;
        if (child.classList?.contains?.("vie-web-trans")) continue;
        if (child.querySelector?.("ul, ol, li, p, blockquote")) continue;
        parts.push(child.innerText || child.textContent || "");
      }
    }
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  function extractCleanBlockText(el) {
    if (el.querySelector?.(":scope > .vie-web-trans") && typeof el.cloneNode === "function") {
      try {
        const clone = el.cloneNode(true);
        clone.querySelectorAll?.(".vie-web-trans")?.forEach((n) => n.remove());
        return String(clone.innerText || clone.textContent || "").replace(/\s+/g, " ").trim();
      } catch {}
    }
    return String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function collectTranslatableBlocks(doc = typeof document !== "undefined" ? document : null, targetLang = "vi") {
    if (!doc || !doc.body) return [];
    const nodes = Array.from(doc.querySelectorAll(BLOCK_SELECTOR));
    const eligible = [];
    const seenEls = new Set();

    for (const el of nodes) {
      if (!el || seenEls.has(el) || state.processedBlocks.has(el)) continue;
      seenEls.add(el);
      if (el.closest && el.closest(SKIP_ANCESTOR_SELECTOR)) continue;

      let text = "";
      const hasNestedBlockNoLi = Boolean(el.querySelector && el.querySelector("p, h1, h2, h3, h4, h5, h6, blockquote"));
      if (hasNestedBlockNoLi) continue;

      const hasNestedLi = Boolean(el.querySelector && el.querySelector("li"));
      if (hasNestedLi) {
        // Only keep a parent <li> if it actually has direct text outside its nested sub-lists
        const isLi = String(el.tagName || "").toUpperCase() === "LI";
        if (!isLi) continue;
        text = extractDirectListItemText(el);
      } else {
        text = extractCleanBlockText(el);
      }

      if (text.length < 6) continue;
      if (/^[\d\s.,!?;:()\-+/*=@#$%^&[\]{}<>~`_|\\]+$/.test(text)) continue;
      if (targetLang === "vi" && isLikelyVietnamese(text)) continue;

      eligible.push({ el, text });
    }
    return eligible;
  }

  function injectTranslation(blockEl, translatedText, doc = typeof document !== "undefined" ? document : null, lang = "") {
    if (!blockEl || !translatedText || !doc) return null;
    const resolvedLang = lang || state.targetLang || "vi";
    const existing = blockEl.querySelector?.(":scope > .vie-web-trans");
    if (existing) {
      existing.lang = resolvedLang;
      existing.textContent = translatedText;
      return existing;
    }
    const span = doc.createElement("span");
    span.className = "vie-web-trans";
    span.lang = resolvedLang;
    span.setAttribute("data-vie-web", "1");
    span.textContent = translatedText;

    const nestedList =
      String(blockEl.tagName || "").toUpperCase() === "LI"
        ? blockEl.querySelector?.(":scope > ul, :scope > ol")
        : null;
    if (nestedList && typeof blockEl.insertBefore === "function") {
      blockEl.insertBefore(span, nestedList);
    } else {
      blockEl.appendChild(span);
    }
    return span;
  }

  function updatePill() {
    if (!state.pillEl || typeof document === "undefined") return;
    const statusSpan = state.pillEl.querySelector(".vie-web-pill-status");
    const toggleBtn = state.pillEl.querySelector("[data-action='toggle-hide']");
    const retryBtn = state.pillEl.querySelector("[data-action='retry']");
    if (retryBtn) {
      retryBtn.style.display = !state.inFlight && state.queue.length === 0 && state.failedItems.length > 0 ? "inline-flex" : "none";
    }
    if (statusSpan) {
      let nextStatus = "";
      if (state.totalBlocks === 0) {
        nextStatus = "🐸 Không tìm thấy đoạn văn cần dịch";
      } else if (state.queue.length === 0 && !state.inFlight && state.failedCount > 0) {
        nextStatus = state.translatedCount > 0
          ? `⚠️ Đã dịch ${state.translatedCount}/${state.totalBlocks} (${state.failedCount} lỗi)`
          : `⚠️ Lỗi dịch trang (${state.failedCount} đoạn)`;
      } else if (state.translatedCount < state.totalBlocks && (state.inFlight || state.queue.length > 0 || state.attemptedCount < state.totalBlocks)) {
        nextStatus = `🐸 Đang dịch ${state.translatedCount}/${state.totalBlocks}...`;
      } else {
        nextStatus = `🐸 Đã dịch ${state.translatedCount} đoạn`;
      }
      if (statusSpan.textContent !== nextStatus) {
        statusSpan.textContent = nextStatus;
      }
    }
    if (toggleBtn) {
      const nextToggle = state.hidden ? "👁️ Hiện dịch" : "🙈 Ẩn dịch";
      if (toggleBtn.textContent !== nextToggle) {
        toggleBtn.textContent = nextToggle;
      }
    }
  }

  function ensurePill() {
    if (typeof document === "undefined" || !document.body) return null;
    if (state.pillEl && (state.pillEl.isConnected || document.body.contains?.(state.pillEl))) return state.pillEl;

    const pill = document.createElement("div");
    pill.id = "vie-web-pill";
    pill.className = "vie-web-pill";
    pill.innerHTML = `
      <span class="vie-web-pill-status">🐸 Đang chuẩn bị...</span>
      <button type="button" class="vie-web-pill-btn" data-action="retry" style="display:none;">↻ Thử lại</button>
      <button type="button" class="vie-web-pill-btn" data-action="toggle-hide">🙈 Ẩn dịch</button>
      <button type="button" class="vie-web-pill-btn vie-web-pill-close" data-action="close" title="Tắt dịch trang">✕</button>
    `;
    pill.addEventListener("click", (e) => {
      const action = e.target.closest("button")?.dataset.action;
      if (action === "retry") {
        if (!state.inFlight && state.failedItems.length > 0) {
          const retryList = state.failedItems.splice(0);
          state.attemptedCount = Math.max(0, state.attemptedCount - retryList.length);
          state.failedCount = 0;
          state.queue.push(...retryList);
          updatePill();
          flushQueue();
        }
      } else if (action === "toggle-hide") {
        state.hidden = !state.hidden;
        document.documentElement.classList.toggle("vie-web-trans-hidden", state.hidden);
        updatePill();
      } else if (action === "close") {
        disable();
      }
    });
    document.body.appendChild(pill);
    state.pillEl = pill;
    updatePill();
    return pill;
  }

  async function flushQueue() {
    if (!state.active || state.inFlight || !state.queue.length) return;
    state.inFlight = true;
    const batch = state.queue.splice(0, 10);
    const texts = batch.map((b) => b.text);
    const batchLang = state.targetLang || "vi";
    updatePill();

    try {
      const res = await new Promise((resolve) => {
        if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
          chrome.runtime.sendMessage({ type: "TRANSLATE_PAGE_BATCH", texts }, (resp) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, results: {}, error: chrome.runtime.lastError.message });
              return;
            }
            resolve(resp || { ok: false, results: {} });
          });
        } else {
          resolve({ results: {} });
        }
      });
      if (!state.active || batchLang !== (state.targetLang || "vi")) return;
      const results = res?.results || {};
      for (const item of batch) {
        state.attemptedCount++;
        const trans = (results[item.text] || "").trim();
        if (trans) {
          injectTranslation(item.el, trans, document, batchLang);
          state.translatedCount++;
        } else {
          state.failedCount++;
          state.failedItems.push(item);
        }
      }
    } catch {
      state.attemptedCount += batch.length;
      state.failedCount += batch.length;
      state.failedItems.push(...batch);
    } finally {
      state.inFlight = false;
      updatePill();
      if (state.active && state.queue.length > 0) {
        state.flushTimer = setTimeout(flushQueue, 80);
      }
    }
  }

  function scheduleEnqueue(item) {
    if (!state.active || state.processedBlocks.has(item.el)) return;
    state.processedBlocks.add(item.el);
    state.queue.push(item);
    if (!state.flushTimer) {
      state.flushTimer = setTimeout(() => {
        state.flushTimer = null;
        flushQueue();
      }, 140);
    }
  }

  async function resolveCurrentTargetLang() {
    let targetLang = state.targetLang || "vi";
    try {
      if (root.VieStorage?.getSettings) {
        const s = await root.VieStorage.getSettings();
        if (s?.targetLang) targetLang = s.targetLang;
      } else if (typeof chrome !== "undefined" && chrome.storage?.local?.get) {
        const s = await new Promise((resolve) => {
          chrome.storage.local.get({ targetLang: "vi" }, (res) => resolve(res || {}));
        });
        if (s?.targetLang) targetLang = s.targetLang;
      }
    } catch {}
    state.targetLang = targetLang;
    return targetLang;
  }

  async function enable() {
    if (state.active || typeof document === "undefined") return;
    const targetLang = await resolveCurrentTargetLang();

    const items = collectTranslatableBlocks(document, targetLang);
    state.active = true;
    state.hidden = false;
    state.totalBlocks = items.length;
    state.translatedCount = 0;
    state.attemptedCount = 0;
    state.failedCount = 0;
    state.failedItems = [];
    state.queue = [];
    state.processedBlocks = new WeakSet();
    document.documentElement.classList.remove("vie-web-trans-hidden");
    ensurePill();

    if (!items.length) {
      updatePill();
      return { ok: true, count: 0 };
    }

    const itemByEl = new WeakMap();
    items.forEach((it) => itemByEl.set(it.el, it));

    if (typeof IntersectionObserver !== "undefined") {
      state.observer = new IntersectionObserver(
        (entries) => {
          if (!state.active) return;
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const it = itemByEl.get(entry.target);
              state.observer?.unobserve(entry.target);
              if (it) scheduleEnqueue(it);
            }
          }
        },
        { rootMargin: "350px 0px" }
      );
      items.forEach((it) => state.observer.observe(it.el));
    } else {
      items.slice(0, 40).forEach(scheduleEnqueue);
    }

    return { ok: true, count: items.length };
  }

  async function retranslateActiveWebpage() {
    if (!state.active || typeof document === "undefined") return;
    const wasHidden = state.hidden;
    if (state.flushTimer) {
      clearTimeout(state.flushTimer);
      state.flushTimer = null;
    }
    if (state.observer) {
      try { state.observer.disconnect(); } catch {}
      state.observer = null;
    }
    document.querySelectorAll?.(".vie-web-trans")?.forEach((el) => el.remove());
    state.active = false;
    state.inFlight = false;
    state.queue = [];
    state.processedBlocks = new WeakSet();
    await enable();
    if (wasHidden && state.active) {
      state.hidden = true;
      document.documentElement.classList.toggle("vie-web-trans-hidden", true);
      updatePill();
    }
  }

  function disable() {
    state.active = false;
    state.hidden = false;
    state.totalBlocks = 0;
    state.translatedCount = 0;
    state.attemptedCount = 0;
    state.failedCount = 0;
    state.failedItems = [];
    state.queue = [];
    state.processedBlocks = new WeakSet();
    if (state.flushTimer) {
      clearTimeout(state.flushTimer);
      state.flushTimer = null;
    }
    if (state.retranslateTimer) {
      clearTimeout(state.retranslateTimer);
      state.retranslateTimer = null;
    }
    if (state.observer) {
      try { state.observer.disconnect(); } catch {}
      state.observer = null;
    }
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("vie-web-trans-hidden");
      document.querySelectorAll(".vie-web-trans").forEach((el) => el.remove());
      document.getElementById("vie-web-pill")?.remove();
    }
    state.pillEl = null;
    return { ok: true, active: false };
  }

  async function toggle() {
    if (state.active) return disable();
    await enable();
    return { ok: true, active: true, totalBlocks: state.totalBlocks };
  }

  function isActive() {
    return state.active;
  }

  const onSettingsChanged = (changes, area) => {
    if (area && area !== "local") return;
    if (!changes || typeof changes !== "object") return;
    if ("targetLang" in changes && changes.targetLang?.newValue) {
      state.targetLang = changes.targetLang.newValue;
    }
    if (
      "targetLang" in changes ||
      "translationStyle" in changes ||
      "provider" in changes ||
      "customGlossary" in changes
    ) {
      if (!state.active) return;
      if (state.retranslateTimer) clearTimeout(state.retranslateTimer);
      state.retranslateTimer = setTimeout(() => {
        state.retranslateTimer = null;
        retranslateActiveWebpage().catch(() => {});
      }, 80);
    }
  };

  if (root.VieStorage?.onChanged) {
    root.VieStorage.onChanged((changes) => onSettingsChanged(changes, "local"));
  } else if (typeof chrome !== "undefined" && chrome.storage?.onChanged?.addListener) {
    chrome.storage.onChanged.addListener(onSettingsChanged);
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg?.type) return;
      if (typeof window !== "undefined" && window.top && window.top !== window.self) return;
      if (msg.type === "TOGGLE_WEBPAGE_TRANSLATE") {
        toggle().then(sendResponse).catch((err) => sendResponse({ ok: false, error: err?.message }));
        return true;
      }
      if (msg.type === "GET_WEBPAGE_STATE") {
        sendResponse({ ok: true, active: state.active, translatedCount: state.translatedCount, totalBlocks: state.totalBlocks });
        return false;
      }
    });
  }

  root.VieWebpage = {
    toggle,
    enable,
    disable,
    retranslateActiveWebpage,
    isActive,
    collectTranslatableBlocks,
    injectTranslation,
    isLikelyVietnamese
  };
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

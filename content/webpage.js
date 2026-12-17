/**
 * VIE-Translate — Translate Toad AI
 * content/webpage.js — Immersive Full-Page Bilingual Web Translator (Viewport-lazy via IntersectionObserver)
 */

(function (root) {
  "use strict";

  const BLOCK_SELECTOR = [
    "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "figcaption", "td", "th", "dd",
    "#content-text",
    "[data-testid='tweetText']",
    "div[slot='comment'] p", "div[slot='comment']",
    "[id$='-post-rtjson-content'] p", "[id$='-post-rtjson-content']",
    ".notion-text-block [data-content-editable-leaf='true']",
    ".notion-header-block [data-content-editable-leaf='true']",
    ".notion-sub_header-block [data-content-editable-leaf='true']",
    ".notion-sub_sub_header-block [data-content-editable-leaf='true']",
    "[class*='notion-'][class*='-block'] [data-content-editable-leaf='true']",
    "div.a3s div:not(:has(div:not(:empty), p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, table, pre))",
    "div.a3s:not(:has(div:not(:empty), p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, table, pre))"
  ].join(", ");

  const NOTION_LEAF_SELECTOR =
    ".notion-text-block [data-content-editable-leaf='true'], .notion-header-block [data-content-editable-leaf='true'], .notion-sub_header-block [data-content-editable-leaf='true'], .notion-sub_sub_header-block [data-content-editable-leaf='true'], [class*='notion-'][class*='-block'] [data-content-editable-leaf='true']";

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
    "body > header",
    "[role='banner']",
    "footer",
    "button",
    "input",
    "textarea",
    "select",
    "[contenteditable='true']",
    "[aria-hidden='true']"
  ].join(", ");

  const VIETNAMESE_DIACRITICS_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/g;
  const RTL_LANG_RE = /^(ar|he|fa|ur)(?:-|$)/i;

  const state = {
    active: false,
    hidden: false,
    collapsed: false,
    sessionGen: 0,
    targetLang: "vi",
    lastUrl: typeof location !== "undefined" ? location.href : "",
    totalBlocks: 0,
    translatedCount: 0,
    attemptedCount: 0,
    failedCount: 0,
    failedItems: [],
    observer: null,
    mutObserver: null,
    mutTimer: null,
    retranslateTimer: null,
    routeTimer: null,
    queue: [],
    flushTimer: null,
    inFlight: false,
    processedBlocks: new WeakSet(),
    itemByEl: new WeakMap(),
    pillEl: null
  };

  function isLikelyVietnamese(text) {
    const s = String(text || "").trim();
    if (!s) return false;
    const matches = s.match(VIETNAMESE_DIACRITICS_RE);
    if (!matches || matches.length < 2) return false;
    const ratio = matches.length / Math.max(1, s.replace(/\s+/g, "").length);
    return ratio >= 0.08;
  }

  function isElementVisible(el) {
    if (!el || typeof window === "undefined") return true;
    try {
      const cs = window.getComputedStyle(el);
      if (cs && (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0")) {
        return false;
      }
      if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) {
        return false;
      }
      if (typeof el.getBoundingClientRect === "function") {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return false;
      }
    } catch {}
    return true;
  }

  function extractBlockWithTokens(el) {
    if (!el) return { text: "", tokens: [] };
    const isLi = String(el.tagName || "").toUpperCase() === "LI";
    if (typeof el.cloneNode !== "function") {
      if (isLi && el.childNodes && typeof el.childNodes[Symbol.iterator] === "function") {
        return { text: extractDirectListItemText(el), tokens: [] };
      }
      return {
        text: String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim(),
        tokens: []
      };
    }

    const tokens = [];
    try {
      const clone = el.cloneNode(true);
      clone.querySelectorAll?.(".vie-web-trans, .mw-editsection, .katex-mathml, button, svg, script, style, noscript")?.forEach((n) => n.remove());

      // For <li>, strip nested list/block subtrees BEFORE token masking so inline <code>/<kbd>/.katex in outer <li> still get [[NT_i]] tokens
      if (isLi) {
        clone.querySelectorAll?.("ul, ol, dl, li, blockquote, table, p, h1, h2, h3, h4, h5, h6")?.forEach((n) => n.remove());
      }

      // Remove <pre> blocks from prose extraction (code blocks shouldn't be translated)
      clone.querySelectorAll?.("pre")?.forEach((n) => n.remove());

      // Mask inline code, kbd, and .katex formulas BEFORE stripping [aria-hidden="true"]
      const ntNodes = Array.from(clone.querySelectorAll?.("code, kbd, .katex") || []);
      for (const n of ntNodes) {
        if (!n.isConnected && !clone.contains(n)) continue;
        // Skip nested inline elements already inside another masked node
        if (n.parentElement && n.parentElement.closest("code, kbd, .katex")) continue;
        const idx = tokens.length;
        tokens.push(n.outerHTML);
        const placeholder = (el.ownerDocument || document).createTextNode(` [[NT_${idx}]] `);
        n.replaceWith(placeholder);
      }

      clone.querySelectorAll?.("[aria-hidden='true']")?.forEach((n) => n.remove());

      const raw = String(clone.textContent || "").replace(/\s+/g, " ").trim();
      return { text: raw, tokens };
    } catch {
      return {
        text: String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim(),
        tokens: []
      };
    }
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
        if (child.classList?.contains?.("mw-editsection")) continue;
        if (tag === "BUTTON" || tag === "SVG" || child.getAttribute?.("aria-hidden") === "true") continue;
        if (child.querySelector?.("ul, ol, li, p, blockquote")) continue;
        parts.push(child.innerText || child.textContent || "");
      }
    }
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  function extractCleanBlockText(el) {
    return extractBlockWithTokens(el).text;
  }

  function isCodeOnlyElement(el, extractedText) {
    const tag = String(el?.tagName || "").toUpperCase();
    if (tag !== "TD" && tag !== "TH" && tag !== "LI") return false;
    const stripped = String(extractedText || "").replace(/\[\[NT_\d+\]\]/g, "").replace(/[\s.,:;!?()\-_/\\|]+/g, "");
    if (!stripped) return true;
    return false;
  }

  function ensureShadowDomStyle(shadowRoot) {
    if (!shadowRoot || shadowRoot.querySelector?.("[data-vie-web-style='1']")) return;
    try {
      const style = document.createElement("style");
      style.setAttribute("data-vie-web-style", "1");
      style.textContent = `.vie-web-trans{display:block;margin:6px 0 10px;padding:6px 10px;border-inline-start:3px solid #22c55e;background:rgba(34,197,94,0.08);border-radius:4px;font-size:0.95em;line-height:1.5;white-space:normal;text-transform:none;word-break:break-word;}.vie-web-orig-hovered{outline:2px solid rgba(34,197,94,0.45);outline-offset:2px;border-radius:4px;}`;
      shadowRoot.appendChild(style);
    } catch {}
  }

  function collectShadowRoots(rootNode, out = []) {
    if (!rootNode || typeof rootNode.querySelectorAll !== "function") return out;
    const all = rootNode.querySelectorAll("*");
    for (const el of all) {
      if (el.shadowRoot) {
        out.push(el.shadowRoot);
        collectShadowRoots(el.shadowRoot, out);
      }
    }
    return out;
  }

  function collectTranslatableBlocksFromRoot(rootNode, targetLang, eligible, seenEls) {
    if (!rootNode || typeof rootNode.querySelectorAll !== "function") return;
    const nodes = Array.from(rootNode.querySelectorAll(BLOCK_SELECTOR));

    for (const el of nodes) {
      if (!el || seenEls.has(el) || state.processedBlocks.has(el)) continue;
      seenEls.add(el);

      const isNotionLeaf = Boolean(el.matches?.(NOTION_LEAF_SELECTOR));
      if (!isNotionLeaf && el.closest && el.closest(SKIP_ANCESTOR_SELECTOR)) continue;
      if (isNotionLeaf && el.closest && el.closest(".vie-overlay, .vie-web-trans, .vie-web-pill, nav, body > header, [role='banner'], footer")) continue;

      if (!isElementVisible(el)) continue;

      const hasNestedBlockNoLi = Boolean(el.querySelector && el.querySelector("p, h1, h2, h3, h4, h5, h6, blockquote"));
      if (hasNestedBlockNoLi) continue;

      const hasNestedLi = Boolean(el.querySelector && el.querySelector("li"));
      if (hasNestedLi && String(el.tagName || "").toUpperCase() !== "LI") continue;

      const { text, tokens } = extractBlockWithTokens(el);

      if (isCodeOnlyElement(el, text)) continue;
      const proseWithoutTokens = text.replace(/\[\[NT_\d+\]\]/g, "").trim();
      if (proseWithoutTokens.length < 6 && text.length < 6) continue;
      if (!proseWithoutTokens) continue;
      if (/^[\d\s.,!?;:()\-+/*=@#$%^&[\]{}<>~`_|\\]+$/.test(proseWithoutTokens)) continue;
      if (targetLang === "vi" && isLikelyVietnamese(proseWithoutTokens)) continue;

      eligible.push({ el, text, tokens });
    }
  }

  function collectTranslatableBlocks(doc = typeof document !== "undefined" ? document : null, targetLang = "vi") {
    if (!doc || !doc.body) return [];
    const eligible = [];
    const seenEls = new Set();

    collectTranslatableBlocksFromRoot(doc, targetLang, eligible, seenEls);

    const shadowRoots = collectShadowRoots(doc);
    for (const sr of shadowRoots) {
      ensureShadowDomStyle(sr);
      collectTranslatableBlocksFromRoot(sr, targetLang, eligible, seenEls);
    }

    return eligible;
  }

  function renderTextWithTokens(span, translatedText, tokens, doc) {
    if (!tokens || !tokens.length || !/\[\[\s*NT_\d+\s*\]\]/i.test(translatedText)) {
      span.textContent = translatedText;
      return;
    }
    span.textContent = "";
    const parts = translatedText.split(/(\[\[\s*NT_\d+\s*\]\])/gi);
    for (const part of parts) {
      const m = part.match(/^\[\[\s*NT_(\d+)\s*\]\]$/i);
      if (m) {
        const idx = Number(m[1]);
        const html = tokens[idx];
        if (html) {
          const tpl = doc.createElement("template");
          tpl.innerHTML = html;
          const node = tpl.content.firstElementChild;
          if (node) {
            node.classList?.add("vie-web-nt");
            span.appendChild(node);
            continue;
          }
        }
      }
      if (part) {
        span.appendChild(doc.createTextNode(part));
      }
    }
  }

  function isEditableOrNotionLeaf(el) {
    if (!el) return false;
    if (el.matches?.(NOTION_LEAF_SELECTOR)) return true;
    const ce = typeof el.getAttribute === "function" ? el.getAttribute("contenteditable") : null;
    return ce === "true" || ce === "" || ce === "plaintext-only" || el.isContentEditable === true;
  }

  function resolveEditableSiblingAnchor(blockEl, doc) {
    if (!isEditableOrNotionLeaf(blockEl)) return null;
    const parent = blockEl.parentNode || blockEl.parentElement;
    if (!parent) return null;
    let anchor = blockEl;
    while (
      anchor.parentElement &&
      anchor.parentElement !== doc?.body &&
      (anchor.parentElement.getAttribute?.("contenteditable") === "true" || anchor.parentElement.isContentEditable === true)
    ) {
      if ((anchor.parentElement.querySelectorAll?.(NOTION_LEAF_SELECTOR)?.length || 0) > 1) {
        break;
      }
      anchor = anchor.parentElement;
    }
    return anchor.parentNode || anchor.parentElement ? anchor : null;
  }

  function injectTranslation(blockEl, translatedText, doc = typeof document !== "undefined" ? document : null, lang = "", tokens = []) {
    if (!blockEl || !translatedText || !doc) return null;
    const resolvedLang = lang || state.targetLang || "vi";
    const resolvedDir = RTL_LANG_RE.test(resolvedLang) ? "rtl" : "ltr";
    const siblingAnchor = resolveEditableSiblingAnchor(blockEl, doc);

    const existing = siblingAnchor
      ? (siblingAnchor.nextElementSibling?.classList?.contains?.("vie-web-trans")
          ? siblingAnchor.nextElementSibling
          : null)
      : blockEl.querySelector?.(":scope > .vie-web-trans");

    if (existing) {
      existing.lang = resolvedLang;
      existing.dir = resolvedDir;
      renderTextWithTokens(existing, translatedText, tokens, doc);
      return existing;
    }

    const span = doc.createElement("span");
    span.className = "vie-web-trans";
    span.lang = resolvedLang;
    span.dir = resolvedDir;
    span.setAttribute("data-vie-web", "1");
    if (siblingAnchor) {
      span.setAttribute("contenteditable", "false");
    }
    renderTextWithTokens(span, translatedText, tokens, doc);

    span.addEventListener?.("mouseenter", () => blockEl.classList?.add?.("vie-web-orig-hovered"));
    span.addEventListener?.("mouseleave", () => blockEl.classList?.remove?.("vie-web-orig-hovered"));

    if (siblingAnchor) {
      if (typeof siblingAnchor.insertAdjacentElement === "function") {
        siblingAnchor.insertAdjacentElement("afterend", span);
      } else {
        const parent = siblingAnchor.parentNode || siblingAnchor.parentElement;
        if (parent && typeof parent.insertBefore === "function") {
          parent.insertBefore(span, siblingAnchor.nextSibling || null);
        } else {
          parent?.appendChild?.(span);
        }
      }
      return span;
    }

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

  function hasBottomSiblingWidget() {
    if (typeof document === "undefined") return false;
    const mangaTb = document.getElementById("vie-manga-toolbar");
    if (mangaTb && mangaTb.style.display !== "none") return true;
    const chatPill = document.getElementById("vie-chat-pill");
    if (chatPill && chatPill.style.display !== "none") return true;
    const mobileDock = document.getElementById("vie-mobile-dock");
    if (mobileDock && mobileDock.style.display !== "none") return true;
    return false;
  }

  function updatePill() {
    if (!state.pillEl || typeof document === "undefined") return;
    state.pillEl.classList?.toggle?.("is-collapsed", state.collapsed);
    state.pillEl.classList?.toggle?.("has-bottom-sibling", hasBottomSiblingWidget());

    const statusSpan = state.pillEl.querySelector(".vie-web-pill-status");
    const toggleBtn = state.pillEl.querySelector("[data-action='toggle-hide']");
    const retryBtn = state.pillEl.querySelector("[data-action='retry']");
    const collapseBtn = state.pillEl.querySelector("[data-action='collapse']");
    if (retryBtn) {
      retryBtn.style.display = !state.inFlight && state.queue.length === 0 && state.failedItems.length > 0 ? "inline-flex" : "none";
    }
    if (collapseBtn) {
      collapseBtn.textContent = state.collapsed ? `🐸 ${state.translatedCount}` : "▾";
      collapseBtn.title = state.collapsed ? "Mở rộng" : "Thu gọn";
    }
    if (statusSpan) {
      let nextStatus = "";
      if (state.totalBlocks === 0) {
        nextStatus = "🐸 Không tìm thấy đoạn văn cần dịch";
      } else if (state.queue.length === 0 && !state.inFlight && state.failedCount > 0) {
        nextStatus = state.translatedCount > 0
          ? `⚠️ Đã dịch ${state.translatedCount}/${state.totalBlocks} (${state.failedCount} lỗi)`
          : `⚠️ Lỗi dịch trang (${state.failedCount} đoạn)`;
      } else if (state.translatedCount < state.totalBlocks) {
        if (state.inFlight || state.queue.length > 0) {
          nextStatus = `🐸 Đang dịch ${state.translatedCount}/${state.totalBlocks}...`;
        } else {
          nextStatus = `🐸 Đã dịch ${state.translatedCount}/${state.totalBlocks} (cuộn để tiếp tục)`;
        }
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
      <button type="button" class="vie-web-pill-btn" data-action="collapse" title="Thu gọn">▾</button>
      <button type="button" class="vie-web-pill-btn vie-web-pill-close" data-action="close" title="Tắt dịch trang">✕</button>
    `;
    pill.addEventListener?.("click", (e) => {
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
      } else if (action === "collapse") {
        state.collapsed = !state.collapsed;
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
    const gen = state.sessionGen;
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
      if (!state.active || gen !== state.sessionGen || batchLang !== (state.targetLang || "vi")) return;
      if (res?.fallback) state.hadFallback = true;
      const results = res?.results || {};
      let batchFailed = 0;
      for (const item of batch) {
        state.attemptedCount++;
        const trans = (results[item.text] || "").trim();
        if (trans) {
          injectTranslation(item.el, trans, document, batchLang, item.tokens);
          state.translatedCount++;
        } else {
          state.failedCount++;
          state.failedItems.push(item);
          batchFailed++;
        }
      }
      if (batchFailed > 0) {
        scheduleAutoRetryFailed(Number(res?.retryAfterSec) || 0);
      }
    } catch {
      if (gen !== state.sessionGen) return;
      state.attemptedCount += batch.length;
      state.failedCount += batch.length;
      state.failedItems.push(...batch);
      scheduleAutoRetryFailed(0);
    } finally {
      if (gen === state.sessionGen) {
        state.inFlight = false;
        updatePill();
        if (state.active && state.queue.length > 0) {
          state.flushTimer = setTimeout(flushQueue, 80);
        }
      }
    }
  }

  function scheduleAutoRetryFailed(retryAfterSec = 0) {
    if (!state.active || !state.failedItems.length) return;
    if ((state.autoRetryCount || 0) >= 2 && retryAfterSec <= 0) return;
    if (state.autoRetryTimer) clearTimeout(state.autoRetryTimer);
    const delayMs = retryAfterSec > 0 ? Math.min(180000, retryAfterSec * 1000 + 800) : 2600;
    state.autoRetryTimer = setTimeout(() => {
      state.autoRetryTimer = null;
      if (!state.active || state.inFlight || !state.failedItems.length) return;
      state.autoRetryCount = (state.autoRetryCount || 0) + 1;
      resumeAfterCooldownRecovery("auto_retry");
    }, delayMs);
  }

  function resumeAfterCooldownRecovery(reason = "cooldown_recovered") {
    if (!state.active) return false;
    if (state.autoRetryTimer) {
      clearTimeout(state.autoRetryTimer);
      state.autoRetryTimer = null;
    }
    if (state.failedItems.length > 0) {
      const retryList = state.failedItems.splice(0);
      state.attemptedCount = Math.max(0, state.attemptedCount - retryList.length);
      state.failedCount = 0;
      state.queue.push(...retryList);
      const statusSpan = state.pillEl?.querySelector?.(".vie-web-pill-status");
      if (statusSpan) {
        statusSpan.textContent =
          reason === "auto_retry"
            ? `↻ Mạng ổn định — tự động dịch lại ${retryList.length} đoạn...`
            : `🔔 Hết cooldown — tự động dịch tiếp ${retryList.length} đoạn...`;
      }
      if (!state.inFlight) flushQueue();
      return true;
    }
    if (state.hadFallback && reason !== "auto_retry") {
      state.hadFallback = false;
      const statusSpan = state.pillEl?.querySelector?.(".vie-web-pill-status");
      if (statusSpan) {
        statusSpan.textContent = "🔔 Hết cooldown — tự động nâng cấp bản dịch AI...";
      }
      retranslateActiveWebpage().catch(() => {});
      return true;
    }
    return false;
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

  function observeNewItems(items) {
    if (!items.length || !state.active) return;
    items.forEach((it) => state.itemByEl.set(it.el, it));
    if (state.observer) {
      items.forEach((it) => state.observer.observe(it.el));
    } else {
      items.slice(0, 40).forEach(scheduleEnqueue);
    }
  }

  function handleDynamicDomOrRouteChange() {
    if (!state.active || typeof document === "undefined") return;
    if (typeof location !== "undefined" && location.href !== state.lastUrl) {
      state.lastUrl = location.href;
      retranslateActiveWebpage().catch(() => {});
      return;
    }
    const newItems = collectTranslatableBlocks(document, state.targetLang || "vi");
    if (newItems.length > 0) {
      state.totalBlocks += newItems.length;
      observeNewItems(newItems);
      updatePill();
    }
  }

  async function enable() {
    if (state.active || typeof document === "undefined") return;
    const gen = ++state.sessionGen;
    const targetLang = await resolveCurrentTargetLang();
    if (gen !== state.sessionGen) return { ok: false };

    state.lastUrl = typeof location !== "undefined" ? location.href : "";
    state.processedBlocks = new WeakSet();
    state.itemByEl = new WeakMap();
    const items = collectTranslatableBlocks(document, targetLang);
    state.active = true;
    state.hidden = false;
    state.totalBlocks = items.length;
    state.translatedCount = 0;
    state.attemptedCount = 0;
    state.failedCount = 0;
    state.failedItems = [];
    state.queue = [];
    document.documentElement.classList.remove("vie-web-trans-hidden");
    ensurePill();

    if (typeof IntersectionObserver !== "undefined") {
      state.observer = new IntersectionObserver(
        (entries) => {
          if (!state.active) return;
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const it = state.itemByEl.get(entry.target);
              state.observer?.unobserve(entry.target);
              if (it) scheduleEnqueue(it);
            }
          }
        },
        { rootMargin: "350px 0px" }
      );
    }

    if (typeof MutationObserver !== "undefined" && document.body) {
      state.mutObserver = new MutationObserver((mutations) => {
        if (!state.active) return;
        let relevant = false;
        for (const m of mutations) {
          if (m.type !== "childList" || !m.addedNodes?.length) continue;
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.id === "vie-web-pill" || n.classList?.contains("vie-web-trans")) continue;
            if (n.closest?.("#vie-web-pill, #vie-selection-bubble, #vie-manga-toolbar")) continue;
            relevant = true;
            break;
          }
          if (relevant) break;
        }
        if (!relevant && typeof location !== "undefined" && location.href !== state.lastUrl) {
          relevant = true;
        }
        if (!relevant) return;
        if (state.mutTimer) clearTimeout(state.mutTimer);
        state.mutTimer = setTimeout(() => {
          state.mutTimer = null;
          handleDynamicDomOrRouteChange();
        }, 180);
      });
      state.mutObserver.observe(document.body, { childList: true, subtree: true });
    }

    if (!items.length) {
      updatePill();
      return { ok: true, count: 0 };
    }

    observeNewItems(items);
    updatePill();
    return { ok: true, count: items.length };
  }

  async function retranslateActiveWebpage() {
    if (!state.active || typeof document === "undefined") return;
    const wasHidden = state.hidden;
    state.sessionGen++;
    if (state.flushTimer) {
      clearTimeout(state.flushTimer);
      state.flushTimer = null;
    }
    if (state.mutTimer) {
      clearTimeout(state.mutTimer);
      state.mutTimer = null;
    }
    if (state.routeTimer) {
      clearTimeout(state.routeTimer);
      state.routeTimer = null;
    }
    if (state.observer) {
      try { state.observer.disconnect(); } catch {}
      state.observer = null;
    }
    if (state.mutObserver) {
      try { state.mutObserver.disconnect(); } catch {}
      state.mutObserver = null;
    }
    document.querySelectorAll?.(".vie-web-trans")?.forEach((el) => el.remove());
    collectShadowRoots(document).forEach((sr) => {
      sr.querySelectorAll?.(".vie-web-trans")?.forEach((el) => el.remove());
    });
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
    state.sessionGen++;
    state.active = false;
    state.hidden = false;
    state.collapsed = false;
    state.inFlight = false;
    state.totalBlocks = 0;
    state.translatedCount = 0;
    state.attemptedCount = 0;
    state.failedCount = 0;
    state.failedItems = [];
    state.hadFallback = false;
    state.autoRetryCount = 0;
    state.queue = [];
    state.processedBlocks = new WeakSet();
    state.itemByEl = new WeakMap();
    if (state.autoRetryTimer) {
      clearTimeout(state.autoRetryTimer);
      state.autoRetryTimer = null;
    }
    if (state.flushTimer) {
      clearTimeout(state.flushTimer);
      state.flushTimer = null;
    }
    if (state.mutTimer) {
      clearTimeout(state.mutTimer);
      state.mutTimer = null;
    }
    if (state.retranslateTimer) {
      clearTimeout(state.retranslateTimer);
      state.retranslateTimer = null;
    }
    if (state.routeTimer) {
      clearTimeout(state.routeTimer);
      state.routeTimer = null;
    }
    if (state.observer) {
      try { state.observer.disconnect(); } catch {}
      state.observer = null;
    }
    if (state.mutObserver) {
      try { state.mutObserver.disconnect(); } catch {}
      state.mutObserver = null;
    }
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("vie-web-trans-hidden");
      document.querySelectorAll(".vie-web-trans").forEach((el) => el.remove());
      collectShadowRoots(document).forEach((sr) => {
        sr.querySelectorAll?.(".vie-web-trans")?.forEach((el) => el.remove());
      });
      document.querySelectorAll(".vie-web-orig-hovered").forEach((el) => el.classList.remove("vie-web-orig-hovered"));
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

  const onRouteEvent = () => {
    if (!state.active) return;
    if (typeof location !== "undefined" && location.href !== state.lastUrl) {
      state.lastUrl = location.href;
      retranslateActiveWebpage().catch(() => {});
      if (state.routeTimer) clearTimeout(state.routeTimer);
      state.routeTimer = setTimeout(() => {
        state.routeTimer = null;
        if (state.active) handleDynamicDomOrRouteChange();
      }, 150);
    } else {
      handleDynamicDomOrRouteChange();
      if (state.routeTimer) clearTimeout(state.routeTimer);
      state.routeTimer = setTimeout(() => {
        state.routeTimer = null;
        if (state.active) handleDynamicDomOrRouteChange();
      }, 150);
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener?.("popstate", onRouteEvent);
    window.addEventListener?.("hashchange", onRouteEvent);
  }
  const historyObj =
    typeof history !== "undefined" ? history : typeof window !== "undefined" ? window.history : null;
  if (historyObj && typeof historyObj === "object") {
    try {
      if (typeof historyObj.pushState === "function" && !historyObj.pushState.__vieWebPatched) {
        const origPushState = historyObj.pushState;
        const wrappedPushState = function (...args) {
          const ret = origPushState.apply(this, args);
          onRouteEvent();
          return ret;
        };
        wrappedPushState.__vieWebPatched = true;
        historyObj.pushState = wrappedPushState;
      }
      if (typeof historyObj.replaceState === "function" && !historyObj.replaceState.__vieWebPatched) {
        const origReplaceState = historyObj.replaceState;
        const wrappedReplaceState = function (...args) {
          const ret = origReplaceState.apply(this, args);
          onRouteEvent();
          return ret;
        };
        wrappedReplaceState.__vieWebPatched = true;
        historyObj.replaceState = wrappedReplaceState;
      }
    } catch {}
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
      if (msg.type === "VIE_COOLDOWN_RECOVERED") {
        state.autoRetryCount = 0;
        resumeAfterCooldownRecovery("cooldown_recovered");
        return false;
      }
    });
  }

  root.VieWebpage = {
    toggle,
    enable,
    disable,
    retranslateActiveWebpage,
    resumeAfterCooldownRecovery,
    isActive,
    collectTranslatableBlocks,
    extractBlockWithTokens,
    extractCleanBlockText,
    injectTranslation,
    isLikelyVietnamese
  };
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

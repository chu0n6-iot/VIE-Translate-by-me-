(function (root) {
  "use strict";

  const state = {
    active: false,
    minimized: false,
    tapModeActive: false,
    tapCleanup: null,
    targetLang: "vi",
    showingTranslations: true,
    altPeeking: false,
    regions: [],
    scannedImages: new Set(),
    inFlightImages: new WeakSet(),
    cachedOcr: new Map(),
    preflightDone: false,
    textTranslations: new Map(),
    textShowing: false,
    previousLines: [],
    dismissed: false,
    forceEnabled: false,
    resizeObserver: null,
    viewportObserver: null,
    domObserver: null,
    failedImages: new Map(),
    fallbackImages: new Set(),
    autoRecoveryTimer: null,
    autoRecoveryInProgress: false,
    autoRetryTimer: null,
    lastRecoveryCooldownUntil: 0,
    seriesProfile: { pronouns: "", glossary: [] }
  };

  function sendMessage(payload, timeoutMs = 45000) {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
        resolve(null);
        return;
      }
      let settled = false;
      const timer = timeoutMs > 0
        ? setTimeout(() => {
            if (settled) return;
            settled = true;
            resolve({ ok: false, timeout: true, error: "Quá thời gian phản hồi từ background." });
          }, timeoutMs)
        : null;
      chrome.runtime.sendMessage(payload, (res) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (chrome.runtime.lastError) resolve(null);
        else resolve(res);
      });
    });
  }
  const sendMessageWithTimeout = sendMessage;

  function collectAcrossShadowRoots(selector) {
    const roots = [document];
    const found = [];
    const visited = new Set();
    while (roots.length) {
      const r = roots.pop();
      if (!r || visited.has(r)) continue;
      visited.add(r);
      try {
        found.push(...r.querySelectorAll(selector));
        r.querySelectorAll("*").forEach((element) => {
          if (element.shadowRoot) roots.push(element.shadowRoot);
        });
      } catch {}
    }
    return found;
  }

  function isPlaceholderSrc(src) {
    const s = String(src || "").trim().toLowerCase();
    if (!s || s === "about:blank") return true;
    if (s.startsWith("data:image/gif") || s.startsWith("data:image/svg+xml")) return true;
    if (s.startsWith("data:image/") && s.length < 220) return true;
    return /(?:^|[/_-])(?:loading|spinner|placeholder|blank|lazy|dummy|spacer|transparent)(?:[._-]|$)/i.test(s);
  }

  function extractCssBgUrl(el) {
    if (!el || el.tagName === "IMG" || el.tagName === "CANVAS") return "";
    const ds = el.dataset || {};
    const directAttr = ds.bg || ds.background || ds.backgroundImage || el.getAttribute?.("data-bg") || el.getAttribute?.("data-background-image") || "";
    if (directAttr && !isPlaceholderSrc(directAttr)) return String(directAttr).trim();
    const inlineBg = el.style?.backgroundImage || "";
    let rawBg = inlineBg;
    if (!rawBg && typeof getComputedStyle === "function") {
      try {
        rawBg = getComputedStyle(el)?.backgroundImage || "";
      } catch {}
    }
    const match = String(rawBg || "").match(/url\(\s*["']?([^"')]+)["']?\s*\)/i);
    const url = match?.[1]?.trim() || "";
    return url && !isPlaceholderSrc(url) ? url : "";
  }

  function getImageSrc(img) {
    if (!img) return "";
    if (img.tagName && img.tagName !== "IMG" && img.tagName !== "CANVAS") {
      return extractCssBgUrl(img);
    }
    const ds = img.dataset || {};
    const attr = (name) => (typeof img.getAttribute === "function" ? img.getAttribute(name) : "") || "";
    const lazyCandidates = [
      ds.src,
      ds.lazySrc,
      ds.original,
      ds.lazy,
      ds.url,
      ds.fullSrc,
      ds.image,
      ds.img,
      ds.file,
      ds.echo,
      ds.cfsrc,
      attr("data-src"),
      attr("data-lazy-src"),
      attr("data-original"),
      attr("data-lazy"),
      attr("data-url"),
      attr("data-full-src"),
      attr("data-image"),
      attr("data-img"),
      attr("data-file")
    ].map((v) => String(v || "").trim()).filter(Boolean);

    const rawSrcset = ds.srcset || attr("data-srcset") || img.srcset || "";
    let srcsetUrl = "";
    if (rawSrcset) {
      srcsetUrl = rawSrcset.split(",")[0]?.trim().split(/\s+/)[0] || "";
    }
    if (!srcsetUrl && img.parentElement?.tagName === "PICTURE") {
      try {
        const sources = img.parentElement.querySelectorAll?.("source") || [];
        for (const sEl of sources) {
          const candSet = sEl.dataset?.srcset || sEl.getAttribute?.("data-srcset") || sEl.srcset || "";
          const first = candSet.split(",")[0]?.trim().split(/\s+/)[0] || "";
          if (first && !isPlaceholderSrc(first)) {
            srcsetUrl = first;
            break;
          }
        }
      } catch {}
    }

    const primary = String(img.currentSrc || img.src || "").trim();
    const tinyLoaded = (img.naturalWidth || 0) > 0 && (img.naturalWidth || 0) <= 4 && (img.naturalHeight || 0) <= 4;
    if (primary && !isPlaceholderSrc(primary) && !tinyLoaded) {
      return primary;
    }

    const realLazy = lazyCandidates.find((c) => !isPlaceholderSrc(c));
    if (realLazy) return realLazy;
    if (srcsetUrl && !isPlaceholderSrc(srcsetUrl)) return srcsetUrl;
    return primary || lazyCandidates[0] || srcsetUrl || "";
  }

  function findPageImages() {
    const imgsAndCanvases = [
      ...collectAcrossShadowRoots("img"),
      ...collectAcrossShadowRoots("canvas")
    ];
    const bgContainers = collectAcrossShadowRoots("[style*='background-image'], [data-bg], [data-background-image], .manga-page, .comic-page, .reader-page");
    const candidates = [...imgsAndCanvases];
    for (const el of bgContainers) {
      if (el.tagName === "IMG" || el.tagName === "CANVAS") continue;
      if (el.querySelector?.("img, canvas")) continue;
      if (extractCssBgUrl(el)) candidates.push(el);
    }

    return candidates.filter((element) => {
      if (element.closest?.("#vie-manga-toolbar, .vie-manga-layer, .vie-overlay, .vie-player-panel")) return false;
      const r = element.getBoundingClientRect ? element.getBoundingClientRect() : { width: 0, height: 0 };
      if (element.tagName === "CANVAS") {
        if (element.classList?.contains("vie-manga-inpaint-canvas")) return false;
        return element.width >= 240 && element.height >= 300;
      }
      if (element.tagName && element.tagName !== "IMG") {
        return r.width >= 220 && r.height >= 200 && Boolean(extractCssBgUrl(element));
      }
      const src = getImageSrc(element);
      const hasSource = Boolean(src) && !isPlaceholderSrc(src);
      const isMangaPlazaPage =
        location.hostname === "reader.mangaplaza.com" &&
        src.startsWith("blob:") &&
        element.naturalWidth >= 400 &&
        element.naturalHeight >= 220;
      if (isMangaPlazaPage) return true;
      if (r.width < 220 || r.height < 200) {
        if ((element.naturalWidth || 0) >= 400 && (element.naturalHeight || 0) >= 350 && (hasSource || Boolean(src))) {
          return true;
        }
        // Accept un-laid-out lazy manga images (height 0 before decode) when width >= 220 or inside reader viewport
        const isNotUiIcon = !/(?:avatar|logo|icon|favicon|badge|spinner|emoji|ads)/i.test(src);
        if (hasSource && isNotUiIcon && ((r.width >= 220 && r.height === 0) || (r.width === 0 && r.height === 0 && Boolean(element.dataset?.src || element.dataset?.lazySrc || element.dataset?.original || element.getAttribute?.("data-src"))))) {
          return true;
        }
        return false;
      }
      if (r.height < 280 && (element.naturalWidth || 0) < 600) return false;
      return hasSource || Boolean(src) || Boolean(element.naturalWidth || element.width);
    });
  }

  function isSocialOrArticlePlatform() {
    const host = (location.hostname || "").toLowerCase();
    return /(?:^|\.)(?:facebook\.com|tiktok\.com|instagram\.com|twitter\.com|x\.com|archiveofourown\.org|tumblr\.com|reddit\.com)$/.test(host);
  }

  function isSupportedMangaOrTextPage() {
    if (state.forceEnabled) return true;
    if (isSocialOrArticlePlatform()) return false;
    const host = (location.hostname || "").toLowerCase();
    const pathname = (location.pathname || "").toLowerCase();
    // Gate Pixiv & NicoSeiga strictly to comic/manga reader views (never single /artworks/ or homepage)
    if (/(?:^|\.)pixiv\.net$/.test(host)) {
      return /\/(?:manga|comic)(?:\/|$)/.test(pathname);
    }
    if (/(?:^|\.)seiga\.nicovideo\.jp$/.test(host)) {
      return /\/(?:comic|watch\/mg)/.test(pathname);
    }
    const knownHosts = /mangaplus|mangadex\.org|mangaplaza\.com|webtoons\.com|tapas\.io|bato\.to|xbato\.com|comick\.io|mangareader|mangarw\.com|mangaraw|mangakoma|rawkuma|rawdevart|rawotaku|klmanga|klz9|weloma|senmanga|nicomanga|nihonkuni|comic-walker|shonenjumpplus|tonarinoyj|yanmaga|comic-days|mangakakalot|manganato|chapmanganato|mangabat|asuracomic|mangafire|mangapark|nettruyen|truyenqq|manga\.|comic\.|\.reader\.|reader\./;
    if (knownHosts.test(host)) return true;
    // Exclude non-reader art/code/wiki hosts from generic path-keyword auto-enable
    const nonReaderHosts = /(?:^|\.)(?:deviantart\.com|artstation\.com|behance\.net|github\.com|gitlab\.com|bitbucket\.org|wikipedia\.org|wikimedia\.org|pinterest\.[^.]+)$/;
    if (!nonReaderHosts.test(host)) {
      const path = `${host}${pathname}`;
      if (/(?:^|[/_-])(?:manga|mangareader|comic|comics|webtoon|manhwa|manhua|speedreader)(?:[/_-]|$)/.test(path)) {
        return true;
      }
      if (/\/read(?:[/?]|$)/.test(pathname) && /(manga|raw|comic|chap|id=)/i.test(`${host}${location.search}${document.title}`)) {
        return true;
      }
    }
    try {
      const imgs = document.querySelectorAll("img");
      let tallComicImgs = 0;
      for (const img of imgs) {
        const nw = img.naturalWidth || 0;
        const nh = img.naturalHeight || 0;
        const r = img.getBoundingClientRect ? img.getBoundingClientRect() : { width: 0, height: 0 };
        if ((nw >= 450 && nh >= 550) || (r.width >= 360 && r.height >= 450)) {
          tallComicImgs++;
          if (tallComicImgs >= 3) break;
        }
      }
      if (tallComicImgs >= 3 && /(manga|manhwa|manhua|webtoon|comic|chapter|chap|read)/i.test(`${document.title} ${location.href}`) && !nonReaderHosts.test(host)) {
        return true;
      }
    } catch {}
    return false;
  }

  function getMangaSeriesSlug() {
    const host = (location.hostname || "local").toLowerCase();
    const parts = (location.pathname || "/").split("/").filter(Boolean);
    const cleaned = [];
    for (const seg of parts) {
      if (/^(?:chapter|chap|ch|episode|ep|c)[-_]?\d+/i.test(seg) || /^\d+(?:\.\d+)?$/.test(seg)) break;
      cleaned.push(seg);
      if (cleaned.length >= 2) break;
    }
    return `${host}/${cleaned.join("/") || "default"}`;
  }

  function extractMangaSeriesContext(urlOverride = "", titleOverride = "") {
    let pathname = "";
    try {
      pathname = urlOverride ? new URL(urlOverride).pathname : (location.pathname || "");
    } catch {
      pathname = String(urlOverride || location.pathname || "");
    }
    const rawPageTitle = String(titleOverride || (typeof document !== "undefined" ? document.title : "") || "").trim();
    const segments = pathname.split("/").filter(Boolean).map((s) => {
      try { return decodeURIComponent(s); } catch { return s; }
    });

    let chapterLabel = "";
    let slugSeries = "";
    for (const seg of segments) {
      const noExt = seg.replace(/\.(?:html?|php|aspx?)$/i, "");
      const chapMatch = noExt.match(/(?:^|[-_])(?:chapter|chap|ch|episode|ep)[-_]?(\d+(?:\.\d{1,2})?)(?:[._-]\d{3,})?$/i);
      if (chapMatch && !chapterLabel) {
        chapterLabel = `Chapter ${chapMatch[1]}`;
        continue;
      }
      if (/^(?:manga|comic|comics|manhwa|manhua|webtoon|read|title|series|raw|viewer|chapter|chapters)$/i.test(noExt)) {
        continue;
      }
      if (!slugSeries && /[a-z\u3040-\u9fff\uac00-\ud7af]/i.test(noExt)) {
        const cleaned = noExt
          .replace(/(?:[-_](?:raw|manga|manhwa|manhua|webtoon|comic|free|online|scan|scans|eng|jp|vn|vi))+(?:[-_]\d+)*$/gi, "")
          .replace(/[-_]\d{2,}$/g, "")
          .replace(/[-_]+/g, " ")
          .trim();
        if (cleaned) {
          slugSeries = cleaned.replace(/\b[a-z]/g, (c) => c.toUpperCase());
        }
      }
    }

    if (!chapterLabel && rawPageTitle) {
      const tm = rawPageTitle.match(/(?:chapter|chap|ch\.?|tập|chương|第)\s*(\d+(?:\.\d+)?)/i);
      if (tm) chapterLabel = `Chapter ${tm[1]}`;
    }

    let titleSeries = rawPageTitle
      .replace(/\s*[-|–—:•]\s*(?:read\s+online|manga\s*raw|raw\s*manga|free|nihonkuni|klmanga|mangadex|mangaplus|rawkuma|weloma|nettruyen|truyenqq).*$/i, "")
      .replace(/\b(?:chapter|chap|ch\.?|tập|chương)\s*\d+(?:\.\d+)?.*$/i, "")
      .replace(/\b(?:raw|manga|manhwa|manhua|webtoon|read\s+online)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .replace(/^[-|–—:\s]+|[-|–—:\s]+$/g, "")
      .trim();

    if (!titleSeries && typeof document !== "undefined" && typeof document.querySelector === "function") {
      try {
        const h1 = document.querySelector("h1, .manga-title, .series-title, .breadcrumb a");
        const txt = String(h1?.textContent || "").trim();
        if (txt) {
          titleSeries = txt
            .replace(/\b(?:chapter|chap|ch\.?|tập|chương)\s*\d+(?:\.\d+)?.*$/i, "")
            .replace(/\b(?:raw|manga)\b/gi, "")
            .trim();
        }
      } catch {}
    }

    const seriesTitle = slugSeries && (!titleSeries || titleSeries.length > 60)
      ? slugSeries
      : (titleSeries || slugSeries || "");
    return { seriesTitle, chapterLabel, pageTitle: rawPageTitle };
  }

  function loadSeriesProfile() {
    const slug = getMangaSeriesSlug();
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.storage?.local?.get) {
        resolve(state.seriesProfile);
        return;
      }
      try {
        chrome.storage.local.get({ mangaSeriesProfiles: {} }, (res) => {
          const all = res?.mangaSeriesProfiles || {};
          const prof = all[slug];
          if (prof && typeof prof === "object") {
            state.seriesProfile = {
              pronouns: String(prof.pronouns || ""),
              glossary: Array.isArray(prof.glossary) ? prof.glossary : []
            };
          }
          resolve(state.seriesProfile);
        });
      } catch {
        resolve(state.seriesProfile);
      }
    });
  }

  async function retranslateWithSeriesProfile() {
    const activeImgs = [];
    for (const [img, ocr] of state.cachedOcr.entries()) {
      if (!img?.isConnected) {
        state.cachedOcr.delete(img);
        state.scannedImages.delete(img);
        continue;
      }
      const wasScanned = state.scannedImages.has(img) || img.dataset?.vieTranslated === "1";
      delete ocr.translations;
      if (Array.isArray(ocr.regions)) {
        ocr.regions.forEach((r) => {
          if (r && "translation" in r) r.translation = "";
        });
      }
      state.scannedImages.delete(img);
      if (img.dataset) delete img.dataset.vieTranslated;
      if (state.active || wasScanned) {
        activeImgs.push([img, ocr]);
      } else {
        state.cachedOcr.delete(img);
      }
    }

    if (!state.active && !activeImgs.length) {
      state.preflightDone = false;
    }

    for (const [img, ocr] of activeImgs) {
      if (!img.isConnected) continue;
      setPageBadge(img, "⏳ Đang dịch lại xưng hô...");
      try {
        if (Array.isArray(ocr.regions) && ocr.regions.length) {
          ocr.translations = await translateMangaOcr(ocr, { forceRefine: true });
          await renderRegions(img, ocr);
          state.scannedImages.add(img);
        }
      } catch (err) {
        console.warn("[VIE Manga] Series profile retranslate:", err);
      } finally {
        setPageBadge(img, "");
      }
    }

    const captureOverlays = typeof document !== "undefined"
      ? Array.from(document.querySelectorAll?.(".vie-manga-capture-overlay") || [])
      : [];
    for (const ov of captureOverlays) {
      if (!ov?._ocr || !Array.isArray(ov._ocr.regions) || !ov._ocr.regions.length) continue;
      delete ov._ocr.translations;
      ov._ocr.regions.forEach((r) => {
        if (r && "translation" in r) r.translation = "";
      });
      try {
        const newTrans = await translateMangaOcr(ov._ocr, { forceRefine: true });
        if (Array.isArray(ov._records)) {
          ov._ocr.regions.forEach((r, idx) => {
            const vi = String(newTrans[idx]?.vi || newTrans[idx] || "").trim();
            const rec =
              ov._records.find((x) => x.origIndex === idx) ||
              ov._records.find((x) => x.orig === String(r.text || "").trim());
            if (rec && vi) {
              rec.vi = vi;
              const ta = rec.el?.querySelector?.("textarea");
              if (ta) ta.value = vi;
              if (rec.el) rec.el.title = `Gốc: ${rec.orig}\nDịch: ${rec.vi}\n(Nháy đúp để sửa • Kéo để di chuyển)`;
            }
          });
        }
        ov._repaintCaptureCanvas?.();
      } catch (err) {
        console.warn("[VIE Manga] Capture overlay retranslate:", err);
      }
    }

    if (state.textTranslations.size > 0) {
      state.textTranslations.clear();
      hideTextTranslations();
      if (state.active && state.forceEnabled && isSocialOrArticlePlatform()) {
        const n = await scanTextBlocks();
        if (n > 0) showTextTranslations();
      }
    }

    updateToolbarScanSummary();
  }

  function saveSeriesProfile(pronouns, glossary) {
    const slug = getMangaSeriesSlug();
    state.seriesProfile = {
      pronouns: String(pronouns || "").trim(),
      glossary: Array.isArray(glossary) ? glossary : []
    };
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.storage?.local?.get) {
        resolve(state.seriesProfile);
        return;
      }
      try {
        chrome.storage.local.get({ mangaSeriesProfiles: {} }, (res) => {
          const all = { ...(res?.mangaSeriesProfiles || {}) };
          all[slug] = state.seriesProfile;
          chrome.storage.local.set({ mangaSeriesProfiles: all }, () => resolve(state.seriesProfile));
        });
      } catch {
        resolve(state.seriesProfile);
      }
    });
  }

  function toggleSeriesPopover() {
    const existing = document.querySelector(".vie-manga-series-popover");
    if (existing) {
      existing.remove();
      return;
    }
    const pop = document.createElement("div");
    pop.className = "vie-manga-series-popover";
    const glossaryLines = (state.seriesProfile.glossary || [])
      .filter((g) => g && g.src)
      .map((g) => `${g.src} => ${g.target || ""}`)
      .join("\n");
    pop.innerHTML = `
      <div class="vie-manga-pop-head">
        <span>🎭 Xưng hô &amp; Từ điển bộ truyện</span>
        <button type="button" class="vie-manga-pop-close" data-series-close aria-label="Đóng">✕</button>
      </div>
      <label class="vie-manga-pop-label">Kiểu xưng hô (VD: tao-mày, huynh-đệ, tôi-em):</label>
      <input type="text" class="vie-manga-pop-input" data-series-pronouns value="${String(state.seriesProfile.pronouns || "").replace(/"/g, "&quot;")}" placeholder="VD: tao-mày / huynh-đệ">
      <label class="vie-manga-pop-label">Tên riêng / Từ điển (mỗi dòng: Gốc =&gt; Dịch):</label>
      <textarea class="vie-manga-pop-input vie-manga-pop-textarea" data-series-glossary rows="4" placeholder="田中 => Tanaka&#10;先輩 => Tiền bối">${glossaryLines.replace(/</g, "&lt;")}</textarea>
      <div class="vie-manga-pop-footer">
        <button type="button" class="vie-manga-pop-save" data-series-save>✓ Lưu cho bộ này</button>
      </div>
    `;
    pop.querySelector("[data-series-close]")?.addEventListener?.("click", () => {
      root.VieDOM?.playUiSound?.("tick");
      pop.remove();
    });
    pop.querySelector("[data-series-save]")?.addEventListener?.("click", async () => {
      const pronouns = pop.querySelector("[data-series-pronouns]")?.value || "";
      const rawGloss = pop.querySelector("[data-series-glossary]")?.value || "";
      const glossary = rawGloss
        .split(/\n+/)
        .map((line) => {
          const parts = line.split(/=>|->|=/);
          if (parts.length < 2) return null;
          const src = parts[0].trim();
          const target = parts.slice(1).join("=").trim();
          return src && target ? { src, target, enabled: true } : null;
        })
        .filter(Boolean);
      await saveSeriesProfile(pronouns, glossary);
      root.VieDOM?.playUiSound?.("chime");
      pop.remove();
      const hasActiveWork =
        state.active ||
        state.scannedImages.size > 0 ||
        state.cachedOcr.size > 0 ||
        Boolean(document.querySelector?.(".vie-manga-capture-overlay")) ||
        state.textTranslations.size > 0;
      if (hasActiveWork) {
        showMangaNotice("⏳ Đã lưu xưng hô — đang dịch lại các trang đang mở...", 3000);
        await retranslateWithSeriesProfile();
        showMangaNotice("✅ Đã áp dụng xưng hô & từ điển cho các trang đang mở!", 2800);
      } else {
        showMangaNotice("✅ Đã lưu xưng hô & từ điển cho bộ truyện này!", 2500);
      }
    });
    document.body.appendChild(pop);
  }

  function closeMangaMoreMenu(toolbar = null) {
    const tb = toolbar || document.getElementById("vie-manga-toolbar");
    if (!tb) return;
    tb.classList?.remove?.("is-menu-open");
    const menu = tb.querySelector?.(".vie-manga-more-menu");
    if (menu) menu.hidden = true;
    const moreBtn = tb.querySelector?.('[data-action="more"]');
    if (moreBtn) {
      moreBtn.classList?.remove?.("is-active");
      moreBtn.setAttribute?.("aria-expanded", "false");
    }
  }

  function toggleMangaMoreMenu(toolbar = null) {
    const tb = toolbar || document.getElementById("vie-manga-toolbar");
    if (!tb) return;
    const menu = tb.querySelector?.(".vie-manga-more-menu");
    if (!menu) return;
    const willOpen = Boolean(menu.hidden);
    menu.hidden = !willOpen;
    tb.classList?.toggle?.("is-menu-open", willOpen);
    const moreBtn = tb.querySelector?.('[data-action="more"]');
    if (moreBtn) {
      moreBtn.classList?.toggle?.("is-active", willOpen);
      moreBtn.setAttribute?.("aria-expanded", willOpen ? "true" : "false");
    }
  }

  function toggleMinimizeToolbar() {
    const toolbar = document.getElementById("vie-manga-toolbar");
    if (!toolbar) return;
    closeMangaMoreMenu(toolbar);
    state.minimized = !state.minimized;
    toolbar.classList?.toggle?.("is-minimized", state.minimized);
    const minBtn = toolbar.querySelector('[data-action="minimize"]');
    if (minBtn) {
      minBtn.textContent = state.minimized ? "＋" : "—";
      minBtn.title = state.minimized
        ? "Mở rộng thanh công cụ Dịch truyện"
        : "Thu gọn thanh công cụ (giữ nguyên bản dịch trên trang)";
    }
  }

  function ensureToolbar() {
    if (state.dismissed) return null;
    if (!document.body) return null;
    if (!isSupportedMangaOrTextPage()) return null;
    let toolbar = document.getElementById("vie-manga-toolbar");
    if (toolbar) return toolbar;
    toolbar = document.createElement("div");
    toolbar.id = "vie-manga-toolbar";
    toolbar.className = state.minimized ? "vie-manga-toolbar is-minimized" : "vie-manga-toolbar";
    const toadIconUrl =
      typeof chrome !== "undefined" && typeof chrome.runtime?.getURL === "function"
        ? chrome.runtime.getURL("assets/translate-toad.png")
        : "";
    const brandIconHtml = toadIconUrl
      ? `<img class="vie-manga-brand-img" src="${toadIconUrl}" alt="Toad" width="18" height="18" draggable="false">`
      : `<span>🐸</span>`;
    toolbar.innerHTML = `
      <div class="vie-manga-dock-main">
        <span class="vie-manga-brand" aria-hidden="true">${brandIconHtml}</span>
        <button type="button" data-action="scan" class="primary" title="Quét &amp; dịch các trang truyện đang xem">⏳ Đang quét...</button>
        <span class="vie-manga-sep" aria-hidden="true"></span>
        <button type="button" data-action="snip" class="vie-manga-chip" title="Kéo chuột khoanh vùng bong bóng thoại để dịch nhanh (Alt+X)">✂️ Khoanh</button>
        <button type="button" data-action="tap" class="vie-manga-chip" title="Bật/tắt chế độ chạm liên tiếp vào bong bóng thoại để dịch ngay">👆 Chạm</button>
        <button type="button" data-action="toggle" class="vie-manga-chip is-on" title="Bật/tắt nhanh lớp dịch để so sánh ảnh gốc (hoặc giữ Alt)">👁️ Dịch</button>
        <button type="button" data-action="more" class="vie-manga-icon-btn" title="Thêm công cụ: Chụp quét, Dò sót, Xưng hô, Xuất PNG/PDF/Excel" aria-expanded="false">⋯</button>
        <span class="vie-manga-sep" aria-hidden="true"></span>
        <button type="button" data-action="minimize" class="vie-manga-icon-btn" title="Thu gọn thanh công cụ (giữ nguyên bản dịch trên trang)">${state.minimized ? "＋" : "—"}</button>
        <button type="button" data-action="clear" class="vie-manga-icon-btn vie-manga-close-btn" title="Đóng thanh công cụ &amp; xóa toàn bộ lớp dịch Manga">✕</button>
      </div>
      <div class="vie-manga-more-menu" hidden>
        <div class="vie-manga-menu-section">
          <div class="vie-manga-menu-label">Công cụ quét &amp; bộ truyện</div>
          <div class="vie-manga-menu-grid">
            <button type="button" data-action="capture" title="Chụp &amp; dịch toàn bộ khung hình đang xem (vượt lỗi blob/canvas/DRM)">📸 Chụp quét</button>
            <button type="button" data-action="rescan" title="Quét lại các trang còn sót">🔎 Dò sót</button>
            <button type="button" data-action="series" title="Cài đặt xưng hô &amp; từ điển riêng cho bộ truyện này">🎭 Xưng hô</button>
          </div>
        </div>
        <div class="vie-manga-menu-section">
          <div class="vie-manga-menu-label">Xuất bản dịch</div>
          <div class="vie-manga-menu-grid">
            <button type="button" data-action="png" title="Tải trang truyện / vùng chụp đã dịch dưới dạng ảnh PNG">🖼️ PNG</button>
            <button type="button" data-action="pdf" title="Xuất bản dịch ra PDF">📄 PDF</button>
            <button type="button" data-action="xls" title="Xuất lời thoại song ngữ ra bảng Excel">📊 Excel</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(toolbar);
    toolbar.addEventListener?.("click", (e) => {
      const btn = e.target.closest("button");
      const action = btn?.dataset?.action;
      if (!action) return;
      if (action === "more") {
        root.VieDOM?.playUiSound?.("tick");
        toggleMangaMoreMenu(toolbar);
        return;
      }
      if (btn.closest?.(".vie-manga-more-menu")) {
        closeMangaMoreMenu(toolbar);
      }
      if (action === "scan") { root.VieDOM?.playUiSound?.("croak"); scanVisiblePages(); }
      if (action === "capture") { root.VieDOM?.playUiSound?.("croak"); captureVisibleScreenAndScan(); }
      if (action === "snip") { root.VieDOM?.playUiSound?.("pop"); startSnipSelection(); }
      if (action === "tap") { root.VieDOM?.playUiSound?.("pop"); startTapBubbleMode(); }
      if (action === "toggle") { toggleTranslationVisibility(); }
      if (action === "series") { root.VieDOM?.playUiSound?.("pop"); toggleSeriesPopover(); }
      if (action === "rescan") { root.VieDOM?.playUiSound?.("pop"); rescanMissing(); }
      if (action === "png") { root.VieDOM?.playUiSound?.("chime"); exportPNG(); }
      if (action === "pdf") { root.VieDOM?.playUiSound?.("chime"); exportPDF(); }
      if (action === "xls") { root.VieDOM?.playUiSound?.("chime"); exportExcel(); }
      if (action === "minimize") { root.VieDOM?.playUiSound?.("tick"); toggleMinimizeToolbar(); }
      if (action === "clear") { root.VieDOM?.playUiSound?.("toggle_off"); dismissToolbar(); }
    });
    if (!document._vieMangaOutsideClickBound && typeof document.addEventListener === "function") {
      document._vieMangaOutsideClickBound = true;
      document.addEventListener("click", (ev) => {
        const tb = document.getElementById("vie-manga-toolbar");
        if (tb && tb.classList?.contains?.("is-menu-open") && !ev.target?.closest?.("#vie-manga-toolbar")) {
          closeMangaMoreMenu(tb);
        }
      });
    }
    return toolbar;
  }

  function syncTranslationVisibilityUI() {
    const show = state.showingTranslations && !state.altPeeking;
    const layers = document.querySelectorAll(".vie-manga-layer, .vie-manga-capture-overlay");
    layers.forEach((layer) => {
      layer.style.display = show ? "" : "none";
    });
    document.querySelectorAll(".vie-manga-text-card").forEach((card) => {
      card.style.display = show ? "" : "none";
    });
    const toolbar = document.getElementById("vie-manga-toolbar");
    const toggleBtn = toolbar?.querySelector('[data-action="toggle"]');
    if (toggleBtn) {
      toggleBtn.textContent = state.showingTranslations ? "👁️ Dịch" : "👁️ Gốc";
      toggleBtn.classList?.toggle?.("is-on", Boolean(state.showingTranslations));
      toggleBtn.classList?.toggle?.("is-orig", !state.showingTranslations);
    }
  }

  function toggleTranslationVisibility() {
    state.showingTranslations = !state.showingTranslations;
    root.VieDOM?.playUiSound?.(state.showingTranslations ? "toggle_on" : "toggle_off");
    syncTranslationVisibilityUI();
  }

  function computeTallStripSlices(width, height, maxSliceHeight = 1500, overlapPx = 150) {
    const w = Number(width) || 0;
    const h = Number(height) || 0;
    if (w <= 0 || h <= 0) return [];
    // Only slice ultra-tall webtoon/manhwa vertical strips so text stays crisp instead of being squished to <200px wide
    if (h <= Math.max(2200, w * 2.4)) {
      return [{ y: 0, h, yPct: 0, hPct: 100 }];
    }
    const step = Math.max(400, maxSliceHeight - overlapPx);
    const slices = [];
    for (let y = 0; y < h; y += step) {
      const sh = Math.min(maxSliceHeight, h - y);
      if (sh < 220 && slices.length > 0) break;
      slices.push({
        y,
        h: sh,
        yPct: (y / h) * 100,
        hPct: (sh / h) * 100
      });
      if (y + sh >= h) break;
      if (slices.length >= 12) break;
    }
    return slices;
  }

  function drawSourceToJpeg(source, maxW = 1400, maxH = 2200, quality = 0.88) {
    const rawW = source.naturalWidth || source.width;
    const rawH = source.naturalHeight || source.height;
    if (!rawW || !rawH) return null;
    const scale = Math.min(1, maxW / rawW, maxH / rawH);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    // Probe 1px to ensure canvas is not tainted by CORS
    ctx.getImageData(0, 0, 1, 1);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    return {
      ok: true,
      imageBase64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
      mimeType: "image/jpeg",
      dataUrl,
      width: rawW,
      height: rawH
    };
  }

  function drawImageToDataUrl(img) {
    return drawSourceToJpeg(img, 1400, 2200, 0.88);
  }

  async function compressDataUrlIfNeeded(dataUrl, mimeType = "image/jpeg") {
    if (!dataUrl || typeof Image === "undefined") {
      return {
        ok: true,
        imageBase64: String(dataUrl || "").replace(/^data:[^;]+;base64,/, ""),
        mimeType: mimeType || "image/jpeg",
        dataUrl
      };
    }
    try {
      const decoded = await new Promise((resolve, reject) => {
        const copy = new Image();
        copy.onload = () => resolve(copy);
        copy.onerror = reject;
        copy.src = dataUrl;
      });
      const rawW = decoded.naturalWidth || decoded.width;
      const rawH = decoded.naturalHeight || decoded.height;
      const isOversizedPayload = dataUrl.length > 2200000 || rawW > 1500 || (rawH > 2400 && rawH <= rawW * 2.4);
      if (isOversizedPayload && rawW > 0 && rawH > 0) {
        const compressed = drawSourceToJpeg(decoded, 1500, 2400, 0.9);
        if (compressed) {
          return { ...compressed, rawWidth: rawW, rawHeight: rawH, fullDataUrl: dataUrl };
        }
      }
      return {
        ok: true,
        imageBase64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
        mimeType: mimeType || "image/jpeg",
        dataUrl,
        fullDataUrl: dataUrl,
        rawWidth: rawW,
        rawHeight: rawH
      };
    } catch {
      return {
        ok: true,
        imageBase64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
        mimeType: mimeType || "image/jpeg",
        dataUrl
      };
    }
  }

  async function blobToDataUrl(blob) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Không đọc được blob ảnh."));
      reader.readAsDataURL(blob);
    });
  }

  async function captureVisibleElementAsJpeg(img) {
    if (!img || typeof window === "undefined" || typeof document === "undefined" || !img.getBoundingClientRect) return null;
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return null;
    const vw = Math.max(1, window.innerWidth || document.documentElement?.clientWidth || 1280);
    const vh = Math.max(1, window.innerHeight || document.documentElement?.clientHeight || 720);
    const r = img.getBoundingClientRect();
    if (!r || r.width < 160 || r.height < 160) return null;
    const visLeft = Math.max(0, r.left);
    const visTop = Math.max(0, r.top);
    const visRight = Math.min(vw, r.right);
    const visBottom = Math.min(vh, r.bottom);
    const visW = visRight - visLeft;
    const visH = visBottom - visTop;
    if (visW < 140 || visH < 140) return null;
    // Only use element-level screenshot crop when the majority of the page image is visible in viewport so boxes map accurately
    if (visW / r.width < 0.75 || visH / r.height < 0.65) return null;

    const toolbar = document.getElementById("vie-manga-toolbar");
    const notice = document.getElementById("vie-manga-notice");
    const prevTbVis = toolbar ? toolbar.style.visibility : "";
    const prevNoticeDisp = notice ? notice.style.display : "";
    if (toolbar) toolbar.style.visibility = "hidden";
    if (notice) notice.style.display = "none";
    await new Promise((res) => setTimeout(res, 65));
    let shot = null;
    try {
      shot = await sendMessageWithTimeout({ type: "CAPTURE_VISIBLE_MANGA" }, 12000);
    } finally {
      if (toolbar) toolbar.style.visibility = prevTbVis;
      if (notice) notice.style.display = prevNoticeDisp;
    }
    if (!shot?.ok || !shot?.dataUrl) return null;

    try {
      const fullImg = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = shot.dataUrl;
      });
      const sxRatio = fullImg.naturalWidth / vw;
      const syRatio = fullImg.naturalHeight / vh;
      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = Math.max(32, Math.round(r.width * sxRatio));
      cropCanvas.height = Math.max(32, Math.round(r.height * syRatio));
      const ctx = cropCanvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
      const srcX = Math.max(0, Math.round(visLeft * sxRatio));
      const srcY = Math.max(0, Math.round(visTop * syRatio));
      const srcW = Math.max(1, Math.min(fullImg.naturalWidth - srcX, Math.round(visW * sxRatio)));
      const srcH = Math.max(1, Math.min(fullImg.naturalHeight - srcY, Math.round(visH * syRatio)));
      const dstX = Math.max(0, Math.round((visLeft - r.left) * sxRatio));
      const dstY = Math.max(0, Math.round((visTop - r.top) * syRatio));
      ctx.drawImage(fullImg, srcX, srcY, srcW, srcH, dstX, dstY, srcW, srcH);
      const dataUrl = cropCanvas.toDataURL("image/jpeg", 0.9);
      img._vieMangaDataUrl = dataUrl;
      const compressed = await compressDataUrlIfNeeded(dataUrl, "image/jpeg");
      return {
        ...compressed,
        rawWidth: cropCanvas.width,
        rawHeight: cropCanvas.height,
        capturedViaTab: true
      };
    } catch {
      return null;
    }
  }

  async function fetchImageData(img) {
    if (img.tagName === "CANVAS") {
      try {
        const dataUrl = img.toDataURL("image/jpeg", 0.9);
        img._vieMangaDataUrl = dataUrl;
        const compressed = await compressDataUrlIfNeeded(dataUrl, "image/jpeg");
        return {
          ok: true,
          imageBase64: compressed.imageBase64,
          mimeType: compressed.mimeType,
          rawWidth: img.width,
          rawHeight: img.height
        };
      } catch {
        throw new Error("Canvas truyện đang bị bảo vệ bởi nguồn chéo.");
      }
    }
    const rawSrc = getImageSrc(img);
    if (!rawSrc || isPlaceholderSrc(rawSrc)) throw new Error("Trang không có ảnh đọc được.");
    let src = rawSrc;
    if (!src.startsWith("data:") && !src.startsWith("blob:")) {
      try {
        src = new URL(rawSrc, location.href).href;
      } catch {}
    }

    if (src.startsWith("data:image/")) {
      img._vieMangaDataUrl = src;
      const mime = src.match(/^data:([^;]+)/)?.[1] || "image/jpeg";
      return await compressDataUrlIfNeeded(src, mime);
    }

    if (img.tagName === "IMG" && (src.startsWith("blob:") || (img.complete && img.naturalWidth > 0))) {
      try {
        // Keep full-res dataUrl on img._vieMangaDataUrl if tall webtoon strip so slice OCR can read sharp tiles!
        const rawW = img.naturalWidth || img.width;
        const rawH = img.naturalHeight || img.height;
        const isTallStrip = rawH > Math.max(2200, rawW * 2.4);
        const drawn = drawSourceToJpeg(img, 1500, isTallStrip ? Math.min(rawH, 12000) : 2400, 0.9);
        if (drawn) {
          img._vieMangaDataUrl = drawn.dataUrl;
          return {
            ok: true,
            imageBase64: drawn.imageBase64,
            mimeType: drawn.mimeType,
            rawWidth: rawW,
            rawHeight: rawH
          };
        }
      } catch (err) {
        if (src.startsWith("blob:")) {
          throw new Error("Blob trang truyện không thể decode: " + err.message);
        }
      }
    }

    // Tier 2: Content-script fetch (try both cookie-bearing and wildcard-CORS omit mode so ACAO:* CDNs never throw Failed to fetch!)
    if (/^https?:\/\//i.test(src)) {
      const contentFetchOpts = [
        { credentials: "include" },
        { credentials: "omit", mode: "cors" }
      ];
      for (const fOpts of contentFetchOpts) {
        try {
          const res = await fetch(src, fOpts);
          if (res.ok) {
            const blob = await res.blob();
            const ct = (blob?.type || "").split(";")[0].trim().toLowerCase();
            const validType = !ct || ct.startsWith("image/") || ct === "application/octet-stream";
            const validSize = typeof blob?.size !== "number" || blob.size >= 256;
            if (validType && validSize) {
              const dataUrl = await blobToDataUrl(blob);
              img._vieMangaDataUrl = dataUrl;
              return await compressDataUrlIfNeeded(dataUrl, ct.startsWith("image/") ? ct : "image/jpeg");
            }
          }
        } catch {}
      }
    }

    // Tier 3: Background Service Worker fetch (bypasses CORS via host_permissions with multi-strategy retry)
    const fetched = await sendMessage({ type: "FETCH_MANGA_IMAGE", url: src, referrer: location.href }, 25000);
    if (fetched?.ok) {
      const fullDataUrl = `data:${fetched.mimeType || "image/jpeg"};base64,${fetched.imageBase64}`;
      img._vieMangaDataUrl = fullDataUrl;
      return await compressDataUrlIfNeeded(fullDataUrl, fetched.mimeType || "image/jpeg");
    }

    // Tier 4: Automatic visible element screenshot fallback when anti-hotlink/CDN blocks network fetch completely
    const visibleCaptured = await captureVisibleElementAsJpeg(img);
    if (visibleCaptured?.ok) {
      return visibleCaptured;
    }

    return fetched || { ok: false, isImageBlocked: true, error: "IMAGE_FETCH_BLOCKED", message: "Nguồn ảnh chặn tải trực tiếp." };
  }

  // --- Speech Bubble Geometry, Local Detection & Contour Refinement ---

  function computeRegionIoU(a, b) {
    const ax1 = Number(a.x) || 0;
    const ay1 = Number(a.y) || 0;
    const ax2 = ax1 + (Number(a.w) || 0);
    const ay2 = ay1 + (Number(a.h) || 0);
    const bx1 = Number(b.x) || 0;
    const by1 = Number(b.y) || 0;
    const bx2 = bx1 + (Number(b.w) || 0);
    const by2 = by1 + (Number(b.h) || 0);
    const ix1 = Math.max(ax1, bx1);
    const iy1 = Math.max(ay1, by1);
    const ix2 = Math.min(ax2, bx2);
    const iy2 = Math.min(ay2, by2);
    if (ix2 <= ix1 || iy2 <= iy1) return 0;
    const inter = (ix2 - ix1) * (iy2 - iy1);
    const areaA = Math.max(0.01, (ax2 - ax1) * (ay2 - ay1));
    const areaB = Math.max(0.01, (bx2 - bx1) * (by2 - by1));
    return inter / (areaA + areaB - inter);
  }

  function deduplicateAndSortRegions(regions, readingOrder = "ltr", opts = {}) {
    if (!Array.isArray(regions)) return [];
    const wPx = Number(opts?.width) || 0;
    const hPx = Number(opts?.height) || 0;
    const aspect = wPx > 0 && hPx > 0 ? hPx / wPx : 1.4;
    const minH = aspect > 2.2 ? Math.max(0.4, Math.min(1.5, (1.5 * 1.4) / aspect)) : 1.5;
    const bandPct = aspect > 2.2 ? Math.max(1.5, Math.min(14, (14 * 1.4) / aspect)) : 14;

    const cleaned = regions
      .map((r) => {
        if (!r || typeof r !== "object") return null;
        const x = Math.max(0, Math.min(99, Number(r.x) || 0));
        const y = Math.max(0, Math.min(99, Number(r.y) || 0));
        const w = Math.max(1.5, Math.min(100 - x, Number(r.w) || 8));
        const h = Math.max(minH, Math.min(100 - y, Number(r.h) || 5));
        return { ...r, x, y, w, h, confidence: Number(r.confidence) || 0.85 };
      })
      .filter(Boolean);

    // Keep higher-confidence / longer-text box when two overlap heavily
    const kept = [];
    const byScore = [...cleaned].sort((a, b) => {
      const sa = (a.confidence || 0.8) + Math.min(0.4, String(a.text || "").length * 0.01);
      const sb = (b.confidence || 0.8) + Math.min(0.4, String(b.text || "").length * 0.01);
      return sb - sa;
    });
    for (const r of byScore) {
      if (!kept.some((k) => computeRegionIoU(k, r) > 0.55)) {
        kept.push(r);
      }
    }

    // Sort in comic reading order using aspect-ratio-aware band height
    return kept.sort((a, b) => {
      const bandA = Math.floor((a.y + a.h * 0.35) / bandPct);
      const bandB = Math.floor((b.y + b.h * 0.35) / bandPct);
      if (bandA !== bandB) return bandA - bandB;
      if (readingOrder === "rtl") {
        return (b.x + b.w * 0.5) - (a.x + a.w * 0.5);
      }
      return (a.x + a.w * 0.5) - (b.x + b.w * 0.5);
    });
  }

  function detectSpeechBubblesLocal(sourceCanvas, opts = {}) {
    if (!sourceCanvas || !sourceCanvas.width || !sourceCanvas.height) return [];

    // Run tiled local contour detection on ultra-tall webtoon strips so small bubbles aren't rejected
    if (!opts._isTile && sourceCanvas.height > Math.max(2200, sourceCanvas.width * 2.4)) {
      const slices = computeTallStripSlices(sourceCanvas.width, sourceCanvas.height);
      if (slices.length > 1) {
        const merged = [];
        for (const sl of slices) {
          try {
            const tileCanvas = document.createElement("canvas");
            tileCanvas.width = sourceCanvas.width;
            tileCanvas.height = sl.h;
            tileCanvas.getContext("2d").drawImage(
              sourceCanvas,
              0, sl.y, sourceCanvas.width, sl.h,
              0, 0, tileCanvas.width, tileCanvas.height
            );
            const tileBubbles = detectSpeechBubblesLocal(tileCanvas, { ...opts, _isTile: true });
            for (const b of tileBubbles) {
              merged.push({
                ...b,
                y: Number((sl.yPct + b.y * (sl.hPct / 100)).toFixed(2)),
                h: Number((b.h * (sl.hPct / 100)).toFixed(2))
              });
            }
          } catch {}
        }
        return deduplicateAndSortRegions(merged, opts.readingOrder || "ltr", {
          width: sourceCanvas.width,
          height: sourceCanvas.height
        }).slice(0, 60);
      }
    }

    const targetW = Math.min(420, sourceCanvas.width);
    const scale = targetW / sourceCanvas.width;
    const targetH = Math.max(40, Math.round(sourceCanvas.height * scale));

    let imgData;
    try {
      const tmp = document.createElement("canvas");
      tmp.width = targetW;
      tmp.height = targetH;
      const tctx = tmp.getContext("2d");
      tctx.drawImage(sourceCanvas, 0, 0, targetW, targetH);
      imgData = tctx.getImageData(0, 0, targetW, targetH).data;
    } catch {
      return [];
    }

    const totalPixels = targetW * targetH;
    const lum = new Uint8Array(totalPixels);
    const chroma = new Uint8Array(totalPixels);
    for (let i = 0, p = 0; i < totalPixels; i++, p += 4) {
      const r = imgData[p], g = imgData[p + 1], b = imgData[p + 2];
      lum[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      chroma[i] = Math.max(r, g, b) - Math.min(r, g, b);
    }

    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    const bubbles = [];

    const scanPolarity = (isDarkBubble) => {
      visited.fill(0);
      for (let y = 2; y < targetH - 2; y++) {
        for (let x = 2; x < targetW - 2; x++) {
          const startIdx = y * targetW + x;
          if (visited[startIdx]) continue;
          const v0 = lum[startIdx];
          const c0 = chroma[startIdx];
          if (c0 > 26) continue;
          if (isDarkBubble ? v0 > 24 : v0 < 230) continue;

          // BFS connected component of uniform achromatic bubble interior
          let head = 0;
          let tail = 0;
          queue[tail++] = startIdx;
          visited[startIdx] = 1;

          let minX = x, maxX = x, minY = y, maxY = y;
          let bgCount = 0;
          let borderTouchesEdge = 0;
          let perimeterSamples = 0;
          let strongBoundaryHits = 0;

          while (head < tail) {
            const idx = queue[head++];
            const cx = idx % targetW;
            const cy = (idx / targetW) | 0;
            bgCount++;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            if (cx <= 1 || cx >= targetW - 2 || cy <= 1 || cy >= targetH - 2) {
              borderTouchesEdge++;
            }

            const nbs = [idx - 1, idx + 1, idx - targetW, idx + targetW];
            for (let k = 0; k < 4; k++) {
              const ni = nbs[k];
              if (ni < 0 || ni >= totalPixels) continue;
              const nv = lum[ni];
              const nc = chroma[ni];
              const isInside = nc <= 30 && (isDarkBubble ? nv <= 30 : nv >= 222);
              if (isInside) {
                if (!visited[ni]) {
                  visited[ni] = 1;
                  queue[tail++] = ni;
                }
              } else {
                perimeterSamples++;
                if (Math.abs(nv - v0) >= 48) strongBoundaryHits++;
              }
            }
          }

          const bw = maxX - minX + 1;
          const bh = maxY - minY + 1;
          const boxArea = bw * bh;
          const areaRatio = boxArea / totalPixels;

          // Reject margins, full-page backgrounds, giant coats, and tiny speckles
          if (bw < targetW * 0.048 || bh < targetH * 0.028) continue;
          if (areaRatio > (isDarkBubble ? 0.14 : 0.28) || areaRatio < 0.0014) continue;
          if (borderTouchesEdge > 8 && areaRatio > 0.08) continue;

          const fillRatio = bgCount / boxArea;
          if (fillRatio < 0.45) continue;

          const boundaryContrast = perimeterSamples ? strongBoundaryHits / perimeterSamples : 0;
          if (boundaryContrast < 0.35) continue;

          // Verify inner core actually contains contrasting text strokes (ignoring edge border pixels)
          let textPixels = 0;
          let interiorPixels = 0;
          const padX = Math.max(3, Math.floor(bw * 0.18));
          const padY = Math.max(3, Math.floor(bh * 0.18));
          for (let py = minY + padY; py <= maxY - padY; py++) {
            for (let px = minX + padX; px <= maxX - padX; px++) {
              interiorPixels++;
              const pIdx = py * targetW + px;
              const pv = lum[pIdx];
              const pc = chroma[pIdx];
              if (isDarkBubble ? (pv >= 215 && pc <= 35) : (pv <= 95 && pc <= 45)) {
                textPixels++;
              }
            }
          }
          if (!interiorPixels) continue;
          const textRatio = textPixels / interiorPixels;
          if (textRatio < 0.022 || textRatio > 0.42) continue;

          const aspect = bw / bh;
          if (aspect > 5.5 || aspect < 0.2) continue;

          const confidence = Math.min(0.96, 0.55 + fillRatio * 0.2 + boundaryContrast * 0.12 + Math.min(0.15, textRatio * 0.9));
          bubbles.push({
            x: (minX / targetW) * 100,
            y: (minY / targetH) * 100,
            w: (bw / targetW) * 100,
            h: (bh / targetH) * 100,
            type: "dialogue",
            kind: "bubble",
            bgTone: isDarkBubble ? "dark" : "light",
            shape: "oval",
            confidence: Number(confidence.toFixed(2)),
            textRatio: Number(textRatio.toFixed(3)),
            source: "local-contour"
          });
        }
      }
    };

    scanPolarity(false);
    if (opts.includeDark !== false) scanPolarity(true);
    return deduplicateAndSortRegions(bubbles, opts.readingOrder || "ltr", {
      width: sourceCanvas.width,
      height: sourceCanvas.height
    }).slice(0, 40);
  }

  function analyzeRegionPixels(ctx, cw, ch, record) {
    const x = Math.max(0, Math.min(cw - 1, Math.round(cw * (Number(record.x) || 0) / 100)));
    const y = Math.max(0, Math.min(ch - 1, Math.round(ch * (Number(record.y) || 0) / 100)));
    const w = Math.max(8, Math.min(cw - x, Math.round(cw * (Number(record.w) || 8) / 100)));
    const h = Math.max(8, Math.min(ch - y, Math.round(ch * (Number(record.h) || 5) / 100)));

    let data;
    try {
      data = ctx.getImageData(x, y, w, h).data;
    } catch {
      const dark = record.bgTone === "dark";
      return {
        x, y, w, h,
        bgColor: dark ? [20, 20, 24] : [255, 255, 255],
        isDark: dark,
        textColor: dark ? "#f8fafc" : "#111111",
        isTransparentSfx: record.type === "sfx" || record.bgTone === "transparent"
      };
    }

    // Quantize dominant non-ink background color across 0..255 (supports colored Webtoon bubbles)
    const brightPixels = [];
    const darkPixels = [];
    const buckets = new Map();
    const step = Math.max(1, Math.floor((w * h) / 900));
    for (let i = 0; i < w * h; i += step) {
      const p = i * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      if (l >= 200) brightPixels.push([r, g, b, l]);
      else if (l <= 55) darkPixels.push([r, g, b, l]);

      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      let bkt = buckets.get(key);
      if (!bkt) {
        bkt = { count: 0, sumR: 0, sumG: 0, sumB: 0, sumL: 0 };
        buckets.set(key, bkt);
      }
      bkt.count++;
      bkt.sumR += r;
      bkt.sumG += g;
      bkt.sumB += b;
      bkt.sumL += l;
    }

    const totalSampled = Math.max(1, Math.floor((w * h) / step));
    const brightFrac = brightPixels.length / totalSampled;
    const darkFrac = darkPixels.length / totalSampled;
    const isExplicitSfx = record.type === "sfx" || record.bgTone === "transparent";

    // Pick largest quantized color bucket across 0..255
    let bestBucket = null;
    for (const bkt of buckets.values()) {
      if (!bestBucket || bkt.count > bestBucket.count) {
        bestBucket = bkt;
      }
    }

    let bgColor;
    if (bestBucket && bestBucket.count >= Math.max(3, totalSampled * 0.12)) {
      bgColor = [
        Math.round(bestBucket.sumR / bestBucket.count),
        Math.round(bestBucket.sumG / bestBucket.count),
        Math.round(bestBucket.sumB / bestBucket.count)
      ];
    } else {
      const pickMedianRgb = (arr, fallback) => {
        if (!arr.length) return fallback;
        return [0, 1, 2].map((chIdx) => {
          const sorted = arr.map((p) => p[chIdx]).sort((a, b) => a - b);
          return sorted[Math.floor(sorted.length / 2)];
        });
      };
      const fallbackDark = record.bgTone === "dark" || (!record.bgTone && darkFrac > 0.55 && brightFrac < 0.35);
      bgColor = fallbackDark
        ? pickMedianRgb(darkPixels, [22, 22, 26])
        : pickMedianRgb(brightPixels, [255, 255, 255]);
    }

    const bgLum = 0.299 * bgColor[0] + 0.587 * bgColor[1] + 0.114 * bgColor[2];
    const isDark = record.bgTone === "dark" || bgLum < 120;

    // Trim excess dark outer border pixels if box slightly overlaps a black panel line
    let trimLeft = 0, trimRight = 0, trimTop = 0, trimBottom = 0;
    if (!isDark && !isExplicitSfx && w > 20 && h > 20) {
      const rowIsDarkBorder = (ry) => {
        let darks = 0;
        for (let rx = Math.floor(w * 0.2); rx < Math.floor(w * 0.8); rx++) {
          const p = (ry * w + rx) * 4;
          if (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] < 70) darks++;
        }
        return darks > w * 0.48;
      };
      const colIsDarkBorder = (rx) => {
        let darks = 0;
        for (let ry = Math.floor(h * 0.2); ry < Math.floor(h * 0.8); ry++) {
          const p = (ry * w + rx) * 4;
          if (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] < 70) darks++;
        }
        return darks > h * 0.48;
      };
      while (trimTop < Math.floor(h * 0.15) && rowIsDarkBorder(trimTop)) trimTop++;
      while (trimBottom < Math.floor(h * 0.15) && rowIsDarkBorder(h - 1 - trimBottom)) trimBottom++;
      while (trimLeft < Math.floor(w * 0.15) && colIsDarkBorder(trimLeft)) trimLeft++;
      while (trimRight < Math.floor(w * 0.15) && colIsDarkBorder(w - 1 - trimRight)) trimRight++;
    }

    const rx = x + trimLeft;
    const ry = y + trimTop;
    const rw = Math.max(12, w - trimLeft - trimRight);
    const rh = Math.max(12, h - trimTop - trimBottom);

    return {
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      bgColor,
      isDark,
      textColor: isDark ? "#f8fafc" : "#111111",
      isTransparentSfx: isExplicitSfx && brightFrac < 0.45 && bgLum < 80
    };
  }

  function evaluateMangaQuality(regions, meta = {}) {
    const list = Array.isArray(regions) ? regions : [];
    const totalRegions = list.length;
    if (!totalRegions) {
      return {
        totalRegions: 0,
        translatedCount: 0,
        translationCoverage: 0,
        avgConfidence: 0,
        bubbleCount: 0,
        sfxCount: 0,
        thoughtCount: 0,
        narrationCount: 0,
        overlapCount: 0,
        avgCharRatio: 0,
        qualityScore: 0,
        issues: ["Không phát hiện được bong bóng thoại nào."]
      };
    }

    let translatedCount = 0;
    let confSum = 0;
    let bubbleCount = 0;
    let sfxCount = 0;
    let thoughtCount = 0;
    let narrationCount = 0;
    let ratioSum = 0;
    let ratioN = 0;

    list.forEach((r) => {
      const orig = String(r.text || r.orig || "").trim();
      const trans = String(r.translation || r.vi || "").trim();
      if (trans && trans !== orig) translatedCount++;
      confSum += Number(r.confidence) || 0.85;
      const t = String(r.type || r.kind || "dialogue").toLowerCase();
      if (t === "sfx") sfxCount++;
      else if (t === "thought") thoughtCount++;
      else if (t === "narration" || t === "caption") narrationCount++;
      else bubbleCount++;
      if (orig.length > 0 && trans.length > 0) {
        ratioSum += trans.length / Math.max(1, orig.length);
        ratioN++;
      }
    });

    let overlapCount = 0;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (computeRegionIoU(list[i], list[j]) > 0.35) overlapCount++;
      }
    }

    const translationCoverage = translatedCount / totalRegions;
    const avgConfidence = confSum / totalRegions;
    const avgCharRatio = ratioN ? ratioSum / ratioN : 0;
    const issues = [];
    if (translationCoverage < 0.8) issues.push("Một số vùng thoại chưa được dịch.");
    if (overlapCount > 0) issues.push(`Có ${overlapCount} cặp bong bóng bị chồng lấn.`);
    if (avgCharRatio > 3.2) issues.push("Bản dịch hơi dài so với kích thước bong bóng gốc.");

    const rawScore =
      translationCoverage * 50 +
      Math.min(1, avgConfidence) * 35 +
      Math.max(0, 15 - overlapCount * 5) -
      (avgCharRatio > 3.5 ? 8 : 0);

    return {
      totalRegions,
      translatedCount,
      translationCoverage: Number(translationCoverage.toFixed(2)),
      avgConfidence: Number(avgConfidence.toFixed(2)),
      bubbleCount,
      sfxCount,
      thoughtCount,
      narrationCount,
      overlapCount,
      avgCharRatio: Number(avgCharRatio.toFixed(2)),
      localBubbleCount: Number(meta.localBubbleCount || 0),
      qualityScore: Math.max(0, Math.min(100, Math.round(rawScore))),
      issues
    };
  }

  function refineRegionsWithLocalBubbles(aiRegions, localBubbles) {
    if (!Array.isArray(aiRegions) || !aiRegions.length || !Array.isArray(localBubbles) || !localBubbles.length) {
      return Array.isArray(aiRegions) ? aiRegions : [];
    }
    // Count how many AI regions land inside each local bubble so we only snap 1-to-1 clean matches
    const matchByBubble = new Map();
    const candidates = aiRegions.map((r, idx) => {
      const t = String(r.type || r.kind || "dialogue").toLowerCase();
      if (t === "sfx" || t === "narration" || t === "caption" || r.bgTone === "transparent") return null;
      const rCx = r.x + r.w * 0.5;
      const rCy = r.y + r.h * 0.5;
      const rArea = Math.max(0.1, r.w * r.h);
      let bestB = null;
      let bestScore = 0;
      for (let bi = 0; bi < localBubbles.length; bi++) {
        const b = localBubbles[bi];
        const iou = computeRegionIoU(r, b);
        const inside = rCx >= b.x && rCx <= b.x + b.w && rCy >= b.y && rCy <= b.y + b.h;
        const bArea = Math.max(0.1, b.w * b.h);
        const areaRatio = bArea / rArea;
        if ((iou >= 0.22 || (inside && areaRatio >= 0.45 && areaRatio <= 2.6)) && areaRatio >= 0.45 && areaRatio <= 2.8) {
          const score = iou + (inside ? 0.35 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestB = bi;
          }
        }
      }
      if (bestB !== null) {
        matchByBubble.set(bestB, (matchByBubble.get(bestB) || 0) + 1);
      }
      return bestB;
    });

    return aiRegions.map((r, idx) => {
      const bi = candidates[idx];
      if (bi === null || bi === undefined || (matchByBubble.get(bi) || 0) !== 1) return r;
      const b = localBubbles[bi];
      // Shrink detected bubble contour slightly (6% inset) to stay safely inside hand-drawn black bubble outline
      const insetX = b.w * 0.06;
      const insetY = b.h * 0.06;
      const bx = Math.max(0, b.x + insetX);
      const by = Math.max(0, b.y + insetY);
      const bw = Math.max(2, b.w - insetX * 2);
      const bh = Math.max(2, b.h - insetY * 2);
      // Blend 65% local contour + 35% AI box for smooth, rock-solid alignment
      const x = Math.max(0, Math.min(98, bx * 0.65 + r.x * 0.35));
      const y = Math.max(0, Math.min(98, by * 0.65 + r.y * 0.35));
      const w = Math.max(2, Math.min(100 - x, bw * 0.65 + r.w * 0.35));
      const h = Math.max(2, Math.min(100 - y, bh * 0.65 + r.h * 0.35));
      return {
        ...r,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        w: Number(w.toFixed(2)),
        h: Number(h.toFixed(2)),
        bgTone: r.bgTone || b.bgTone || ""
      };
    });
  }

  async function scanImage(img) {
    const fetched = await fetchImageData(img);
    if (!fetched?.ok) {
      const fetchErr = new Error(fetched?.message || fetched?.error || "Không tải được ảnh.");
      fetchErr.code = fetched?.code || (fetched?.isImageBlocked ? "IMAGE_FETCH_BLOCKED" : fetched?.error || "");
      fetchErr.isImageBlocked = Boolean(fetched?.isImageBlocked);
      throw fetchErr;
    }
    const seriesCtx = extractMangaSeriesContext();

    // Build source canvas for local bubble detection & tall-strip slicing
    let sourceCanvas = null;
    let localBubbles = [];
    try {
      if (img.tagName === "CANVAS") {
        sourceCanvas = img;
      } else if (img._vieMangaDataUrl) {
        const tmpImg = await new Promise((resolve, reject) => {
          const copy = new Image();
          copy.onload = () => resolve(copy);
          copy.onerror = reject;
          copy.src = img._vieMangaDataUrl;
        });
        sourceCanvas = document.createElement("canvas");
        sourceCanvas.width = tmpImg.naturalWidth || tmpImg.width || 1000;
        sourceCanvas.height = tmpImg.naturalHeight || tmpImg.height || 1400;
        sourceCanvas.getContext("2d").drawImage(tmpImg, 0, 0, sourceCanvas.width, sourceCanvas.height);
      }
      if (sourceCanvas) {
        localBubbles = detectSpeechBubblesLocal(sourceCanvas);
      }
    } catch {}

    // If this is an ultra-tall Webtoon/Manhwa vertical strip, OCR overlapping readable tiles!
    const rawW = sourceCanvas?.width || fetched.rawWidth || img.naturalWidth || img.width || 0;
    const rawH = sourceCanvas?.height || fetched.rawHeight || img.naturalHeight || img.height || 0;
    const slices = sourceCanvas ? computeTallStripSlices(rawW, rawH) : [];

    const isMissingVisionErr = (resp) => {
      if (!resp) return false;
      if (resp.error === "NO_KEY") return true;
      const msg = String(resp.message || resp.error || "");
      return /chưa có Vision model|không hỗ trợ Vision|does not support image/i.test(msg);
    };

    if (sourceCanvas && slices.length > 1) {
      const mergedRegions = [];
      const tileCanvases = [];
      let detectedLang = "other";
      let detectedOrder = "ltr";
      let modelUsed = "";
      let lastSliceErr = null;
      for (const slice of slices) {
        try {
          const tileCanvas = document.createElement("canvas");
          const tileScale = Math.min(1, 1360 / Math.max(1, sourceCanvas.width));
          tileCanvas.width = Math.max(1, Math.round(sourceCanvas.width * tileScale));
          tileCanvas.height = Math.max(1, Math.round(slice.h * tileScale));
          tileCanvas.getContext("2d").drawImage(
            sourceCanvas,
            0, slice.y, sourceCanvas.width, slice.h,
            0, 0, tileCanvas.width, tileCanvas.height
          );
          tileCanvases.push({ slice, tileCanvas });
          const tileUrl = tileCanvas.toDataURL("image/jpeg", 0.9);
          const tileOcr = await sendMessage({
            type: "SCAN_MANGA_PAGE",
            imageBase64: tileUrl.replace(/^data:[^;]+;base64,/, ""),
            mimeType: "image/jpeg",
            previousLines: state.previousLines.slice(-10),
            seriesPronouns: state.seriesProfile?.pronouns || "",
            seriesGlossary: state.seriesProfile?.glossary || [],
            seriesTitle: seriesCtx.seriesTitle,
            chapterLabel: seriesCtx.chapterLabel,
            pageTitle: seriesCtx.pageTitle
          }, 45000);
          if (tileOcr?.ok && Array.isArray(tileOcr.regions)) {
            if (tileOcr.language && detectedLang === "other") detectedLang = tileOcr.language;
            if (tileOcr.readingOrder) detectedOrder = tileOcr.readingOrder;
            if (tileOcr.modelUsed) modelUsed = tileOcr.modelUsed;
            for (const reg of tileOcr.regions) {
              mergedRegions.push({
                ...reg,
                y: Number((slice.yPct + (Number(reg.y) || 0) * (slice.hPct / 100)).toFixed(2)),
                h: Number(((Number(reg.h) || 5) * (slice.hPct / 100)).toFixed(2))
              });
            }
          } else if (tileOcr && !tileOcr.ok) {
            lastSliceErr = tileOcr;
            if (
              tileOcr.error === "NO_KEY" ||
              tileOcr.error === "BILLING_REQUIRED" ||
              tileOcr.error === "QUOTA_EXCEEDED" ||
              tileOcr.error === "NETWORK_ERROR" ||
              isMissingVisionErr(tileOcr)
            ) {
              break;
            }
          }
        } catch (err) {
          lastSliceErr = { error: err?.message };
        }
      }
      if (mergedRegions.length > 0 || !lastSliceErr) {
        const refined = refineRegionsWithLocalBubbles(mergedRegions, localBubbles);
        return {
          ok: true,
          language: detectedLang,
          readingOrder: detectedOrder,
          modelUsed,
          imageBase64: fetched.imageBase64,
          mimeType: fetched.mimeType,
          localBubbles,
          regions: deduplicateAndSortRegions(refined, detectedOrder, { width: rawW, height: rawH })
        };
      }
      if (isMissingVisionErr(lastSliceErr) && typeof window !== "undefined" && "TextDetector" in window) {
        try {
          const detector = new window.TextDetector();
          const tdRegions = [];
          for (const sl of slices) {
            let tCanvas = tileCanvases.find((x) => x.slice === sl)?.tileCanvas;
            if (!tCanvas) {
              tCanvas = document.createElement("canvas");
              const tScale = Math.min(1, 1280 / Math.max(1, sourceCanvas.width));
              tCanvas.width = Math.max(1, Math.round(sourceCanvas.width * tScale));
              tCanvas.height = Math.max(1, Math.round(sl.h * tScale));
              tCanvas.getContext("2d").drawImage(
                sourceCanvas,
                0, sl.y, sourceCanvas.width, sl.h,
                0, 0, tCanvas.width, tCanvas.height
              );
            }
            const detections = await detector.detect(tCanvas);
            for (const d of detections || []) {
              if (!d?.rawValue || !d?.boundingBox) continue;
              tdRegions.push({
                x: (d.boundingBox.x / Math.max(1, tCanvas.width)) * 100,
                y: Number((sl.yPct + (d.boundingBox.y / Math.max(1, tCanvas.height)) * sl.hPct).toFixed(2)),
                w: (d.boundingBox.width / Math.max(1, tCanvas.width)) * 100,
                h: Number(((d.boundingBox.height / Math.max(1, tCanvas.height)) * sl.hPct).toFixed(2)),
                text: d.rawValue,
                confidence: 0.8,
                kind: "bubble",
                type: "dialogue"
              });
            }
          }
          const refinedTd = refineRegionsWithLocalBubbles(tdRegions, localBubbles);
          return {
            ok: true,
            language: "other",
            modelUsed: "TextDetector",
            imageBase64: fetched.imageBase64,
            mimeType: fetched.mimeType,
            localBubbles,
            regions: deduplicateAndSortRegions(refinedTd, "ltr", { width: rawW, height: rawH })
          };
        } catch {}
      }
      const sliceErr = new Error(lastSliceErr?.message || lastSliceErr?.error || "Không OCR được ảnh dải dọc.");
      sliceErr.code = lastSliceErr?.error || "";
      sliceErr.retryAfterSec = Number(lastSliceErr?.retryAfterSec) || 0;
      throw sliceErr;
    }

    const ocr = await sendMessage({
      type: "SCAN_MANGA_PAGE",
      imageBase64: fetched.imageBase64,
      mimeType: fetched.mimeType,
      previousLines: state.previousLines.slice(-10),
      seriesPronouns: state.seriesProfile?.pronouns || "",
      seriesGlossary: state.seriesProfile?.glossary || [],
      seriesTitle: seriesCtx.seriesTitle,
      chapterLabel: seriesCtx.chapterLabel,
      pageTitle: seriesCtx.pageTitle
    }, 45000);

    if (ocr?.ok && Array.isArray(ocr.regions)) {
      ocr.imageBase64 = fetched.imageBase64;
      ocr.mimeType = fetched.mimeType;
      ocr.localBubbles = localBubbles;
      const refined = refineRegionsWithLocalBubbles(ocr.regions, localBubbles);
      ocr.regions = deduplicateAndSortRegions(refined, ocr.readingOrder || "ltr", { width: rawW, height: rawH });
      return ocr;
    }

    if (!ocr?.ok && isMissingVisionErr(ocr) && typeof window !== "undefined" && "TextDetector" in window) {
      try {
        const detector = new window.TextDetector();
        const detections = await detector.detect(img);
        const iw = img.naturalWidth || img.width || 1;
        const ih = img.naturalHeight || img.height || 1;
        const textRegions = deduplicateAndSortRegions(
          detections.map((d) => ({
            x: (d.boundingBox.x / iw) * 100,
            y: (d.boundingBox.y / ih) * 100,
            w: (d.boundingBox.width / iw) * 100,
            h: (d.boundingBox.height / ih) * 100,
            text: d.rawValue,
            confidence: 0.8,
            kind: "bubble",
            type: "dialogue"
          }))
        );
        return {
          ok: true,
          language: "other",
          modelUsed: "TextDetector",
          imageBase64: fetched.imageBase64,
          mimeType: fetched.mimeType,
          localBubbles,
          regions: textRegions
        };
      } catch {}
    }

    if (!ocr?.ok && ocr?.error === "NO_KEY" && localBubbles.length) {
      const err = new Error(`Phát hiện ${localBubbles.length} bong bóng thoại (cần Key Vision miễn phí để đọc chữ trong ảnh).`);
      err.code = "NO_KEY";
      err.localBubbles = localBubbles;
      throw err;
    }

    const finalErr = new Error(ocr?.message || ocr?.error || "Không OCR được trang.");
    finalErr.code = ocr?.error || "";
    finalErr.retryAfterSec = Number(ocr?.retryAfterSec) || 0;
    throw finalErr;
  }

  function ensureLayer(img) {
    let wrapper = img.parentElement?.classList?.contains("vie-manga-wrapper")
      ? img.parentElement
      : null;
    const syncWrapperSize = () => {
      if (!wrapper || !img.isConnected) return;
      const rect = img.getBoundingClientRect();
      const natW = img.naturalWidth || img.width || rect.width;
      const natH = img.naturalHeight || img.height || rect.height;
      if (natW > 20) {
        wrapper.style.width = "100%";
        wrapper.style.maxWidth = `${Math.round(natW)}px`;
        wrapper.style.height = img.tagName === "IMG" ? "auto" : `${Math.round(rect.height || natH)}px`;
      }
    };
    if (!wrapper) {
      wrapper = document.createElement("div");
      wrapper.className = "vie-manga-wrapper";
      const imgStyle = typeof getComputedStyle === "function" ? getComputedStyle(img) : null;
      const rect = img.getBoundingClientRect();
      const initW = rect.width || img.width || img.naturalWidth;
      const initH = rect.height || img.height || img.naturalHeight;
      wrapper.style.width = "100%";
      if (initW > 20) wrapper.style.maxWidth = `${Math.round(initW)}px`;
      wrapper.style.height = img.tagName === "IMG" ? "auto" : `${Math.round(initH)}px`;
      wrapper.style.display = "block";
      if (imgStyle && imgStyle.position === "absolute") {
        wrapper.style.position = "absolute";
        wrapper.style.top = imgStyle.top && imgStyle.top !== "auto" ? imgStyle.top : "0px";
        wrapper.style.left = imgStyle.left && imgStyle.left !== "auto" ? imgStyle.left : "0px";
      }
      img.parentElement?.insertBefore(wrapper, img);
      wrapper.appendChild(img);
      if (typeof ResizeObserver !== "undefined") {
        if (!state.resizeObserver) {
          state.resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
              const targetImg = entry.target;
              const wrap = targetImg.parentElement;
              if (wrap?.classList?.contains("vie-manga-wrapper") && targetImg.tagName !== "IMG") {
                const r = targetImg.getBoundingClientRect();
                if (r.width > 20 && r.height > 20) {
                  wrap.style.height = `${Math.round(r.height)}px`;
                }
              }
            }
          });
        }
        try { state.resizeObserver.observe(img); } catch {}
      }
    } else {
      syncWrapperSize();
    }
    const position = getComputedStyle(wrapper).position;
    if (position === "static") wrapper.style.position = "relative";
    let layer = wrapper.querySelector(":scope > .vie-manga-layer");
    if (layer) return layer;
    layer = document.createElement("div");
    layer.className = "vie-manga-layer";
    layer.style.display = state.showingTranslations ? "" : "none";
    wrapper.appendChild(layer);
    return layer;
  }

  function setPageBadge(img, text = "") {
    try {
      const layer = ensureLayer(img);
      if (!layer) return;
      let badge = layer.querySelector(":scope > .vie-manga-page-badge");
      if (!text) {
        badge?.remove();
        return;
      }
      if (!badge) {
        badge = document.createElement("div");
        badge.className = "vie-manga-page-badge";
        layer.appendChild(badge);
      }
      badge.textContent = text;
    } catch {}
  }

  function makeDraggable(el, img, record, onRepaint = null) {
    let startX = 0;
    let startY = 0;
    let left = 0;
    let top = 0;
    let moved = false;
    el.addEventListener?.("pointerdown", (e) => {
      if (e.target?.closest?.(".vie-manga-region-minibar")) return;
      if (e.target.tagName === "TEXTAREA" && el.classList.contains("editing")) return;
      el.setPointerCapture?.(e.pointerId);
      const rect = el.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      left = rect.left;
      top = rect.top;
      moved = false;
    });
    el.addEventListener?.("pointermove", (e) => {
      if (!el.hasPointerCapture?.(e.pointerId)) return;
      const parentRect = el.parentElement.getBoundingClientRect();
      const imgRect = img.getBoundingClientRect();
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
      const x = Math.max(imgRect.left - parentRect.left, Math.min(left - parentRect.left + dx, imgRect.right - parentRect.left - el.offsetWidth));
      const y = Math.max(imgRect.top - parentRect.top, Math.min(top - parentRect.top + dy, imgRect.bottom - parentRect.top - el.offsetHeight));
      el.style.left = `${(x / imgRect.width) * 100}%`;
      el.style.top = `${(y / imgRect.height) * 100}%`;
      record.x = parseFloat(el.style.left);
      record.y = parseFloat(el.style.top);
    });
    el.addEventListener?.("pointerup", (e) => {
      if (el.hasPointerCapture?.(e.pointerId)) {
        try { el.releasePointerCapture?.(e.pointerId); } catch {}
      }
      if (moved && typeof onRepaint === "function") {
        onRepaint();
      }
    });
  }

  async function translateMangaOcr(ocr, opts = {}) {
    if (!ocr?.regions?.length) return [];
    const directTranslations = ocr.regions.map((r) => String(r.translation || "").trim());
    const hasDirectTranslations = directTranslations.some(Boolean);
    const seriesCtx = extractMangaSeriesContext();

    const pushContinuityPairs = (transList) => {
      const pairs = [];
      ocr.regions.forEach((r, idx) => {
        const orig = String(r?.text || "").replace(/\s+/g, " ").trim().slice(0, 60);
        const vi = String(transList[idx] || "").replace(/\s+/g, " ").trim().slice(0, 90);
        if (vi) pairs.push(orig && orig !== vi ? `${orig} => ${vi}` : vi);
      });
      if (pairs.length) {
        state.previousLines.push(...pairs.slice(-10));
        state.previousLines = state.previousLines.slice(-10);
      }
    };

    // Check which regions still need translation (missing or identical to source text)
    const missingIndices = [];
    ocr.regions.forEach((r, i) => {
      const src = String(r.text || "").trim();
      const tr = directTranslations[i];
      const needs = src && (!tr || tr.toLowerCase() === src.toLowerCase());
      if (needs) missingIndices.push(i);
    });

    // FAST SINGLE-PASS PATH: Vision OCR already returned crisp translations for every bubble!
    // Avoid firing a redundant 2nd full-image Vision API call (2x faster, 50% less quota, no GTX clobbering!)
    if (!opts.forceRefine && hasDirectTranslations && missingIndices.length === 0) {
      ocr.fallback = false;
      pushContinuityPairs(directTranslations);
      return directTranslations;
    }

    const regionsToTranslate = missingIndices.length && !opts.forceRefine
      ? missingIndices.map((idx) => ocr.regions[idx])
      : ocr.regions;

    const batch = await sendMessage({
      type: "TRANSLATE_MANGA_BATCH",
      imageBase64: missingIndices.length === ocr.regions.length ? ocr.imageBase64 : "",
      mimeType: ocr.mimeType,
      pageTitle: seriesCtx.pageTitle,
      seriesTitle: seriesCtx.seriesTitle,
      chapterLabel: seriesCtx.chapterLabel,
      regions: regionsToTranslate,
      previousLines: state.previousLines.slice(-10),
      seriesPronouns: state.seriesProfile?.pronouns || "",
      seriesGlossary: state.seriesProfile?.glossary || []
    }, 45000);

    const translated = batch?.regions || [];
    const isGtxFallback = Boolean(batch?.fallback || batch?.provider === "gtx");
    ocr.fallback = isGtxFallback && (!hasDirectTranslations || missingIndices.length === ocr.regions.length);

    const translations = ocr.regions.map((r, i) => {
      const direct = directTranslations[i];
      const localPos = missingIndices.length && !opts.forceRefine ? missingIndices.indexOf(i) : i;
      if (localPos < 0) return direct || r.translation || "";
      const item = translated.find((x) => Number(x.index) === localPos);
      const batchText = String(item?.text || "").trim();
      // Never let a lower-quality GTX fallback clobber an existing Vision AI direct translation
      if (isGtxFallback && direct && direct.toLowerCase() !== String(r.text || "").trim().toLowerCase()) {
        return direct;
      }
      return batchText || (hasDirectTranslations ? direct : "") || r.translation || "";
    });

    translated.forEach((item) => {
      const localPos = Number(item.index);
      const origIndex = missingIndices.length && !opts.forceRefine ? missingIndices[localPos] : localPos;
      if (origIndex !== undefined && ocr.regions[origIndex]) {
        ocr.regions[origIndex].type = item.type || ocr.regions[origIndex].type || "dialogue";
        ocr.regions[origIndex].font = item.font || ocr.regions[origIndex].font || "normal";
      }
    });
    pushContinuityPairs(translations);
    return translations;
  }

  function drawRoundedMask(ctx, x, y, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  const MANGA_VN_DIACRITICS_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

  let comicFontsPromise = null;
  function ensureMangaComicFontsLoaded() {
    if (comicFontsPromise) return comicFontsPromise;
    comicFontsPromise = (async () => {
      if (typeof FontFace !== "function" || typeof document === "undefined" || !document.fonts?.add) return;
      if (typeof chrome === "undefined" || typeof chrome.runtime?.getURL !== "function") return;
      const specs = [
        { family: "Anime Ace BB", file: "assets/fonts/animeace2_reg.ttf", weight: "400", style: "normal" },
        { family: "Anime Ace BB", file: "assets/fonts/animeace2_bld.ttf", weight: "700", style: "normal" },
        { family: "Anime Ace BB", file: "assets/fonts/animeace2_ital.ttf", weight: "400", style: "italic" },
        { family: "Anime Ace BB", file: "assets/fonts/animeace2_ital.ttf", weight: "700", style: "italic" },
        { family: "Patrick Hand", file: "assets/fonts/PatrickHand-Regular.ttf", weight: "400", style: "normal" },
        { family: "Patrick Hand", file: "assets/fonts/PatrickHand-Regular.ttf", weight: "700", style: "normal" },
        { family: "VieComicVN", file: "assets/fonts/PatrickHand-Regular.ttf", weight: "400", style: "normal" },
        { family: "VieComicVN", file: "assets/fonts/PatrickHand-Regular.ttf", weight: "700", style: "normal" }
      ];
      await Promise.all(
        specs.map(async (s) => {
          try {
            const url = chrome.runtime.getURL(s.file);
            if (!url) return;
            const ff = new FontFace(s.family, `url("${url}")`, { weight: s.weight, style: s.style });
            const loaded = await ff.load();
            document.fonts.add(loaded);
          } catch {}
        })
      );
    })();
    return comicFontsPromise;
  }

  function pickComicFont(record) {
    const text = String(record?.vi || "");
    const hasVnDiacritics = MANGA_VN_DIACRITICS_RE.test(text);
    const isSfxOrBrush = record?.font === "brush" || record?.type === "sfx";
    // When Vietnamese diacritics are present, prefer Vietnamese-complete fonts BEFORE ASCII "Anime Ace BB"
    // so Vietnamese glyphs never mix fallback font sizes
    const preferredFonts = hasVnDiacritics
      ? ["SVN-Anime Ace", "UVN Anime Ace", "Patrick Hand", "VieComicVN", "Segoe UI", "Noto Sans", "Arial", "Anime Ace BB"]
      : isSfxOrBrush
      ? ["Impact", "SVN-Anime Ace", "Anime Ace BB", "Patrick Hand", "VieComicVN", "Comic Sans MS", "CC Wild Words", "Segoe UI", "Noto Sans", "Arial"]
      : ["SVN-Anime Ace", "UVN Anime Ace", "Anime Ace BB", "Patrick Hand", "VieComicVN", "Comic Sans MS", "Segoe UI", "Noto Sans", "Arial"];

    const hasFontCheck = typeof document !== "undefined" && typeof document.fonts?.check === "function";
    const fontsLoadedAttempted = Boolean(comicFontsPromise);
    return (
      preferredFonts.find((name) => {
        if (hasFontCheck) {
          try {
            if (document.fonts.check(`16px "${name}"`)) return true;
            if (fontsLoadedAttempted && (name === "Patrick Hand" || name === "VieComicVN" || name === "Anime Ace BB")) {
              return false;
            }
          } catch {}
        }
        return name === "Patrick Hand" || name === "VieComicVN" || name === "Anime Ace BB" || name === "Arial";
      }) || (hasVnDiacritics ? "Patrick Hand" : "Anime Ace BB")
    );
  }

  function resolveBubbleOverlaps(items) {
    if (!Array.isArray(items) || items.length < 2) return items;
    const minW = 24;
    const minH = 22;
    const gap = 3;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < items.length; i++) {
        const a = items[i].info;
        if (!a || a.isTransparentSfx) continue;
        for (let j = i + 1; j < items.length; j++) {
          const b = items[j].info;
          if (!b || b.isTransparentSfx) continue;
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox <= 2 || oy <= 2) continue;

          if (ox <= oy) {
            const acx = a.x + a.w / 2;
            const bcx = b.x + b.w / 2;
            const left = acx <= bcx ? a : b;
            const right = acx <= bcx ? b : a;
            const midX = (Math.max(left.x, right.x) + Math.min(left.x + left.w, right.x + right.w)) / 2;
            const newLeftW = Math.max(minW, Math.round(midX - gap / 2 - left.x));
            const rightEnd = right.x + right.w;
            const newRightX = Math.min(rightEnd - minW, Math.round(midX + gap / 2));
            left.w = newLeftW;
            right.x = newRightX;
            right.w = Math.max(minW, rightEnd - newRightX);
          } else {
            const acy = a.y + a.h / 2;
            const bcy = b.y + b.h / 2;
            const top = acy <= bcy ? a : b;
            const bottom = acy <= bcy ? b : a;
            const midY = (Math.max(top.y, bottom.y) + Math.min(top.y + top.h, bottom.y + bottom.h)) / 2;
            const newTopH = Math.max(minH, Math.round(midY - gap / 2 - top.y));
            const bottomEnd = bottom.y + bottom.h;
            const newBottomY = Math.min(bottomEnd - minH, Math.round(midY + gap / 2));
            top.h = newTopH;
            bottom.y = newBottomY;
            bottom.h = Math.max(minH, bottomEnd - newBottomY);
          }
        }
      }
    }
    return items;
  }

  function paintBubbleBackground(ctx, info, record) {
    const text = String(record.vi || "").replace(/\r/g, "").trim();
    if (!text) return;
    const { x, y, w, h, bgColor, isTransparentSfx } = info;
    if (w < 8 || h < 8) return;

    const isRect = record.type === "narration" || record.shape === "rect";
    const cornerRadius = isTransparentSfx
      ? Math.min(14, Math.min(w, h) * 0.24)
      : isRect
      ? Math.min(8, Math.min(w, h) * 0.12)
      : Math.min(w, h) * 0.24;

    if (isTransparentSfx) {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      drawRoundedMask(ctx, x, y, w, h, cornerRadius);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = `rgb(${bgColor.join(",")})`;
      drawRoundedMask(ctx, x - 1, y - 1, w + 2, h + 2, cornerRadius);
      ctx.fill();
      ctx.restore();
    }
  }

  function paintBubbleText(ctx, info, record, displayScale = 1) {
    const text = String(record.vi || "").replace(/\r/g, "").trim();
    if (!text) return;
    const { x, y, w, h, isDark, textColor, isTransparentSfx } = info;
    if (w < 8 || h < 8) return;

    const isRect = record.type === "narration" || record.shape === "rect";
    const cornerRadius = isTransparentSfx
      ? Math.min(14, Math.min(w, h) * 0.24)
      : isRect
      ? Math.min(8, Math.min(w, h) * 0.12)
      : Math.min(w, h) * 0.24;

    const isNarrow = w < 140 * displayScale || h < 180 * displayScale;
    const minFont = isNarrow
      ? Math.max(7, Math.round(7.5 * displayScale))
      : Math.max(9, Math.round(9.5 * displayScale));
    const maxFont = Math.max(34, Math.round(42 * displayScale));
    const fontName = pickComicFont(record);
    const hasVnDiacritics = MANGA_VN_DIACRITICS_RE.test(text);
    const fallbackStack = hasVnDiacritics
      ? '"Patrick Hand", "VieComicVN", "Segoe UI", "Noto Sans", Arial, sans-serif'
      : '"Patrick Hand", "VieComicVN", "Comic Sans MS", "Segoe UI", "Noto Sans", Arial, sans-serif';
    const padX = Math.max(4, Math.min(16, Math.round(w * 0.065)));
    const padY = Math.max(3, Math.min(12, Math.round(h * 0.065)));
    const availW = Math.max(14, w - padX * 2);
    const availH = Math.max(14, h - padY * 2);

    const style = record.font === "italic" || record.type === "thought" ? "italic" : "normal";
    const weight = record.font === "brush" || record.type === "sfx" ? 900 : 700;

    // Area-guided initial font size fits narrow vertical Japanese bubbles much better than min(w,h)
    const approxChars = Math.max(1, text.length);
    const areaEstimate = Math.sqrt((availW * availH) / (approxChars * 0.68));
    let fontSize = Math.max(minFont, Math.min(maxFont, Math.round(Math.min(h * 0.38, Math.max(w * 0.18, areaEstimate)))));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const wrapText = (size) => {
      ctx.font = `${style} ${weight} ${size}px "${fontName}", ${fallbackStack}`;
      const paragraphs = text.split(/\n+/);
      const lines = [];
      for (const para of paragraphs) {
        const words = para.trim().split(/\s+/).filter(Boolean);
        let line = "";
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width <= availW) {
            line = test;
          } else {
            if (line) lines.push(line);
            if (ctx.measureText(word).width <= availW || size > minFont) {
              line = word;
            } else {
              // Gracefully split an oversized single word only at minimum font size
              let chunk = "";
              for (const ch of word) {
                if (chunk && ctx.measureText(chunk + ch).width > availW) {
                  lines.push(chunk);
                  chunk = ch;
                } else {
                  chunk += ch;
                }
              }
              line = chunk;
            }
          }
        }
        if (line) lines.push(line);
      }
      return lines;
    };

    let lines = wrapText(fontSize);
    while (
      fontSize > minFont &&
      (lines.length * fontSize * 1.18 > availH ||
        lines.some((line) => ctx.measureText(line).width > availW))
    ) {
      fontSize -= 1;
      lines = wrapText(fontSize);
    }

    const lineHeight = fontSize * 1.16;
    const startY = y + h / 2 - ((lines.length - 1) * lineHeight) / 2;
    ctx.save();
    drawRoundedMask(ctx, x + 1, y + 1, Math.max(2, w - 2), Math.max(2, h - 2), cornerRadius);
    ctx.clip();
    ctx.lineJoin = "round";
    lines.forEach((line, i) => {
      const ty = startY + i * lineHeight;
      if (isTransparentSfx) {
        ctx.lineWidth = Math.max(2, fontSize * 0.16);
        ctx.strokeStyle = "#0f172a";
        ctx.strokeText(line, x + w / 2, ty, availW);
        ctx.fillStyle = "#fde047";
        ctx.fillText(line, x + w / 2, ty, availW);
      } else {
        ctx.lineWidth = Math.max(1.5, fontSize * 0.12);
        ctx.strokeStyle = isDark ? "rgba(15, 23, 42, 0.85)" : "rgba(255, 255, 255, 0.85)";
        ctx.strokeText(line, x + w / 2, ty, availW);
        ctx.fillStyle = textColor;
        ctx.fillText(line, x + w / 2, ty, availW);
      }
    });
    ctx.restore();
  }

  async function paintTranslatedPage(img, records) {
    if (!records.length) return;
    const layer = ensureLayer(img);
    if (!layer) return;
    await ensureMangaComicFontsLoaded().catch(() => {});

    // Decode source image first so CSS background-image <div> pages get accurate natural dimensions
    let source = null;
    try {
      if (img.tagName === "CANVAS") {
        source = img;
      } else if (img._vieMangaDataUrl) {
        source = await new Promise((resolve, reject) => {
          const copy = new Image();
          copy.onload = () => resolve(copy);
          copy.onerror = reject;
          copy.src = img._vieMangaDataUrl;
        });
      }
    } catch {}

    const rect = typeof img.getBoundingClientRect === "function" ? img.getBoundingClientRect() : null;
    const canvas = document.createElement("canvas");
    canvas.className = "vie-manga-inpaint-canvas";
    canvas.width = source?.naturalWidth || source?.width || img.naturalWidth || img.width || Math.round(rect?.width || 1000);
    canvas.height = source?.naturalHeight || source?.height || img.naturalHeight || img.height || Math.round(rect?.height || 1400);

    let analysisCtx = null;
    try {
      if (source) {
        const off = document.createElement("canvas");
        off.width = canvas.width;
        off.height = canvas.height;
        analysisCtx = off.getContext("2d");
        analysisCtx.drawImage(source, 0, 0, canvas.width, canvas.height);
      }
    } catch {}

    const ctx = canvas.getContext("2d");
    const displayScale = Math.max(1, canvas.width / Math.max(1, rect?.width || canvas.width));

    const items = [];
    records.forEach((record) => {
      const text = String(record.vi || "").replace(/\r/g, "").trim();
      if (!text) return;

      const info = analysisCtx
        ? analyzeRegionPixels(analysisCtx, canvas.width, canvas.height, record)
        : {
            x: Math.round((canvas.width * record.x) / 100),
            y: Math.round((canvas.height * record.y) / 100),
            w: Math.round((canvas.width * record.w) / 100),
            h: Math.round((canvas.height * record.h) / 100),
            bgColor: record.bgTone === "dark" ? [22, 22, 26] : [255, 255, 255],
            isDark: record.bgTone === "dark",
            textColor: record.bgTone === "dark" ? "#f8fafc" : "#111111",
            isTransparentSfx: record.type === "sfx" || record.bgTone === "transparent"
          };

      items.push({ record, info });
    });

    resolveBubbleOverlaps(items);
    // Pass 1: paint all bubble backgrounds first so no background ever erases a neighbor's text
    items.forEach(({ info, record }) => paintBubbleBackground(ctx, info, record));
    // Pass 2: paint all texts cleanly on top
    items.forEach(({ info, record }) => paintBubbleText(ctx, info, record, displayScale));

    layer.querySelectorAll(".vie-manga-inpaint-canvas").forEach((el) => el.remove());
    layer.appendChild(canvas);
    img.dataset.vieTranslated = "1";
  }

  function segmentMangaWords(text) {
    const raw = String(text || "").trim();
    if (!raw) return [];
    try {
      if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
        const seg = new Intl.Segmenter(undefined, { granularity: "word" });
        const out = [];
        for (const s of seg.segment(raw)) {
          const tok = s.segment.trim();
          if (tok && (s.isWordLike || /[\p{L}\p{N}]/u.test(tok))) out.push(tok);
        }
        if (out.length) return out.slice(0, 24);
      }
    } catch {}
    return raw.split(/\s+/).filter(Boolean).slice(0, 24);
  }

  function openMangaXrayCard(anchorEl, origText, translatedText) {
    document.querySelectorAll(".vie-manga-xray-card").forEach((c) => c.remove());
    root.VieDOM?.playUiSound?.("pop");
    const card = document.createElement("div");
    card.className = "vie-manga-xray-card";
    const r = typeof anchorEl?.getBoundingClientRect === "function"
      ? anchorEl.getBoundingClientRect()
      : { left: 16, top: 80, bottom: 110 };
    const vw = (typeof window !== "undefined" && window.innerWidth) || 1280;
    const vh = (typeof window !== "undefined" && window.innerHeight) || 720;
    const cardW = Math.min(304, Math.max(220, vw - 16));
    const left = Math.max(8, Math.min(vw - cardW - 8, r.left));
    const top = r.bottom + 8 + 188 <= vh ? r.bottom + 8 : Math.max(8, Math.min(vh - 220, r.top - 176));
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;

    const header = document.createElement("div");
    header.className = "vie-manga-pop-head";
    header.innerHTML = `<span>🔍 Soi gốc &amp; Tra từ</span><button type="button" class="vie-manga-pop-close" data-xray-close aria-label="Đóng">✕</button>`;
    card.appendChild(header);

    const tokensWrap = document.createElement("div");
    tokensWrap.className = "vie-manga-xray-chips";
    const tokens = segmentMangaWords(origText);
    const dictResEl = document.createElement("div");
    dictResEl.className = "vie-manga-xray-dict";
    dictResEl.textContent = "Chạm vào từng từ gốc để tra nghĩa nhanh:";

    let selectedEntry = null;
    let saveBtn = null;

    tokens.forEach((tok) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "vie-manga-xray-chip";
      chip.textContent = tok;
      chip.addEventListener?.("click", async (ev) => {
        ev?.stopPropagation?.();
        root.VieDOM?.playUiSound?.("word");
        tokensWrap.querySelectorAll(".vie-manga-xray-chip").forEach((c) => c.classList.remove("is-active"));
        chip.classList.add("is-active");
        dictResEl.textContent = `⏳ Đang tra "${tok}"...`;
        const res = await sendMessage({ type: "LOOKUP_WORD", word: tok, sentence: origText, context: origText }, 15000);
        const meaning = res?.vi || res?.meaning || res?.definition || res?.summary || "Không tìm thấy nghĩa.";
        const phonetic = res?.pron || res?.phonetic || "";
        const pos = res?.pos || "";
        selectedEntry = {
          word: res?.word || tok,
          meaning,
          pos,
          phonetic,
          sentence: origText
        };
        dictResEl.textContent = `${tok}${phonetic ? ` (${phonetic})` : ""}: ${meaning}`;
        if (saveBtn) saveBtn.textContent = "⭐ Lưu sổ từ";
      });
      tokensWrap.appendChild(chip);
    });
    card.appendChild(tokensWrap);
    card.appendChild(dictResEl);

    const actions = document.createElement("div");
    actions.className = "vie-manga-xray-actions";
    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "vie-manga-xray-btn";
    speakBtn.textContent = "🔊 Đọc gốc";
    speakBtn.addEventListener?.("click", (ev) => {
      ev?.stopPropagation?.();
      try {
        if (typeof speechSynthesis !== "undefined") {
          speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(origText);
          speechSynthesis.speak(u);
        }
      } catch {}
    });
    saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "vie-manga-pop-save";
    saveBtn.textContent = "⭐ Lưu sổ từ";
    saveBtn.addEventListener?.("click", async (ev) => {
      ev?.stopPropagation?.();
      root.VieDOM?.playUiSound?.("chime");
      const entry = selectedEntry || {
        word: origText,
        meaning: translatedText || "",
        pos: "",
        phonetic: "",
        sentence: origText
      };
      const res = await sendMessage({ type: "SAVE_VOCAB", entry }, 10000);
      saveBtn.textContent = res?.ok === false ? "⚠️ Lỗi lưu" : "✅ Đã lưu";
    });
    actions.appendChild(speakBtn);
    actions.appendChild(saveBtn);
    card.appendChild(actions);

    card.querySelector("[data-xray-close]")?.addEventListener?.("click", () => {
      root.VieDOM?.playUiSound?.("tick");
      card.remove();
    });
    document.body.appendChild(card);
    return card;
  }

  async function renderRegions(img, ocr) {
    const layer = ensureLayer(img);
    if (!layer) return;
    layer.querySelectorAll(".vie-manga-region").forEach((el) => el.remove());
    state.regions = state.regions.filter((r) => r.img !== img);
    const texts = (ocr.regions || []).map((r) => r.text).filter(Boolean);
    let translations = [];
    if (Array.isArray(ocr.translations)) {
      translations = ocr.translations;
    } else if (texts.length) {
      translations = await translateMangaOcr(ocr);
      ocr.translations = translations;
    }
    const imgRect = typeof img.getBoundingClientRect === "function" ? img.getBoundingClientRect() : null;
    const natW = img.naturalWidth || img.width || imgRect?.width || 800;
    const natH = img.naturalHeight || img.height || imgRect?.height || 1200;
    const aspect = natW > 0 && natH > 0 ? natH / natW : 1.5;
    const minRegionH = aspect > 2.2 ? Math.max(0.5, Math.min(3, (3 * 1.4) / aspect)) : 3;

    const records = [];
    let repaintTimer = null;
    const scheduleRepaint = () => {
      if (repaintTimer) clearTimeout(repaintTimer);
      repaintTimer = setTimeout(() => paintTranslatedPage(img, records), 180);
    };
    (ocr.regions || []).forEach((r, i) => {
      if (!r.text) return;
      const translatedText = String(translations[i]?.vi || translations[i] || r.translation || "").trim();
      if (!translatedText || translatedText === String(r.text).trim()) return;
      const el = document.createElement("div");
      el.className = "vie-manga-region";
      el.style.left = `${Math.max(0, r.x || 0)}%`;
      el.style.top = `${Math.max(0, r.y || 0)}%`;
      el.style.width = `${Math.max(1.5, r.w || 8)}%`;
      el.style.height = `${Math.max(minRegionH, r.h || 5)}%`;
      el.title = `Gốc: ${r.text}\nDịch: ${translatedText}\n(Nháy đúp để sửa • Kéo để di chuyển)`;
      const ta = document.createElement("textarea");
      ta.value = translatedText;
      el.appendChild(ta);

      const miniBar = document.createElement("div");
      miniBar.className = "vie-manga-region-minibar";
      miniBar.style.cssText = "display:none;position:absolute;top:-26px;left:0;z-index:20;background:rgba(15,23,42,0.92);border-radius:6px;padding:2px 4px;gap:4px;white-space:nowrap;";
      miniBar.innerHTML = `<button type="button" data-reg-act="edit" style="background:none;border:none;color:#f8fafc;cursor:pointer;font-size:11px;">✏️ Sửa</button><button type="button" data-reg-act="xray" style="background:none;border:none;color:#38bdf8;cursor:pointer;font-size:11px;">🔍 Soi gốc</button>`;
      el.appendChild(miniBar);

      layer.appendChild(el);
      const record = {
        img,
        el,
        orig: r.text,
        vi: ta.value,
        type: r.type || r.kind || "dialogue",
        font: r.font || "normal",
        bgTone: r.bgTone || "",
        shape: r.shape || "",
        x: r.x || 0,
        y: r.y || 0,
        w: r.w || 8,
        h: r.h || 5
      };
      state.regions.push(record);
      records.push(record);
      ta.addEventListener?.("input", () => {
        record.vi = ta.value;
        el.title = `Gốc: ${record.orig}\nDịch: ${record.vi}\n(Nháy đúp để sửa • Kéo để di chuyển)`;
        scheduleRepaint();
      });
      ta.addEventListener?.("blur", () => {
        el.classList.remove("editing");
        paintTranslatedPage(img, records);
      });
      ta.addEventListener?.("keydown", (e) => {
        if (e.key === "Escape") {
          el.classList.remove("editing");
          ta.blur();
        }
      });
      miniBar.addEventListener?.("click", (e) => {
        e.stopPropagation();
        const act = e.target.closest("button")?.dataset.regAct;
        if (act === "edit") {
          miniBar.style.display = "none";
          el.classList.add("editing");
          ta.focus();
        } else if (act === "xray") {
          miniBar.style.display = "none";
          openMangaXrayCard(el, record.orig, record.vi);
        }
      });
      el.addEventListener?.("click", (e) => {
        if (el.classList.contains("editing")) return;
        if (e.target.closest(".vie-manga-region-minibar")) return;
        miniBar.style.display = miniBar.style.display === "none" ? "inline-flex" : "none";
      });
      ta.addEventListener?.("dblclick", (e) => e.stopPropagation());
      el.addEventListener?.("dblclick", () => {
        miniBar.style.display = "none";
        el.classList.add("editing");
        ta.focus();
      });
      makeDraggable(el, img, record, () => paintTranslatedPage(img, records));
    });
    await paintTranslatedPage(img, records);
  }

  function sortImagesByViewportProximity(images) {
    if (!Array.isArray(images) || images.length <= 1) return Array.isArray(images) ? [...images] : [];
    const vh = (typeof window !== "undefined" && window.innerHeight) || 800;
    const midY = vh * 0.5;
    const dist = (el) => {
      try {
        const r = el.getBoundingClientRect();
        if (r.bottom >= 0 && r.top <= vh) return Math.abs((r.top + r.bottom) * 0.5 - midY) * 0.01;
        return r.top > vh ? r.top - vh + 100 : Math.abs(r.bottom) + 5000;
      } catch {
        return 99999;
      }
    };
    return [...images].sort((a, b) => dist(a) - dist(b));
  }

  function hydrateLazyImagesSync() {
    let hydrated = 0;
    const imgs = collectAcrossShadowRoots("img");
    for (const img of imgs) {
      if (img.closest?.("#vie-manga-toolbar, .vie-manga-layer, .vie-overlay, .vie-player-panel")) continue;
      const cur = String(img.currentSrc || img.src || "").trim();
      const brokenOrPlaceholder = !cur || isPlaceholderSrc(cur) || (img.complete && (img.naturalWidth || 0) === 0);
      if (!brokenOrPlaceholder) continue;
      const lazyUrl = getImageSrc(img);
      if (!lazyUrl || isPlaceholderSrc(lazyUrl) || lazyUrl === cur) continue;
      try {
        if ("loading" in img) img.loading = "eager";
        img.src = lazyUrl;
        hydrated++;
      } catch {}
    }
    return hydrated;
  }

  async function revealLazyChapter() {
    // Non-disruptive lazy hydration: trigger eager load via attributes without hijacking user scroll!
    const count = hydrateLazyImagesSync();
    if (count > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  function findTextBlocks() {
    const selectors = [
      "article",
      "main p",
      "#main p",
      ".userstuff",
      ".chapter",
      "[role='article']",
      "[data-testid*='tweetText']",
      "[data-ad-preview]",
      "[data-testid*='post']",
      "[class*='post-text']",
      "[class*='caption']"
    ];
    const candidates = collectAcrossShadowRoots(selectors.join(","));
    const unique = [];
    for (const el of candidates) {
      if (el.closest("#vie-manga-toolbar, .vie-manga-layer, .vie-manga-text-card")) continue;
      const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      if (text.length < 12 || text.length > 4000) continue;
      if (unique.some((other) => other !== el && (other.contains(el) || el.contains(other)))) continue;
      unique.push(el);
    }
    return unique.slice(0, 80);
  }

  async function scanTextBlocks() {
    if (!state.forceEnabled || !isSocialOrArticlePlatform()) return 0;
    const blocks = findTextBlocks();
    if (!blocks.length) return 0;
    const entries = blocks
      .map((el) => ({ el, src: (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() }))
      .filter((item) => item.src.length >= 12);
    let translatedTotal = 0;
    for (let offset = 0; offset < entries.length; offset += 12) {
      const chunk = entries.slice(offset, offset + 12);
      const texts = chunk.map((item) => item.src);
      const batch = await sendMessage({
        type: "TRANSLATE_BATCH",
        texts,
        videoTitle: document.title,
        videoContext: "Social post or fanfic/manga raw text context"
      }, 30000);
      const resultsMap = batch?.results && !Array.isArray(batch.results) ? batch.results : null;
      const resultsArr = Array.isArray(batch?.translations)
        ? batch.translations
        : Array.isArray(batch?.results)
        ? batch.results
        : null;
      chunk.forEach(({ el, src }, i) => {
        const rawVi = resultsMap
          ? batch?.results?.[src]
          : resultsArr
          ? (resultsArr[i]?.vi || resultsArr[i])
          : "";
        const vi = String(rawVi || "").trim();
        if (vi) {
          state.textTranslations.set(el, { orig: src, vi });
          translatedTotal++;
        }
      });
    }
    return translatedTotal;
  }
  const preflightTextTranslations = scanTextBlocks;

  function showTextTranslations() {
    for (const [el, record] of state.textTranslations) {
      if (!el.isConnected || !record.vi) continue;
      if (el.nextElementSibling?.classList?.contains("vie-manga-text-card")) continue;
      const card = document.createElement("div");
      card.className = "vie-manga-text-card";
      card.textContent = record.vi;
      card.dataset.orig = record.orig;
      el.insertAdjacentElement("afterend", card);
    }
    state.textShowing = true;
  }

  function hideTextTranslations() {
    document.querySelectorAll(".vie-manga-text-card").forEach((el) => el.remove());
    state.textShowing = false;
  }

  function isVisionKeyOrModelMissing(errMsg = "", errCode = "") {
    if (errCode === "NO_KEY" || errCode === "BILLING_REQUIRED") return true;
    const msg = String(errMsg || "");
    return /(?:NO_KEY|BILLING_REQUIRED|chưa có Vision model|không hỗ trợ Vision|cần key Gemini|cần Key Vision|cần API Key|requires billing|does not support image|image input)/i.test(msg);
  }

  function showMangaNotice(message, durationMs = 12000, opts = null) {
    if (!document.body || !message) return;
    let notice = document.getElementById("vie-manga-notice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "vie-manga-notice";
      notice.className = "vie-manga-notice";
      document.body.appendChild(notice);
    }
    notice.textContent = message;
    if (opts?.showKeySetupBtn && typeof notice.appendChild === "function" && typeof document.createElement === "function") {
      const btnWrap = document.createElement("div");
      btnWrap.className = "vie-manga-notice-actions";
      const setupBtn = document.createElement("button");
      setupBtn.type = "button";
      setupBtn.className = "vie-manga-key-setup-btn";
      setupBtn.textContent = "🔑 Mở Cài đặt lấy Key Vision Free";
      setupBtn.addEventListener?.("click", (e) => {
        e.stopPropagation();
        sendMessage({ type: "OPEN_KEY_SETUP" }, 5000);
      });
      btnWrap.appendChild?.(setupBtn);
      notice.appendChild(btnWrap);
    }
    notice.style.display = "block";
    if (notice._timer) clearTimeout(notice._timer);
    notice._timer = setTimeout(() => {
      notice.style.display = "none";
    }, durationMs);
  }

  function showVisionKeyRequiredNotice(errMsg = "", errCode = "") {
    const raw = String(errMsg || "");
    let friendly = "";
    if (errCode === "BILLING_REQUIRED" || /requires billing|aistudio\.google\.com/i.test(raw)) {
      friendly =
        "💡 Key hiện tại yêu cầu bật Billing. Hãy lấy Key AIza... miễn phí từ Google AI Studio (aistudio.google.com/apikey) hoặc dùng Groq / OpenRouter Vision Free!";
    } else if (/chưa có Vision model|không hỗ trợ Vision|does not support image/i.test(raw)) {
      friendly =
        "💡 Bộ máy AI đang chọn chỉ hỗ trợ dịch văn bản (chưa có model Vision đọc ảnh truyện). Hãy lấy/chọn Key Vision miễn phí (Google Gemini AIza..., Groq Llama-4 hoặc OpenRouter Gemma-3 :free)!";
    } else {
      friendly =
        "💡 Đọc & dịch chữ trong ảnh truyện tranh cần AI Vision miễn phí (Google Gemini AIza..., Groq Llama-4 Vision, OpenRouter Gemma-3 :free hoặc Ollama Vision trên máy).";
    }
    showMangaNotice(friendly, 22000, { showKeySetupBtn: true });
  }

  function resolveCaptureTtsLang(text = "") {
    const langCode = state.targetLang || "vi";
    if (root.VieStorage?.detectLanguageForSpeech) {
      const detected = root.VieStorage.detectLanguageForSpeech(text, langCode);
      if (detected) return detected;
    }
    const bcpMap = root.VieStorage?.LANG_BCP47_MAP || {
      vi: "vi-VN",
      en: "en-US",
      ja: "ja-JP",
      ko: "ko-KR",
      "zh-CN": "zh-CN",
      "zh-TW": "zh-TW",
      fr: "fr-FR",
      de: "de-DE",
      es: "es-ES",
      ru: "ru-RU",
      th: "th-TH",
      it: "it-IT",
      pt: "pt-PT"
    };
    return bcpMap[langCode] || langCode || "vi-VN";
  }

  function isImageReadyForScan(img) {
    if (!img) return false;
    if (img.tagName === "CANVAS") return img.width >= 240 && img.height >= 300;
    const src = getImageSrc(img);
    const hasValidSrc = Boolean(src) && !isPlaceholderSrc(src);
    if (location.hostname === "reader.mangaplaza.com" && src.startsWith("blob:") && (img.naturalWidth || 0) >= 400) {
      return true;
    }
    const r = img.getBoundingClientRect ? img.getBoundingClientRect() : { width: 0, height: 0 };
    if ((r.width >= 220 && r.height >= 200) || ((img.naturalWidth || 0) >= 400 && (img.naturalHeight || 0) >= 350)) {
      return true;
    }
    const isNotUiIcon = !/(?:avatar|logo|icon|favicon|badge|spinner|emoji|ads)/i.test(src);
    return hasValidSrc && isNotUiIcon && (r.width >= 220 || Boolean(img.dataset?.src || img.dataset?.lazySrc || img.dataset?.original || img.getAttribute?.("data-src")));
  }

  function needsScan(img, retryEmpty = false) {
    if (state.inFlightImages.has(img)) return false;
    const cached = state.cachedOcr.get(img);
    if (!cached) return true;
    if (retryEmpty && (!Array.isArray(cached.regions) || !cached.regions.length)) return true;
    const curSrc = getImageSrc(img);
    if (curSrc && cached._src && cached._src !== curSrc) return true;
    return false;
  }

  function isQuotaOrCooldownError(err) {
    if (!err) return false;
    const code = String(err.code || err.error || "");
    const msg = String(err.message || "");
    return code === "QUOTA_EXCEEDED" || /429|quota|cooldown|giới hạn|rate_limit/i.test(msg);
  }

  function isTransientNetworkError(err) {
    if (!err) return false;
    const code = String(err.code || err.error || "");
    const msg = String(err.message || "");
    return (
      code === "NETWORK_ERROR" ||
      /failed to fetch|networkerror|load failed|fetch failed|gián đoạn|quá thời gian|timeout|kết nối/i.test(msg)
    );
  }

  function recordMangaPageFailure(img, err) {
    if (!img || !img.isConnected) return;
    const prev = state.failedImages.get(img);
    const retries = prev ? (prev.retries || 0) + 1 : 1;
    const code = String(err?.code || err?.error || "");
    const reason = String(err?.message || err || "Lỗi dịch trang");
    const retryAfterSec = Number(err?.retryAfterSec) || 0;
    state.failedImages.set(img, { code, reason, at: Date.now(), retries, retryAfterSec });
    if (isQuotaOrCooldownError(err)) {
      scheduleMangaAutoRecovery(retryAfterSec || 60);
    } else if (isTransientNetworkError(err) && retries <= 2) {
      scheduleMangaTransientRetry(retries === 1 ? 1800 : 4000);
    }
  }

  function scheduleMangaTransientRetry(delayMs = 1800) {
    if (state.dismissed || state.autoRetryTimer) return;
    state.autoRetryTimer = setTimeout(() => {
      state.autoRetryTimer = null;
      if (state.dismissed) return;
      resumePendingMangaAfterRecovery("network_retry").catch(() => {});
    }, delayMs);
  }

  function scheduleMangaAutoRecovery(retryAfterSec = 60) {
    if (state.dismissed) return;
    const waitMs = Math.max(3000, Math.min(180000, (Number(retryAfterSec) || 60) * 1000 + 1000));
    state.lastRecoveryCooldownUntil = Date.now() + waitMs;
    if (state.autoRecoveryTimer) clearTimeout(state.autoRecoveryTimer);
    state.autoRecoveryTimer = setTimeout(() => {
      state.autoRecoveryTimer = null;
      if (state.dismissed) return;
      resumePendingMangaAfterRecovery("cooldown_timer").catch(() => {});
    }, waitMs);
  }

  async function resumePendingMangaAfterRecovery(reason = "cooldown_recovered") {
    if (state.dismissed || state.autoRecoveryInProgress) return { ok: false, recovered: 0 };
    if (state.autoRecoveryTimer && reason !== "network_retry") {
      clearTimeout(state.autoRecoveryTimer);
      state.autoRecoveryTimer = null;
    }

    const candidateSet = new Set();
    for (const [img, info] of Array.from(state.failedImages.entries())) {
      if (!img?.isConnected) {
        state.failedImages.delete(img);
        continue;
      }
      if (reason === "network_retry" && !isTransientNetworkError({ code: info.code, message: info.reason })) {
        continue;
      }
      candidateSet.add(img);
    }
    if (reason !== "network_retry") {
      for (const img of Array.from(state.fallbackImages)) {
        if (!img?.isConnected) {
          state.fallbackImages.delete(img);
          continue;
        }
        candidateSet.add(img);
      }
    }
    if (state.active && reason !== "network_retry") {
      for (const img of findPageImages().filter((i) => isImageReadyForScan(i) && needsScan(i, false))) {
        candidateSet.add(img);
      }
    }

    const targets = sortImagesByViewportProximity(Array.from(candidateSet)).slice(0, 6);
    if (!targets.length) return { ok: true, recovered: 0 };

    state.autoRecoveryInProgress = true;
    const isCooldownResume = reason !== "network_retry";
    const renderNow = Boolean(state.active);
    if (isCooldownResume) {
      root.VieDOM?.playUiSound?.("chime");
      showMangaNotice(
        renderNow
          ? `🔔 Cooldown đã hết — tự động dịch tiếp ${targets.length} trang truyện còn thiếu...`
          : `🔔 Cooldown đã hết — đang tự động quét sẵn ${targets.length} trang truyện...`,
        4500
      );
    }

    let recovered = 0;
    try {
      for (let i = 0; i < targets.length; i += 2) {
        if (state.dismissed) break;
        const pair = targets.slice(i, i + 2);
        await Promise.all(
          pair.map(async (img) => {
            if (!img.isConnected) return;
            if (state.fallbackImages.has(img)) {
              state.cachedOcr.delete(img);
              state.scannedImages.delete(img);
              state.fallbackImages.delete(img);
            }
            try {
              img._vieLastScannedSrc = getImageSrc(img);
              const ocr = await scanAndRenderSinglePage(img, renderNow);
              if (ocr) recovered++;
            } catch (err) {
              recordMangaPageFailure(img, err);
            }
          })
        );
      }
      updateToolbarScanSummary();
      if (isCooldownResume && recovered > 0) {
        if (renderNow) {
          showMangaNotice(`✅ Đã tự động dịch xong ${recovered} trang truyện sau khi hết cooldown!`, 4200);
        } else {
          const regionCount = [...state.cachedOcr.values()].reduce(
            (sum, ocr) => sum + (ocr.regions || []).filter((r) => r.text && Array.isArray(ocr.translations)).length,
            0
          );
          const scanBtn = document.getElementById("vie-manga-toolbar")?.querySelector?.('[data-action="scan"]');
          if (scanBtn && regionCount) scanBtn.textContent = `Xem bản dịch (${regionCount} vùng)`;
          showMangaNotice(`🔔 Cooldown đã hết — đã quét sẵn ${regionCount} vùng dịch, bấm Xem bản dịch!`, 5500);
        }
      }
      return { ok: true, recovered };
    } finally {
      state.autoRecoveryInProgress = false;
    }
  }

  async function scanAndRenderSinglePage(img, renderNow = true) {
    if (!img || !img.isConnected || state.inFlightImages.has(img)) return null;
    state.inFlightImages.add(img);
    if (renderNow) setPageBadge(img, "⏳ Đang dịch trang...");
    try {
      const ocr = await scanImage(img);
      ocr._src = getImageSrc(img);
      const texts = (ocr.regions || []).map((r) => r.text).filter(Boolean);
      if (texts.length) {
        ocr.translations = await translateMangaOcr(ocr);
      } else {
        ocr.translations = [];
      }
      state.failedImages.delete(img);
      if (ocr.fallback) state.fallbackImages.add(img);
      else state.fallbackImages.delete(img);
      state.cachedOcr.set(img, ocr);
      if (renderNow && img.isConnected) {
        await renderRegions(img, ocr);
        state.scannedImages.add(img);
      }
      return ocr;
    } finally {
      state.inFlightImages.delete(img);
      setPageBadge(img, "");
    }
  }

  function updateToolbarScanSummary() {
    const toolbar = document.getElementById("vie-manga-toolbar");
    if (!toolbar) return;
    const scanBtn = toolbar.querySelector('[data-action="scan"]');
    if (!scanBtn) return;
    const domScannedCount = [...state.cachedOcr.entries()].reduce((sum, [img, ocr]) =>
      img.isConnected ? sum + (ocr.regions || []).filter((r) => r.text && Array.isArray(ocr.translations)).length : sum, 0);
    const captureCount = state.regions.filter((r) => r.captureOverlay?.isConnected).length;
    const scannedCount = domScannedCount + captureCount;
    scanBtn.textContent = scannedCount ? `✅ ${scannedCount} vùng đã dịch` : "⚠️ Chưa dịch được vùng nào";
  }

  function resetScannedImageState(img) {
    if (!img) return;
    state.scannedImages.delete(img);
    state.cachedOcr.delete(img);
    state.failedImages.delete(img);
    state.fallbackImages.delete(img);
    state.regions = state.regions.filter((r) => r.img !== img);
    delete img.dataset.vieTranslated;
    delete img._vieMangaDataUrl;
    const wrapper = img.parentElement?.classList?.contains("vie-manga-wrapper") ? img.parentElement : null;
    if (wrapper) {
      wrapper.querySelectorAll(".vie-manga-region, .vie-manga-inpaint-canvas, .vie-manga-page-badge").forEach((el) => el.remove());
    }
  }

  function ensureSpaDomObserver() {
    if (typeof MutationObserver === "undefined" || state.dismissed || !state.active || !document.body) return;
    if (state.domObserver) return;
    let rescanTimer = null;
    state.domObserver = new MutationObserver((mutations) => {
      if (!state.active || state.dismissed) return;
      let shouldCheck = false;
      for (const m of mutations) {
        if (m.type === "attributes" && m.target?.tagName === "IMG") {
          const img = m.target;
          if (img.closest?.("#vie-manga-toolbar, .vie-manga-layer, .vie-overlay")) continue;
          const newSrc = getImageSrc(img);
          if (img._vieLastScannedSrc && newSrc && newSrc !== img._vieLastScannedSrc) {
            resetScannedImageState(img);
            shouldCheck = true;
          }
        } else if (m.type === "childList" && m.addedNodes?.length) {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.closest?.("#vie-manga-toolbar, .vie-manga-layer, .vie-manga-capture-overlay, .vie-overlay")) continue;
            if (n.tagName === "IMG" || n.tagName === "CANVAS" || n.querySelector?.("img, canvas")) {
              shouldCheck = true;
              break;
            }
          }
        }
      }
      if (!shouldCheck) return;
      if (rescanTimer) clearTimeout(rescanTimer);
      rescanTimer = setTimeout(() => {
        rescanTimer = null;
        if (!state.active || state.dismissed) return;
        ensureViewportAutoObserver();
        const pending = sortImagesByViewportProximity(findPageImages().filter((i) => isImageReadyForScan(i) && needsScan(i, true)));
        if (pending.length) {
          const target = pending[0];
          target._vieLastScannedSrc = getImageSrc(target);
          scanAndRenderSinglePage(target, true)
            .then(() => updateToolbarScanSummary())
            .catch((err) => recordMangaPageFailure(target, err));
        }
      }, 220);
    });
    state.domObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "data-src"]
    });
  }

  function ensureViewportAutoObserver() {
    if (typeof IntersectionObserver === "undefined" || state.dismissed || !state.active) return;
    if (!state.viewportObserver) {
      state.viewportObserver = new IntersectionObserver(
        (entries) => {
          if (!state.active || state.dismissed) return;
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const img = entry.target;
            if (!isImageReadyForScan(img) || !needsScan(img, false)) return;
            img._vieLastScannedSrc = getImageSrc(img);
            scanAndRenderSinglePage(img, true)
              .then(() => updateToolbarScanSummary())
              .catch((err) => {
                recordMangaPageFailure(img, err);
                console.warn("[VIE Manga auto-scroll]", err);
              });
          });
        },
        { rootMargin: "700px 0px" }
      );
    }
    findPageImages().forEach((img) => {
      try { state.viewportObserver.observe(img); } catch {}
    });
    ensureSpaDomObserver();
  }

  async function scanVisiblePages() {
    ensureToolbar();
    state.active = true;
    state.showingTranslations = true;
    syncTranslationVisibilityUI();
    await revealLazyChapter();

    let images = [];
    for (let attempt = 0; attempt < 3 && !images.length; attempt++) {
      images = sortImagesByViewportProximity(findPageImages().filter(isImageReadyForScan));
      if (!images.length) await new Promise((resolve) => setTimeout(resolve, 400));
    }
    if (!images.length) {
      if (state.forceEnabled && isSocialOrArticlePlatform()) {
        const textCount = await scanTextBlocks();
        if (textCount > 0) {
          showTextTranslations();
          state.preflightDone = true;
          const toolbar = ensureToolbar();
          const scanBtn = toolbar?.querySelector('[data-action="scan"]');
          if (scanBtn) scanBtn.textContent = `✅ ${textCount} đoạn đã dịch`;
          return;
        }
      }
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        showMangaNotice("ℹ️ Không thấy thẻ <img> đọc được — tự động chụp vùng truyện đang xem để dịch...", 4000);
        await captureVisibleScreenAndScan();
        return;
      }
      const toolbar = ensureToolbar();
      if (toolbar) toolbar.querySelector('[data-action="scan"]').textContent = "⚠️ Chưa thấy trang";
      showMangaNotice("⚠️ Chưa thấy ảnh truyện đang hiển thị. Hãy cuộn tới trang truyện hoặc bấm [📸 Chụp quét] / [✂️ Khoanh vùng]!");
      console.warn("[VIE Manga] Không tìm thấy ảnh/canvas truyện đang hiển thị.");
      return;
    }

    // Immediately render any already-cached pages so the reader sees results at 0ms
    for (const [img, ocr] of state.cachedOcr) {
      if (!img.isConnected) continue;
      if (!state.scannedImages.has(img)) {
        await renderRegions(img, ocr);
        state.scannedImages.add(img);
      }
    }

    const toolbar = ensureToolbar();
    // Scan visible & upcoming 5 pages first (viewport-first); remaining pages auto-scan via IntersectionObserver as user scrolls!
    const allPending = images.filter((img) => needsScan(img, true));
    const immediateBatch = allPending.slice(0, 5);
    let lastError = "";
    let lastErrorCode = "";
    let lastRetryAfterSec = 0;
    let doneCount = 0;

    for (let offset = 0; offset < immediateBatch.length; offset += 2) {
      if (toolbar) {
        toolbar.querySelector('[data-action="scan"]').textContent = `⏳ Đang dịch ${doneCount + 1}/${immediateBatch.length}...`;
      }
      await Promise.all(immediateBatch.slice(offset, offset + 2).map(async (img) => {
        try {
          img._vieLastScannedSrc = getImageSrc(img);
          await scanAndRenderSinglePage(img, true);
        } catch (err) {
          recordMangaPageFailure(img, err);
          lastError = err?.message || lastError;
          lastErrorCode = err?.code || lastErrorCode;
          lastRetryAfterSec = Math.max(lastRetryAfterSec, Number(err?.retryAfterSec) || 0);
          console.warn("[VIE Manga]", err);
        } finally {
          doneCount++;
        }
      }));
    }

    showTextTranslations();
    state.preflightDone = true;
    ensureViewportAutoObserver();
    updateToolbarScanSummary();

    const scannedCount = [...state.cachedOcr.entries()].reduce((sum, [img, ocr]) =>
      img.isConnected ? sum + (ocr.regions || []).filter((r) => r.text && Array.isArray(ocr.translations)).length : sum, 0);
    if (!scannedCount) {
      if (isVisionKeyOrModelMissing(lastError, lastErrorCode)) {
        showVisionKeyRequiredNotice(lastError, lastErrorCode);
        return;
      }
      if (isQuotaOrCooldownError({ code: lastErrorCode, message: lastError })) {
        const waitSec = lastRetryAfterSec || 60;
        showMangaNotice(`⏳ AI tạm nghỉ cooldown (~${waitSec}s) — sẽ tự động dịch tiếp & báo ngay khi hồi phục!`, 8000);
        return;
      }
      const isImageAccessBlocked =
        lastErrorCode === "IMAGE_FETCH_BLOCKED" ||
        /(?:tải được ảnh|không có ảnh|cloudflare|anti-hotlink|bảo vệ|bị chặn|http\s*40[13]|http\s*404|decode|canvas|giữ chỗ|failed to fetch|networkerror|load failed)/i.test(lastError);
      if (isImageAccessBlocked && typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        showMangaNotice("ℹ️ Ảnh nguồn bị chặn hotlink/CORS — tự động chụp vùng màn hình để dịch...", 4000);
        await captureVisibleScreenAndScan();
        return;
      }
      if (isTransientNetworkError({ code: lastErrorCode, message: lastError })) {
        showMangaNotice("⏳ Kết nối mạng tạm gián đoạn — đang tự động thử lại...", 5000);
        return;
      }
      if (lastError) {
        showMangaNotice(`⚠️ ${lastError}`);
      } else {
        showMangaNotice("⚠️ Không tách được chữ từ ảnh DOM. Hãy bấm [📸 Chụp quét] hoặc [✂️ Khoanh vùng]!");
      }
    } else if (state.failedImages.size > 0 && isQuotaOrCooldownError({ code: lastErrorCode, message: lastError })) {
      const waitSec = lastRetryAfterSec || 60;
      showMangaNotice(`⏳ Đã dịch ${scannedCount} vùng — các trang còn lại tạm chờ cooldown (~${waitSec}s) và sẽ tự động dịch tiếp ngay khi hồi phục!`, 6500);
    }
  }

  async function renderCaptureOverlay(cropCanvas, rect, ocr, translations) {
    if (!document.body) return;
    await ensureMangaComicFontsLoaded().catch(() => {});
    const overlay = document.createElement("div");
    overlay.className = "vie-manga-capture-overlay";
    const bodyPos = typeof getComputedStyle === "function" ? getComputedStyle(document.body).position : "static";
    const bodyRect = bodyPos !== "static" ? document.body.getBoundingClientRect() : null;
    const offsetX = bodyRect ? bodyRect.left + (window.scrollX || 0) : 0;
    const offsetY = bodyRect ? bodyRect.top + (window.scrollY || 0) : 0;
    overlay.style.left = `${Math.round(rect.left + (window.scrollX || 0) - offsetX)}px`;
    overlay.style.top = `${Math.round(rect.top + (window.scrollY || 0) - offsetY)}px`;
    overlay.style.width = `${Math.round(rect.width)}px`;
    overlay.style.height = `${Math.round(rect.height)}px`;

    const vw = window.innerWidth || document.documentElement?.clientWidth || 1280;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "vie-manga-capture-close";
    closeBtn.textContent = "✕";
    closeBtn.title = "Đóng lớp dịch vùng này";
    if (rect.top < 16) closeBtn.style.top = "6px";
    if (rect.left + rect.width > vw - 16) closeBtn.style.right = "6px";
    closeBtn.addEventListener?.("click", () => {
      state.regions = state.regions.filter((r) => r.captureOverlay !== overlay);
      overlay.remove();
      updateToolbarScanSummary();
    });
    overlay.appendChild(closeBtn);

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "vie-manga-capture-speak";
    speakBtn.textContent = "🔊";
    speakBtn.title = "Đọc thành tiếng bản dịch vùng này";
    if (rect.top < 16) speakBtn.style.top = "6px";
    if (rect.left < 16) speakBtn.style.left = "6px";
    overlay.appendChild(speakBtn);

    const regions = ocr?.regions || [];
    const records = [];
    regions.forEach((r, i) => {
      const orig = String(r.text || "").trim();
      const vi = String(translations[i]?.vi || translations[i] || r.translation || "").trim();
      if (!vi) return;
      records.push({
        origIndex: i,
        orig,
        vi,
        type: r.type || r.kind || "dialogue",
        font: r.font || "normal",
        bgTone: r.bgTone || "light",
        shape: r.shape || "oval",
        x: Math.max(0, Number(r.x) || 0),
        y: Math.max(0, Number(r.y) || 0),
        w: Math.max(1.5, Number(r.w) || 85),
        h: Math.max(1.5, Number(r.h) || 70)
      });
    });

    if (records.length) {
      const analysisCtx = cropCanvas?.getContext?.("2d") || null;
      const paintCanvas = document.createElement("canvas");
      paintCanvas.className = "vie-manga-inpaint-canvas";
      paintCanvas.width = cropCanvas?.width || Math.max(1, Math.round(rect.width || 300));
      paintCanvas.height = cropCanvas?.height || Math.max(1, Math.round(rect.height || 200));
      const ctx = paintCanvas.getContext?.("2d") || null;
      const displayScale = Math.max(1, paintCanvas.width / Math.max(1, rect.width || paintCanvas.width));

      const repaintCaptureCanvas = () => {
        if (!ctx) return;
        ctx.clearRect(0, 0, paintCanvas.width, paintCanvas.height);
        const items = [];
        records.forEach((record) => {
          const text = String(record.vi || "").replace(/\r/g, "").trim();
          if (!text) return;
          const info = analysisCtx
            ? analyzeRegionPixels(analysisCtx, paintCanvas.width, paintCanvas.height, record)
            : {
                x: Math.round((paintCanvas.width * record.x) / 100),
                y: Math.round((paintCanvas.height * record.y) / 100),
                w: Math.round((paintCanvas.width * record.w) / 100),
                h: Math.round((paintCanvas.height * record.h) / 100),
                bgColor: record.bgTone === "dark" ? [22, 22, 26] : [255, 255, 255],
                isDark: record.bgTone === "dark",
                textColor: record.bgTone === "dark" ? "#f8fafc" : "#111111",
                isTransparentSfx: record.type === "sfx" || record.bgTone === "transparent"
              };
          items.push({ record, info });
        });
        resolveBubbleOverlaps(items);
        // Pass 1: paint all bubble backgrounds first so neighbors never wipe out text
        items.forEach(({ info, record }) => paintBubbleBackground(ctx, info, record));
        // Pass 2: paint all texts cleanly on top
        items.forEach(({ info, record }) => paintBubbleText(ctx, info, record, displayScale));
      };

      repaintCaptureCanvas();
      overlay._cropCanvas = cropCanvas;
      overlay._paintCanvas = paintCanvas;
      overlay._records = records;
      overlay._ocr = ocr;
      overlay._repaintCaptureCanvas = repaintCaptureCanvas;
      overlay.appendChild(paintCanvas);

      speakBtn.addEventListener?.("click", (e) => {
        e?.stopPropagation?.();
        const spoken = records.map((rec) => rec.vi || rec.orig).filter(Boolean).join(". ");
        if (!spoken) return;
        try {
          if (typeof window.speechSynthesis !== "undefined") {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(spoken);
            utter.lang = resolveCaptureTtsLang(spoken);
            window.speechSynthesis.speak(utter);
          }
        } catch {}
      });

      let repaintTimer = null;
      const scheduleRepaint = () => {
        if (repaintTimer) clearTimeout(repaintTimer);
        repaintTimer = setTimeout(repaintCaptureCanvas, 150);
      };

      records.forEach((rec) => {
        const box = document.createElement("div");
        box.className = "vie-manga-region";
        box.style.left = `${rec.x}%`;
        box.style.top = `${rec.y}%`;
        box.style.width = `${rec.w}%`;
        box.style.height = `${rec.h}%`;
        box.title = `Gốc: ${rec.orig}\nDịch: ${rec.vi}\n(Nháy đúp để sửa • Kéo để di chuyển)`;
        const ta = document.createElement("textarea");
        ta.value = rec.vi;
        box.appendChild(ta);

        const miniBar = document.createElement("div");
        miniBar.className = "vie-manga-region-minibar";
        miniBar.style.cssText = "display:none;position:absolute;top:-26px;left:0;z-index:20;background:rgba(15,23,42,0.92);border-radius:6px;padding:2px 4px;gap:4px;white-space:nowrap;";
        miniBar.innerHTML = `<button type="button" data-reg-act="edit" style="background:none;border:none;color:#f8fafc;cursor:pointer;font-size:11px;">✏️ Sửa</button><button type="button" data-reg-act="xray" style="background:none;border:none;color:#38bdf8;cursor:pointer;font-size:11px;">🔍 Soi gốc</button>`;
        box.appendChild(miniBar);

        overlay.appendChild(box);

        rec.el = box;
        rec.captureOverlay = overlay;
        state.regions.push(rec);

        ta.addEventListener?.("input", () => {
          rec.vi = ta.value;
          box.title = `Gốc: ${rec.orig}\nDịch: ${rec.vi}\n(Nháy đúp để sửa • Kéo để di chuyển)`;
          scheduleRepaint();
        });
        ta.addEventListener?.("blur", () => {
          box.classList?.remove?.("editing");
          repaintCaptureCanvas();
        });
        ta.addEventListener?.("keydown", (e) => {
          if (e.key === "Escape") {
            box.classList?.remove?.("editing");
            ta.blur?.();
          }
        });
        miniBar.addEventListener?.("click", (e) => {
          e?.stopPropagation?.();
          const act = e.target?.closest?.("button")?.dataset?.regAct;
          if (act === "edit") {
            miniBar.style.display = "none";
            box.classList?.add?.("editing");
            ta.focus?.();
          } else if (act === "xray") {
            miniBar.style.display = "none";
            openMangaXrayCard(box, rec.orig, rec.vi);
          }
        });
        box.addEventListener?.("click", (e) => {
          if (box.classList?.contains?.("editing")) return;
          if (e.target?.closest?.(".vie-manga-region-minibar")) return;
          miniBar.style.display = miniBar.style.display === "none" ? "inline-flex" : "none";
        });
        ta.addEventListener?.("dblclick", (e) => e?.stopPropagation?.());
        box.addEventListener?.("dblclick", () => {
          miniBar.style.display = "none";
          box.classList?.add?.("editing");
          ta.focus?.();
        });
        makeDraggable(box, overlay, rec, repaintCaptureCanvas);
      });
    }
    document.body.appendChild(overlay);
    return overlay;
  }

  async function captureVisibleScreenAndScan(cropRect = null) {
    state.dismissed = false;
    state.forceEnabled = true;
    state.active = true;
    state.showingTranslations = true;
    syncTranslationVisibilityUI();
    const toolbar = ensureToolbar();
    const scanBtn = toolbar?.querySelector('[data-action="scan"]');
    const capBtn = toolbar?.querySelector('[data-action="capture"]');
    if (capBtn) capBtn.textContent = "⏳ Đang chụp...";

    const notice = document.getElementById("vie-manga-notice");
    const prevOverlays = Array.from(document.querySelectorAll(".vie-manga-capture-overlay"));
    const activeBackdrops = Array.from(document.querySelectorAll(".vie-manga-snip-backdrop"));
    if (!cropRect) {
      prevOverlays.forEach((el) => {
        state.regions = state.regions.filter((r) => r.captureOverlay !== el);
        el.remove();
      });
    }
    if (toolbar) toolbar.style.visibility = "hidden";
    if (notice) notice.style.display = "none";
    activeBackdrops.forEach((b) => { b.style.visibility = "hidden"; });
    const safetyRestoreTimer = setTimeout(() => {
      if (toolbar) toolbar.style.visibility = "";
      activeBackdrops.forEach((b) => { b.style.visibility = ""; });
    }, 1800);
    await new Promise((r) => setTimeout(r, 70));

    let shot = null;
    try {
      shot = await sendMessageWithTimeout({ type: "CAPTURE_VISIBLE_MANGA" }, 12000);
    } finally {
      clearTimeout(safetyRestoreTimer);
      if (toolbar) toolbar.style.visibility = "";
      activeBackdrops.forEach((b) => { b.style.visibility = ""; });
    }

    if (!shot?.ok || !shot?.dataUrl) {
      if (capBtn) capBtn.textContent = "📸 Chụp quét";
      showMangaNotice(`⚠️ Không chụp được tab: ${shot?.error || "Hãy thử tải lại trang"}`);
      return;
    }

    if (capBtn) capBtn.textContent = "⏳ Đang OCR...";
    try {
      const fullImg = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("Không decode được ảnh chụp màn hình."));
        im.src = shot.dataUrl;
      });
      const vw = Math.max(1, window.innerWidth || document.documentElement.clientWidth || fullImg.naturalWidth);
      const vh = Math.max(1, window.innerHeight || document.documentElement.clientHeight || fullImg.naturalHeight);
      const rect = cropRect || { left: 0, top: 0, width: vw, height: vh };
      const sxRatio = fullImg.naturalWidth / vw;
      const syRatio = fullImg.naturalHeight / vh;

      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = Math.max(32, Math.round(rect.width * sxRatio));
      cropCanvas.height = Math.max(32, Math.round(rect.height * syRatio));
      cropCanvas.getContext("2d").drawImage(
        fullImg,
        Math.max(0, Math.round(rect.left * sxRatio)),
        Math.max(0, Math.round(rect.top * syRatio)),
        cropCanvas.width,
        cropCanvas.height,
        0,
        0,
        cropCanvas.width,
        cropCanvas.height
      );

      const ocrPayload = drawSourceToJpeg(cropCanvas, 1600, 2400, 0.9);
      const imageBase64 = ocrPayload
        ? ocrPayload.imageBase64
        : cropCanvas.toDataURL("image/jpeg", 0.9).replace(/^data:[^;]+;base64,/, "");
      const seriesCtx = extractMangaSeriesContext();

      const requestCaptureOcr = () =>
        sendMessage({
          type: "SCAN_MANGA_PAGE",
          imageBase64,
          mimeType: "image/jpeg",
          previousLines: state.previousLines.slice(-10),
          seriesPronouns: state.seriesProfile?.pronouns || "",
          seriesGlossary: state.seriesProfile?.glossary || [],
          seriesTitle: seriesCtx.seriesTitle,
          chapterLabel: seriesCtx.chapterLabel,
          pageTitle: seriesCtx.pageTitle
        }, 45000);

      let ocr = await requestCaptureOcr();
      if (!ocr?.ok && isTransientNetworkError({ code: ocr?.error, message: ocr?.message || ocr?.error })) {
        await new Promise((r) => setTimeout(r, 900));
        ocr = await requestCaptureOcr();
      }

      if (ocr?.ok && (!Array.isArray(ocr.regions) || !ocr.regions.length) && cropRect) {
        const textFallback = await sendMessage({
          type: "SCAN_SCREEN_TEXT",
          imageBase64,
          mimeType: "image/jpeg",
          videoTitle: [seriesCtx.seriesTitle, seriesCtx.chapterLabel].filter(Boolean).join(" — ") || document.title
        }, 30000);
        if (textFallback?.hasText && (textFallback.vi || textFallback.orig)) {
          ocr = {
            ok: true,
            regions: [{
              x: 4,
              y: 4,
              w: 92,
              h: 92,
              text: textFallback.orig || textFallback.vi,
              translation: textFallback.vi || textFallback.orig,
              type: "dialogue",
              bgTone: "light",
              confidence: 0.9
            }]
          };
        }
      }

      if (!ocr?.ok && isVisionKeyOrModelMissing(ocr?.message || ocr?.error, ocr?.error) && typeof window !== "undefined" && "TextDetector" in window) {
        try {
          const detector = new window.TextDetector();
          const detections = await detector.detect(cropCanvas);
          if (detections && detections.length > 0) {
            ocr = {
              ok: true,
              modelUsed: "TextDetector",
              regions: detections.map((d) => ({
                x: (d.boundingBox.x / Math.max(1, cropCanvas.width)) * 100,
                y: (d.boundingBox.y / Math.max(1, cropCanvas.height)) * 100,
                w: (d.boundingBox.width / Math.max(1, cropCanvas.width)) * 100,
                h: (d.boundingBox.height / Math.max(1, cropCanvas.height)) * 100,
                text: d.rawValue,
                confidence: 0.8,
                type: "dialogue"
              }))
            };
          }
        } catch {}
      }

      if (!ocr?.ok) {
        if (capBtn) capBtn.textContent = "📸 Chụp quét";
        if (isVisionKeyOrModelMissing(ocr?.message || ocr?.error, ocr?.error)) {
          showVisionKeyRequiredNotice(ocr?.message || ocr?.error, ocr?.error);
        } else if (isQuotaOrCooldownError({ code: ocr?.error, message: ocr?.message || ocr?.error })) {
          const waitSec = Number(ocr?.retryAfterSec) || 60;
          scheduleMangaAutoRecovery(waitSec);
          showMangaNotice(`⏳ AI tạm nghỉ cooldown (~${waitSec}s) — sẽ tự động dịch tiếp & báo ngay khi hồi phục!`, 8000);
        } else if (isTransientNetworkError({ code: ocr?.error, message: ocr?.message || ocr?.error })) {
          showMangaNotice("⏳ Kết nối mạng tới AI tạm gián đoạn — hãy thử lại sau vài giây hoặc chuyển mạng ổn định hơn.", 5500);
        } else {
          showMangaNotice(`⚠️ ${ocr?.message || ocr?.error || "Không OCR được ảnh chụp."}`);
        }
        return;
      }

      let localCaptureBubbles = [];
      try { localCaptureBubbles = detectSpeechBubblesLocal(cropCanvas); } catch {}
      const refinedCaptureRegions = refineRegionsWithLocalBubbles(ocr.regions || [], localCaptureBubbles);
      const regions = deduplicateAndSortRegions(refinedCaptureRegions, ocr.readingOrder || "ltr");
      if (!regions.length) {
        if (capBtn) capBtn.textContent = "📸 Chụp quét";
        showMangaNotice(`⚠️ AI (${ocr.modelUsed || "Vision"}) không thấy chữ thoại nào trong vùng chụp. Thử bấm ✂️ Khoanh vùng sát vào bong bóng thoại!`);
        return;
      }

      ocr.regions = regions;
      ocr.imageBase64 = imageBase64;
      ocr.mimeType = "image/jpeg";
      const translations = await translateMangaOcr(ocr);
      await renderCaptureOverlay(cropCanvas, rect, ocr, translations);
      if (scanBtn) updateToolbarScanSummary();
      if (capBtn) capBtn.textContent = "📸 Chụp quét";
      showMangaNotice(`✅ Đã quét & dịch ${regions.length} vùng thoại (${ocr.modelUsed || "Vision AI"})!`, 3500);
    } catch (err) {
      if (capBtn) capBtn.textContent = "📸 Chụp quét";
      showMangaNotice(`⚠️ ${err?.message || "Lỗi xử lý ảnh chụp."}`);
    }
  }

  function startSnipSelection() {
    if (state.tapModeActive && typeof state.tapCleanup === "function") {
      state.tapCleanup();
    }
    state.dismissed = false;
    state.forceEnabled = true;
    ensureToolbar();
    document.querySelectorAll(".vie-manga-snip-backdrop").forEach((el) => el.remove());

    const backdrop = document.createElement("div");
    backdrop.className = "vie-manga-snip-backdrop";
    backdrop.innerHTML = `<div class="vie-manga-snip-hint"><span>✂️ Kéo khoanh vùng bong bóng thoại cần dịch</span><button type="button" class="vie-manga-snip-cancel">✕ Hủy</button></div><div class="vie-manga-snip-box" style="display:none;"></div>`;
    document.body.appendChild(backdrop);

    const box = backdrop.querySelector(".vie-manga-snip-box");
    let sx = 0, sy = 0, dragging = false;

    const cleanup = () => {
      if (typeof window !== "undefined") window.removeEventListener?.("keydown", onKey);
      backdrop.remove();
    };
    backdrop.querySelector(".vie-manga-snip-cancel")?.addEventListener?.("click", (e) => {
      e?.stopPropagation?.();
      cleanup();
    });
    const onKey = (e) => {
      if (e.key === "Escape") cleanup();
    };
    if (typeof window !== "undefined") window.addEventListener?.("keydown", onKey);

    backdrop.addEventListener?.("pointerdown", (e) => {
      if (e.target.closest?.(".vie-manga-snip-cancel")) return;
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      box.style.display = "block";
      box.style.left = `${sx}px`;
      box.style.top = `${sy}px`;
      box.style.width = "0px";
      box.style.height = "0px";
      backdrop.setPointerCapture?.(e.pointerId);
    });

    backdrop.addEventListener?.("pointermove", (e) => {
      if (!dragging) return;
      const left = Math.min(sx, e.clientX);
      const top = Math.min(sy, e.clientY);
      const width = Math.abs(e.clientX - sx);
      const height = Math.abs(e.clientY - sy);
      box.style.left = `${left}px`;
      box.style.top = `${top}px`;
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;
    });

    backdrop.addEventListener?.("pointerup", (e) => {
      if (!dragging) return;
      dragging = false;
      const left = Math.min(sx, e.clientX);
      const top = Math.min(sy, e.clientY);
      const width = Math.abs(e.clientX - sx);
      const height = Math.abs(e.clientY - sy);
      cleanup();
      if (width >= 18 && height >= 18) {
        captureVisibleScreenAndScan({ left, top, width, height });
      }
    });
  }

  function startTapBubbleMode() {
    if (state.tapModeActive && typeof state.tapCleanup === "function") {
      state.tapCleanup();
      return;
    }
    state.dismissed = false;
    state.forceEnabled = true;
    const toolbar = ensureToolbar();
    const tapBtn = toolbar?.querySelector('[data-action="tap"]');
    document.querySelectorAll(".vie-manga-snip-backdrop").forEach((el) => el.remove());

    state.tapModeActive = true;
    if (tapBtn) {
      tapBtn.classList?.add?.("primary");
      tapBtn.textContent = "👆 Đang chạm (Tắt)";
    }

    const backdrop = document.createElement("div");
    backdrop.className = "vie-manga-snip-backdrop is-tap-mode";
    backdrop.style.touchAction = "pan-y";
    backdrop.innerHTML = `<div class="vie-manga-snip-hint"><span>👆 Chạm liên tiếp vào các bong bóng thoại cần dịch (Esc để thoát)</span><button type="button" class="vie-manga-snip-cancel">✕ Xong</button></div>`;
    document.body.appendChild(backdrop);

    const cleanup = () => {
      state.tapModeActive = false;
      state.tapCleanup = null;
      if (typeof window !== "undefined") window.removeEventListener?.("keydown", onKey);
      backdrop.remove();
      const curTapBtn = document.getElementById("vie-manga-toolbar")?.querySelector('[data-action="tap"]');
      if (curTapBtn) {
        curTapBtn.classList?.remove?.("primary");
        curTapBtn.textContent = "👆 Chạm dịch";
      }
    };
    state.tapCleanup = cleanup;

    const onKey = (e) => {
      if (e.key === "Escape") cleanup();
    };
    if (typeof window !== "undefined") window.addEventListener?.("keydown", onKey);
    backdrop.querySelector(".vie-manga-snip-cancel")?.addEventListener?.("click", (e) => {
      e?.stopPropagation?.();
      cleanup();
    });

    let tapBusy = false;
    let pointerStart = null;
    let pointerMovedDist = 0;

    backdrop.addEventListener?.("pointerdown", (e) => {
      if (e.target.closest?.(".vie-manga-snip-cancel, .vie-manga-snip-hint")) {
        pointerStart = null;
        return;
      }
      pointerStart = { x: e.clientX, y: e.clientY };
      pointerMovedDist = 0;
    });
    backdrop.addEventListener?.("pointermove", (e) => {
      if (!pointerStart) return;
      const d = Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y);
      if (d > pointerMovedDist) pointerMovedDist = d;
    });

    backdrop.addEventListener?.("click", async (e) => {
      if (e.target.closest?.(".vie-manga-snip-cancel, .vie-manga-snip-hint")) return;
      if (pointerMovedDist >= 10) {
        pointerMovedDist = 0;
        return;
      }
      if (tapBusy) return;
      tapBusy = true;
      try {
        const vw = Math.max(320, window.innerWidth || document.documentElement?.clientWidth || 1280);
        const vh = Math.max(320, window.innerHeight || document.documentElement?.clientHeight || 720);
        const boxW = Math.round(Math.min(260, vw * 0.56));
        const boxH = Math.round(Math.min(200, vh * 0.34));
        const left = Math.max(0, Math.min(vw - boxW, Math.round(e.clientX - boxW / 2)));
        const top = Math.max(0, Math.min(vh - boxH, Math.round(e.clientY - boxH / 2)));
        await captureVisibleScreenAndScan({ left, top, width: boxW, height: boxH });
      } finally {
        tapBusy = false;
      }
    });
  }

  async function preflightAllContent() {
    if (state.dismissed || state.active) return;
    const toolbar = ensureToolbar();
    if (!toolbar) return;
    const scanBtn = toolbar.querySelector?.('[data-action="scan"]');
    if (scanBtn) scanBtn.textContent = "⏳ Đang quét ngầm";
    await revealLazyChapter();
    if (state.dismissed || state.active) return;

    // On social platforms, avoid burning Vision OCR quota on random avatars/memes during auto-preflight
    const images = isSocialOrArticlePlatform()
      ? []
      : sortImagesByViewportProximity(findPageImages().filter(isImageReadyForScan)).slice(0, 3);
    const pending = images.filter((img) => needsScan(img, false));
    let lastError = "";
    let lastErrorCode = "";
    for (let offset = 0; offset < pending.length; offset += 2) {
      if (state.dismissed || state.active) return;
      await Promise.all(pending.slice(offset, offset + 2).map(async (img) => {
        try {
          await scanAndRenderSinglePage(img, false);
        } catch (err) {
          recordMangaPageFailure(img, err);
          lastError = err?.message || lastError;
          lastErrorCode = err?.code || lastErrorCode;
          console.warn("[VIE Manga preflight]", err);
        }
      }));
    }

    if (state.dismissed || state.active) return;
    await preflightTextTranslations();
    if (state.dismissed || state.active) return;
    state.preflightDone = true;
    const regionCount = [...state.cachedOcr.values()].reduce((sum, ocr) =>
      sum + (ocr.regions || []).filter((r) => r.text && Array.isArray(ocr.translations)).length, 0);
    const endScanBtn = toolbar.querySelector?.('[data-action="scan"]');
    if (regionCount) {
      if (endScanBtn) endScanBtn.textContent = `Xem bản dịch (${regionCount} vùng)`;
    } else if (state.textTranslations.size) {
      if (endScanBtn) endScanBtn.textContent = `Xem bản dịch (${state.textTranslations.size})`;
    } else {
      if (endScanBtn) endScanBtn.textContent = "⟳ Quét trang";
      if (
        lastError &&
        images.length &&
        !isVisionKeyOrModelMissing(lastError, lastErrorCode) &&
        !isTransientNetworkError({ code: lastErrorCode, message: lastError }) &&
        lastErrorCode !== "IMAGE_FETCH_BLOCKED"
      ) {
        if (isQuotaOrCooldownError({ code: lastErrorCode, message: lastError })) {
          showMangaNotice("⏳ AI tạm nghỉ cooldown — sẽ tự động quét sẵn & báo ngay khi hồi phục!", 6000);
        } else {
          showMangaNotice(`⚠️ ${lastError}`);
        }
      }
    }
  }

  async function rescanMissing() {
    state.cachedOcr.clear();
    state.failedImages.clear();
    state.fallbackImages.clear();
    state.textTranslations.clear();
    state.preflightDone = false;
    hideTextTranslations();
    state.scannedImages.clear();
    if (state.active) {
      await scanVisiblePages();
    } else {
      await preflightAllContent();
    }
  }

  function clearRegions() {
    document.querySelectorAll(".vie-manga-region, .vie-manga-inpaint-canvas, .vie-manga-capture-overlay, .vie-manga-page-badge, .vie-manga-xray-card").forEach((el) => el.remove());
    hideTextTranslations();
    state.regions = [];
    state.scannedImages.clear();
    state.cachedOcr.clear();
    state.failedImages.clear();
    state.fallbackImages.clear();
    state.textTranslations.clear();
    state.preflightDone = false;
    if (state.autoRecoveryTimer) {
      clearTimeout(state.autoRecoveryTimer);
      state.autoRecoveryTimer = null;
    }
    if (state.autoRetryTimer) {
      clearTimeout(state.autoRetryTimer);
      state.autoRetryTimer = null;
    }
  }

  function dismissToolbar() {
    if (state.tapModeActive && typeof state.tapCleanup === "function") {
      state.tapCleanup();
    }
    state.dismissed = true;
    state.forceEnabled = false;
    state.active = false;
    state.minimized = false;
    try { state.viewportObserver?.disconnect?.(); } catch {}
    state.viewportObserver = null;
    try { state.domObserver?.disconnect?.(); } catch {}
    state.domObserver = null;
    clearRegions();
    document.querySelectorAll("#vie-manga-toolbar, #vie-manga-notice, .vie-manga-snip-backdrop, .vie-manga-series-popover, .vie-manga-xray-card, .vie-manga-region, .vie-manga-inpaint-canvas, .vie-manga-capture-overlay, .vie-manga-page-badge").forEach((el) => el.remove());
    document.querySelectorAll("img[data-vie-translated='1']").forEach((img) => {
      img.style.visibility = "";
      delete img.dataset.vieTranslated;
    });
    root.VieContent?.ensureMobileFloatingDock?.();
  }

  function forceActivate() {
    state.dismissed = false;
    state.forceEnabled = true;
    ensureToolbar();
    hydrateLazyImagesSync();
    const imgs = findPageImages();
    scanVisiblePages().catch((err) => console.warn("[VIE Manga] Force scan:", err));
    return { ok: true, images: imgs.length };
  }

  function pickMostVisibleElement(elements) {
    if (!elements.length) return null;
    const vh = window.innerHeight || 800;
    let best = elements[0];
    let bestOverlap = -1;
    for (const el of elements) {
      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!r) continue;
      const overlap = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        best = el;
      }
    }
    return best;
  }

  async function exportPNG() {
    const scannedPages = findPageImages().filter((i) => state.scannedImages.has(i));
    const captureOverlays = Array.from(document.querySelectorAll(".vie-manga-capture-overlay")).filter(
      (el) => el._cropCanvas
    );

    const img = pickMostVisibleElement(scannedPages);
    if (!img) {
      if (captureOverlays.length > 0) {
        const capOv = pickMostVisibleElement(captureOverlays) || captureOverlays[captureOverlays.length - 1];
        const outCanvas = document.createElement("canvas");
        outCanvas.width = capOv._cropCanvas.width;
        outCanvas.height = capOv._cropCanvas.height;
        const outCtx = outCanvas.getContext("2d");
        outCtx.drawImage(capOv._cropCanvas, 0, 0);
        if (capOv._paintCanvas) {
          outCtx.drawImage(capOv._paintCanvas, 0, 0);
        }
        const aCap = document.createElement("a");
        aCap.download = "translated-manga-capture.png";
        aCap.href = outCanvas.toDataURL("image/png");
        aCap.click();
        return;
      }
      showMangaNotice("⚠️ Hãy quét ít nhất một trang hoặc chụp vùng thoại trước khi xuất PNG.");
      return;
    }

    const records = state.regions.filter((r) => r.img === img);
    let safeImg = null;
    if (img.tagName !== "CANVAS" && img._vieMangaDataUrl) {
      try {
        safeImg = await new Promise((resolve, reject) => {
          const copy = new Image();
          copy.onload = () => resolve(copy);
          copy.onerror = reject;
          copy.src = img._vieMangaDataUrl;
        });
      } catch {}
    }

    const rect = typeof img.getBoundingClientRect === "function" ? img.getBoundingClientRect() : null;
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width || safeImg?.naturalWidth || safeImg?.width || Math.round(rect?.width || 0);
    canvas.height = img.naturalHeight || img.height || safeImg?.naturalHeight || safeImg?.height || Math.round(rect?.height || 0);
    if (!canvas.width || !canvas.height) {
      showMangaNotice("⚠️ Không xác định được kích thước trang để xuất PNG.");
      return;
    }

    const ctx = canvas.getContext("2d");
    try {
      if (img.tagName === "CANVAS") {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      } else if (safeImg) {
        ctx.drawImage(safeImg, 0, 0, canvas.width, canvas.height);
      } else if (img.tagName === "IMG") {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      } else {
        const bgUrl = extractCssBgUrl(img);
        if (bgUrl) {
          const bgIm = await new Promise((resolve, reject) => {
            const copy = new Image();
            copy.crossOrigin = "anonymous";
            copy.onload = () => resolve(copy);
            copy.onerror = reject;
            copy.src = bgUrl;
          });
          ctx.drawImage(bgIm, 0, 0, canvas.width, canvas.height);
        }
      }
      const inpaintCanvas = img.parentElement?.querySelector?.(".vie-manga-inpaint-canvas");
      if (inpaintCanvas) {
        ctx.drawImage(inpaintCanvas, 0, 0, canvas.width, canvas.height);
      } else {
        records.forEach((r) => {
          const x = canvas.width * r.x / 100;
          const y = canvas.height * r.y / 100;
          const w = canvas.width * r.w / 100;
          const h = canvas.height * r.h / 100;
          ctx.fillStyle = r.bgTone === "dark" ? "#16161a" : "#ffffff";
          drawRoundedMask(ctx, x - 1, y - 1, w + 2, h + 2, Math.min(w, h) * 0.24);
          ctx.fill();
          ctx.fillStyle = r.bgTone === "dark" ? "#f8fafc" : "#111111";
          ctx.font = `700 ${Math.max(10, h * 0.16)}px "${pickComicFont(r)}", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const lines = String(r.vi || "").split(/\n|(?<=。)/).slice(0, 8);
          const lineHeight = h / Math.max(lines.length, 1);
          lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y + lineHeight * (i + 0.5), w - 8));
        });
      }
    } catch (err) {
      showMangaNotice("⚠️ Không thể ghép PNG do trang chặn tải ảnh: " + err.message);
      return;
    }
    const a = document.createElement("a");
    a.download = "translated-manga-page.png";
    a.href = canvas.toDataURL("image/png");
    a.click();
  }

  function sanitizeCsvCell(v) {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return `"${s.replace(/"/g, '""')}"`;
  }

  function exportExcel() {
    const rows = [["STT", "Loại", "Tiếng gốc", "Tiếng dịch", "Tọa độ X", "Tọa độ Y"]];
    state.regions.forEach((r, i) => rows.push([i + 1, r.type || "dialogue", r.orig, r.vi, r.x.toFixed(2), r.y.toFixed(2)]));
    const csv = "\ufeff" + rows.map((row) => row.map(sanitizeCsvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "manga-glossary.xls";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportPDF() {
    const html = state.regions.map((r) => `<p><b>Gốc:</b> ${String(r.orig || "").replace(/</g, "&lt;")}<br><b>Dịch:</b> ${String(r.vi || "").replace(/</g, "&lt;")}</p>`).join("");
    const win = window.open("", "_blank");
    if (!win) {
      showMangaNotice("⚠️ Trình duyệt đã chặn cửa sổ bật lên (Pop-up) khi xuất PDF.");
      return;
    }
    win.document.write(`<html><head><title>Manga translation</title></head><body>${html}<script>window.onload=()=>print()</scr` + `ipt></body></html>`);
    win.document.close();
  }

  function init() {
    if (typeof window !== "undefined" && window.top && window.top !== window.self) {
      return;
    }
    loadSeriesProfile();
    try {
      if (root.VieStorage?.getSettings) {
        root.VieStorage.getSettings().then((s) => {
          if (s?.targetLang) state.targetLang = s.targetLang;
        }).catch(() => {});
      } else if (typeof chrome !== "undefined" && chrome.storage?.local?.get) {
        chrome.storage.local.get({ targetLang: "vi" }, (s) => {
          if (s?.targetLang) state.targetLang = s.targetLang;
        });
      }
      if (root.VieStorage?.onChanged) {
        root.VieStorage.onChanged((changes) => {
          if (changes?.targetLang?.newValue) state.targetLang = changes.targetLang.newValue;
        });
      } else if (typeof chrome !== "undefined" && chrome.storage?.onChanged?.addListener) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if ((!area || area === "local") && changes?.targetLang?.newValue) {
            state.targetLang = changes.targetLang.newValue;
          }
        });
      }
    } catch {}

    if (typeof window !== "undefined") {
      window.addEventListener?.("keydown", (e) => {
        if (e.altKey && !e.ctrlKey && !e.metaKey && String(e.key || "").toLowerCase() === "x") {
          e.preventDefault();
          startSnipSelection();
          return;
        }
        if (e.key === "Alt" && state.active && !state.altPeeking) {
          state.altPeeking = true;
          syncTranslationVisibilityUI();
        }
      });
      window.addEventListener?.("keyup", (e) => {
        if (e.key === "Alt" && state.altPeeking) {
          state.altPeeking = false;
          syncTranslationVisibilityUI();
        }
      });
      window.addEventListener?.("blur", () => {
        if (state.altPeeking) {
          state.altPeeking = false;
          syncTranslationVisibilityUI();
        }
      });
    }

    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible" || state.dismissed) return;
        if (
          (state.failedImages.size > 0 || state.fallbackImages.size > 0) &&
          state.lastRecoveryCooldownUntil > 0 &&
          Date.now() >= state.lastRecoveryCooldownUntil
        ) {
          state.lastRecoveryCooldownUntil = 0;
          resumePendingMangaAfterRecovery("visibility_recovery").catch(() => {});
        }
      });
    }

    if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (msg?.type === "TOGGLE_MANGA_TRANSLATE") {
          const toolbar = document.getElementById("vie-manga-toolbar");
          if (toolbar && state.active) {
            toggleTranslationVisibility();
            sendResponse({ ok: true, toggled: true, showing: state.showingTranslations, images: findPageImages().length });
          } else {
            const res = forceActivate();
            sendResponse(res);
          }
          return false;
        }
        if (msg?.type === "START_MANGA_SNIP") {
          startSnipSelection();
          sendResponse({ ok: true });
          return false;
        }
        if (msg?.type === "START_MANGA_TAP") {
          startTapBubbleMode();
          sendResponse({ ok: true });
          return false;
        }
        if (msg?.type === "CAPTURE_MANGA_SCREEN") {
          captureVisibleScreenAndScan();
          sendResponse({ ok: true });
          return false;
        }
        if (msg?.type === "VIE_COOLDOWN_RECOVERED") {
          state.lastRecoveryCooldownUntil = 0;
          resumePendingMangaAfterRecovery(msg.reason || "cooldown_recovered").catch(() => {});
          return false;
        }
      });
    }

    const exportApi = {
      init,
      forceActivate,
      scanVisiblePages,
      scanTextBlocks,
      captureVisibleScreenAndScan,
      renderCaptureOverlay,
      startSnipSelection,
      startTapBubbleMode,
      preflightAllContent,
      toggleTranslationVisibility,
      toggleMinimizeToolbar,
      clearRegions,
      dismissToolbar,
      exportPNG,
      exportPDF,
      exportExcel,
      getImageSrc,
      hydrateLazyImagesSync,
      findPageImages,
      isSupportedMangaOrTextPage,
      extractMangaSeriesContext,
      resumePendingMangaAfterRecovery,
      computeRegionIoU,
      deduplicateAndSortRegions,
      detectSpeechBubblesLocal,
      refineRegionsWithLocalBubbles,
      computeTallStripSlices,
      sortImagesByViewportProximity,
      translateMangaOcr,
      analyzeRegionPixels,
      resolveBubbleOverlaps,
      paintBubbleBackground,
      paintBubbleText,
      pickComicFont,
      openMangaXrayCard,
      saveSeriesProfile,
      toggleSeriesPopover,
      retranslateWithSeriesProfile,
      paintTranslatedPage,
      evaluateMangaQuality
    };

    if (!isSupportedMangaOrTextPage()) {
      root.VieManga = exportApi;
      return;
    }
    ensureToolbar();
    setTimeout(() => {
      if (state.dismissed || state.active) return;
      preflightAllContent().catch((err) => console.warn("[VIE Manga] Preflight:", err));
    }, 1800);

    root.VieManga = exportApi;
  }

  init();
})(typeof self !== "undefined" ? self : this);

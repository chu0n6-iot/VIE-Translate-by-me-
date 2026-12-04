(function (root) {
  "use strict";

  const state = {
    active: false,
    showingTranslations: true,
    regions: [],
    scannedImages: new Set(),
    cachedOcr: new Map(),
    preflightDone: false,
    textTranslations: new Map(),
    textShowing: false,
    previousLines: [],
    dismissed: false,
    forceEnabled: false,
    resizeObserver: null
  };

  function sendMessage(payload, timeoutMs = 15000) {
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

  function getImageSrc(img) {
    if (!img) return "";
    let src =
      img.currentSrc ||
      img.src ||
      img.dataset?.src ||
      img.dataset?.lazySrc ||
      img.dataset?.original ||
      img.dataset?.url ||
      img.dataset?.echo ||
      img.dataset?.cfsrc ||
      img.getAttribute("data-src") ||
      img.getAttribute("data-lazy-src") ||
      img.getAttribute("data-original") ||
      "";
    if (!src && img.srcset) {
      src = img.srcset.split(",")[0]?.trim().split(/\s+/)[0] || "";
    }
    return String(src || "").trim();
  }

  function findPageImages() {
    const candidates = [
      ...collectAcrossShadowRoots("img"),
      ...collectAcrossShadowRoots("canvas")
    ];
    return candidates.filter((element) => {
      if (element.closest?.("#vie-manga-toolbar, .vie-manga-layer, .vie-overlay")) return false;
      const r = element.getBoundingClientRect();
      if (element.tagName === "CANVAS") {
        if (element.classList?.contains("vie-manga-inpaint-canvas")) return false;
        return element.width >= 240 && element.height >= 300;
      }
      const src = getImageSrc(element);
      const hasSource = Boolean(src);
      const isMangaPlazaPage =
        location.hostname === "reader.mangaplaza.com" &&
        src.startsWith("blob:") &&
        element.naturalWidth >= 400 &&
        element.naturalHeight >= 220;
      if (isMangaPlazaPage) return true;
      if (r.width < 220 || r.height < 200) {
        if ((element.naturalWidth || 0) >= 400 && (element.naturalHeight || 0) >= 350 && hasSource) {
          return true;
        }
        return false;
      }
      if (r.height < 280 && (element.naturalWidth || 0) < 600) return false;
      return hasSource || Boolean(element.naturalWidth || element.width);
    });
  }

  function isSocialOrArticlePlatform() {
    const host = location.hostname;
    return /facebook\.com|tiktok\.com|instagram\.com|twitter\.com|x\.com|archiveofourown\.org|tumblr\.com|reddit\.com/.test(host);
  }

  function isSupportedMangaOrTextPage() {
    if (state.forceEnabled) return true;
    if (isSocialOrArticlePlatform()) return true;
    const host = (location.hostname || "").toLowerCase();
    const knownHosts = /mangaplus|mangadex\.org|mangaplaza\.com|webtoons\.com|tapas\.io|bato\.to|xbato\.com|comick\.io|mangareader|rawkuma|klmanga|weloma|senmanga|comic-walker|shonenjumpplus|tonarinoyj|yanmaga|comic-days|mangakakalot|manganato|chapmanganato|mangabat|asuracomic|mangafire|mangapark|nettruyen|truyenqq|pixiv\.net|seiga\.nicovideo|manga\.|comic\.|\.reader\.|reader\./;
    if (knownHosts.test(host)) return true;
    const path = `${host}${location.pathname}`.toLowerCase();
    if (/(?:^|[/_-])(?:manga|mangareader|comic|comics|webtoon|manhwa|manhua|speedreader|raw)(?:[/_-]|$)/.test(path)) {
      return true;
    }
    try {
      const imgs = document.querySelectorAll("img");
      let tallComicImgs = 0;
      for (const img of imgs) {
        const nw = img.naturalWidth || 0;
        const nh = img.naturalHeight || 0;
        const r = img.getBoundingClientRect();
        if ((nw >= 450 && nh >= 550) || (r.width >= 360 && r.height >= 450)) {
          tallComicImgs++;
          if (tallComicImgs >= 3) break;
        }
      }
      if (tallComicImgs >= 3 && /(manga|manhwa|manhua|webtoon|comic|chapter|chap|raw)/i.test(`${document.title} ${location.href}`)) {
        return true;
      }
    } catch {}
    return false;
  }

  function ensureToolbar() {
    if (state.dismissed) return null;
    if (!document.body) return null;
    if (!isSupportedMangaOrTextPage()) return null;
    let toolbar = document.getElementById("vie-manga-toolbar");
    if (toolbar) return toolbar;
    toolbar = document.createElement("div");
    toolbar.id = "vie-manga-toolbar";
    toolbar.className = "vie-manga-toolbar";
    toolbar.innerHTML = `
      <button type="button" data-action="scan" class="primary">⏳ Đang quét ngầm</button>
      <button type="button" data-action="capture" title="Chụp & dịch toàn bộ khung hình đang xem (vượt lỗi blob/canvas/DRM)">📸 Chụp quét</button>
      <button type="button" data-action="snip" title="Kéo chuột khoanh vùng bong bóng thoại để dịch nhanh (Alt+X)">✂️ Khoanh vùng</button>
      <button type="button" data-action="tap" title="Chạm thẳng vào 1 bong bóng thoại để dịch ngay">👆 Chạm dịch</button>
      <button type="button" data-action="toggle" title="Bật/tắt nhanh lớp dịch để so sánh ảnh gốc">👁️ Gốc/Dịch</button>
      <button type="button" data-action="rescan">🔎 Dò sót</button>
      <button type="button" data-action="png">PNG</button>
      <button type="button" data-action="pdf">PDF</button>
      <button type="button" data-action="xls">Excel</button>
      <button type="button" data-action="clear">✕</button>`;
    document.body.appendChild(toolbar);
    toolbar.addEventListener("click", (e) => {
      const action = e.target.closest("button")?.dataset.action;
      if (action === "scan") scanVisiblePages();
      if (action === "capture") captureVisibleScreenAndScan();
      if (action === "snip") startSnipSelection();
      if (action === "tap") startTapBubbleMode();
      if (action === "toggle") toggleTranslationVisibility();
      if (action === "rescan") rescanMissing();
      if (action === "png") exportPNG();
      if (action === "pdf") exportPDF();
      if (action === "xls") exportExcel();
      if (action === "clear") dismissToolbar();
    });
    return toolbar;
  }

  function toggleTranslationVisibility() {
    state.showingTranslations = !state.showingTranslations;
    const layers = document.querySelectorAll(".vie-manga-layer, .vie-manga-capture-overlay");
    layers.forEach((layer) => {
      layer.style.display = state.showingTranslations ? "" : "none";
    });
    document.querySelectorAll(".vie-manga-text-card").forEach((card) => {
      card.style.display = state.showingTranslations ? "" : "none";
    });
    const toolbar = document.getElementById("vie-manga-toolbar");
    const toggleBtn = toolbar?.querySelector('[data-action="toggle"]');
    if (toggleBtn) {
      toggleBtn.textContent = state.showingTranslations ? "👁️ Đang: Dịch" : "👁️ Đang: Gốc";
    }
  }

  function drawImageToDataUrl(img) {
    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;
    if (!rawW || !rawH) return null;
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Probe 1px to ensure canvas is not tainted by CORS
    ctx.getImageData(0, 0, 1, 1);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    return {
      ok: true,
      imageBase64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
      mimeType: "image/jpeg",
      dataUrl
    };
  }

  async function blobToDataUrl(blob) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Không đọc được blob ảnh."));
      reader.readAsDataURL(blob);
    });
  }

  async function fetchImageData(img) {
    if (img.tagName === "CANVAS") {
      try {
        const dataUrl = img.toDataURL("image/jpeg", 0.92);
        img._vieMangaDataUrl = dataUrl;
        return {
          ok: true,
          imageBase64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
          mimeType: "image/jpeg"
        };
      } catch {
        throw new Error("Canvas truyện đang bị bảo vệ bởi nguồn chéo.");
      }
    }
    const src = getImageSrc(img);
    if (!src) throw new Error("Trang không có ảnh đọc được.");

    if (src.startsWith("data:image/")) {
      img._vieMangaDataUrl = src;
      return {
        ok: true,
        imageBase64: src.replace(/^data:[^;]+;base64,/, ""),
        mimeType: src.match(/^data:([^;]+)/)?.[1] || "image/jpeg"
      };
    }

    if (src.startsWith("blob:") || (img.complete && img.naturalWidth > 0)) {
      try {
        const drawn = drawImageToDataUrl(img);
        if (drawn) {
          img._vieMangaDataUrl = drawn.dataUrl;
          return { ok: true, imageBase64: drawn.imageBase64, mimeType: drawn.mimeType };
        }
      } catch (err) {
        if (src.startsWith("blob:")) {
          throw new Error("Blob trang MangaPlaza không thể decode: " + err.message);
        }
      }
    }

    // Tier 2: Content-script fetch (automatically sends page Referer & session cookies for CDN anti-hotlink)
    if (/^https?:\/\//i.test(src)) {
      try {
        const res = await fetch(src, { credentials: "include" });
        if (res.ok) {
          const blob = await res.blob();
          const dataUrl = await blobToDataUrl(blob);
          img._vieMangaDataUrl = dataUrl;
          return {
            ok: true,
            imageBase64: dataUrl.replace(/^data:[^;]+;base64,/, ""),
            mimeType: blob.type || "image/jpeg"
          };
        }
      } catch {}
    }

    // Tier 3: Background Service Worker fetch (bypasses CORS via host_permissions)
    const fetched = await sendMessage({ type: "FETCH_MANGA_IMAGE", url: src });
    if (fetched?.ok) {
      img._vieMangaDataUrl = `data:${fetched.mimeType || "image/jpeg"};base64,${fetched.imageBase64}`;
    }
    return fetched;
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

  function deduplicateAndSortRegions(regions, readingOrder = "ltr") {
    if (!Array.isArray(regions)) return [];
    const cleaned = regions
      .map((r) => {
        if (!r || typeof r !== "object") return null;
        const x = Math.max(0, Math.min(99, Number(r.x) || 0));
        const y = Math.max(0, Math.min(99, Number(r.y) || 0));
        const w = Math.max(1.5, Math.min(100 - x, Number(r.w) || 8));
        const h = Math.max(1.5, Math.min(100 - y, Number(r.h) || 5));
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

    // Sort in comic reading order: band rows ~14% height
    return kept.sort((a, b) => {
      const bandA = Math.floor((a.y + a.h * 0.35) / 14);
      const bandB = Math.floor((b.y + b.h * 0.35) / 14);
      if (bandA !== bandB) return bandA - bandB;
      if (readingOrder === "rtl") {
        return (b.x + b.w * 0.5) - (a.x + a.w * 0.5);
      }
      return (a.x + a.w * 0.5) - (b.x + b.w * 0.5);
    });
  }

  function detectSpeechBubblesLocal(sourceCanvas, opts = {}) {
    if (!sourceCanvas || !sourceCanvas.width || !sourceCanvas.height) return [];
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
    return deduplicateAndSortRegions(bubbles, opts.readingOrder || "ltr").slice(0, 40);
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

    // Collect luminance distribution inside box (excluding border 1px)
    const brightPixels = [];
    const darkPixels = [];
    const step = Math.max(1, Math.floor((w * h) / 900));
    for (let i = 0; i < w * h; i += step) {
      const p = i * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      if (l >= 200) brightPixels.push([r, g, b, l]);
      else if (l <= 55) darkPixels.push([r, g, b, l]);
    }

    const totalSampled = Math.max(1, Math.floor((w * h) / step));
    const brightFrac = brightPixels.length / totalSampled;
    const darkFrac = darkPixels.length / totalSampled;

    const isExplicitSfx = record.type === "sfx" || record.bgTone === "transparent";
    const isDark = record.bgTone === "dark" || (!record.bgTone && darkFrac > 0.55 && brightFrac < 0.35);

    const pickMedianRgb = (arr, fallback) => {
      if (!arr.length) return fallback;
      return [0, 1, 2].map((chIdx) => {
        const sorted = arr.map((p) => p[chIdx]).sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
      });
    };

    const bgColor = isDark
      ? pickMedianRgb(darkPixels, [22, 22, 26])
      : pickMedianRgb(brightPixels, [255, 255, 255]);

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
      isTransparentSfx: isExplicitSfx && brightFrac < 0.45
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

  async function scanImage(img) {
    const fetched = await fetchImageData(img);
    if (!fetched?.ok) throw new Error(fetched?.error || "Không tải được ảnh.");

    // Build source canvas for local bubble detection & verification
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

    const ocr = await sendMessage({
      type: "SCAN_MANGA_PAGE",
      imageBase64: fetched.imageBase64,
      mimeType: fetched.mimeType,
      previousLines: state.previousLines.slice(-5)
    });

    if (ocr?.ok && Array.isArray(ocr.regions)) {
      ocr.imageBase64 = fetched.imageBase64;
      ocr.mimeType = fetched.mimeType;
      ocr.localBubbles = localBubbles;
      ocr.regions = deduplicateAndSortRegions(ocr.regions, ocr.readingOrder || "ltr");
      return ocr;
    }

    if (!ocr?.ok && ocr?.error === "NO_KEY" && "TextDetector" in window) {
      try {
        const detector = new TextDetector();
        const detections = await detector.detect(img);
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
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
          imageBase64: fetched.imageBase64,
          mimeType: fetched.mimeType,
          localBubbles,
          regions: textRegions
        };
      } catch {}
    }

    if (!ocr?.ok && ocr?.error === "NO_KEY" && localBubbles.length) {
      const err = new Error(`Phát hiện ${localBubbles.length} bong bóng thoại (cần Key Gemini / OpenRouter Vision / Ollama Vision để OCR chữ).`);
      err.localBubbles = localBubbles;
      throw err;
    }

    throw new Error(ocr?.message || ocr?.error || "Không OCR được trang.");
  }

  function ensureLayer(img) {
    let wrapper = img.parentElement?.classList?.contains("vie-manga-wrapper")
      ? img.parentElement
      : null;
    const syncWrapperSize = () => {
      if (!wrapper || !img.isConnected) return;
      const rect = img.getBoundingClientRect();
      const w = rect.width || img.width || img.naturalWidth;
      const h = rect.height || img.height || img.naturalHeight;
      if (w > 20 && h > 20) {
        wrapper.style.width = `${w}px`;
        wrapper.style.height = `${h}px`;
      }
    };
    if (!wrapper) {
      wrapper = document.createElement("div");
      wrapper.className = "vie-manga-wrapper";
      const imgStyle = typeof getComputedStyle === "function" ? getComputedStyle(img) : null;
      const rect = img.getBoundingClientRect();
      wrapper.style.width = `${rect.width || img.width || img.naturalWidth}px`;
      wrapper.style.height = `${rect.height || img.height || img.naturalHeight}px`;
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
              if (wrap?.classList?.contains("vie-manga-wrapper")) {
                const r = targetImg.getBoundingClientRect();
                if (r.width > 20 && r.height > 20) {
                  wrap.style.width = `${r.width}px`;
                  wrap.style.height = `${r.height}px`;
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

  function makeDraggable(el, img, record) {
    let startX = 0;
    let startY = 0;
    let left = 0;
    let top = 0;
    el.addEventListener("pointerdown", (e) => {
      if (e.target.tagName === "TEXTAREA") return;
      el.setPointerCapture(e.pointerId);
      const rect = el.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      left = rect.left;
      top = rect.top;
    });
    el.addEventListener("pointermove", (e) => {
      if (!el.hasPointerCapture(e.pointerId)) return;
      const parentRect = el.parentElement.getBoundingClientRect();
      const imgRect = img.getBoundingClientRect();
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const x = Math.max(imgRect.left - parentRect.left, Math.min(left - parentRect.left + dx, imgRect.right - parentRect.left - el.offsetWidth));
      const y = Math.max(imgRect.top - parentRect.top, Math.min(top - parentRect.top + dy, imgRect.bottom - parentRect.top - el.offsetHeight));
      el.style.left = `${(x / imgRect.width) * 100}%`;
      el.style.top = `${(y / imgRect.height) * 100}%`;
      record.x = parseFloat(el.style.left);
      record.y = parseFloat(el.style.top);
    });
  }

  async function translateMangaOcr(ocr) {
    if (!ocr?.regions?.length) return [];
    const directTranslations = ocr.regions.map((r) => String(r.translation || "").trim());
    const hasDirectTranslations = directTranslations.some(Boolean);
    const batch = await sendMessage({
      type: "TRANSLATE_MANGA_BATCH",
      imageBase64: ocr.imageBase64,
      mimeType: ocr.mimeType,
      pageTitle: document.title,
      regions: ocr.regions,
      previousLines: state.previousLines.slice(-5)
    });
    const translated = batch?.regions || [];
    const translations = ocr.regions.map((r, i) => {
      const item = translated.find((x) => Number(x.index) === i);
      return String(item?.text || (hasDirectTranslations ? directTranslations[i] : "") || r.translation || "").trim();
    });
    translated.forEach((item) => {
      const index = Number(item.index);
      if (ocr.regions[index]) {
        ocr.regions[index].type = item.type || ocr.regions[index].type || "dialogue";
        ocr.regions[index].font = item.font || ocr.regions[index].font || "normal";
      }
    });
    state.previousLines.push(...translations.filter(Boolean).slice(-5));
    state.previousLines = state.previousLines.slice(-5);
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

  function pickComicFont(record) {
    // Keep Anime Ace in preference list while prioritizing fonts with full Vietnamese diacritic glyphs
    const preferredFonts =
      record.font === "brush" || record.type === "sfx"
        ? ["Impact", "SVN-Anime Ace", "Comic Sans MS", "CC Wild Words", "Anime Ace 3", "Segoe UI", "Arial"]
        : record.font === "italic" || record.type === "thought"
        ? ["Segoe UI", "Noto Sans", "Comic Sans MS", "Arial"]
        : ["SVN-Anime Ace", "UVN Anime Ace", "Comic Sans MS", "Segoe UI", "Anime Ace 3", "Anime Ace 2", "Anime Ace", "CC Wild Words", "Arial"];

    return (
      preferredFonts.find(
        (name) =>
          (typeof document.fonts?.check === "function" && document.fonts.check(`16px "${name}"`)) ||
          name === "Arial"
      ) || "Arial"
    );
  }

  async function paintTranslatedPage(img, records) {
    if (!records.length) return;
    const layer = ensureLayer(img);
    if (!layer) return;

    const canvas = document.createElement("canvas");
    canvas.className = "vie-manga-inpaint-canvas";
    canvas.width = img.naturalWidth || img.width || 1000;
    canvas.height = img.naturalHeight || img.height || 1400;

    // Load source image onto an offscreen canvas for pixel-accurate bubble analysis,
    // while keeping the overlay canvas transparent outside the speech bubbles!
    let analysisCtx = null;
    try {
      let source = null;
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
      if (source) {
        const off = document.createElement("canvas");
        off.width = canvas.width;
        off.height = canvas.height;
        analysisCtx = off.getContext("2d");
        analysisCtx.drawImage(source, 0, 0, canvas.width, canvas.height);
      }
    } catch {}

    const ctx = canvas.getContext("2d");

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

      const { x, y, w, h, bgColor, textColor, isTransparentSfx } = info;
      if (w < 8 || h < 8) return;

      if (isTransparentSfx) {
        // Non-destructive translucent pill for floating SFX so original artwork stays visible
        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        drawRoundedMask(ctx, x, y, w, h, Math.min(14, Math.min(w, h) * 0.25));
        ctx.fill();
        ctx.restore();
      } else {
        // Shape-aware soft rounded bubble inpainting (preserves hand-drawn outer ink curves)
        ctx.save();
        const isRect = record.type === "narration" || record.shape === "rect";
        const cornerRadius = isRect ? Math.min(8, Math.min(w, h) * 0.12) : Math.min(w, h) * 0.36;
        ctx.fillStyle = `rgb(${bgColor.join(",")})`;
        drawRoundedMask(ctx, x - 1, y - 1, w + 2, h + 2, cornerRadius);
        ctx.fill();
        ctx.restore();
      }

      const rect = typeof img.getBoundingClientRect === "function" ? img.getBoundingClientRect() : null;
      const displayScale = Math.max(1, canvas.width / Math.max(1, rect?.width || canvas.width));
      const minFont = Math.max(9, Math.round(9 * displayScale));
      const maxFont = Math.max(34, Math.round(42 * displayScale));
      const fontName = pickComicFont(record);
      const padX = Math.max(6, Math.min(18, Math.round(w * 0.08)));
      const padY = Math.max(4, Math.min(14, Math.round(h * 0.08)));
      const availW = Math.max(12, w - padX * 2);
      const availH = Math.max(12, h - padY * 2);

      let fontSize = Math.max(minFont, Math.min(maxFont, Math.round(Math.min(h * 0.22, w * 0.18))));
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const wrapText = (size) => {
        const style = record.font === "italic" || record.type === "thought" ? "italic" : "normal";
        const weight = record.font === "brush" || record.type === "sfx" ? 900 : 700;
        ctx.font = `${style} ${weight} ${size}px "${fontName}", "Segoe UI", Arial, sans-serif`;
        const words = text.split(/\s+/);
        const lines = [];
        let line = "";
        words.forEach((word) => {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width <= availW) {
            line = test;
          } else {
            if (line) lines.push(line);
            line = word;
          }
        });
        if (line) lines.push(line);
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
      lines.forEach((line, i) => {
        const ty = startY + i * lineHeight;
        if (isTransparentSfx) {
          ctx.lineWidth = Math.max(2, fontSize * 0.16);
          ctx.strokeStyle = "#0f172a";
          ctx.strokeText(line, x + w / 2, ty, availW);
          ctx.fillStyle = "#fde047";
          ctx.fillText(line, x + w / 2, ty, availW);
        } else {
          ctx.fillStyle = textColor;
          ctx.fillText(line, x + w / 2, ty, availW);
        }
      });
    });

    layer.querySelectorAll(".vie-manga-inpaint-canvas").forEach((el) => el.remove());
    layer.appendChild(canvas);
    img.dataset.vieTranslated = "1";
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
    const records = [];
    let repaintTimer = null;
    (ocr.regions || []).forEach((r, i) => {
      if (!r.text) return;
      const translatedText = String(translations[i]?.vi || translations[i] || r.translation || "").trim();
      if (!translatedText || translatedText === String(r.text).trim()) return;
      const el = document.createElement("div");
      el.className = "vie-manga-region";
      el.style.left = `${Math.max(0, r.x || 0)}%`;
      el.style.top = `${Math.max(0, r.y || 0)}%`;
      el.style.width = `${Math.max(3, r.w || 8)}%`;
      el.style.height = `${Math.max(3, r.h || 5)}%`;
      el.title = `${r.type || r.kind || "bubble"} · OCR ${Math.round((r.confidence || 0) * 100)}% · Gốc: ${r.text} · Bấm đúp để sửa`;
      const ta = document.createElement("textarea");
      ta.value = translatedText;
      el.appendChild(ta);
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
      ta.addEventListener("input", () => {
        record.vi = ta.value;
        if (repaintTimer) clearTimeout(repaintTimer);
        repaintTimer = setTimeout(() => paintTranslatedPage(img, records), 250);
      });
      ta.addEventListener("dblclick", (e) => e.stopPropagation());
      el.addEventListener("dblclick", () => ta.focus());
      makeDraggable(el, img, record);
    });
    await paintTranslatedPage(img, records);
  }

  async function revealLazyChapter() {
    if (location.hostname === "reader.mangaplaza.com") return;
    const originalScroll = { x: scrollX, y: scrollY };
    const scrollers = collectAcrossShadowRoots("*").filter((element) => {
      const style = getComputedStyle(element);
      return element.scrollHeight > element.clientHeight + 500 &&
        /(auto|scroll)/.test(`${style.overflowY} ${style.overflow}`);
    });
    scrollers.push(document.documentElement);
    scrollers.push(document.body);

    for (const scroller of [...new Set(scrollers)].slice(0, 30)) {
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      if (!max) continue;
      for (let y = 0; y <= max; y += Math.max(500, scroller.clientHeight || 500)) {
        scroller.scrollTop = y;
        await new Promise((resolve) => setTimeout(resolve, 220));
      }
      scroller.scrollTop = 0;
    }
    window.scrollTo(originalScroll.x, originalScroll.y);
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

  async function preflightTextTranslations() {
    if (!isSocialOrArticlePlatform()) return;
    const blocks = findTextBlocks();
    if (!blocks.length) return;
    const texts = blocks.map((el) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim());
    const batch = await sendMessage({
      type: "TRANSLATE_BATCH",
      texts,
      videoTitle: document.title,
      videoContext: "Social post or fanfic/manga raw text context"
    });
    const translations = batch?.results || batch?.translations || [];
    blocks.forEach((el, i) => {
      state.textTranslations.set(el, {
        orig: texts[i],
        vi: translations[i]?.vi || translations[i] || ""
      });
    });
  }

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

  function showMangaNotice(message, durationMs = 12000) {
    if (!document.body || !message) return;
    let notice = document.getElementById("vie-manga-notice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "vie-manga-notice";
      notice.className = "vie-manga-notice";
      document.body.appendChild(notice);
    }
    notice.textContent = message;
    notice.style.display = "block";
    if (notice._timer) clearTimeout(notice._timer);
    notice._timer = setTimeout(() => {
      notice.style.display = "none";
    }, durationMs);
  }

  function isImageReadyForScan(img) {
    const src = getImageSrc(img);
    if (location.hostname === "reader.mangaplaza.com" && src.startsWith("blob:") && (img.naturalWidth || 0) >= 400) {
      return true;
    }
    const r = img.getBoundingClientRect();
    return (r.width >= 220 && r.height >= 200) || ((img.naturalWidth || 0) >= 400 && (img.naturalHeight || 0) >= 350);
  }

  function needsScan(img, retryEmpty = false) {
    const cached = state.cachedOcr.get(img);
    if (!cached) return true;
    if (retryEmpty && (!Array.isArray(cached.regions) || !cached.regions.length)) return true;
    const curSrc = getImageSrc(img);
    if (curSrc && cached._src && cached._src !== curSrc) return true;
    return false;
  }

  async function scanVisiblePages() {
    ensureToolbar();
    state.active = true;
    state.showingTranslations = true;
    await revealLazyChapter();

    let images = [];
    for (let attempt = 0; attempt < 6 && !images.length; attempt++) {
      images = findPageImages().filter(isImageReadyForScan).slice(0, 100);
      if (!images.length) await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!images.length) {
      const toolbar = ensureToolbar();
      if (toolbar) toolbar.querySelector('[data-action="scan"]').textContent = "⚠️ Chưa thấy trang";
      showMangaNotice("⚠️ Chưa thấy ảnh truyện đang hiển thị. Hãy cuộn tới trang truyện hoặc bấm [📸 Chụp quét] / [✂️ Khoanh vùng]!");
      console.warn("[VIE Manga] Không tìm thấy ảnh/canvas truyện đang hiển thị.");
      return;
    }
    const toolbar = ensureToolbar();
    const pending = images.filter((img) => needsScan(img, true));
    if (pending.length) {
      if (toolbar) toolbar.querySelector('[data-action="scan"]').textContent = "⏳ Đang quét";
    }
    let lastError = "";
    for (let offset = 0; offset < pending.length; offset += 3) {
      await Promise.all(pending.slice(offset, offset + 3).map(async (img) => {
        try {
          const ocr = await scanImage(img);
          ocr._src = getImageSrc(img);
          const texts = (ocr.regions || []).map((r) => r.text).filter(Boolean);
          if (texts.length) {
            ocr.translations = await translateMangaOcr(ocr);
          }
          state.cachedOcr.set(img, ocr);
        } catch (err) {
          lastError = err?.message || lastError;
          console.warn("[VIE Manga]", err);
        }
      }));
    }
    for (const [img, ocr] of state.cachedOcr) {
      if (!img.isConnected) continue;
      await renderRegions(img, ocr);
      state.scannedImages.add(img);
    }
    showTextTranslations();
    state.preflightDone = true;
    const scannedCount = [...state.cachedOcr.entries()].reduce((sum, [img, ocr]) =>
      img.isConnected ? sum + (ocr.regions || []).filter((r) => r.text && Array.isArray(ocr.translations)).length : sum, 0);
    if (toolbar) {
      toolbar.querySelector('[data-action="scan"]').textContent =
        scannedCount ? `✅ ${scannedCount} vùng đã dịch` : "⚠️ Chưa dịch được vùng nào";
    }
    if (!scannedCount) {
      if (lastError) {
        showMangaNotice(`⚠️ ${lastError} — Mẹo: Thử bấm [📸 Chụp quét] hoặc [✂️ Khoanh vùng]!`);
      } else {
        showMangaNotice("⚠️ Không tách được chữ từ ảnh DOM. Hãy bấm [📸 Chụp quét] hoặc [✂️ Khoanh vùng]!");
      }
    }
  }

  async function renderCaptureOverlay(cropCanvas, rect, ocr, translations) {
    if (!document.body) return;
    const overlay = document.createElement("div");
    overlay.className = "vie-manga-capture-overlay";
    overlay.style.left = `${Math.round(rect.left + (window.scrollX || 0))}px`;
    overlay.style.top = `${Math.round(rect.top + (window.scrollY || 0))}px`;
    overlay.style.width = `${Math.round(rect.width)}px`;
    overlay.style.height = `${Math.round(rect.height)}px`;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "vie-manga-capture-close";
    closeBtn.textContent = "✕";
    closeBtn.title = "Đóng lớp dịch vùng này";
    closeBtn.addEventListener("click", () => overlay.remove());
    overlay.appendChild(closeBtn);

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "vie-manga-capture-speak";
    speakBtn.textContent = "🔊";
    speakBtn.title = "Đọc thành tiếng bản dịch vùng này";
    overlay.appendChild(speakBtn);

    const regions = ocr?.regions || [];
    const records = [];
    regions.forEach((r, i) => {
      const orig = String(r.text || "").trim();
      const vi = String(translations[i]?.vi || translations[i] || r.translation || "").trim();
      if (!vi) return;
      records.push({
        orig,
        vi,
        type: r.type || r.kind || "dialogue",
        font: r.font || "normal",
        bgTone: r.bgTone || "light",
        shape: r.shape || "oval",
        x: Math.max(0, Number(r.x) || 0),
        y: Math.max(0, Number(r.y) || 0),
        w: Math.max(8, Number(r.w) || 85),
        h: Math.max(8, Number(r.h) || 70)
      });
    });

    if (records.length) {
      const analysisCtx = cropCanvas.getContext("2d");
      const paintCanvas = document.createElement("canvas");
      paintCanvas.className = "vie-manga-inpaint-canvas";
      paintCanvas.width = cropCanvas.width;
      paintCanvas.height = cropCanvas.height;
      const ctx = paintCanvas.getContext("2d");

      records.forEach((record) => {
        const info = analyzeRegionPixels(analysisCtx, paintCanvas.width, paintCanvas.height, record);
        const { x, y, w, h, bgColor, textColor, isTransparentSfx } = info;
        if (w < 8 || h < 8) return;
        ctx.save();
        if (isTransparentSfx) {
          ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
          drawRoundedMask(ctx, x, y, w, h, Math.min(14, Math.min(w, h) * 0.25));
        } else {
          ctx.fillStyle = `rgb(${bgColor.join(",")})`;
          drawRoundedMask(ctx, x - 1, y - 1, w + 2, h + 2, Math.min(w, h) * 0.34);
        }
        ctx.fill();
        ctx.restore();

        const fontName = pickComicFont(record);
        const padX = Math.max(6, Math.min(14, Math.round(w * 0.08)));
        const padY = Math.max(4, Math.min(10, Math.round(h * 0.08)));
        const availW = Math.max(12, w - padX * 2);
        const availH = Math.max(12, h - padY * 2);
        let fontSize = Math.max(10, Math.min(34, Math.round(Math.min(h * 0.22, w * 0.18))));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const wrap = (sz) => {
          const style = record.font === "italic" || record.type === "thought" ? "italic" : "normal";
          const weight = record.font === "brush" || record.type === "sfx" ? 900 : 700;
          ctx.font = `${style} ${weight} ${sz}px "${fontName}", "Segoe UI", Arial, sans-serif`;
          const words = record.vi.split(/\s+/);
          const out = [];
          let cur = "";
          words.forEach((wd) => {
            const t = cur ? `${cur} ${wd}` : wd;
            if (ctx.measureText(t).width <= availW) cur = t;
            else { if (cur) out.push(cur); cur = wd; }
          });
          if (cur) out.push(cur);
          return out;
        };
        let lines = wrap(fontSize);
        while (fontSize > 10 && (lines.length * fontSize * 1.18 > availH || lines.some((l) => ctx.measureText(l).width > availW))) {
          fontSize -= 1;
          lines = wrap(fontSize);
        }
        const lh = fontSize * 1.16;
        const sy = y + h / 2 - ((lines.length - 1) * lh) / 2;
        lines.forEach((l, idx) => {
          const ty = sy + idx * lh;
          if (isTransparentSfx) {
            ctx.lineWidth = Math.max(2, fontSize * 0.16);
            ctx.strokeStyle = "#0f172a";
            ctx.strokeText(l, x + w / 2, ty, availW);
            ctx.fillStyle = "#fde047";
            ctx.fillText(l, x + w / 2, ty, availW);
          } else {
            ctx.fillStyle = textColor;
            ctx.fillText(l, x + w / 2, ty, availW);
          }
        });
      });

      overlay.appendChild(paintCanvas);
      speakBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const spoken = records.map((rec) => rec.vi || rec.orig).filter(Boolean).join(". ");
        if (!spoken) return;
        try {
          if (typeof window.speechSynthesis !== "undefined") {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(spoken);
            utter.lang = "vi-VN";
            window.speechSynthesis.speak(utter);
          }
        } catch {}
      });
      records.forEach((rec) => {
        const box = document.createElement("div");
        box.className = "vie-manga-region";
        box.style.left = `${rec.x}%`;
        box.style.top = `${rec.y}%`;
        box.style.width = `${rec.w}%`;
        box.style.height = `${rec.h}%`;
        box.title = `Gốc: ${rec.orig}\nDịch: ${rec.vi}`;
        const ta = document.createElement("textarea");
        ta.value = rec.vi;
        box.appendChild(ta);
        overlay.appendChild(box);
        state.regions.push({ ...rec, el: box });
      });
    }
    document.body.appendChild(overlay);
  }

  async function captureVisibleScreenAndScan(cropRect = null) {
    state.dismissed = false;
    state.forceEnabled = true;
    state.active = true;
    state.showingTranslations = true;
    const toolbar = ensureToolbar();
    const scanBtn = toolbar?.querySelector('[data-action="scan"]');
    const capBtn = toolbar?.querySelector('[data-action="capture"]');
    if (capBtn) capBtn.textContent = "⏳ Đang chụp...";

    const notice = document.getElementById("vie-manga-notice");
    const prevOverlays = Array.from(document.querySelectorAll(".vie-manga-capture-overlay"));
    if (!cropRect) {
      prevOverlays.forEach((el) => el.remove());
    }
    if (toolbar) toolbar.style.visibility = "hidden";
    if (notice) notice.style.display = "none";
    const safetyRestoreTimer = setTimeout(() => {
      if (toolbar) toolbar.style.visibility = "";
    }, 1800);
    await new Promise((r) => setTimeout(r, 70));

    let shot = null;
    try {
      shot = await sendMessageWithTimeout({ type: "CAPTURE_VISIBLE_MANGA" }, 12000);
    } finally {
      clearTimeout(safetyRestoreTimer);
      if (toolbar) toolbar.style.visibility = "";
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

      const croppedDataUrl = cropCanvas.toDataURL("image/jpeg", 0.92);
      const imageBase64 = croppedDataUrl.replace(/^data:[^;]+;base64,/, "");

      let ocr = await sendMessage({
        type: "SCAN_MANGA_PAGE",
        imageBase64,
        mimeType: "image/jpeg",
        previousLines: state.previousLines.slice(-5)
      });

      if (ocr?.ok && (!Array.isArray(ocr.regions) || !ocr.regions.length) && cropRect) {
        const textFallback = await sendMessage({
          type: "SCAN_SCREEN_TEXT",
          imageBase64,
          mimeType: "image/jpeg",
          videoTitle: document.title
        });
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

      if (!ocr?.ok) {
        if (capBtn) capBtn.textContent = "📸 Chụp quét";
        showMangaNotice(`⚠️ ${ocr?.message || ocr?.error || "Không OCR được ảnh chụp."}`);
        return;
      }

      const regions = deduplicateAndSortRegions(ocr.regions || [], ocr.readingOrder || "ltr");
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
      if (scanBtn) scanBtn.textContent = `✅ ${regions.length} vùng đã dịch`;
      if (capBtn) capBtn.textContent = "📸 Chụp quét";
      showMangaNotice(`✅ Đã quét & dịch ${regions.length} vùng thoại (${ocr.modelUsed || "Vision AI"})!`, 3500);
    } catch (err) {
      if (capBtn) capBtn.textContent = "📸 Chụp quét";
      showMangaNotice(`⚠️ ${err?.message || "Lỗi xử lý ảnh chụp."}`);
    }
  }

  function startSnipSelection() {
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
      window.removeEventListener("keydown", onKey);
      backdrop.remove();
    };
    backdrop.querySelector(".vie-manga-snip-cancel")?.addEventListener("click", (e) => {
      e.stopPropagation();
      cleanup();
    });
    const onKey = (e) => {
      if (e.key === "Escape") cleanup();
    };
    window.addEventListener("keydown", onKey);

    backdrop.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".vie-manga-snip-cancel")) return;
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      box.style.display = "block";
      box.style.left = `${sx}px`;
      box.style.top = `${sy}px`;
      box.style.width = "0px";
      box.style.height = "0px";
      backdrop.setPointerCapture(e.pointerId);
    });

    backdrop.addEventListener("pointermove", (e) => {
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

    backdrop.addEventListener("pointerup", (e) => {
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
    state.dismissed = false;
    state.forceEnabled = true;
    ensureToolbar();
    document.querySelectorAll(".vie-manga-snip-backdrop").forEach((el) => el.remove());

    const backdrop = document.createElement("div");
    backdrop.className = "vie-manga-snip-backdrop";
    backdrop.innerHTML = `<div class="vie-manga-snip-hint"><span>👆 Chạm thẳng vào bong bóng thoại cần dịch</span><button type="button" class="vie-manga-snip-cancel">✕ Hủy</button></div>`;
    document.body.appendChild(backdrop);

    const cleanup = () => {
      window.removeEventListener("keydown", onKey);
      backdrop.remove();
    };
    const onKey = (e) => {
      if (e.key === "Escape") cleanup();
    };
    window.addEventListener("keydown", onKey);
    backdrop.querySelector(".vie-manga-snip-cancel")?.addEventListener("click", (e) => {
      e.stopPropagation();
      cleanup();
    });

    backdrop.addEventListener("click", (e) => {
      if (e.target.closest(".vie-manga-snip-cancel")) return;
      const vw = Math.max(320, window.innerWidth || document.documentElement.clientWidth || 1280);
      const vh = Math.max(320, window.innerHeight || document.documentElement.clientHeight || 720);
      const boxW = Math.round(Math.min(280, vw * 0.65));
      const boxH = Math.round(Math.min(200, vh * 0.35));
      const left = Math.max(0, Math.min(vw - boxW, Math.round(e.clientX - boxW / 2)));
      const top = Math.max(0, Math.min(vh - boxH, Math.round(e.clientY - boxH / 2)));
      cleanup();
      captureVisibleScreenAndScan({ left, top, width: boxW, height: boxH });
    });
  }

  async function preflightAllContent() {
    const toolbar = ensureToolbar();
    if (!toolbar) return;
    toolbar.querySelector('[data-action="scan"]').textContent = "⏳ Đang quét ngầm";
    await revealLazyChapter();

    const images = findPageImages().filter(isImageReadyForScan).slice(0, 100);
    const pending = images.filter(needsScan);
    let lastError = "";
    for (let offset = 0; offset < pending.length; offset += 3) {
      await Promise.all(pending.slice(offset, offset + 3).map(async (img) => {
        try {
          const ocr = await scanImage(img);
          ocr._src = getImageSrc(img);
          const texts = (ocr.regions || []).map((r) => r.text).filter(Boolean);
          if (texts.length) {
            ocr.translations = await translateMangaOcr(ocr);
          }
          state.cachedOcr.set(img, ocr);
        } catch (err) {
          lastError = err?.message || lastError;
          console.warn("[VIE Manga preflight]", err);
        }
      }));
    }

    await preflightTextTranslations();
    state.preflightDone = true;
    const regionCount = [...state.cachedOcr.values()].reduce((sum, ocr) =>
      sum + (ocr.regions || []).filter((r) => r.text && Array.isArray(ocr.translations)).length, 0);
    if (regionCount) {
      toolbar.querySelector('[data-action="scan"]').textContent = `Xem bản dịch (${regionCount} vùng)`;
    } else if (state.textTranslations.size) {
      toolbar.querySelector('[data-action="scan"]').textContent = `Xem bản dịch (${state.textTranslations.size})`;
    } else {
      toolbar.querySelector('[data-action="scan"]').textContent = "⟳ Quét lại";
      if (lastError && images.length) {
        showMangaNotice(`⚠️ ${lastError}`);
      }
    }
  }

  async function rescanMissing() {
    state.cachedOcr.clear();
    state.textTranslations.clear();
    state.preflightDone = false;
    hideTextTranslations();
    state.scannedImages.clear();
    await preflightAllContent();
  }

  function clearRegions() {
    document.querySelectorAll(".vie-manga-region, .vie-manga-inpaint-canvas, .vie-manga-capture-overlay").forEach((el) => el.remove());
    hideTextTranslations();
    state.regions = [];
    state.scannedImages.clear();
    state.cachedOcr.clear();
    state.textTranslations.clear();
    state.preflightDone = false;
  }

  function dismissToolbar() {
    state.dismissed = true;
    state.forceEnabled = false;
    clearRegions();
    document.querySelectorAll("#vie-manga-toolbar, #vie-manga-notice, .vie-manga-snip-backdrop, .vie-manga-region, .vie-manga-inpaint-canvas, .vie-manga-capture-overlay").forEach((el) => el.remove());
    document.querySelectorAll("img[data-vie-translated='1']").forEach((img) => {
      img.style.visibility = "";
      delete img.dataset.vieTranslated;
    });
  }

  function forceActivate() {
    state.dismissed = false;
    state.forceEnabled = true;
    ensureToolbar();
    const imgs = findPageImages();
    scanVisiblePages().catch((err) => console.warn("[VIE Manga] Force scan:", err));
    return { ok: true, images: imgs.length };
  }

  async function exportPNG() {
    const img = findPageImages().find((i) => state.scannedImages.has(i));
    if (!img) {
      showMangaNotice("⚠️ Hãy quét ít nhất một trang trước khi xuất PNG.");
      return;
    }
    const records = state.regions.filter((r) => r.img === img);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext("2d");
    try {
      if (img.tagName === "CANVAS") {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      } else if (img._vieMangaDataUrl) {
        const safeImg = await new Promise((resolve, reject) => {
          const copy = new Image();
          copy.onload = () => resolve(copy);
          copy.onerror = reject;
          copy.src = img._vieMangaDataUrl;
        });
        ctx.drawImage(safeImg, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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
          drawRoundedMask(ctx, x - 1, y - 1, w + 2, h + 2, Math.min(w, h) * 0.3);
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

  function exportExcel() {
    const rows = [["Trang", "Loại", "Tiếng gốc", "Tiếng dịch", "Tọa độ X", "Tọa độ Y"]];
    state.regions.forEach((r, i) => rows.push([i + 1, r.type || "dialogue", r.orig, r.vi, r.x.toFixed(2), r.y.toFixed(2)]));
    const csv = "\ufeff" + rows.map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "manga-glossary.xls";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportPDF() {
    const html = state.regions.map((r) => `<p><b>Gốc:</b> ${r.orig.replace(/</g, "&lt;")}<br><b>Dịch:</b> ${r.vi.replace(/</g, "&lt;")}</p>`).join("");
    const win = window.open("", "_blank");
    if (!win) {
      showMangaNotice("⚠️ Trình duyệt đã chặn cửa sổ bật lên (Pop-up) khi xuất PDF.");
      return;
    }
    win.document.write(`<html><head><title>Manga translation</title></head><body>${html}<script>window.onload=()=>print()<\\/script></body></html>`);
    win.document.close();
  }

  function init() {
    if (typeof window !== "undefined" && window.top && window.top !== window.self) {
      return;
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
      });
    }

    const exportApi = {
      init,
      forceActivate,
      scanVisiblePages,
      captureVisibleScreenAndScan,
      startSnipSelection,
      startTapBubbleMode,
      preflightAllContent,
      toggleTranslationVisibility,
      clearRegions,
      dismissToolbar,
      exportPNG,
      exportPDF,
      exportExcel,
      findPageImages,
      isSupportedMangaOrTextPage,
      computeRegionIoU,
      deduplicateAndSortRegions,
      detectSpeechBubblesLocal,
      analyzeRegionPixels,
      paintTranslatedPage,
      evaluateMangaQuality
    };

    if (!isSupportedMangaOrTextPage()) {
      root.VieManga = exportApi;
      return;
    }
    ensureToolbar();
    setTimeout(() => {
      if (state.dismissed) return;
      preflightAllContent().catch((err) => console.warn("[VIE Manga] Preflight:", err));
    }, 1800);

    let socialMutationTimer = null;
    if (isSocialOrArticlePlatform()) {
      const observer = new MutationObserver(() => {
        if (socialMutationTimer) clearTimeout(socialMutationTimer);
        socialMutationTimer = setTimeout(() => {
          preflightTextTranslations().catch(() => {});
        }, 1800);
      });
      if (document.documentElement) {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }
    }

    root.VieManga = exportApi;
  }

  init();
})(typeof self !== "undefined" ? self : this);

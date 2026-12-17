/**
 * VIE-Translate — Translate Toad AI
 * content/content.js — Thin entry point: coordinates storage, DOM, selection & captions
 */

(function (root) {
  "use strict";

  const myGen = (root.__vieGen = (Number(root.__vieGen) || 0) + 1);
  const hadRuntimeId = Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
  let myDomGen = "";
  if (typeof document !== "undefined" && typeof document.documentElement?.getAttribute === "function" && typeof document.documentElement?.setAttribute === "function") {
    const nextDomGen = (Number(document.documentElement.getAttribute("data-vie-gen")) || 0) + 1;
    myDomGen = String(nextDomGen);
    document.documentElement.setAttribute("data-vie-gen", myDomGen);
  }
  const hasNewerDomGen = () => {
    if (!myDomGen || typeof document === "undefined" || typeof document.documentElement?.getAttribute !== "function") return false;
    const cur = document.documentElement.getAttribute("data-vie-gen");
    return Boolean(cur && cur !== myDomGen);
  };
  const isCurrentGen = () => {
    if (root.__vieGen !== myGen) return false;
    if (hasNewerDomGen()) return false;
    if (hadRuntimeId) {
      try {
        if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) return false;
      } catch {
        return false;
      }
    }
    return true;
  };

  let settings = root.VieStorage ? { ...root.VieStorage.DEFAULT_SETTINGS } : {};
  const localCache = new Map();
  const knownVideos = new WeakSet();

  function setLocalCache(ck, val) {
    localCache.set(ck, val);
    if (localCache.size > 500) {
      localCache.delete(localCache.keys().next().value);
    }
  }

  function getCachedTranslation(origText, targetLang = "") {
    const raw = String(origText || "").trim();
    if (!raw) return null;
    const splitMulti = settings.multiSpeakerSplit !== false;
    const clean = root.VieCaptions?.normalizeSubtitleText
      ? root.VieCaptions.normalizeSubtitleText(raw, splitMulti)
      : raw;
    const effSettings = targetLang && targetLang !== settings.targetLang
      ? { ...settings, targetLang }
      : settings;
    const candidates = clean && clean !== raw ? [clean, raw] : [raw];
    for (const txt of candidates) {
      const ck = root.VieStorage?.getCacheKey?.(txt, effSettings);
      if (ck && localCache.has(ck)) return localCache.get(ck);
    }
    return null;
  }

  function formatSrtTimestamp(seconds) {
    const msTotal = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
    const hrs = Math.floor(msTotal / 3600000);
    const mins = Math.floor((msTotal % 3600000) / 60000);
    const secs = Math.floor((msTotal % 60000) / 1000);
    const ms = msTotal % 1000;
    const pad2 = (n) => String(n).padStart(2, "0");
    const pad3 = (n) => String(n).padStart(3, "0");
    return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${pad3(ms)}`;
  }

  function buildBilingualSrt(cues, lookupFn = null, includeOrig = true, syncOffsetSec = 0) {
    if (!Array.isArray(cues) || !cues.length) return "";
    const offset = Number(syncOffsetSec) || 0;
    const blocks = [];
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (!c) continue;
      const orig = String(c.text || "").trim();
      if (!orig) continue;
      const rawStart = Number(c.start) || 0;
      const rawEnd = Number(c.end) > rawStart ? Number(c.end) : rawStart + 2.5;
      const adjStart = Math.max(0, rawStart + offset);
      const adjEnd = Math.max(adjStart + 0.5, rawEnd + offset);
      const start = formatSrtTimestamp(adjStart);
      const end = formatSrtTimestamp(adjEnd);
      const cachedEntry = typeof lookupFn === "function" ? lookupFn(orig) : null;
      const validCueVi =
        c.vi && (!c.viLang || !settings?.targetLang || c.viLang === settings.targetLang)
          ? c.vi
          : "";
      const trans = cachedEntry
        ? (typeof cachedEntry === "string" ? cachedEntry : cachedEntry.vi || "")
        : validCueVi;
      const lines = [];
      if (includeOrig && orig) lines.push(orig);
      if (trans && (!includeOrig || trans !== orig)) lines.push(trans);
      else if (trans && !includeOrig) lines.push(trans);
      if (!lines.length && orig) lines.push(orig);
      if (!lines.length) continue;
      blocks.push(`${blocks.length + 1}\n${start} --> ${end}\n${lines.join("\n")}`);
    }
    return blocks.join("\n\n");
  }

  function isVideoVisibleAndValid(v) {
    if (!v) return false;
    if (v.isConnected === false) return false;
    if (root.VieDOM?.isDecorativeOrTinyVideo?.(v)) return false;
    return true;
  }

  function getVideoAreaScore(v) {
    try {
      const r = typeof v.getBoundingClientRect === "function" ? v.getBoundingClientRect() : null;
      if (!r || r.width <= 0 || r.height <= 0) return 0;
      const vw = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 1920;
      const vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 1080;
      const visibleW = Math.max(0, Math.min(r.right ?? r.left + r.width, vw) - Math.max(r.left ?? 0, 0));
      const visibleH = Math.max(0, Math.min(r.bottom ?? r.top + r.height, vh) - Math.max(r.top ?? 0, 0));
      const visibleArea = visibleW * visibleH;
      return visibleArea > 0 ? visibleArea : r.width * r.height * 0.1;
    } catch {
      return 0;
    }
  }

  function isVideoHoveredOrFocused(v) {
    if (!v) return false;
    try {
      if (typeof document !== "undefined" && document.activeElement) {
        if (document.activeElement === v) return true;
        const container = root.VieDOM?.getContainer?.(v) || v.parentElement;
        if (container && typeof container.contains === "function" && container.contains(document.activeElement)) {
          return true;
        }
      }
    } catch {}
    try {
      if (typeof v.matches === "function" && v.matches(":hover")) return true;
      const container = root.VieDOM?.getContainer?.(v) || v.parentElement;
      if (container && typeof container.matches === "function" && container.matches(":hover")) return true;
    } catch {}
    return false;
  }

  function getBestTargetVideo() {
    if (typeof document === "undefined") return null;
    const allVideos = Array.from(document.querySelectorAll?.("video") || []).filter(isVideoVisibleAndValid);
    if (!allVideos.length) {
      return document.querySelector?.("video.html5-main-video") || document.querySelector?.("video") || null;
    }

    const playing = allVideos.filter((v) => !v.paused && !v.ended);
    if (playing.length === 1) return playing[0];
    if (playing.length > 1) {
      return playing.sort((a, b) => getVideoAreaScore(b) - getVideoAreaScore(a))[0];
    }

    const hovered = allVideos.filter(isVideoHoveredOrFocused);
    if (hovered.length > 0) {
      return hovered.sort((a, b) => getVideoAreaScore(b) - getVideoAreaScore(a))[0];
    }

    const ytMains = allVideos.filter((v) => v.classList?.contains?.("html5-main-video") || v.matches?.("video.html5-main-video"));
    if (ytMains.length === 1) return ytMains[0];
    if (ytMains.length > 1) {
      return ytMains.sort((a, b) => getVideoAreaScore(b) - getVideoAreaScore(a))[0];
    }

    return allVideos.sort((a, b) => getVideoAreaScore(b) - getVideoAreaScore(a))[0];
  }

  async function exportBilingualSrt(video) {
    const activeVideo = video || root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();
    const st = activeVideo ? root.VieCaptions?.getVideoState?.(activeVideo) : null;
    let cues =
      (st?.syncedCues?.length ? st.syncedCues : null) ||
      (root.VieCaptions?.ytCueState?.cues?.length ? root.VieCaptions.ytCueState.cues : null) ||
      [];
    if ((!cues || !cues.length) && activeVideo?.textTracks) {
      for (const track of activeVideo.textTracks) {
        if ((track.kind === "subtitles" || track.kind === "captions") && track.cues?.length) {
          cues = Array.from(track.cues).map((c) => ({
            start: c.startTime,
            end: c.endTime,
            text: root.VieCaptions?.normalizeSubtitleText?.(c.text || "", settings.multiSpeakerSplit !== false) || String(c.text || "").trim()
          }));
          break;
        }
      }
    }
    if ((!cues || !cues.length) && st?.liveHistoryCues?.length) {
      cues = st.liveHistoryCues;
    }
    if (!cues || !cues.length) {
      if (activeVideo) root.VieCaptions?.showSyncToast?.(activeVideo, "⚠ Chưa có dữ liệu phụ đề để xuất SRT!");
      return { ok: false, count: 0, error: "Chưa có dữ liệu phụ đề trên video này." };
    }

    const splitMulti = settings.multiSpeakerSplit !== false;
    const exportTransMap = new Map();
    const lookup = (raw) => {
      const clean = root.VieCaptions?.normalizeSubtitleText?.(raw, splitMulti) || String(raw || "").trim();
      if (exportTransMap.has(clean)) return exportTransMap.get(clean);
      const rawKey = String(raw || "").trim();
      if (exportTransMap.has(rawKey)) return exportTransMap.get(rawKey);
      const ck = root.VieStorage?.getCacheKey?.(clean, settings);
      return ck ? localCache.get(ck) : null;
    };

    const missingTexts = [];
    const seenMissing = new Set();
    for (const c of cues) {
      const clean = root.VieCaptions?.normalizeSubtitleText?.(c?.text || "", splitMulti) || String(c?.text || "").trim();
      if (!clean || seenMissing.has(clean)) continue;
      const entry = lookup(clean);
      const hasTrans = Boolean(entry && (typeof entry === "string" ? entry : entry.vi));
      const hasValidCueVi = Boolean(c.vi && (!c.viLang || c.viLang === settings.targetLang));
      if (hasTrans) {
        exportTransMap.set(clean, typeof entry === "string" ? { vi: entry, sub2: "" } : entry);
      } else if (hasValidCueVi) {
        exportTransMap.set(clean, { vi: c.vi, sub2: c.sub2 || "" });
      } else {
        seenMissing.add(clean);
        missingTexts.push(clean);
      }
    }

    if (missingTexts.length > 0 && typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      const videoTitle = root.VieCaptions?.getVideoTitle?.() || "";
      const videoContext = root.VieCaptions?.getVideoContext?.() || "";
      for (let i = 0; i < missingTexts.length; i += 12) {
        const chunk = missingTexts.slice(i, i + 12);
        if (activeVideo) {
          root.VieCaptions?.showSyncToast?.(activeVideo, `⏳ Đang dịch ${Math.min(i + chunk.length, missingTexts.length)}/${missingTexts.length} câu phụ đề để xuất .SRT...`);
        }
        try {
          const res = await new Promise((resolve) => {
            chrome.runtime.sendMessage(
              { type: "TRANSLATE_BATCH", texts: chunk, videoTitle, videoContext },
              (resp) => {
                if (chrome.runtime.lastError) resolve(null);
                else resolve(resp);
              }
            );
          });
          if (res?.results) {
            for (const [src, vi] of Object.entries(res.results)) {
              if (!src || !vi) continue;
              const sub2 = (res.sub2Results && res.sub2Results[src]) || "";
              const cleanSrc = root.VieCaptions?.normalizeSubtitleText?.(src, splitMulti) || String(src).trim();
              const val = { vi, sub2 };
              exportTransMap.set(cleanSrc, val);
              exportTransMap.set(String(src).trim(), val);
            }
            ingestBatchTranslations(res.results, res.sub2Results || {});
          }
        } catch {}
      }
      for (const c of cues) {
        if (!c || !c.text) continue;
        const clean = root.VieCaptions?.normalizeSubtitleText?.(c.text, splitMulti) || String(c.text || "").trim();
        const entry = exportTransMap.get(clean);
        if (entry?.vi) {
          c.vi = entry.vi;
          c.viLang = settings.targetLang || "vi";
          if (entry.sub2) c.sub2 = entry.sub2;
        }
      }
    }

    const syncOffset = Number(st?.subSyncOffset || 0) || 0;
    const includeOrig = settings.dualSub !== false && settings.secondaryLang !== "none";
    const srtContent = buildBilingualSrt(cues, lookup, includeOrig, syncOffset);
    if (!srtContent) return { ok: false, count: 0, error: "Không tạo được nội dung SRT." };

    const title = (root.VieCaptions?.getVideoTitle?.() || "subtitles")
      .replace(/[\\/:*?"<>|]+/g, "_")
      .slice(0, 60);
    if (typeof Blob !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function" && typeof document !== "undefined") {
      const blob = new Blob(["\uFEFF" + srtContent], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `VIE-Translate-${title}.srt`;
      a.click();
      URL.revokeObjectURL(url);
    }
    if (activeVideo) root.VieCaptions?.showSyncToast?.(activeVideo, `📥 Đã tải ${cues.length} dòng phụ đề (.SRT)!`);
    return { ok: true, count: cues.length };
  }

  function ingestBatchTranslations(resultsMap, sub2Map = {}) {
    if (!resultsMap || typeof resultsMap !== "object") return;
    const splitMulti = settings.multiSpeakerSplit !== false;
    const updated = new Map();

    for (const [src, vi] of Object.entries(resultsMap)) {
      if (!src || !vi) continue;
      const cleanSrc = root.VieCaptions
        ? root.VieCaptions.normalizeSubtitleText(src, splitMulti)
        : src.trim();
      const sub2 = (sub2Map && sub2Map[src]) || "";
      const ck = root.VieStorage.getCacheKey(cleanSrc, settings);
      setLocalCache(ck, { vi, sub2 });
      updated.set(cleanSrc, { vi, sub2 });
    }

    if (updated.size > 0 && typeof document !== "undefined") {
      document.querySelectorAll("video").forEach((v) => {
        const st = root.VieCaptions?.getVideoState?.(v);
        if (!st || !st.lastText || !updated.has(st.lastText)) return;
        const ov = v._vieOverlay || root.VieDOM?.getContainer?.(v)?.querySelector(".vie-overlay");
        const viEl = ov?.querySelector(".vie-vi");
        if (viEl && viEl.classList.contains("vie-preview")) {
          const entry = updated.get(st.lastText);
          if (st.aiRefineTimer) {
            clearTimeout(st.aiRefineTimer);
            st.aiRefineTimer = null;
          }
          st.aiRefinePendingSince = 0;
          const seq = ++st.reqSeq;
          st.lastRenderedSeq = seq;
          st.lastFinalRenderedSeq = seq;
          renderSubtitles(v, st.lastText, entry.vi, entry.sub2, false, false);
        }
      });
    }
  }

  const SILENT_SUB_AUTO_HIDE_MS = 5000;

  function clearSilentAutoHideTimer(st) {
    if (st?.silentAutoHideTimer) {
      clearTimeout(st.silentAutoHideTimer);
      st.silentAutoHideTimer = null;
    }
  }

  function scheduleSilentAutoHide(video, delayMs = SILENT_SUB_AUTO_HIDE_MS) {
    const st = root.VieCaptions?.getVideoState?.(video);
    if (!st) return;
    clearSilentAutoHideTimer(st);
    st.silentAutoHideTimer = setTimeout(() => {
      st.silentAutoHideTimer = null;
      if (!isCurrentGen() || !settings.enabled) return;
      if (!video || video.paused || video.ended) {
        if (video && !video.ended && !video._vieSilentPlayHooked) {
          video._vieSilentPlayHooked = true;
          const onResume = () => {
            video._vieSilentPlayHooked = false;
            if (!video.paused && !video.ended) scheduleSilentAutoHide(video, SILENT_SUB_AUTO_HIDE_MS);
          };
          video.addEventListener?.("play", onResume, { once: true });
        }
        return;
      }
      const ov = video._vieOverlay;
      if (!ov || ov.classList?.contains?.("vie-hidden")) return;
      const dictOpen = ov.classList?.contains?.("vie-dict-open");
      let isHovering = false;
      try { isHovering = typeof ov.matches === "function" && ov.matches(":hover"); } catch {}
      if (dictOpen || isHovering) {
        scheduleSilentAutoHide(video, 2000);
        return;
      }
      st.autoHiddenForSilence = true;
      root.VieDOM?.hideOverlay?.(video);
    }, delayMs);
  }

  function renderSubtitles(video, origText, viText, sub2Text = "", isPreview = false, isError = false) {
    if (!settings.enabled) return;
    const overlay = root.VieDOM?.getOrCreateOverlay(video, settings);
    if (!overlay) return;
    const st = root.VieCaptions?.getVideoState?.(video);
    if (overlay._subMuted || st?.subMuted) {
      overlay._subMuted = true;
      overlay.classList.add("vie-hidden");
      return;
    }

    const cleanOrigRaw = (origText || "")
      .replace(/^(?:\*{1,2})?(?:ORIG(?:INAL)?|GỐC)\s*:\s*(?:\*{1,2})?/i, "")
      .replace(/^(?:ORIG|GỐC|ORIGINAL)\b[:\s-]*/i, "")
      .trim();
    const cleanViRaw = (viText || "")
      .replace(/^(?:\*{1,2})?(?:TRANS(?:LATION)?|DỊCH|VIETNAMESE|VI|ORIG(?:INAL)?|GỐC)\s*:\s*(?:\*{1,2})?/i, "")
      .replace(/^(?:ORIG|GỐC|ORIGINAL)\b[:\s-]*/i, "")
      .replace(/^(?:Tôi đang dịch|Đang dịch|Dưới đây là bản dịch)\s*[:\s-]*/i, "")
      .trim();

    // Giấu ngay lập tức nếu sub chứa câu chữ AI tự nói về mình ("Tôi đang dịch...") hoặc rò rỉ prompt
    const isLeakFn = root.VieStorage?.isAiMetaOrPromptLeak;
    if (isLeakFn && (isLeakFn(cleanOrigRaw) || isLeakFn(cleanViRaw))) {
      root.VieDOM?.hideOverlay(video);
      return;
    }

    if (!isPreview && !isError && (cleanOrigRaw || cleanViRaw)) {
      if (st && cleanOrigRaw) st.currentOrigText = cleanOrigRaw;
      root.VieCaptions?.recordLiveHistoryCue?.(video, cleanOrigRaw, cleanViRaw, sub2Text);
    }

    const isLyrics = Boolean(root.VieCaptions?.ytCueState?.isLyrics);
    const { formattedOrig, formattedVi } = root.VieDOM.formatSubtitleDecorations(cleanOrigRaw, cleanViRaw, isLyrics);

    const origEl = overlay.querySelector(".vie-orig");
    const viEl = overlay.querySelector(".vie-vi");
    const showSecondary = Boolean(settings.dualSub) && settings.secondaryLang !== "none";

    if (origEl) {
      const secondLine = settings.secondaryLang && settings.secondaryLang !== "orig" && sub2Text ? sub2Text : formattedOrig;
      root.VieDOM.renderInteractiveWords(origEl, secondLine);
      origEl.style.display = showSecondary ? "block" : "none";
    }

    if (viEl) {
      root.VieDOM.renderStableViText(viEl, formattedVi);
      viEl.classList.toggle("vie-preview", Boolean(isPreview));
      viEl.classList.toggle("vie-error", Boolean(isError));
    }

    root.VieCaptions?.updateOverlaySyncUI?.(video);
    overlay.classList.remove("vie-hidden");
    if (st) st.autoHiddenForSilence = false;
    if (cleanOrigRaw || cleanViRaw) {
      scheduleSilentAutoHide(video, SILENT_SUB_AUTO_HIDE_MS);
    }
    if (settings.customSubPos || overlay.dataset?.customDragged === "1") {
      root.VieDOM?.applyOverlayVisualStyle?.(overlay, settings);
    }

    if (video?._vieAutoPause && !st?.hasTimedCueActive && !isPreview && cleanOrigRaw) {
      const prevOrig = video._vieLastAutoPauseOrig || "";
      if (prevOrig && prevOrig !== cleanOrigRaw && !video.paused && !video.ended) {
        video._vieLastAutoPauseOrig = cleanOrigRaw;
        try {
          video.pause();
          root.VieCaptions?.showSyncToast?.(video, "⏸️ Tự dừng câu mới — Bấm Play để tiếp tục Shadowing");
        } catch {}
      } else if (!prevOrig || video.paused) {
        video._vieLastAutoPauseOrig = cleanOrigRaw;
      }
    }
  }

  let reloadHintVid = "";
  let noSubPlayedMs = 0;

  function resolveToastHost(video) {
    const container =
      (video && root.VieDOM?.getContainer?.(video)) ||
      video?.closest?.(".html5-video-player, .video-js, .jwplayer, .plyr") ||
      video?.parentElement ||
      null;
    if (container && container !== document.body && container !== document.documentElement) {
      try {
        if (typeof container.getBoundingClientRect === "function") {
          const r = container.getBoundingClientRect();
          if (r && r.width >= 240 && r.height >= 120) {
            return { host: container, fixed: false };
          }
        } else {
          return { host: container, fixed: false };
        }
      } catch {
        return { host: container, fixed: false };
      }
    }
    return { host: document.body || document.documentElement, fixed: true };
  }

  function showReloadHint(video, text) {
    const { host, fixed } = resolveToastHost(video);
    if (!host || host.querySelector?.(".vie-reload-toast")) return;
    const el = document.createElement("div");
    el.className = fixed ? "vie-quota-toast vie-reload-toast vie-toast-fixed" : "vie-quota-toast vie-reload-toast";
    const span = document.createElement("span");
    span.textContent = text;
    const btn = document.createElement("button");
    btn.textContent = "↻ Tải lại trang";
    btn.onclick = () => location.reload();
    const close = document.createElement("button");
    close.className = "vie-quota-close";
    close.textContent = "✕";
    close.onclick = () => el.remove();
    el.append(span, btn, close);
    host.appendChild(el);
    setTimeout(() => el.remove(), 20000);
  }

  // Chỉ nhắc tải lại khi extension vừa cập nhật (stale context) hoặc trên YouTube khi người dùng đã bật CC mà không nhận được sub
  function startNoSubWatchdog() {
    const wdTimer = setInterval(() => {
      if (root.__vieGen !== myGen || hasNewerDomGen()) {
        clearInterval(wdTimer);
        return;
      }
      if (settings.enabled === false) return;
      const video = getBestTargetVideo();
      if (!video) return;
      const key = location.href;
      if (reloadHintVid === key) return;
      let stale = false;
      try { stale = !chrome.runtime?.id; } catch { stale = true; }
      if (stale) {
        // Đợi 2.5s phòng trường hợp Service Worker đang tự tiêm nóng (hot-reinject) bản mới
        setTimeout(() => {
          if (root.__vieGen !== myGen || hasNewerDomGen() || reloadHintVid === key) return;
          reloadHintVid = key;
          showReloadHint(video, "Tiện ích vừa được cập nhật. Tải lại trang để phụ đề chạy lại.");
        }, 2500);
        return;
      }
      const st = root.VieCaptions?.getVideoState?.(video);
      if (!st || st.subMuted || video.paused || video.ended || (video.currentTime || 0) < 1) return;
      const cs = root.VieCaptions?.ytCueState;
      const hasSub =
        st.hasReceivedAnySubtitle ||
        st.audioCaptureActive ||
        st.mediaTranscribeInFlight ||
        st.autoHiddenForSilence ||
        (st.syncedCues && st.syncedCues.length > 0) ||
        (cs && cs.cues.length > 0) ||
        localCache.size > 0;
      const overlayText = document.querySelector?.(".vie-overlay:not(.vie-hidden)");
      if (hasSub || overlayText) { noSubPlayedMs = 0; return; }
      // Không báo lỗi "chưa thấy phụ đề" giả trên các video vốn không bật CC
      const hasEnabledNativeCc =
        Boolean(document.querySelector?.('.ytp-subtitles-button[aria-pressed="true"]')) ||
        Boolean(video.textTracks && Array.from(video.textTracks).some((tr) => tr && tr.mode !== "disabled"));
      if (!hasEnabledNativeCc) { noSubPlayedMs = 0; return; }
      noSubPlayedMs += 2000;
      if (noSubPlayedMs >= 20000) {
        reloadHintVid = key;
        noSubPlayedMs = 0;
        showReloadHint(video, "Phụ đề chưa đồng bộ được. Bấm tải lại trang (F5) để kết nối lại nhé.");
      }
    }, 2000);
  }

  let lastModelSwitchToastKey = "";
  let lastModelSwitchToastAt = 0;
  let lastGtxSwitchToastAt = 0;
  let lastFreeAiSwitchToastAt = 0;
  function showModelSwitchToast(video, switchInfo) {
    if (!switchInfo || (!switchInfo.to && !switchInfo.provider)) return;
    const now = Date.now();
    if (switchInfo.provider === "gtx") {
      if (now - lastGtxSwitchToastAt < 5 * 60 * 1000) return;
      lastGtxSwitchToastAt = now;
      hadQuotaFallback = true;
      lastQuotaToastAt = now;
    } else if (switchInfo.provider === "free_ai") {
      if (now - lastFreeAiSwitchToastAt < 3 * 60 * 1000) return;
      lastFreeAiSwitchToastAt = now;
      hadQuotaFallback = true;
    } else {
      const dedupeKey = `${switchInfo.from || ""}->${switchInfo.to || switchInfo.provider || ""}`;
      if (dedupeKey === lastModelSwitchToastKey && now - lastModelSwitchToastAt < 45000) return;
      lastModelSwitchToastKey = dedupeKey;
      lastModelSwitchToastAt = now;
    }

    const { host, fixed } = resolveToastHost(video);
    if (!host) return;
    host.querySelector?.(".vie-model-switch-toast")?.remove?.();

    const el = document.createElement("div");
    el.className = fixed
      ? "vie-model-switch-toast vie-toast-fixed"
      : "vie-model-switch-toast";
    const fromLabel = switchInfo.from ? `${switchInfo.from} ` : "";
    const toLabel = switchInfo.to || switchInfo.provider || "AI dự phòng";
    const text = switchInfo.provider === "gtx"
      ? `⚡ Pool AI tạm hết lượt — Đã tự chuyển sang ${toLabel} và sẽ tự quay lại AI khi hồi phục!`
      : switchInfo.provider === "free_ai"
      ? `⚡ Key AI tạm chạm giới hạn — Tự chuyển sang Free Cloud AI (${toLabel}) giữ phụ đề mượt!`
      : `⚡ Pool ${fromLabel}đã hết lượt ➔ Tự chuyển sang ${toLabel}`;
    const span = document.createElement("span");
    span.textContent = text;
    const close = document.createElement("button");
    close.className = "vie-quota-close";
    close.textContent = "✕";
    close.onclick = () => el.remove();
    el.append(span, close);
    host.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }

  let lastQuotaToastAt = 0;
  let hadQuotaFallback = false;
  function showQuotaToast(video) {
    hadQuotaFallback = true;
    const now = Date.now();
    if (now - lastQuotaToastAt < 3 * 60 * 1000) return;
    lastQuotaToastAt = now;
    const { host, fixed } = resolveToastHost(video);
    if (!host || host.querySelector?.(".vie-quota-toast:not(.vie-reload-toast)")) return;
    const el = document.createElement("div");
    el.className = fixed ? "vie-quota-toast vie-toast-fixed" : "vie-quota-toast";
    el.innerHTML = '<span>Các Key AI tạm chạm giới hạn — Cóc đã tự chuyển Google Translate dự phòng và sẽ tự đổi lại AI khi hồi phục.</span>';
    const add = document.createElement("button");
    add.textContent = "Thêm key dự phòng";
    add.onclick = () => {
      chrome.runtime.sendMessage({ type: "OPEN_KEY_SETUP" });
      el.remove();
    };
    const close = document.createElement("button");
    close.className = "vie-quota-close";
    close.textContent = "✕";
    close.onclick = () => el.remove();
    el.append(add, close);
    host.appendChild(el);
    setTimeout(() => el.remove(), 10000);
  }

  function handleVideoCooldownRecovered() {
    lastGtxSwitchToastAt = 0;
    lastFreeAiSwitchToastAt = 0;
    let evicted = 0;
    for (const [k, entry] of Array.from(localCache.entries())) {
      if (entry && entry.isFallback) {
        localCache.delete(k);
        evicted++;
      }
    }
    const video = root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();
    if (!video || (!hadQuotaFallback && evicted === 0)) {
      hadQuotaFallback = false;
      return;
    }
    hadQuotaFallback = false;
    const st = root.VieCaptions?.getVideoState?.(video);
    const curOrig = String(st?.currentOrigText || st?.lastText || "").trim();
    root.VieCaptions?.showSyncToast?.(video, "🔔 AI đã hồi phục sau cooldown — tự động nâng cấp lại phụ đề AI!");
    if (st && curOrig) {
      st.lastText = "";
      onCaptionReceived(video, curOrig, true);
    }
  }

  function maybeShowGithubUpdateToast() {
    if (!isCurrentGen() || settings.enabled === false || settings.autoCheckUpdates === false) return;
    const video = getBestTargetVideo();
    if (!video) return;
    try {
      if (!chrome?.runtime?.id) return;
      chrome.runtime.sendMessage({ type: "GET_UPDATE_STATUS" }, (res) => {
        if (chrome.runtime.lastError || !res?.ok || !res.hasUpdate || !res.updateId) return;
        if (res.dismissedCommitSha === res.updateId || res.toastShownForSha === res.updateId) return;
        const { host, fixed } = resolveToastHost(video);
        if (!host || host.querySelector?.(".vie-update-toast")) return;

        chrome.runtime.sendMessage(
          { type: "MARK_UPDATE_TOAST_SHOWN", updateId: res.updateId },
          () => void chrome.runtime.lastError
        );

        const label = res.remoteVersion && res.remoteVersion !== res.localVersion
          ? `v${res.remoteVersion}`
          : `#${res.remoteShortSha || "mới"}`;
        const el = document.createElement("div");
        el.className = fixed ? "vie-update-toast vie-toast-fixed" : "vie-update-toast";
        const span = document.createElement("span");
        span.textContent = `🐸 VIE-Translate có cập nhật mới trên GitHub (${label})!`;
        const openBtn = document.createElement("button");
        openBtn.textContent = res.bridgeOnline ? "⚡ Tự cập nhật ngay" : "Cập nhật";
        openBtn.onclick = () => {
          openBtn.disabled = true;
          openBtn.textContent = "⏳ Đang cập nhật...";
          chrome.runtime.sendMessage({ type: "APPLY_GITHUB_UPDATE_NOW" }, (applyRes) => {
            if (chrome.runtime.lastError || applyRes?.reloading) {
              el.remove();
              return;
            }
            chrome.runtime.sendMessage({ type: "OPEN_KEY_SETUP" }, () => void chrome.runtime.lastError);
            el.remove();
          });
        };
        const close = document.createElement("button");
        close.className = "vie-quota-close";
        close.textContent = "✕";
        close.onclick = () => {
          chrome.runtime.sendMessage({ type: "DISMISS_UPDATE", updateId: res.updateId }, () => void chrome.runtime.lastError);
          el.remove();
        };
        el.append(span, openBtn, close);
        host.appendChild(el);
        setTimeout(() => el.remove(), 18000);
      });
    } catch {}
  }

  function onCaptionReceived(video, rawText, immediate = false, nextText = "") {
    if (!isCurrentGen()) return;
    if (!settings.enabled) {
      root.VieDOM?.hideOverlay(video);
      return;
    }

    const state = root.VieCaptions.getVideoState(video);
    if (state?.subMuted || video?._vieOverlay?._subMuted) {
      root.VieDOM?.hideOverlay(video);
      return;
    }

    const cleanText = root.VieCaptions.normalizeSubtitleText(rawText, settings.multiSpeakerSplit !== false);

    if (!cleanText) {
      if (state.throttleTimer) {
        clearTimeout(state.throttleTimer);
        state.throttleTimer = null;
      }
      if (state.aiRefineTimer) {
        clearTimeout(state.aiRefineTimer);
        state.aiRefineTimer = null;
      }
      state.aiRefinePendingSince = 0;
      clearSilentAutoHideTimer(state);
      const isDiscreteOrFilteredNoise = immediate || Boolean(String(rawText || "").trim());
      if (isDiscreteOrFilteredNoise) {
        if (state.hideTimer) {
          clearTimeout(state.hideTimer);
          state.hideTimer = null;
        }
        state.lastText = "";
        state.currentOrigText = "";
        state.lastCueText = "";
        state.lastCueIndex = -1;
        state.autoHiddenForSilence = false;
        state.reqSeq = (state.reqSeq || 0) + 1;
        state.lastRenderedSeq = state.reqSeq;
        state.lastFinalRenderedSeq = state.reqSeq;
        root.VieDOM?.hideOverlay(video);
        return;
      }
      if (!state.hideTimer) {
        state.hideTimer = setTimeout(() => {
          state.hideTimer = null;
          state.lastText = "";
          state.currentOrigText = "";
          state.lastCueText = "";
          state.lastCueIndex = -1;
          state.reqSeq = (state.reqSeq || 0) + 1;
          state.lastRenderedSeq = state.reqSeq;
          state.lastFinalRenderedSeq = state.reqSeq;
          root.VieDOM?.hideOverlay(video);
        }, 700);
      }
      return;
    }

    if (state.hideTimer) {
      clearTimeout(state.hideTimer);
      state.hideTimer = null;
    }
    if (cleanText === state.lastText && !state.autoHiddenForSilence) return;
    state.lastText = cleanText;
    state.currentOrigText = cleanText;

    if (
      video?._vieAutoPause &&
      !state.hasTimedCueActive &&
      video._vieLastAutoPauseOrig &&
      video._vieLastAutoPauseOrig !== cleanText &&
      !video.paused &&
      !video.ended
    ) {
      video._vieLastAutoPauseOrig = cleanText;
      try {
        video.pause();
        root.VieCaptions?.showSyncToast?.(video, "⏸️ Tự dừng cuối câu — Bấm Play để tiếp tục Shadowing");
      } catch {}
    }

    const ck = root.VieStorage.getCacheKey(cleanText, settings);
    if (localCache.has(ck)) {
      const cached = localCache.get(ck);
      const needsSub2 = Boolean(
        settings.dualSub &&
        settings.secondaryLang &&
        settings.secondaryLang !== "orig" &&
        settings.secondaryLang !== "none" &&
        settings.secondaryLang !== settings.targetLang
      );
      if (!needsSub2 || cached.sub2) {
        if (state.throttleTimer) {
          clearTimeout(state.throttleTimer);
          state.throttleTimer = null;
        }
        if (state.aiRefineTimer) {
          clearTimeout(state.aiRefineTimer);
          state.aiRefineTimer = null;
        }
        state.aiRefinePendingSince = 0;
        const seq = (state.reqSeq = (state.reqSeq || 0) + 1);
        state.lastRenderedSeq = seq;
        state.lastFinalRenderedSeq = seq;
        renderSubtitles(video, cleanText, cached.vi, cached.sub2, false, false);
        return;
      }
    }

    const now = Date.now();
    const elapsed = state.lastSendAt ? (now - state.lastSendAt) : 9999;
    const THROTTLE_MS = 60;

    const doTranslate = () => {
      state.lastSendAt = Date.now();
      const currentSeq = (state.reqSeq = (state.reqSeq || 0) + 1);
      let gotFinalFromPreview = false;
      let gotPreviewForSeq = false;

      // Fast preview stream (0ms instant preview — or instant 0ms final AI if already cached in background)
      if (settings.provider !== "gtx") {
        chrome.runtime.sendMessage({
          type: "TRANSLATE",
          text: cleanText,
          nextText: nextText || "",
          videoTitle: root.VieCaptions.getVideoTitle(),
          videoContext: root.VieCaptions.getVideoContext?.() || "",
          navToken: root.VieCaptions.ytCueState?.navToken || 0,
          fastPreviewOnly: true
        }, (previewRes) => {
          if (chrome.runtime.lastError || !previewRes?.vi) return;
          if (previewRes.isFinalAi) {
            setLocalCache(ck, { vi: previewRes.vi, sub2: previewRes.sub2 || "" });
            if (currentSeq >= (state.lastRenderedSeq || 0) && currentSeq >= (state.lastFinalRenderedSeq || 0)) {
              gotFinalFromPreview = true;
              if (state.aiRefineTimer) {
                clearTimeout(state.aiRefineTimer);
                state.aiRefineTimer = null;
              }
              state.aiRefinePendingSince = 0;
              state.lastRenderedSeq = currentSeq;
              state.lastFinalRenderedSeq = currentSeq;
              renderSubtitles(video, cleanText, previewRes.vi, previewRes.sub2 || "", false, false);
            }
          } else if (currentSeq > (state.lastRenderedSeq || 0) && currentSeq > (state.lastFinalRenderedSeq || 0)) {
            gotPreviewForSeq = true;
            state.lastRenderedSeq = currentSeq;
            renderSubtitles(video, cleanText, previewRes.vi, previewRes.sub2 || "", true, false);
          }
        });
      }

      const executeAiTranslate = () => {
        state.aiRefinePendingSince = 0;
        if (gotFinalFromPreview || currentSeq < state.reqSeq) return;
        chrome.runtime.sendMessage({
          type: "TRANSLATE",
          text: cleanText,
          nextText: nextText || "",
          videoTitle: root.VieCaptions.getVideoTitle(),
          videoContext: root.VieCaptions.getVideoContext?.() || "",
          navToken: root.VieCaptions.ytCueState?.navToken || 0,
          fastPreviewOnly: false
        }, (res) => {
          if (!chrome.runtime.lastError && res?.modelSwitched) {
            showModelSwitchToast(video, res.modelSwitched);
          } else if (!chrome.runtime.lastError && res?.quotaExhausted) {
            showQuotaToast(video);
          }
          if (!chrome.runtime.lastError && res?.vi) {
            const isFallback = Boolean(res.quotaExhausted || (res.provider === "gtx" && settings.provider !== "gtx"));
            if (isFallback) {
              hadQuotaFallback = true;
            } else if (res.provider && res.provider !== "gtx") {
              lastGtxSwitchToastAt = 0;
              if (res.provider !== "free_ai") lastFreeAiSwitchToastAt = 0;
            }
            setLocalCache(ck, { vi: res.vi, sub2: res.sub2 || "", isFallback });
            if (currentSeq < (state.lastRenderedSeq || 0) || currentSeq < (state.lastFinalRenderedSeq || 0)) return;
            state.lastRenderedSeq = currentSeq;
            state.lastFinalRenderedSeq = currentSeq;
            renderSubtitles(video, cleanText, res.vi, res.sub2 || "", false, false);
          } else if (
            !gotPreviewForSeq &&
            currentSeq === state.reqSeq &&
            currentSeq >= (state.lastRenderedSeq || 0) &&
            currentSeq >= (state.lastFinalRenderedSeq || 0)
          ) {
            // Zero-Blank Guarantee: never leave the screen empty while native captions are hidden
            state.lastRenderedSeq = currentSeq;
            renderSubtitles(video, cleanText, cleanText, "", true, false);
          }
        });
      };

      if (state.aiRefineTimer) {
        clearTimeout(state.aiRefineTimer);
        state.aiRefineTimer = null;
      }

      // Ghép câu thông minh: Trì hoãn nhẹ 180ms cho stream CC nhưng tối đa 550ms để không bao giờ bị "đói" khi người nói liên tục
      const isIncomplete = settings.smartMergeCaptions !== false && root.VieCaptions?.isIncompleteClause?.(cleanText);
      const nowMs = Date.now();
      if (!immediate && isIncomplete && !nextText && settings.provider !== "gtx") {
        if (!state.aiRefinePendingSince) state.aiRefinePendingSince = nowMs;
        if (nowMs - state.aiRefinePendingSince < 550) {
          state.aiRefineTimer = setTimeout(executeAiTranslate, 180);
          return;
        }
      }
      executeAiTranslate();
    };

    if (immediate || elapsed >= THROTTLE_MS) {
      if (state.throttleTimer) {
        clearTimeout(state.throttleTimer);
        state.throttleTimer = null;
      }
      doTranslate();
    } else {
      if (state.throttleTimer) {
        clearTimeout(state.throttleTimer);
        state.throttleTimer = null;
      }
      state.throttleTimer = setTimeout(() => {
        state.throttleTimer = null;
        doTranslate();
      }, THROTTLE_MS - elapsed);
    }
  }

  function watchVideosLight() {
    if (!isCurrentGen()) return;
    let foundNew = false;
    document.querySelectorAll("video").forEach((video) => {
      if (!knownVideos.has(video)) {
        knownVideos.add(video);
        foundNew = true;
      }
      root.VieCaptions.watchVideo(video, onCaptionReceived);
      root.ViePlayerToolbar?.mountForVideo?.(video, settings);
    });
    if (foundNew) {
      root.VieDOM?.applySettingsToDOM(settings);
    }
  }

  function scanAndWatchVideos() {
    if (!isCurrentGen()) return;
    root.VieDOM?.applySettingsToDOM(settings);
    ensureMobileFloatingDock(settings);
    document.querySelectorAll("video").forEach((video) => {
      knownVideos.add(video);
      root.VieCaptions.watchVideo(video, onCaptionReceived);
      root.ViePlayerToolbar?.mountForVideo?.(video, settings);
    });
  }

  function isMangaToolbarActiveOnPage() {
    if (typeof document === "undefined") return false;
    const tb = document.getElementById("vie-manga-toolbar");
    if (!tb) return false;
    if (tb.style?.display === "none") return false;
    try {
      if (typeof getComputedStyle === "function") {
        const cs = getComputedStyle(tb);
        if (cs?.display === "none" || cs?.visibility === "hidden") return false;
      }
      const r = tb.getBoundingClientRect?.();
      if (r && r.width === 0 && r.height === 0) return false;
    } catch {}
    return true;
  }

  function ensureMobileFloatingDock(curSettings = settings) {
    if (typeof document === "undefined" || !document.body) return;
    const existing = document.getElementById("vie-mobile-dock");
    // Never mount the floating dock inside narrow child iframes (e.g. YouTube Live Chat iframe)
    if (typeof window !== "undefined" && window.top && window.top !== window.self) {
      existing?.remove();
      return;
    }
    const isCoarsePointer = Boolean(typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches);
    const hasTouch = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
    const isNarrowOrTouch = window.innerWidth <= 768 || (hasTouch && (isCoarsePointer || window.innerWidth <= 1024));
    if (curSettings?.mobileFloatingDock === false || !isNarrowOrTouch) {
      existing?.remove();
      return;
    }
    const mangaVisible = isMangaToolbarActiveOnPage();
    if (existing) {
      if (mangaVisible) {
        existing.classList.remove("open");
        const tr = existing.querySelector(".vie-mobile-dock-trigger");
        if (tr) tr.textContent = "🐸 Toad AI ▾";
        existing.style.display = "none";
      } else {
        existing.style.display = "";
      }
      return;
    }

    const dock = document.createElement("div");
    dock.id = "vie-mobile-dock";
    dock.className = "vie-mobile-dock";
    if (mangaVisible) dock.style.display = "none";
    dock.innerHTML = `
      <div class="vie-mobile-dock-panel">
        <button type="button" class="vie-mobile-dock-btn" data-act="web">🌐 Dịch trang web</button>
        <button type="button" class="vie-mobile-dock-btn" data-act="chat">💬 Dịch khung chat</button>
        <button type="button" class="vie-mobile-dock-btn" data-act="manga">📚 Dịch truyện tranh</button>
        <button type="button" class="vie-mobile-dock-btn" data-act="capture">📸 Chụp quét màn hình</button>
        <button type="button" class="vie-mobile-dock-btn" data-act="snip">✂️ Khoanh vùng dịch</button>
        <button type="button" class="vie-mobile-dock-btn" data-act="ocr">🔍 Quét chữ video</button>
      </div>
      <button type="button" class="vie-mobile-dock-trigger" aria-label="Menu Translate Toad">🐸 Toad AI ▾</button>
    `;

    const trigger = dock.querySelector(".vie-mobile-dock-trigger");
    let draggingDock = false;
    let draggedDock = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let startRight = 12;
    let startBottom = 74;

    if (trigger) {
      trigger.addEventListener("pointerdown", (e) => {
        if (e.button && e.button !== 0) return;
        draggingDock = true;
        draggedDock = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        const rect = dock.getBoundingClientRect();
        const vw = window.innerWidth || 375;
        const vh = window.innerHeight || 812;
        startRight = Math.max(8, vw - rect.right);
        startBottom = Math.max(12, vh - rect.bottom);
        try { trigger.setPointerCapture?.(e.pointerId); } catch {}
      });

      trigger.addEventListener("pointermove", (e) => {
        if (!draggingDock) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (!draggedDock && Math.hypot(dx, dy) < 6) return;
        draggedDock = true;
        const vw = window.innerWidth || 375;
        const vh = window.innerHeight || 812;
        const dockW = dock.offsetWidth || 120;
        const dockH = trigger.offsetHeight || 38;
        const nextRight = Math.max(8, Math.min(vw - dockW - 8, Math.round(startRight - dx)));
        const nextBottom = Math.max(12, Math.min(vh - dockH - 12, Math.round(startBottom - dy)));
        dock.style.right = `${nextRight}px`;
        dock.style.bottom = `${nextBottom}px`;
        if (vh - nextBottom - dockH < vh * 0.45) {
          dock.setAttribute("data-open-dir", "down");
        } else {
          dock.removeAttribute("data-open-dir");
        }
      });

      const endDockDrag = (e) => {
        if (!draggingDock) return;
        draggingDock = false;
        try { trigger.releasePointerCapture?.(e.pointerId); } catch {}
        if (draggedDock) {
          setTimeout(() => { draggedDock = false; }, 60);
        }
      };
      trigger.addEventListener("pointerup", endDockDrag);
      trigger.addEventListener("pointercancel", endDockDrag);

      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        if (draggedDock) return;
        const rect = dock.getBoundingClientRect?.();
        const vh = window.innerHeight || 812;
        if (rect && rect.top < vh * 0.45) {
          dock.setAttribute("data-open-dir", "down");
        } else {
          dock.removeAttribute("data-open-dir");
        }
        const open = dock.classList.toggle("open");
        trigger.textContent = open ? "🐸 Đóng ✕" : "🐸 Toad AI ▾";
      });
    }

    if (!window._vieMobileDockOutsideBound) {
      window._vieMobileDockOutsideBound = true;
      document.addEventListener(
        "pointerdown",
        (e) => {
          const d = document.getElementById("vie-mobile-dock");
          if (!d || !d.classList.contains("open")) return;
          if (e.target && e.target.closest?.("#vie-mobile-dock")) return;
          d.classList.remove("open");
          const tr = d.querySelector(".vie-mobile-dock-trigger");
          if (tr) tr.textContent = "🐸 Toad AI ▾";
        },
        { passive: true }
      );
    }

    dock.querySelectorAll(".vie-mobile-dock-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const act = btn.dataset.act;
        dock.classList.remove("open");
        if (trigger) trigger.textContent = "🐸 Toad AI ▾";
        if (act === "web") {
          root.VieWebpage?.toggle?.();
        } else if (act === "chat") {
          const res = root.VieChatTranslate?.toggle?.();
          const nextActive = Boolean(res?.active);
          try {
            chrome?.runtime?.sendMessage?.({
              type: "RELAY_TAB_FRAMES",
              payload: { type: "SET_CHAT_TRANSLATE", active: nextActive }
            }, () => void chrome.runtime?.lastError);
          } catch {}
        } else if (act === "manga") {
          root.VieManga?.forceActivate?.();
          setTimeout(() => ensureMobileFloatingDock(settings), 40);
          setTimeout(() => ensureMobileFloatingDock(settings), 250);
        } else if (act === "capture") {
          root.VieManga?.captureVisibleScreenAndScan?.();
          setTimeout(() => ensureMobileFloatingDock(settings), 80);
        } else if (act === "snip") {
          root.VieManga?.startSnipSelection?.();
          setTimeout(() => ensureMobileFloatingDock(settings), 80);
        } else if (act === "ocr") {
          const v = getBestTargetVideo();
          if (v) {
            const ov = v._vieOverlay || root.VieDOM?.getOrCreateOverlay?.(v, settings);
            root.VieDOM?.triggerVisualSceneOCR?.(v, ov);
          } else {
            root.VieManga?.captureVisibleScreenAndScan?.();
          }
        }
      });
    });

    document.body.appendChild(dock);
  }

  async function init() {
    settings = await root.VieStorage.getSettings();
    root.VieDOM?.applySettingsToDOM(settings);
    ensureMobileFloatingDock(settings);
    window.addEventListener("resize", () => ensureMobileFloatingDock(settings), { passive: true });

    const RETRANSLATE_KEYS = new Set([
      "provider",
      "targetLang",
      "secondaryLang",
      "translationStyle",
      "pronounStyle",
      "softenProfanity",
      "customGlossary",
      "multiSpeakerSplit"
    ]);

    root.VieStorage.onChanged((changes) => {
      let clearCache = false;
      let shouldRetranslate = false;
      let enabledTurnedOn = false;
      let resyncOnly = false;
      for (const [k, c] of Object.entries(changes)) {
        if (k in settings) {
          settings[k] = c.newValue;
          if (RETRANSLATE_KEYS.has(k)) {
            clearCache = true;
            shouldRetranslate = true;
          } else if (k === "filterNonSpeechSubtitles") {
            resyncOnly = true;
          } else if (k === "enabled") {
            clearCache = true;
            if (c.newValue !== false) {
              shouldRetranslate = true;
              enabledTurnedOn = true;
            }
          }
        }
      }
      if (clearCache) {
        localCache.clear();
        root.VieCaptions?.ytCueState?.sent?.clear?.();
        if (Array.isArray(root.VieCaptions?.ytCueState?.cues)) {
          for (const cue of root.VieCaptions.ytCueState.cues) {
            if (cue) {
              cue.vi = "";
              cue.sub2 = "";
              cue.viLang = "";
            }
          }
        }
      }
      root.VieDOM?.applySettingsToDOM(settings);
      root.ViePlayerToolbar?.syncAll?.(settings);
      ensureMobileFloatingDock(settings);
      document.querySelectorAll("video").forEach((v) => {
        const overlay = v._vieOverlay || root.VieDOM?.getContainer?.(v)?.querySelector(".vie-overlay") || v.parentElement?.querySelector(".vie-overlay");
        if (overlay) root.VieDOM.applyOverlayVisualStyle(overlay, settings);
        const st = root.VieCaptions?.getVideoState?.(v);
        if ((clearCache || resyncOnly) && st) {
          const prevOrig = st.currentOrigText || st.lastText || "";
          st.lastText = "";
          st.lastCueText = "";
          st.lastCueIndex = -1;
          if (clearCache) {
            st.lastSendAt = 0;
            st.reqSeq = (st.reqSeq || 0) + 1;
            st.lastRenderedSeq = 0;
            st.lastFinalRenderedSeq = 0;
            st.aiRefinePendingSince = 0;
            if (st.throttleTimer) {
              clearTimeout(st.throttleTimer);
              st.throttleTimer = null;
            }
            if (st.aiRefineTimer) {
              clearTimeout(st.aiRefineTimer);
              st.aiRefineTimer = null;
            }
            st.syncedCuesLang = settings.targetLang;
            if (Array.isArray(st.syncedCues)) {
              for (const cue of st.syncedCues) {
                if (cue) {
                  cue.vi = "";
                  cue.sub2 = "";
                  cue.viLang = "";
                }
              }
            }
          }
          if ((shouldRetranslate || resyncOnly) && settings.enabled !== false && !st.subMuted) {
            const resynced = root.VieCaptions?.resyncActiveCaptions?.(v);
            if (!resynced && prevOrig && overlay && !overlay.classList?.contains?.("vie-hidden")) {
              onCaptionReceived(v, prevOrig, true);
            }
          }
        }
      });
      if (enabledTurnedOn && settings.enabled !== false && root.VieCaptions?.isYouTube?.()) {
        const targetVid = root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();
        if (targetVid) root.VieCaptions?.startYouTubePrefetch?.(targetVid);
      }
      if (shouldRetranslate && settings.enabled !== false && Array.isArray(root.VieCaptions?.ytCueState?.cues) && root.VieCaptions.ytCueState.cues.length > 0) {
        const targetVid = root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();
        const curIdx = Math.max(0, root.VieCaptions?.findCueIndexAtTime?.(root.VieCaptions.ytCueState.cues, targetVid?.currentTime || 0) || 0);
        root.VieCaptions?.prefetchUpcomingCues?.(root.VieCaptions.ytCueState.cues, curIdx, 10, true);
      }
    });

    root.VieSelection?.init();
    scanAndWatchVideos();

    // Bắt ngay lập tức mọi video đang phát qua capture phase (Tối ưu cho Facebook Feed, Reels, Twitter, TikTok)
    window.addEventListener(
      "play",
      (e) => {
        if (!isCurrentGen()) return;
        if (e.target && e.target.tagName === "VIDEO") {
          knownVideos.add(e.target);
          root.VieCaptions?.watchVideo(e.target, onCaptionReceived);
          root.ViePlayerToolbar?.mountForVideo?.(e.target, settings);
        }
      },
      true
    );

    window.addEventListener(
      "playing",
      (e) => {
        if (!isCurrentGen()) return;
        if (e.target && e.target.tagName === "VIDEO") {
          knownVideos.add(e.target);
          root.VieCaptions?.watchVideo(e.target, onCaptionReceived);
          root.ViePlayerToolbar?.mountForVideo?.(e.target, settings);
        }
      },
      true
    );

    // Xử lý tua video (seek) trên mọi trang web: xóa ngay cache text cũ để phụ đề hiển thị tức thì không bị mất
    const handleGlobalSeek = (e) => {
      if (!isCurrentGen()) return;
      if (e.target && e.target.tagName === "VIDEO") {
        const v = e.target;
        const state = root.VieCaptions?.getVideoState?.(v);
        if (state) {
          state.lastCueText = "";
          state.lastText = "";
          state.reqSeq = (state.reqSeq || 0) + 1;
          state.lastRenderedSeq = state.reqSeq;
          state.lastFinalRenderedSeq = state.reqSeq;
          state.aiRefinePendingSince = 0;
          if (state.hideTimer) {
            clearTimeout(state.hideTimer);
            state.hideTimer = null;
          }
          clearSilentAutoHideTimer(state);
          state.autoHiddenForSilence = false;
          if (state.throttleTimer) {
            clearTimeout(state.throttleTimer);
            state.throttleTimer = null;
          }
          if (state.aiRefineTimer) {
            clearTimeout(state.aiRefineTimer);
            state.aiRefineTimer = null;
          }
        }
        if (!root.VieCaptions?.renderYouTubeByTime?.(v) && !root.VieCaptions?.renderVideoSyncedCuesByTime?.(v)) {
          setTimeout(() => {
            if (!isCurrentGen()) return;
            if (!root.VieCaptions?.renderYouTubeByTime?.(v) && !root.VieCaptions?.renderVideoSyncedCuesByTime?.(v)) {
              root.VieCaptions?.resyncActiveCaptions?.(v);
            }
          }, 70);
        }
      }
    };
    window.addEventListener("seeking", handleGlobalSeek, true);
    window.addEventListener("seeked", handleGlobalSeek, true);

    // DOM Observer có bộ lọc & gom lô 120ms để tránh chạy lại khi chính extension cập nhật phụ đề
    let mutationScanTimer = null;
    const OWN_UI_SELECTOR = ".vie-overlay, #vie-selection-bubble, .vie-toad-audio-btn, .vie-quick-sub-toggle, .vie-player-ctrl-btn, .vie-player-ctrl-dock, .vie-player-panel, .vie-sync-toast, #vie-mobile-dock";
    const isOwnUiNode = (node) => {
      const el = node instanceof Element ? node : node?.parentElement;
      return Boolean(el && el.closest(OWN_UI_SELECTOR));
    };
    const observer = new MutationObserver((mutations) => {
      if (!isCurrentGen()) {
        observer.disconnect();
        return;
      }
      const hasExternalMutation = mutations.some((m) => !isOwnUiNode(m.target));
      if (!hasExternalMutation) return;
      if (!mutationScanTimer) {
        mutationScanTimer = setTimeout(() => {
          mutationScanTimer = null;
          if (!isCurrentGen()) return;
          watchVideosLight();
        }, 120);
      }
    });
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }

    // Lắng nghe sự kiện chuyển trang ngầm (SPA) của YouTube để kích hoạt ngay phụ đề và CC
    const isYtHost = () =>
      Boolean(
        root.VieCaptions?.isYouTube?.() ||
          (typeof location !== "undefined" &&
            /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(String(location.hostname || "")))
      );
    const getYtVid = (u) => {
      if (!u) return "";
      try {
        return root.VieCaptions?.extractYouTubeVideoId?.(u) || new URL(u, "https://www.youtube.com").searchParams.get("v") || "";
      } catch {
        return "";
      }
    };
    let lastHandledVid = isYtHost() ? getYtVid(location.href) : "";
    const onYouTubePageChange = () => {
      if (!isCurrentGen()) return;
      if (!isYtHost()) return;
      const curVid = getYtVid(location.href);
      if (curVid && curVid !== lastHandledVid) {
        lastHandledVid = curVid;
        reloadHintVid = "";
        noSubPlayedMs = 0;
        const curVideo = root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();
        root.VieCaptions?.resetForNewVideo?.(curVideo, curVid);
        if (curVideo) {
          root.VieCaptions?.autoEnsureYouTubeCC?.(curVideo);
          root.VieCaptions?.loadYouTubeCues?.(curVideo);
        }
      }
      document.querySelectorAll("video").forEach((v) => {
        root.VieCaptions?.autoEnsureYouTubeCC?.(v);
        root.VieCaptions?.watchVideo?.(v, onCaptionReceived);
      });
      watchVideosLight();
    };

    const onYouTubeNavStart = () => {
      if (!isCurrentGen()) return;
      if (!isYtHost()) return;
      const curVid = getYtVid(location.href);
      lastHandledVid = curVid;
      reloadHintVid = "";
      noSubPlayedMs = 0;
      const curVideo = root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();
      root.VieCaptions?.resetForNewVideo?.(curVideo, curVid);
    };

    window.addEventListener("yt-navigate-start", onYouTubeNavStart);
    document.addEventListener("yt-navigate-start", onYouTubeNavStart);
    window.addEventListener("yt-navigate-finish", onYouTubePageChange);
    document.addEventListener("yt-navigate-finish", onYouTubePageChange);
    window.addEventListener("yt-page-data-updated", onYouTubePageChange);
    window.addEventListener("popstate", onYouTubePageChange);

    // Interval phát hiện URL đổi tức thì ngay cả khi YouTube không bắn event SPA (120ms)
    let lastCheckedUrl = (typeof location !== "undefined" && location.href) ? location.href : "";
    const urlWatchTimer = setInterval(() => {
      if (!isCurrentGen()) {
        clearInterval(urlWatchTimer);
        return;
      }
      if (!isYtHost()) return;
      if (location.href === lastCheckedUrl) return;
      lastCheckedUrl = location.href;
      const curVid = getYtVid(lastCheckedUrl);
      if (curVid && curVid !== lastHandledVid) {
        onYouTubePageChange();
      }
    }, 120);

    // Interval to ensure dynamic SPA video players (YouTube SPA nav, etc.) are always watched
    const rescanTimer = setInterval(() => {
      if (!isCurrentGen()) {
        clearInterval(rescanTimer);
        return;
      }
      watchVideosLight();
    }, 1200);
    startNoSubWatchdog();
    initHotkeys();
    if (typeof chrome !== "undefined" && chrome.runtime?.id) {
      setTimeout(maybeShowGithubUpdateToast, 2800);
    }
  }

  function isEditableHotkeyTarget(e) {
    const rawTarget = (typeof e?.composedPath === "function" && e.composedPath()?.[0]) || e?.target;
    const el = rawTarget && rawTarget.nodeType === 3 ? rawTarget.parentElement : rawTarget;
    if (!el) return false;
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (el.isContentEditable) return true;
    const ceAttr = typeof el.getAttribute === "function" ? el.getAttribute("contenteditable") : null;
    if (ceAttr === "" || ceAttr === "true" || ceAttr === "plaintext-only") return true;
    const role = typeof el.getAttribute === "function" ? el.getAttribute("role") : "";
    if (role === "textbox" || role === "searchbox" || role === "combobox") return true;
    if (
      typeof el.closest === "function" &&
      el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], [role="textbox"]')
    ) {
      return true;
    }
    return false;
  }

  function initHotkeys() {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    window.addEventListener("keydown", (e) => {
      if (!isCurrentGen()) return;
      if (!e.altKey || e.ctrlKey || e.metaKey || settings.hotkeysEnabled === false) return;
      if (isEditableHotkeyTarget(e)) return;

      const k = (e.key || "").toLowerCase();
      const code = e.code || "";
      const activeVideo = root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();

      if (code === "KeyV" || k === "v") {
        e.preventDefault();
        if (settings.enabled === false) {
          settings = { ...settings, enabled: true };
          root.VieStorage?.setSettings?.({ enabled: true });
          if (activeVideo) {
            const st = root.VieCaptions?.getVideoState?.(activeVideo);
            if (st?.subMuted) {
              root.VieCaptions?.toggleQuickSubMute?.(activeVideo);
            } else {
              if (st) st.subMuted = false;
              if (activeVideo._vieOverlay) activeVideo._vieOverlay._subMuted = false;
              root.VieDOM?.applySettingsToDOM?.(settings);
              root.VieCaptions?.syncVideoNativeCcVisibility?.(activeVideo);
              root.VieCaptions?.resyncActiveCaptions?.(activeVideo);
              root.VieCaptions?.showSyncToast?.(activeVideo, "👁️ Đã bật lại phụ đề dịch!");
            }
          } else {
            root.VieDOM?.applySettingsToDOM?.(settings);
          }
          root.ViePlayerToolbar?.syncAll?.(settings);
        } else {
          if (activeVideo && root.VieCaptions?.toggleQuickSubMute) root.VieCaptions.toggleQuickSubMute(activeVideo);
          else if (root.VieStorage?.setSettings) root.VieStorage.setSettings({ enabled: !settings.enabled });
        }
      } else if (code === "KeyD" || k === "d") {
        e.preventDefault();
        const isDualEffective = settings.dualSub !== false && settings.secondaryLang !== "none";
        const nextDual = !isDualEffective;
        const patch = { dualSub: nextDual };
        if (nextDual && settings.secondaryLang === "none") {
          patch.secondaryLang = "orig";
        }
        settings = { ...settings, ...patch };
        root.VieStorage?.setSettings?.(patch);
        root.VieDOM?.applySettingsToDOM?.(settings);
        root.ViePlayerToolbar?.syncAll?.(settings);
        if (activeVideo) {
          root.VieCaptions?.showSyncToast?.(activeVideo, nextDual ? "🔤 Đã bật Song ngữ 2 dòng" : "🇻🇳 Đã chuyển chế độ 1 dòng");
        }
      } else if (code === "KeyT" || k === "t") {
        e.preventDefault();
        root.VieWebpage?.toggle?.();
      } else if (code === "KeyM" || k === "m") {
        e.preventDefault();
        root.VieManga?.forceActivate?.();
      } else if (code === "KeyX" || k === "x") {
        e.preventDefault();
        root.VieManga?.startSnipSelection?.();
      } else if ((code === "KeyS" || k === "s") && activeVideo) {
        e.preventDefault();
        const ov = activeVideo._vieOverlay || root.VieDOM?.getOrCreateOverlay?.(activeVideo, settings);
        root.VieDOM?.triggerVisualSceneOCR?.(activeVideo, ov);
      } else if ((code === "KeyR" || k === "r") && activeVideo) {
        e.preventDefault();
        root.VieCaptions?.loopCurrentCue?.(activeVideo);
      } else if ((code === "KeyL" || k === "l") && activeVideo) {
        e.preventDefault();
        root.VieCaptions?.startVideoAudioCapture?.(activeVideo);
      } else if ((code === "Comma" || e.key === "," || e.key === "<" || e.key === "≤") && activeVideo) {
        e.preventDefault();
        root.VieCaptions?.adjustSubSyncOffset?.(activeVideo, -0.5, e.shiftKey);
      } else if ((code === "Period" || e.key === "." || e.key === ">" || e.key === "≥") && activeVideo) {
        e.preventDefault();
        root.VieCaptions?.adjustSubSyncOffset?.(activeVideo, 0.5, e.shiftKey);
      }
    }, true);
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!isCurrentGen() || !msg?.type) return;
      if (msg.type === "EXPORT_VIDEO_SRT") {
        Promise.resolve(exportBilingualSrt())
          .then(sendResponse)
          .catch((err) => sendResponse({ ok: false, count: 0, error: err?.message || "Lỗi xuất SRT." }));
        return true;
      }
      if (msg.type === "TRIGGER_SCREEN_OCR") {
        const video = root.VieCaptions?.getBestTargetVideo?.() || getBestTargetVideo();
        if (!video) {
          sendResponse({ ok: false, error: "Không tìm thấy video đang phát trên tab này." });
          return false;
        }
        root.VieDOM?.triggerVisualSceneOCR?.(video, video._vieOverlay);
        sendResponse({ ok: true });
        return false;
      }
      if (msg.type === "VIE_COOLDOWN_RECOVERED") {
        handleVideoCooldownRecovered();
        return false;
      }
    });
  }

  root.VieContent = {
    getCurrentSettings: () => settings,
    getCachedTranslation,
    getBestTargetVideo,
    onCaptionReceived,
    renderSubtitles,
    ingestBatchTranslations,
    formatSrtTimestamp,
    buildBilingualSrt,
    exportBilingualSrt,
    ensureMobileFloatingDock,
    handleVideoCooldownRecovered
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(typeof self !== "undefined" ? self : this);

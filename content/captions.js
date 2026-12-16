/**
 * VIE-Translate — Translate Toad AI
 * content/captions.js — Multi-platform video caption observer & YouTube timedtext / lyrics sync
 */

(function (root) {
  "use strict";

  const hadRuntimeId = Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
  const docElForCapGen = typeof document !== "undefined" ? document.documentElement : null;
  let myCaptionsGen = "";
  if (docElForCapGen && typeof docElForCapGen.getAttribute === "function" && typeof docElForCapGen.setAttribute === "function") {
    const nextGen = (Number(docElForCapGen.getAttribute("data-vie-captions-gen")) || 0) + 1;
    myCaptionsGen = String(nextGen);
    docElForCapGen.setAttribute("data-vie-captions-gen", myCaptionsGen);
  }

  function isCaptionsContextAlive() {
    if (hadRuntimeId) {
      try {
        if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) return false;
      } catch {
        return false;
      }
    }
    if (myCaptionsGen && typeof document !== "undefined" && typeof document.documentElement?.getAttribute === "function") {
      const cur = document.documentElement.getAttribute("data-vie-captions-gen");
      if (cur && cur !== myCaptionsGen) return false;
    }
    return true;
  }

  const PLATFORM_CAPTION_CONFIGS = [
    { name: "youtube", hostPattern: /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i, playerSelector: ".html5-video-player", containerSelector: ".ytp-caption-window-container, .caption-window", segmentSelector: ".ytp-caption-segment", isStreaming: true },
    { name: "facebook", hostPattern: /(?:^|\.)(?:facebook\.com|fb\.com|fb\.watch)$/i, playerSelector: "div[data-video-id], div[data-pagelet*='Video'], div[data-visualcompletion='video-renderer'], div.x1y1aw1k", containerSelector: "div[class*='captions'], div[class*='closed-captions'], div[aria-live='polite'], [aria-label*='phụ đề' i], [aria-label*='captions' i]" },
    { name: "messenger", hostPattern: /(?:^|\.)(?:messenger\.com|facebook\.com)$/i, playerSelector: "div[data-visualcompletion='media-vc-image'], div[role='presentation'], div[data-pagelet]", containerSelector: "div[aria-live='polite'], div[class*='captions' i], [aria-label*='captions' i], [aria-label*='phụ đề' i]" },
    { name: "instagram", hostPattern: /(?:^|\.)instagram\.com$/i, playerSelector: "article, div[class*='x1lliihq'], div[role='presentation']", containerSelector: "div[aria-live='polite'], div[class*='caption' i], span[class*='caption' i], [aria-label*='captions' i]" },
    { name: "reddit", playerSelector: "shreddit-player, [data-testid='shreddit-player-wrapper'], [data-testid='post-container']", containerSelector: "[slot='captions'], .shreddit-player-captions, div[class*='caption' i], [aria-label*='captions' i]" },
    { name: "discord", playerSelector: "[class*='videoWrapper'], [class*='mediaAttachmentsContainer'], [class*='embedVideo'], [class*='wrapper_']", containerSelector: "div[class*='captions' i], [class*='subtitle' i], [aria-label*='captions' i]" },
    { name: "telegram", playerSelector: ".media-viewer-aspecter, .ckin__player, .VideoPlayer", containerSelector: ".ckin__captions, div[class*='caption' i], div[class*='subtitle' i], [aria-label*='captions' i]" },
    { name: "tiktok", playerSelector: "div[data-e2e='feed-video'], div[class*='DivVideoContainer'], div[class*='video-player-container']", containerSelector: "div[class*='DivSubtitleWrapper'], div[class*='caption-container'], [data-e2e='subtitle-container']" },
    { name: "twitter", playerSelector: "div[data-testid='videoPlayer'], div[data-testid='videoComponent']", containerSelector: "div[data-testid='captionText']" },
    { name: "videojs", playerSelector: ".video-js", containerSelector: ".vjs-text-track-display", segmentSelector: ".vjs-text-track-cue" },
    { name: "jwplayer", playerSelector: ".jwplayer", containerSelector: ".jw-captions", segmentSelector: ".jw-text-track-cue" },
    { name: "plyr", playerSelector: ".plyr", containerSelector: ".plyr__captions", segmentSelector: ".plyr__caption" },
    { name: "shaka", playerSelector: ".shaka-video-container", containerSelector: ".shaka-text-container", segmentSelector: "span" },
    { name: "udemy", playerSelector: "[data-purpose='video-player'], .video-player--container--23VX7", containerSelector: "[data-purpose='captions-cue-text'], [class*='captions-display--captions-container']" },
    { name: "coursera", playerSelector: ".rc-VideoMiniPlayer, .c-video-player", containerSelector: ".c-video-cue-container" },
    { name: "vimeo", playerSelector: ".player, .vp-player, .vp-video-wrapper", containerSelector: ".vp-captions", segmentSelector: "span" },
    { name: "bilibili", playerSelector: ".bpx-player-video-area, .bilibili-player-video-wrap", containerSelector: ".bpx-player-subtitle-panel-wrap, .bilibili-player-video-subtitle", segmentSelector: ".bpx-player-subtitle-panel-text" },
    { name: "netflix", playerSelector: ".watch-video, .NFPlayer", containerSelector: ".player-timedtext", segmentSelector: ".player-timedtext-text-container" },
    { name: "ted", playerSelector: "[data-testid='video-player']", containerSelector: "[data-testid='player-captions'], .ted-player-captions" },
    { name: "artplayer", playerSelector: ".art-video-player", containerSelector: ".art-subtitle" },
    { name: "dplayer", playerSelector: ".dplayer", containerSelector: ".dplayer-subtitle" },
    { name: "mediaelement", playerSelector: ".mejs__container", containerSelector: ".mejs__captions-layer", segmentSelector: ".mejs__captions-text" },
    { name: "generic", playerSelector: "div, section, article", containerSelector: "[class*='subtitle' i], [class*='caption' i], [aria-label*='subtitle' i], [aria-label*='caption' i]" }
  ];

  const watchedVideos = new WeakSet();
  const watchedTracks = new WeakSet();
  const watchedCaptionContainers = new WeakSet();
  const videoStateMap = new WeakMap();

  const ytCueState = {
    vid: "",
    cues: [],
    isLyrics: false,
    lyricsSearchedTitle: "",
    lyricsDuration: 0,
    refEvents: [],
    sent: new Set(),
    timer: null,
    renderTimer: null,
    watchFetchedVid: "",
    cachedTracksVid: "",
    cachedTracks: null,
    cachedHtmlMeta: null,
    timedtextFailedVid: "",
    timedtextFailCount: 0
  };

  const ytMetaCache = {
    vid: "",
    title: "",
    shortDescription: "",
    duration: 0,
    author: "",
    captionTracks: [],
    at: 0
  };
  const pendingYtMetaRequests = new Map();
  let ytMetaReqCounter = 0;

  const pendingMseRequests = new Map();
  let mseReqCounter = 0;

  function requestYouTubeMetaFromHook(expectedVid = "") {
    if (typeof window === "undefined" || typeof window.postMessage !== "function") {
      return Promise.resolve(null);
    }
    const targetVid = String(expectedVid || extractYouTubeVideoId(typeof location !== "undefined" ? location.href : "") || "");
    if (
      ytMetaCache.at > 0 &&
      Date.now() - ytMetaCache.at < 8000 &&
      (!targetVid || ytMetaCache.vid === targetVid) &&
      (ytMetaCache.captionTracks.length > 0 || ytMetaCache.title)
    ) {
      return Promise.resolve({ ...ytMetaCache });
    }
    const reqId = `ytmeta_${Date.now()}_${++ytMetaReqCounter}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingYtMetaRequests.delete(reqId);
        resolve(
          (!targetVid || ytMetaCache.vid === targetVid) && ytMetaCache.at > 0
            ? { ...ytMetaCache }
            : null
        );
      }, 260);
      pendingYtMetaRequests.set(reqId, { resolve, timer, targetVid });
      try {
        window.postMessage({ type: "VIE_YT_REQUEST_META", vid: targetVid, reqId }, "*");
      } catch {
        clearTimeout(timer);
        pendingYtMetaRequests.delete(reqId);
        resolve(null);
      }
    });
  }

  function warmYouTubeMetaCache(expectedVid = "") {
    if (typeof window === "undefined" || typeof window.postMessage !== "function" || !isYouTube()) return;
    const targetVid = String(expectedVid || extractYouTubeVideoId(typeof location !== "undefined" ? location.href : "") || "");
    if (ytMetaCache.at > 0 && Date.now() - ytMetaCache.at < 2500 && (!targetVid || ytMetaCache.vid === targetVid)) {
      return;
    }
    try {
      window.postMessage({ type: "VIE_YT_REQUEST_META", vid: targetVid }, "*");
    } catch {}
  }

  function getVideoState(video) {
    let state = videoStateMap.get(video);
    if (!state) {
      state = {
        lastCueText: "",
        lastCueIndex: -1,
        lastText: "",
        reqSeq: 0,
        lastRenderedSeq: 0,
        lastFinalRenderedSeq: 0,
        lastSendAt: 0,
        hideTimer: null,
        throttleTimer: null,
        aiRefineTimer: null,
        aiRefinePendingSince: 0,
        onCaptionCallback: null,
        prefetchedTrackCues: new WeakSet(),
        hasReceivedAnySubtitle: false,
        audioCaptureActive: false,
        audioRecorder: null,
        audioLoopTimer: null,
        audioRetryTimer: null,
        capturedSrc: "",
        videoNavKey: "",
        toadBtnEl: null,
        subToggleBtnEl: null,
        syncedCues: [],
        syncedCuesKey: "",
        syncedCuesKeys: new Set(),
        syncedCuesLang: "",
        liveHistoryCues: [],
        currentOrigText: "",
        mediaTranscribeInFlight: false,
        mediaReqToken: 0,
        userWantsAudioCapture: false,
        lastKnownSrc: "",
        lastSrcSetAt: 0,
        lastMediaSubtitleArrivedAt: 0,
        mseFollowupTimer: null,
        mseBufferedEnd: 0,
        msePendingFollowupEnd: 0,
        mseFollowupAttemptAt: 0,
        shownNoKeyToast: false,
        subSyncOffset: 0,
        autoSynced: false,
        autoSyncSource: "",
        hasDetectedAudioOnset: false,
        autoSyncedWithLiveAudio: false,
        activeTrack: null,
        activeCueTiming: null,
        playbackTicker: null,
        activeAutoPauseCueKey: "",
        activeAutoPauseEnd: 0,
        lastAutoPausedCueKey: "",
        hasTimedCueActive: false
      };
      videoStateMap.set(video, state);
    }
    return state;
  }

  function shouldFilterNonSpeechCaptions() {
    const cur = root.VieContent?.getCurrentSettings?.();
    if (cur && typeof cur.filterNonSpeechSubtitles === "boolean") {
      return cur.filterNonSpeechSubtitles;
    }
    const cached = root.VieStorage?.getCachedSettings?.();
    if (cached && typeof cached.filterNonSpeechSubtitles === "boolean") {
      return cached.filterNonSpeechSubtitles;
    }
    return true;
  }

  function normalizeSubtitleText(rawText, enableMultiSpeaker = true) {
    const filterNonSpeech = shouldFilterNonSpeechCaptions();
    const deglue = (t) => t
      .replace(/([a-z]{3,})([A-Z][a-z])/g, "$1 $2")
      .replace(/([a-z]{2,}\.)([A-Z])/g, "$1 $2")
      .replace(/([,!?;:])([A-Za-z])/g, "$1 $2");
    if (root.VieStorage?.formatMultiSpeakerDialogue) {
      return root.VieStorage.formatMultiSpeakerDialogue(rawText, enableMultiSpeaker, filterNonSpeech)
        .split("\n")
        .map((l) => deglue(l).replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join("\n");
    }
    let s = (rawText || "")
      .replace(/\n+/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\{[^}]+\}/g, " ");
    if (filterNonSpeech) {
      s = s
        .replace(
          /[\[(【（]\s*[♪♫♬♩♯*\s]*(?:(?:[a-z\s-]{0,20}\b)?music(?:\s+(?:playing|continues|fades|starts|stops|ends))?|instrumental|bgm|applause|cheering|cheers|laughter|laughing|laughs|chuckles?|giggles?|sighs?|gasps?|coughs?|groans?|silence|inaudible|sound\s+effects?|sfx|nhạc(?:\s+nền|\s+dạo)?|âm\s+nhạc|vỗ\s+tay|tiếng\s+(?:nhạc|vỗ\s+tay|cười)|音楽|拍手|笑い|음악|박수|웃음|音乐|掌声|笑声)[♪♫♬♩♯*\s.,!…]*\s*[\])】）]/giu,
          " "
        )
        .replace(/[\[(【（]\s*[♪♫♬♩♯\s.,…!\-–—~*>|]+\s*[\])】）]/gu, " ");
      if (!/[\p{L}\p{N}]/u.test(s.replace(/\s+/g, " ").trim())) return "";
    }
    return s
      .replace(/([a-z]{3,})([A-Z][a-z])/g, "$1 $2")
      .replace(/([a-z]{2,}\.)([A-Z])/g, "$1 $2")
      .replace(/([,!?;:])([A-Za-z])/g, "$1 $2")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getVideoDescription() {
    const curVid = isYouTube() ? extractYouTubeVideoId(typeof location !== "undefined" ? location.href : "") : "";
    try {
      const pr = window.ytInitialPlayerResponse;
      const d = pr?.videoDetails?.shortDescription;
      if (d && (!pr.videoDetails.videoId || !curVid || pr.videoDetails.videoId === curVid)) return String(d);
    } catch {}
    if (ytMetaCache.shortDescription && (!curVid || !ytMetaCache.vid || ytMetaCache.vid === curVid)) {
      return String(ytMetaCache.shortDescription);
    }
    warmYouTubeMetaCache(curVid);
    try {
      const d = document.querySelector("#description-inner, ytd-text-inline-expander #snippet-text, #description")?.textContent;
      if (d) return d.trim();
    } catch {}
    return "";
  }

  function parseDescriptionSongQuery(desc) {
    const d = String(desc || "");
    if (!d) return "";
    // "Provided to YouTube by X\nTitle · Artist · Album"
    const m = d.match(/Provided to YouTube by[^\n]*\n+\s*([^\n·]+?)\s*·\s*([^\n·]+)/i);
    if (m) return `${m[1].trim()} ${m[2].trim()}`.slice(0, 120);
    const t = d.match(/(?:song|title|track)\s*[:：]\s*([^\n]{2,80})/i);
    const a = d.match(/(?:artist|singer|vocals?|performed by)\s*[:：]\s*([^\n,]{2,60})/i);
    if (t && a) return `${t[1].trim()} ${a[1].trim()}`;
    return "";
  }

  function getVideoContext() {
    const d = getVideoDescription().replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
    return d ? d.slice(0, 160) : "";
  }

  function resetForNewVideo(video, newVid = "") {
    ytCueState.cues = [];
    ytCueState.refEvents = [];
    ytCueState.isLyrics = false;
    ytCueState.lyricsDuration = 0;
    ytCueState.lyricsSearchedTitle = "";
    ytCueState.sent = new Set();
    ytCueState.loading = false;
    ytCueState.attempts = 0;
    ytCueState.ccRetriggeredVid = "";
    ytCueState.watchFetchedVid = "";
    ytCueState.cachedTracksVid = "";
    ytCueState.cachedTracks = null;
    ytCueState.cachedHtmlMeta = null;
    ytCueState.timedtextFailedVid = "";
    ytCueState.timedtextFailCount = 0;
    ytCueState.navToken = (ytCueState.navToken || 0) + 1;
    ytCueState.vid = newVid || "";
    if (ytMetaCache.vid && ytMetaCache.vid !== ytCueState.vid) {
      ytMetaCache.vid = "";
      ytMetaCache.title = "";
      ytMetaCache.shortDescription = "";
      ytMetaCache.duration = 0;
      ytMetaCache.author = "";
      ytMetaCache.captionTracks = [];
      ytMetaCache.at = 0;
    }
    if (newVid) warmYouTubeMetaCache(newVid);
    const vids = new Set(video ? [video] : []);
    if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
      document.querySelectorAll("video").forEach((v) => vids.add(v));
    }
    vids.forEach((v) => {
      v._vieLoopA = null;
      v._vieLoopB = null;
      v._vieLastAutoPauseOrig = "";
      const loopBtn = v._vieOverlay?.querySelector?.(".vie-learn-loop-btn");
      if (loopBtn) {
        loopBtn.classList?.remove?.("active");
        loopBtn.textContent = "🔁 Lặp A-B";
      }
      const st = getVideoState(v);
      if (st.audioCaptureActive && !st.userWantsAudioCapture) stopVideoAudioCapture(v, false);
      st.lastCueText = "";
      st.lastText = "";
      st.currentOrigText = "";
      st.reqSeq++;
      st.lastRenderedSeq = st.reqSeq;
      st.lastFinalRenderedSeq = st.reqSeq;
      st.aiRefinePendingSince = 0;
      st.hasReceivedAnySubtitle = false;
      st.syncedCues = [];
      st.syncedCuesKey = "";
      st.syncedCuesKeys = new Set();
      st.syncedCuesLang = "";
      st.liveHistoryCues = [];
      st.mediaTranscribeInFlight = false;
      st.mediaReqToken = (st.mediaReqToken || 0) + 1;
      st.mseBufferedEnd = 0;
      st.msePendingFollowupEnd = 0;
      st.mseFollowupAttemptAt = 0;
      st.subSyncOffset = 0;
      st.autoSynced = false;
      st.autoSyncSource = "";
      st.activeAutoPauseCueKey = "";
      st.activeAutoPauseEnd = 0;
      st.lastAutoPausedCueKey = "";
      st.activeCueTiming = null;
      st.hasTimedCueActive = false;
      if (st.mseFollowupTimer) { clearTimeout(st.mseFollowupTimer); st.mseFollowupTimer = null; }
      if (st.hideTimer) { clearTimeout(st.hideTimer); st.hideTimer = null; }
      if (st.silentAutoHideTimer) { clearTimeout(st.silentAutoHideTimer); st.silentAutoHideTimer = null; }
      st.autoHiddenForSilence = false;
      if (st.throttleTimer) { clearTimeout(st.throttleTimer); st.throttleTimer = null; }
      if (st.aiRefineTimer) { clearTimeout(st.aiRefineTimer); st.aiRefineTimer = null; }
      if (v._vieOverlay) {
        const vVi = v._vieOverlay.querySelector?.(".vie-vi");
        const vOrig = v._vieOverlay.querySelector?.(".vie-orig");
        if (vVi?.dataset) delete vVi.dataset.rawText;
        if (vOrig?.dataset) delete vOrig.dataset.rawText;
      }
      try { root.VieDOM?.closeDictAndCoach?.(v, false); } catch {}
      try { root.VieDOM?.hideOverlay(v); } catch {}
    });
    if (!vids.size) {
      try { root.VieDOM?.closeDictAndCoach?.(null, false); } catch {}
    }
    if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
      document.querySelectorAll(".vie-overlay").forEach((ov) => {
        const viEl = ov.querySelector(".vie-vi");
        const origEl = ov.querySelector(".vie-orig");
        if (viEl) {
          viEl.textContent = "";
          if (viEl.dataset) delete viEl.dataset.rawText;
        }
        if (origEl) {
          origEl.textContent = "";
          if (origEl.dataset) delete origEl.dataset.rawText;
        }
        ov._isDictPinned = false;
        ov.classList.remove("vie-dict-open");
        ov.classList.add("vie-hidden");
      });
    }
  }

  function extractYouTubeVideoId(href = "") {
    const raw = String(href || (typeof location !== "undefined" ? location.href : "") || "");
    if (!raw) return "";
    try {
      const u = new URL(raw, "https://www.youtube.com");
      const v = u.searchParams.get("v");
      if (v) return v;
      const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?&#]+)/i);
      if (m && m[1]) return m[1];
    } catch {
      const m = raw.match(/[?&]v=([^&#]+)|\/(?:shorts|embed|live)\/([^/?&#]+)/i);
      if (m) return m[1] || m[2] || "";
    }
    return "";
  }

  function getVideoViewportScore(v) {
    try {
      const r = typeof v?.getBoundingClientRect === "function" ? v.getBoundingClientRect() : null;
      if (!r || r.width <= 0 || r.height <= 0) return 0;
      const vw = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 1920;
      const vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 1080;
      const left = r.left ?? 0;
      const top = r.top ?? 0;
      const right = r.right ?? left + r.width;
      const bottom = r.bottom ?? top + r.height;
      const visW = Math.max(0, Math.min(right, vw) - Math.max(left, 0));
      const visH = Math.max(0, Math.min(bottom, vh) - Math.max(top, 0));
      const visArea = visW * visH;
      return visArea > 0 ? visArea : r.width * r.height * 0.05;
    } catch {
      return 0;
    }
  }

  function getBestTargetVideo() {
    if (typeof document === "undefined") return null;
    const allVideos = Array.from(document.querySelectorAll?.("video") || []).filter(
      (v) => v && v.isConnected !== false && !root.VieDOM?.isDecorativeOrTinyVideo?.(v)
    );
    if (!allVideos.length) {
      return document.querySelector?.("video.html5-main-video") || document.querySelector?.("video") || null;
    }

    const playing = allVideos.filter((v) => !v.paused && !v.ended);
    if (playing.length === 1) return playing[0];
    if (playing.length > 1) {
      return playing.sort((a, b) => getVideoViewportScore(b) - getVideoViewportScore(a))[0];
    }

    const ytMains = allVideos.filter(
      (v) => v.classList?.contains?.("html5-main-video") || v.matches?.("video.html5-main-video")
    );
    if (ytMains.length === 1) return ytMains[0];
    if (ytMains.length > 1) {
      return ytMains.sort((a, b) => getVideoViewportScore(b) - getVideoViewportScore(a))[0];
    }

    return allVideos.sort((a, b) => getVideoViewportScore(b) - getVideoViewportScore(a))[0];
  }

  function getActiveVideo(fallback) {
    if (fallback && fallback.isConnected && !fallback.paused && !fallback.ended) {
      return fallback;
    }
    const best = getBestTargetVideo();
    if (best) return best;
    if (fallback && fallback.isConnected) return fallback;
    if (typeof document === "undefined") return fallback;
    return document.querySelector?.("video.html5-main-video") || document.querySelector?.("video") || fallback;
  }

  function getVideoTitle(expectedVid = "") {
    if (!expectedVid && typeof location !== "undefined" && isYouTube()) {
      expectedVid = extractYouTubeVideoId(location.href);
    }
    try {
      const mp = document.getElementById("movie_player");
      const pr = mp?.getPlayerResponse ? mp.getPlayerResponse() : null;
      if (pr?.videoDetails?.title && (!expectedVid || pr.videoDetails.videoId === expectedVid)) {
        return pr.videoDetails.title.trim().slice(0, 140);
      }
    } catch {}
    try {
      const pr = window.ytInitialPlayerResponse;
      if (pr?.videoDetails?.title && (!expectedVid || pr.videoDetails.videoId === expectedVid)) {
        return pr.videoDetails.title.trim().slice(0, 140);
      }
    } catch {}
    if (ytMetaCache.title && (!expectedVid || !ytMetaCache.vid || ytMetaCache.vid === expectedVid)) {
      return String(ytMetaCache.title).trim().slice(0, 140);
    }
    if (isYouTube() && expectedVid) {
      warmYouTubeMetaCache(expectedVid);
    }
    const isShorts = typeof location !== "undefined" && String(location.pathname || "").startsWith("/shorts/");
    const ytTitle =
      (isShorts
        ? document.querySelector("ytd-reel-video-renderer[is-active] h2, ytd-reel-video-renderer[is-active] #title, .reel-video-in-sequence[is-active] h2")?.textContent
        : "") ||
      document.querySelector("h1.ytd-watch-metadata yt-formatted-string")?.textContent ||
      document.querySelector(".ytp-title-link")?.textContent ||
      (!isShorts ? document.querySelector("h1")?.textContent : "");
    if (ytTitle && ytTitle.trim()) return ytTitle.trim().slice(0, 140);
    return String(document.title || "").replace(/\s*-\s*YouTube$/i, "").trim().slice(0, 140);
  }

  function getChannelName() {
    const ch =
      document.querySelector("ytd-watch-metadata #channel-name a")?.textContent ||
      document.querySelector(".ytd-channel-name a")?.textContent ||
      document.querySelector("[itemprop='author'] [itemprop='name']")?.getAttribute("content") ||
      "";
    return (ch || "").trim().slice(0, 80);
  }

  function looksLikeMusicVideo(title, html = "", duration = 0) {
    if (html && (html.includes('"category":"Music"') || html.includes('"musicVideoType"'))) return true;
    const t = (title || "").toLowerCase();
    if (/\b(mv|m\/v|official\s*(music\s*)?video|lyrics?|lyric\s*video|official\s*audio|visualizer|soundtrack|remix|karaoke|acoustic|vevo)\b/i.test(t)) {
      return true;
    }
    if (/\b(ft\.?|feat\.?|prod\s*by|cover\s*by)\b/i.test(t)) {
      return true;
    }
    if (duration >= 90 && duration <= 450) {
      if (/^[^\-]+?\s+[-–—]\s+[^\-]+?$/i.test(title || "")) {
        const isNonMusic = /\b(vlog|camping|solo|survival|review|unboxing|tutorial|guide|course|lecture|podcast|news|interview|reaction|gameplay|walkthrough|episode|part\s*\d|vs\.?|how\s*to|diy|asmr)\b/i.test(t);
        if (!isNonMusic) return true;
      }
    }
    return false;
  }

  function isIncompleteClause(text) {
    if (!text) return false;
    const trimmed = text.trim();
    if (!trimmed) return false;
    if (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(trimmed)) {
      if (/[.?!…。？！…」』♪]$/.test(trimmed)) return false;
      return /(?:[、，]|が|を|に|で|と|から|けど|けれど|ので|のに|て|たり|ながら)$/.test(trimmed);
    }
    if (/[.?!…”♪]$/.test(trimmed)) return false;
    if (/[,—–-]$/.test(trimmed)) return true;
    if (/\b(to|with|of|for|at|from|by|in|on|about|into|through|and|or|but|because|although|that|which|who|if|so|when|while|as|like|than|the|a|an|my|your|his|her|its|our|their|is|are|was|were|be|been|being)\s*$/i.test(trimmed)) {
      return true;
    }
    const words = trimmed.split(/\s+/);
    return words.length <= 2;
  }

  function findCueIndexAtTime(cues, timeSec) {
    if (!Array.isArray(cues) || !cues.length) return -1;
    const t = Math.max(0, Number(timeSec) || 0);
    let lo = 0, hi = cues.length - 1, idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid].start <= t) {
        idx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return idx;
  }

  function looksLikeFragmentedEvents(events) {
    if (!Array.isArray(events) || events.length < 4) return false;
    let noEndPunct = 0;
    let totalLen = 0;
    let count = 0;
    for (const ev of events) {
      const t = normalizeSubtitleText(ev?.text || "");
      if (!t) continue;
      count++;
      totalLen += t.length;
      if (!/[.?!…。？！♪]$/.test(t)) noEndPunct++;
    }
    if (count < 4) return false;
    const frac = noEndPunct / count;
    const avgLen = totalLen / count;
    return frac >= 0.5 || (avgLen < 48 && frac >= 0.4);
  }

  function mergeEventsIntoSentences(events) {
    if (!Array.isArray(events) || !events.length) return [];
    const sorted = events.slice().sort((a, b) => (Number(a?.start) || 0) - (Number(b?.start) || 0));
    const out = [];
    const noiseBoundaries = [];
    let cur = null;
    const flush = () => {
      if (cur) out.push(cur);
      cur = null;
    };
    let lastRawClean = "";
    let lastRawStart = -999;
    for (const ev of sorted) {
      const evStart = Math.max(0, Number(ev?.start) || 0);
      const evEnd = Number(ev?.end) > evStart ? Number(ev.end) : evStart + 2.0;
      const rawEvText = String(ev?.text || "").trim();
      const startsNewSpeaker = /^([-–—]|>>)/.test(rawEvText);
      const cleanEvText = normalizeSubtitleText(rawEvText, false).replace(/^>>+\s*/, "").trim();
      if (!cleanEvText) {
        // Khi có nhãn [Music]/[Applause]/... xen vào, cắt mốc kết thúc của câu trước đúng 1:1 tại evStart
        noiseBoundaries.push(evStart);
        if (cur && evStart > cur.start) {
          cur.end = Math.min(cur.end, Math.max(cur.start + 0.45, evStart));
          flush();
        }
        continue;
      }
      if (cleanEvText === lastRawClean && Math.abs(evStart - lastRawStart) < 0.3) continue;
      lastRawClean = cleanEvText;
      lastRawStart = evStart;

      if (cur) {
        const gap = evStart - cur.end;
        const elapsedSinceStart = evStart - cur.start;
        const tooLong = cur.text.length >= 85 || evEnd - cur.start > 6.5;
        const trimmedCur = cur.text.trim();
        const isAbbrev = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sen|Rep|Jr|Sr|St|vs|etc|Inc|Ltd|U\.S)\.$/.test(trimmedCur);
        const endsSentence = !isAbbrev && /[.?!…。？！…”♪]$/.test(trimmedCur);
        const incomplete = isIncompleteClause(cur.text);
        const curHasMultiSpeaker = cur.text.includes("\n-");

        if (startsNewSpeaker) {
          if (!curHasMultiSpeaker && gap <= 0.6 && elapsedSinceStart <= 1.2 && cur.text.length + cleanEvText.length < 90) {
            const line1Base = cur.text.replace(/^>>+\s*/, "").trim();
            const line1 = line1Base.startsWith("-") ? line1Base : `- ${line1Base}`;
            const line2 = cleanEvText.startsWith("-") ? cleanEvText : `- ${cleanEvText}`;
            cur.text = `${line1}\n${line2}`;
            cur.end = Math.max(cur.end, evEnd);
            flush();
            continue;
          } else {
            flush();
          }
        } else if (
          tooLong ||
          (endsSentence && (gap > 0.4 || (trimmedCur.length >= 22 && elapsedSinceStart >= 1.0))) ||
          (!incomplete && gap > 0.8) ||
          gap > 1.4
        ) {
          flush();
        }
      }
      if (!cur) {
        cur = { start: evStart, end: evEnd, text: cleanEvText };
      } else {
        cur.text = `${cur.text} ${cleanEvText}`;
        cur.end = Math.max(cur.end, evEnd);
      }
    }
    flush();
    for (let i = 0; i < out.length; i++) {
      const next = out[i + 1];
      let endTime = Math.max(out[i].start + 0.45, out[i].end);
      for (const nb of noiseBoundaries) {
        if (nb > out[i].start + 0.45 && nb < endTime) {
          endTime = nb;
          break;
        }
      }
      out[i].end = next ? Math.min(endTime, next.start) : endTime;
    }
    return out;
  }

  function extractYouTubeMetaFromHtml(html) {
    if (!html) return { title: "", author: "", duration: 0 };
    let title = "", author = "", duration = 0;
    try {
      const detailsMatch = html.match(/"videoDetails":\{([\s\S]{1,1200}?)\}/);
      const block = detailsMatch ? detailsMatch[1] : html;
      const titleMatch = block.match(/"title":"((?:[^"\\]|\\.)*)"/);
      const authorMatch = block.match(/"author":"((?:[^"\\]|\\.)*)"/);
      const lenMatch = block.match(/"lengthSeconds":"(\d+)"/);
      if (titleMatch) title = JSON.parse(`"${titleMatch[1]}"`);
      if (authorMatch) author = JSON.parse(`"${authorMatch[1]}"`);
      if (lenMatch) duration = parseInt(lenMatch[1], 10) || 0;
    } catch {}
    return { title: title.trim(), author: author.trim(), duration };
  }

  function extractWordTokens(text) {
    return (text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 2);
  }

  function correlateCuesWithReferenceTracks(lyricsCues, refEvents) {
    if (!Array.isArray(lyricsCues) || !Array.isArray(refEvents)) return null;
    if (lyricsCues.length < 3 || refEvents.length < 3) return null;

    const deltas = [];
    for (const lCue of lyricsCues.slice(0, 35)) {
      const lTokens = extractWordTokens(lCue.text);
      if (lTokens.length < 2) continue;

      let bestMatch = null;
      let bestScore = 0;

      for (const rEvent of refEvents) {
        const timeDiff = rEvent.start - lCue.start;
        if (timeDiff < -30 || timeDiff > 120) continue;

        const rTokens = extractWordTokens(rEvent.text);
        if (!rTokens.length) continue;

        let common = 0;
        for (const tok of lTokens) {
          if (rTokens.includes(tok)) common++;
        }
        const score = common / Math.max(lTokens.length, rTokens.length);
        if (common >= 2 && score > bestScore && score >= 0.42) {
          bestScore = score;
          bestMatch = rEvent;
        }
      }

      if (bestMatch) {
        const delta = Math.round((bestMatch.start - lCue.start) * 10) / 10;
        deltas.push(delta);
      }
    }

    if (deltas.length < 2) return null;
    deltas.sort((a, b) => a - b);
    return deltas[Math.floor(deltas.length / 2)];
  }

  function detectAudioOnsetForVideo(video, onOnsetDetected) {
    const state = getVideoState(video);
    if (state.hasDetectedAudioOnset) return;
    const captureFn = video.captureStream || video.mozCaptureStream;
    if (typeof captureFn !== "function") return;

    try {
      const stream = captureFn.call(video);
      const audioTracks = stream.getAudioTracks().filter((t) => t.readyState !== "ended");
      if (!audioTracks.length) return;

      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;
      const audioCtx = new AudioCtxClass();
      const source = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      let count = 0;

      const checkTimer = setInterval(() => {
        count++;
        if (state.hasDetectedAudioOnset || video.paused || video.ended || count > 120) {
          clearInterval(checkTimer);
          try { audioCtx.close(); } catch {}
          return;
        }

        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
        const avg = sum / bufferLength;

        if (avg > 14 && video.currentTime >= 0.5) {
          state.hasDetectedAudioOnset = true;
          clearInterval(checkTimer);
          try { audioCtx.close(); } catch {}
          if (typeof onOnsetDetected === "function") {
            onOnsetDetected(video.currentTime);
          }
        }
      }, 150);
    } catch {}
  }

  function correlateLiveAudioWithCues(video, origText, audioTime) {
    const state = getVideoState(video);
    if (state.autoSyncedWithLiveAudio) return;
    const cues = ytCueState.cues;
    if (!Array.isArray(cues) || cues.length < 3) return;

    const speechTokens = extractWordTokens(origText);
    if (speechTokens.length < 2) return;

    let bestCue = null;
    let bestScore = 0;
    // BẮT BUỘC chỉ tìm trong vùng phụ đề gần thời điểm phát hiện tại [audioTime - 8s, audioTime + 8s]
    // Tuyệt đối không quét cả video 4-5 phút vì từ ngữ thông thường ("I", "you", "know", "yeah")
    // sẽ ăn khớp với câu ở phút thứ 1 làm lệch sub hàng trăm giây và đứng hình sub!
    for (const c of cues) {
      if (Math.abs(c.start - audioTime) > 8.0) continue;
      const cueTokens = extractWordTokens(c.text);
      if (!cueTokens.length) continue;
      let common = 0;
      for (const tok of speechTokens) {
        if (cueTokens.includes(tok)) common++;
      }
      const score = common / Math.max(speechTokens.length, cueTokens.length);
      if (common >= 2 && score > bestScore && score >= 0.5) {
        bestScore = score;
        bestCue = c;
      }
    }

    if (bestCue && bestScore >= 0.5) {
      const delta = Math.round((audioTime - bestCue.start) * 10) / 10;
      if (Math.abs(delta) <= 5.0) {
        state.subSyncOffset = delta;
        state.autoSynced = true;
        state.autoSyncedWithLiveAudio = true;
        state.lastCueText = "";
        state.lastText = "";
        updateOverlaySyncUI(video);
        renderYouTubeByTime(video);
        showSyncToast(video, `🎯 Đã tự khớp phụ đề (${delta >= 0 ? "+" : ""}${delta}s) theo giọng thực tế!`);
      }
    }
  }

  function getScopedVideoOverlay(video) {
    if (!video) return null;
    if (video._vieOverlay) return video._vieOverlay;
    const container = root.VieDOM?.getContainer?.(video);
    return container?.querySelector?.(":scope > .vie-overlay") || null;
  }

  function updateOverlaySyncUI(video) {
    const overlay = getScopedVideoOverlay(video);
    if (!overlay) return;
    const state = getVideoState(video);
    const syncValEl = overlay.querySelector(".vie-sync-val");
    const resetBtn = overlay.querySelector(".vie-sync-reset");
    if (!syncValEl) return;

    const offset = state.subSyncOffset || 0;
    const offsetStr = `${offset > 0 ? "+" : ""}${offset.toFixed(1)}s`;
    if (state.autoSynced) {
      syncValEl.innerHTML = `${offsetStr} <span class="vie-sync-auto-tag" title="Đã tự động căn khớp theo âm thanh thực tế">Tự khớp ✨</span>`;
    } else {
      syncValEl.textContent = offsetStr;
    }

    if (resetBtn) {
      resetBtn.style.display = Math.abs(offset) > 0.05 ? "inline-flex" : "none";
    }
  }

  function showSyncToast(video, msg) {
    if (!msg) return;
    const overlay = getScopedVideoOverlay(video);
    const tipEl = overlay?.querySelector?.(".vie-learn-tip");
    if (tipEl) {
      if (!tipEl._defaultTip) tipEl._defaultTip = tipEl.textContent;
      tipEl.textContent = msg;
      if (tipEl.style) {
        tipEl.style.color = "#fef08a";
        tipEl.style.fontWeight = "600";
      }
      if (tipEl._tipTimer) clearTimeout(tipEl._tipTimer);
      tipEl._tipTimer = setTimeout(() => {
        tipEl.textContent = tipEl._defaultTip || "💡 Bấm từ bất kỳ để tra từ điển";
        if (tipEl.style) {
          tipEl.style.color = "";
          tipEl.style.fontWeight = "";
        }
      }, 3000);
    }

    if (typeof document === "undefined" || typeof document.createElement !== "function") return;
    const host =
      (video && root.VieDOM?.getContainer?.(video)) ||
      video?.parentElement ||
      document.body;
    if (!host || typeof host.appendChild !== "function") return;

    try {
      if (host !== document.body && typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
        if (window.getComputedStyle(host)?.position === "static" && host.style) {
          host.style.position = "relative";
        }
      }
    } catch {}

    let toastEl =
      (video && video._vieSyncToastEl && video._vieSyncToastEl.parentElement === host ? video._vieSyncToastEl : null) ||
      (typeof host.querySelector === "function"
        ? host.querySelector(":scope > .vie-sync-toast") || host.querySelector(".vie-sync-toast")
        : null);

    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "vie-sync-toast";
      if (typeof toastEl.setAttribute === "function") {
        toastEl.setAttribute("aria-live", "polite");
      }
      if (toastEl.style) {
        Object.assign(toastEl.style, {
          position: host === document.body ? "fixed" : "absolute",
          top: "14px",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: "2147483647",
          padding: "6px 14px",
          borderRadius: "999px",
          background: "rgba(11, 17, 32, 0.9)",
          border: "1px solid rgba(251, 191, 36, 0.65)",
          boxShadow: "0 6px 18px rgba(0, 0, 0, 0.45)",
          color: "#fef08a",
          fontFamily: '"Segoe UI", Roboto, Arial, sans-serif',
          fontSize: "12.5px",
          fontWeight: "600",
          lineHeight: "1.35",
          maxWidth: "88%",
          textAlign: "center",
          pointerEvents: "none",
          backdropFilter: "blur(8px)",
          transition: "opacity 0.22s ease, transform 0.22s ease",
          opacity: "0"
        });
      }
      host.appendChild(toastEl);
      if (video) video._vieSyncToastEl = toastEl;
    }

    toastEl.textContent = msg;
    if (toastEl.style) {
      toastEl.style.opacity = "1";
      toastEl.style.transform = "translateX(-50%) translateY(0)";
    }
    if (toastEl._hideTimer) clearTimeout(toastEl._hideTimer);
    if (toastEl._removeTimer) clearTimeout(toastEl._removeTimer);
    toastEl._hideTimer = setTimeout(() => {
      if (toastEl.style) {
        toastEl.style.opacity = "0";
        toastEl.style.transform = "translateX(-50%) translateY(-4px)";
      }
      toastEl._removeTimer = setTimeout(() => {
        try { toastEl.remove?.(); } catch {}
        if (video && video._vieSyncToastEl === toastEl) video._vieSyncToastEl = null;
      }, 240);
    }, 1800);
  }

  function adjustSubSyncOffset(video, step, isShift = false) {
    const state = getVideoState(video);
    const actualStep = isShift ? step * 2 : step;
    state.subSyncOffset = Math.round(((state.subSyncOffset || 0) + actualStep) * 10) / 10;
    state.autoSynced = false;
    state.lastText = "";
    updateOverlaySyncUI(video);
    if (!renderYouTubeByTime(video)) renderVideoSyncedCuesByTime(video);
    showSyncToast(video, `⏱️ Độ lệch: ${state.subSyncOffset > 0 ? "+" : ""}${state.subSyncOffset}s`);
  }

  function resetSubSyncOffset(video) {
    const state = getVideoState(video);
    state.subSyncOffset = 0;
    state.autoSynced = false;
    state.lastText = "";
    updateOverlaySyncUI(video);
    if (!renderYouTubeByTime(video)) renderVideoSyncedCuesByTime(video);
    showSyncToast(video, "↺ Đã đặt lại độ lệch về 0s");
  }

  function autoAlignSubtitleWithAudio(video) {
    const state = getVideoState(video);
    showSyncToast(video, "🎯 Đang tự động đối chiếu âm thanh & phụ đề...");

    // 1. So khớp token giữa lời bài hát/phụ đề với track phụ đề gốc YouTube (ASR/Manual)
    if (ytCueState.refEvents && ytCueState.refEvents.length >= 3 && ytCueState.cues.length >= 3) {
      const delta = correlateCuesWithReferenceTracks(ytCueState.cues, ytCueState.refEvents);
      if (delta !== null && Math.abs(delta) <= 6.0) {
        state.subSyncOffset = delta;
        state.autoSynced = true;
        state.autoSyncSource = "refTrack";
        state.lastCueText = "";
        state.lastText = "";
        updateOverlaySyncUI(video);
        if (!renderYouTubeByTime(video)) renderVideoSyncedCuesByTime(video);
        showSyncToast(video, `🎯 Tự căn khớp ${delta >= 0 ? "+" : ""}${delta}s theo phụ đề gốc!`);
        return;
      }
    }

    // 2. Nếu đã có độ lệch cũ bị lệch hoặc người dùng muốn căn lại chuẩn:
    // Đặt lại về 0.0s chuẩn mượt mà để tránh đứng hình phụ đề
    if (Math.abs(state.subSyncOffset) > 0) {
      state.subSyncOffset = 0;
      state.autoSynced = false;
      state.autoSyncSource = "";
      state.lastCueText = "";
      state.lastText = "";
      updateOverlaySyncUI(video);
      if (!renderYouTubeByTime(video)) renderVideoSyncedCuesByTime(video);
      showSyncToast(video, "↺ Đã đặt lại nhịp chuẩn gốc (0.0s) mượt mà!");
      return;
    }

    showSyncToast(video, "✨ Phụ đề đang khớp chuẩn theo thời gian thực (0.0s)");
  }

  async function tryLoadSongLyricsForVideo(video, expectedVid = "", metaOverride = null, refEventsOverride = null) {
    return new Promise((resolve) => {
      if (!expectedVid && isYouTube()) {
        expectedVid = extractYouTubeVideoId(location.href);
      }
      if (!expectedVid || (ytCueState.vid && ytCueState.vid !== expectedVid)) {
        return resolve(false);
      }
      const token = ytCueState.navToken || 0;

      const title = (metaOverride?.title || getVideoTitle(expectedVid) || "").trim();
      if (!title || title.length < 3) return resolve(false);

      const duration = metaOverride?.duration || (Number.isFinite(video?.duration) ? video.duration : 0);
      const channelName = (metaOverride?.author || getChannelName() || "").trim();

      chrome.runtime.sendMessage({
        type: "SEARCH_SONG_LYRICS",
        videoTitle: title,
        channelName,
        duration,
        descQuery: parseDescriptionSongQuery(getVideoDescription())
      }, (res) => {
        if (chrome.runtime.lastError || !res?.found) return resolve(false);
        if (ytCueState.navToken !== token || (ytCueState.vid && ytCueState.vid !== expectedVid)) {
          return resolve(false);
        }

        if (res.synced && Array.isArray(res.cues) && res.cues.length >= 4) {
          ytCueState.cues = res.cues;
          ytCueState.isLyrics = true;
          ytCueState.lyricsDuration = res.duration || 0;
          ytCueState.sent.clear();
          const st = getVideoState(video);
          st.hasReceivedAnySubtitle = true;
          if (st.audioCaptureActive) stopVideoAudioCapture(video, false);

          const refEvents = refEventsOverride || ytCueState.refEvents || [];
          if (refEvents.length >= 3) {
            const autoOffset = correlateCuesWithReferenceTracks(res.cues, refEvents);
            if (autoOffset !== null && Math.abs(autoOffset) >= 0.3) {
              st.subSyncOffset = autoOffset;
              st.autoSynced = true;
              st.autoSyncSource = "refTrack";
              updateOverlaySyncUI(video);
              showSyncToast(video, `🎯 Đã tự động căn khớp ${autoOffset > 0 ? "+" : ""}${autoOffset}s theo bài hát!`);
            }
          } else {
            detectAudioOnsetForVideo(video, (onset) => {
              if (onset > 1.5 && (!st.subSyncOffset || Math.abs(st.subSyncOffset) < 0.5)) {
                const firstCueStart = res.cues[0]?.start || 0;
                if (onset > firstCueStart) {
                  const onsetDelta = Math.round((onset - firstCueStart) * 10) / 10;
                  if (onsetDelta > 1.0 && onsetDelta < 40) {
                    st.subSyncOffset = onsetDelta;
                    st.autoSynced = true;
                    st.autoSyncSource = "audioOnset";
                    updateOverlaySyncUI(video);
                    renderYouTubeByTime(video);
                    showSyncToast(video, `🎯 Đã tự khớp +${onsetDelta}s theo tiếng nhạc thực tế!`);
                  }
                }
              }
            });
          }

          // Tiền dịch trước các câu gần thời điểm phát hiện tại để người xem có phụ đề ngay khi nhạc chạy
          const curIdx = Math.max(0, findCueIndexAtTime(res.cues, video?.currentTime || 0));
          prefetchUpcomingCues(res.cues, curIdx, 10, true);

          updateOverlaySyncUI(video);
          renderYouTubeByTime(video);
          resolve(true);
          return;
        }
        resolve(false);
      });
    });
  }

  function prefetchUpcomingCues(cues, startIdx = 0, batchSize = 10, force = false) {
    if (!Array.isArray(cues) || !cues.length) return;
    const sIdx = Math.max(0, startIdx);
    if (sIdx >= cues.length) return;

    const windowCues = cues.slice(sIdx, sIdx + Math.max(batchSize, 10));
    const immediateMissing = cues.slice(sIdx, sIdx + 2).some((c) => {
      const t = (c?.text || "").trim();
      return t && !c?.vi && !ytCueState.sent.has(t);
    });

    let nonEmptyInWindow = 0;
    let alreadySentInWindow = 0;
    for (const c of windowCues) {
      const t = (c?.text || "").trim();
      if (!t) continue;
      nonEmptyInWindow++;
      if (c?.vi || ytCueState.sent.has(t)) alreadySentInWindow++;
    }
    const minWatermark = Math.min(4, nonEmptyInWindow);

    if (!force && !immediateMissing && alreadySentInWindow >= minWatermark) {
      return;
    }

    const scanSlice = cues.slice(sIdx, sIdx + batchSize + 4);
    const toSend = [];
    for (const c of scanSlice) {
      const t = (c?.text || "").trim();
      if (t && !c?.vi && !ytCueState.sent.has(t)) {
        ytCueState.sent.add(t);
        toSend.push(t);
        if (toSend.length >= batchSize) break;
      }
    }
    if (!toSend.length) return;

    const token = ytCueState.navToken || 0;
    chrome.runtime.sendMessage(
      {
        type: "TRANSLATE_BATCH",
        texts: toSend,
        videoTitle: getVideoTitle(),
        videoContext: getVideoContext()
      },
      (res) => {
        if ((ytCueState.navToken || 0) !== token) return;
        if (chrome.runtime.lastError || !res?.results) {
          for (const t of toSend) ytCueState.sent.delete(t);
          return;
        }
        root.VieContent?.ingestBatchTranslations?.(res.results, res.sub2Results || {});
      }
    );
  }

  let lastCcAutoClickAt = 0;
  function autoEnsureYouTubeCC(video) {
    if (!isYouTube()) return;
    const curSettings = root.VieContent?.getCurrentSettings?.();
    if (curSettings && curSettings.enabled === false) return;
    const st = video ? getVideoState(video) : null;
    if (st?.subMuted) return;
    if (ytCueState.cues.length > 0) return;
    const now = Date.now();
    if (now - lastCcAutoClickAt < 1800) return;
    const ccBtn = document.querySelector(".ytp-subtitles-button");
    if (!ccBtn || ccBtn.style.display === "none" || ccBtn.hasAttribute("disabled")) return;
    if (ccBtn.getAttribute("aria-pressed") === "false") {
      lastCcAutoClickAt = now;
      try {
        ccBtn.click();
      } catch {}
    }
  }

  function getYouTubePlayerCaptionTracks(expectedVid = "") {
    if (!expectedVid && typeof location !== "undefined" && isYouTube()) {
      expectedVid = extractYouTubeVideoId(location.href);
    }
    try {
      const mp = document.getElementById("movie_player");
      const pr = mp?.getPlayerResponse ? mp.getPlayerResponse() : null;
      if (pr?.videoDetails?.videoId && expectedVid && pr.videoDetails.videoId !== expectedVid) {
        // Stale playerResponse from previous video!
      } else {
        const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
        if (Array.isArray(tracks) && tracks.length > 0) return tracks;
      }
    } catch {}
    try {
      const pr = window.ytInitialPlayerResponse;
      if (pr?.videoDetails?.videoId && expectedVid && pr.videoDetails.videoId !== expectedVid) {
        // Stale ytInitialPlayerResponse from initial video!
      } else {
        const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
        if (Array.isArray(tracks) && tracks.length > 0) return tracks;
      }
    } catch {}
    if (
      Array.isArray(ytMetaCache.captionTracks) &&
      ytMetaCache.captionTracks.length > 0 &&
      (!expectedVid || !ytMetaCache.vid || ytMetaCache.vid === expectedVid)
    ) {
      return ytMetaCache.captionTracks;
    }
    return null;
  }

  function mergeSegmentedCuesList(existingCues, nextCues) {
    const minStart = nextCues[0].start;
    const maxStart = nextCues[nextCues.length - 1].start;
    const kept = (existingCues || []).filter(
      (c) => c && (c.start < minStart - 0.05 || c.start > maxStart + 0.05)
    );
    const combined = [...kept, ...nextCues].sort((a, b) => a.start - b.start);
    const deduped = [];
    for (const c of combined) {
      const prev = deduped[deduped.length - 1];
      if (prev && Math.abs(prev.start - c.start) < 0.15 && prev.text === c.text) {
        prev.end = Math.max(prev.end, c.end);
        if (!prev.vi && c.vi) {
          prev.vi = c.vi;
          prev.sub2 = c.sub2 || "";
          prev.viLang = c.viLang || "";
        }
        continue;
      }
      if (prev && prev.end > c.start && c.start > prev.start + 0.05) {
        prev.end = Math.max(prev.start + 0.1, c.start);
      }
      deduped.push(c);
    }
    return deduped.length > 4000 ? deduped.slice(deduped.length - 4000) : deduped;
  }

  function sanitizeTimedEventsWithNoiseBoundaries(rawEvents) {
    if (!Array.isArray(rawEvents) || !rawEvents.length) return [];
    const sorted = rawEvents
      .filter(Boolean)
      .map((ev) => {
        const start = Math.max(0, Number(ev.start) || 0);
        const end = Number(ev.end) > start ? Number(ev.end) : start + 2.0;
        return { start, end, rawText: String(ev.text || "") };
      })
      .sort((a, b) => a.start - b.start);

    const out = [];
    for (const ev of sorted) {
      const text = normalizeSubtitleText(ev.rawText);
      if (!text) {
        const prev = out[out.length - 1];
        if (prev && ev.start > prev.start && prev.end > ev.start) {
          prev.end = Math.max(prev.start + 0.35, ev.start);
        }
        continue;
      }
      out.push({ start: ev.start, end: ev.end, text });
    }
    return out;
  }

  function ingestYouTubeTimedtext(vid, rawEvents, isAsr = false, opts = {}) {
    if (!Array.isArray(rawEvents) || !rawEvents.length) return false;
    const curVid = typeof location !== "undefined" && isYouTube()
      ? extractYouTubeVideoId(location.href)
      : "";
    if (vid && curVid && vid !== curVid) return false;

    const cleanEvents = sanitizeTimedEventsWithNoiseBoundaries(rawEvents);
    if (!cleanEvents.length) return false;

    const effectiveVid = vid || curVid;
    const prevVid = ytCueState.vid;
    if (effectiveVid) {
      ytCueState.vid = effectiveVid;
    }

    const isSameVid = !prevVid || !effectiveVid || prevVid === effectiveVid;
    const shouldMerge =
      isSameVid &&
      !ytCueState.isLyrics &&
      ytCueState.cues.length > 0 &&
      Boolean(
        opts?.isSegmented ||
        cleanEvents[0].start > ytCueState.cues[ytCueState.cues.length - 1].start + 0.3 ||
        cleanEvents[cleanEvents.length - 1].end < ytCueState.cues[0].start - 0.3
      );

    if (shouldMerge && ytCueState.refEvents.length > 0) {
      ytCueState.refEvents = mergeSegmentedCuesList(ytCueState.refEvents, cleanEvents);
    } else {
      ytCueState.refEvents = cleanEvents;
    }

    if (ytCueState.isLyrics && ytCueState.cues.length >= 4) {
      return true;
    }

    const cues = isAsr || looksLikeFragmentedEvents(cleanEvents) ? mergeEventsIntoSentences(cleanEvents) : cleanEvents;
    if (!cues.length) return false;

    ytCueState.cues = shouldMerge ? mergeSegmentedCuesList(ytCueState.cues, cues) : cues;
    ytCueState.isLyrics = false;
    const activeVid = getActiveVideo(null);
    const curIdx = Math.max(0, findCueIndexAtTime(ytCueState.cues, activeVid?.currentTime || 0));
    prefetchUpcomingCues(ytCueState.cues, curIdx, 10, true);
    if (activeVid) renderYouTubeByTime(activeVid);
    return true;
  }

  function parseSubtitleTimestamp(tsStr) {
    const clean = String(tsStr || "").trim().replace(",", ".");
    const parts = clean.split(":");
    if (parts.length === 3) {
      const h = Number(parts[0]);
      const m = Number(parts[1]);
      const s = Number(parts[2]);
      if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
        return Math.max(0, h * 3600 + m * 60 + s);
      }
    } else if (parts.length === 2) {
      const m = Number(parts[0]);
      const s = Number(parts[1]);
      if (Number.isFinite(m) && Number.isFinite(s)) {
        return Math.max(0, m * 60 + s);
      }
    }
    return null;
  }

  function decodeSubtitleEntities(str) {
    return String(str || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
  }

  function isStoryboardPayload(rawPayload) {
    const s = String(rawPayload || "").trim();
    if (!s) return true;
    if (/#xywh=\s*\d+/i.test(s)) return true;
    if (/^data:image\//i.test(s)) return true;
    if (/^(?:https?:\/\/|\/|\.\.?\/)?[^\s]+\.(?:jpe?g|png|webp|gif|bmp|svg)(?:[?#][^\s]*)?$/i.test(s)) {
      return true;
    }
    return false;
  }

  function parseSubtitleFileToCues(rawBody) {
    const raw = String(rawBody || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
    if (!raw || !raw.includes("-->")) return [];

    const blocks = raw.split(/\n{2,}/);
    const cues = [];
    const tsRe = /((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

    for (const block of blocks) {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      if (/^(?:WEBVTT|NOTE|STYLE|REGION)\b/i.test(lines[0])) continue;

      const timeIdx = lines.findIndex((l) => tsRe.test(l));
      if (timeIdx < 0) continue;

      const m = lines[timeIdx].match(tsRe);
      if (!m) continue;
      const start = parseSubtitleTimestamp(m[1]);
      const rawEnd = parseSubtitleTimestamp(m[2]);
      if (start === null || rawEnd === null) continue;
      const end = rawEnd > start ? rawEnd : start + 2.0;

      const payloadLines = lines.slice(timeIdx + 1);
      if (!payloadLines.length) continue;
      const joinedRaw = payloadLines.join(" ").trim();
      if (isStoryboardPayload(joinedRaw)) continue;

      const stripped = joinedRaw
        .replace(/<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, "")
        .replace(/<\/?[a-zA-Z0-9._-]+(?:\s+[^>]*)?>/g, " ")
        .replace(/\{\\[^}]+\}/g, " ");
      const text = normalizeSubtitleText(decodeSubtitleEntities(stripped));
      if (!text) continue;

      const prev = cues[cues.length - 1];
      if (prev && Math.abs(prev.start - start) < 0.05 && prev.text === text) {
        prev.end = Math.max(prev.end, end);
      } else {
        cues.push({ start, end, text });
      }
    }

    cues.sort((a, b) => a.start - b.start);
    return cues;
  }

  function isSegmentSiblingUrl(prevUrl = "", nextUrl = "") {
    if (!prevUrl || !nextUrl || prevUrl === nextUrl) return false;
    try {
      const a = new URL(prevUrl, typeof location !== "undefined" ? location.href : "https://example.com");
      const b = new URL(nextUrl, typeof location !== "undefined" ? location.href : "https://example.com");
      if (a.origin !== b.origin) return false;
      const dirA = a.pathname.slice(0, a.pathname.lastIndexOf("/") + 1);
      const dirB = b.pathname.slice(0, b.pathname.lastIndexOf("/") + 1);
      if (dirA !== dirB) return false;
      const fileA = a.pathname.slice(dirA.length);
      const fileB = b.pathname.slice(dirB.length);
      const normA = fileA.replace(/\d+/g, "#");
      const normB = fileB.replace(/\d+/g, "#");
      return normA === normB && fileA !== fileB && /(?:seg|chunk|part|frag|#)/i.test(normB);
    } catch {
      return false;
    }
  }

  function isSegmentedSubtitleContinuation(existingCues, nextCues, prevUrl = "", nextUrl = "") {
    if (!Array.isArray(existingCues) || !existingCues.length || !Array.isArray(nextCues) || !nextCues.length) {
      return false;
    }
    const existMin = existingCues[0].start;
    const existMaxStart = existingCues[existingCues.length - 1].start;
    const nextMin = nextCues[0].start;
    const nextMaxEnd = nextCues[nextCues.length - 1].end;
    if (nextMin >= existMaxStart + 0.4 || nextMaxEnd <= existMin - 0.4) {
      return true;
    }
    if (isSegmentSiblingUrl(prevUrl, nextUrl) && nextMin >= existMin + 0.5) {
      return true;
    }
    return false;
  }

  function findTargetVideoForMediaSubtitle(url = "", cues = null) {
    if (typeof document === "undefined") return null;
    const all = Array.from(document.querySelectorAll?.("video") || []).filter(
      (v) => v && !root.VieDOM?.isDecorativeOrTinyVideo?.(v)
    );
    if (!all.length) return null;
    if (all.length === 1) return all[0];

    if (url) {
      const sameKey = all.find((v) => {
        const st = getVideoState(v);
        return st.syncedCuesKey === url || st.syncedCuesKeys?.has?.(url);
      });
      if (sameKey) return sameKey;

      const segSibling = all.find((v) => {
        const st = getVideoState(v);
        return (
          st.syncedCues.length > 0 &&
          Array.isArray(cues) &&
          cues.length > 0 &&
          isSegmentedSubtitleContinuation(st.syncedCues, cues, st.syncedCuesKey, url) &&
          isSegmentSiblingUrl(st.syncedCuesKey, url)
        );
      });
      if (segSibling) return segSibling;
    }

    const playingWithout = all.find((v) => !v.paused && !v.ended && !getVideoState(v).syncedCues.length);
    if (playingWithout) return playingWithout;

    const best = root.VieContent?.getBestTargetVideo?.();
    if (best && !root.VieDOM?.isDecorativeOrTinyVideo?.(best) && !getVideoState(best).syncedCues.length) {
      return best;
    }

    const anyWithout = all.find((v) => !getVideoState(v).syncedCues.length);
    if (anyWithout) return anyWithout;

    if (best && !root.VieDOM?.isDecorativeOrTinyVideo?.(best)) return best;
    return all[0];
  }

  function requestYouTubeHookReplay(vid = "") {
    if (typeof window === "undefined" || typeof window.postMessage !== "function") return;
    try {
      window.postMessage(
        {
          type: "VIE_YT_REQUEST_TIMEDTEXT",
          vid: vid || extractYouTubeVideoId(typeof location !== "undefined" ? location.href : "")
        },
        "*"
      );
    } catch {}
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("message", (e) => {
      if (!e.data || (e.source && e.source !== window)) return;
      if (e.data.type === "VIE_YT_META_RESPONSE") {
        const d = e.data;
        const curVid = isYouTube() ? extractYouTubeVideoId(typeof location !== "undefined" ? location.href : "") : "";
        if (!curVid || !d.vid || d.vid === curVid) {
          ytMetaCache.vid = String(d.vid || curVid || "");
          ytMetaCache.title = String(d.title || "");
          ytMetaCache.shortDescription = String(d.shortDescription || "");
          ytMetaCache.duration = Number(d.duration) || 0;
          ytMetaCache.author = String(d.author || "");
          ytMetaCache.captionTracks = Array.isArray(d.captionTracks) ? d.captionTracks : [];
          ytMetaCache.at = Date.now();
        }
        const pending = d.reqId ? pendingYtMetaRequests.get(d.reqId) : null;
        if (pending) {
          clearTimeout(pending.timer);
          pendingYtMetaRequests.delete(d.reqId);
          pending.resolve(d);
        }
        return;
      }
      if (e.data.type === "VIE_YT_TIMEDTEXT") {
        ingestYouTubeTimedtext(e.data.vid || "", e.data.events || [], Boolean(e.data.isAsr), {
          isSegmented: Boolean(e.data.isSegmented)
        });
        return;
      }
      if (e.data.source === "vie-media-hook") {
        if (e.data.type === "MSE_AUDIO_PAYLOAD") {
          const reqId = e.data.reqId;
          const pending = reqId ? pendingMseRequests.get(reqId) : null;
          if (pending) {
            clearTimeout(pending.timer);
            pendingMseRequests.delete(reqId);
            pending.resolve(e.data);
          }
          return;
        }
        if (e.data.type === "MEDIA_SUBTITLE_TEXT") {
          if (isYouTube()) return;
          const cues = parseSubtitleFileToCues(e.data.body || "");
          if (!cues.length) return;
          const urlKey = String(e.data.url || "vtt");
          const targetVideo = findTargetVideoForMediaSubtitle(urlKey, cues);
          if (!targetVideo) return;
          const st = getVideoState(targetVideo);
          if (!st.syncedCuesKeys) st.syncedCuesKeys = new Set();
          if ((st.syncedCuesKey === urlKey || st.syncedCuesKeys.has(urlKey)) && st.syncedCues.length > 0) return;

          const activeTargetLang = getActiveTargetLang(st) || "vi";
          const isSegmentChunk = isSegmentedSubtitleContinuation(st.syncedCues, cues, st.syncedCuesKey, urlKey);
          st.lastMediaSubtitleArrivedAt = Date.now();
          st.hasReceivedAnySubtitle = true;
          st.mediaTranscribeInFlight = false;
          if (st.audioCaptureActive) stopVideoAudioCapture(targetVideo, false);

          if (isSegmentChunk) {
            st.syncedCues = mergeSegmentedCuesList(st.syncedCues, cues);
            st.syncedCuesKeys.add(urlKey);
            if (!st.syncedCuesKey) st.syncedCuesKey = urlKey;
          } else {
            st.syncedCues = cues;
            st.syncedCuesKey = urlKey;
            st.syncedCuesKeys = new Set([urlKey]);
            st.lastCueText = "";
            st.lastText = "";
          }
          st.syncedCuesLang = activeTargetLang;
          updateToadButtonUI(targetVideo);
          ensureVideoPlaybackTicker(targetVideo);
          const curIdx = Math.max(0, findCueIndexAtTime(st.syncedCues, targetVideo.currentTime || 0));
          prefetchUpcomingCues(st.syncedCues, curIdx, 10, true);
          renderVideoSyncedCuesByTime(targetVideo);
        }
      }
    });
    if (isYouTube()) {
      requestYouTubeHookReplay();
      warmYouTubeMetaCache();
    }
  }

  async function loadYouTubeCues(video) {
    if (!isYouTube()) return;
    const curSettings = root.VieContent?.getCurrentSettings?.();
    if (curSettings && curSettings.enabled === false) return;

    const vid = extractYouTubeVideoId(location.href);
    if (!vid) {
      if (ytCueState.vid) {
        resetForNewVideo(video, "");
      }
      return;
    }

    if (ytCueState.vid !== vid) {
      resetForNewVideo(video, vid);
    } else if (ytCueState.cues.length > 0) {
      return;
    } else if (ytCueState.loading) {
      return;
    } else if (ytCueState.timedtextFailedVid === vid && (ytCueState.timedtextFailCount || 0) >= 2) {
      return;
    } else {
      ytCueState.attempts = (ytCueState.attempts || 0) + 1;
      if (ytCueState.attempts > 6) return;
    }

    const st = getVideoState(video);
    st.subSyncOffset = 0;
    st.autoSynced = false;
    st.autoSyncSource = "";
    st.hasDetectedAudioOnset = false;
    st.autoSyncedWithLiveAudio = false;
    updateOverlaySyncUI(video);

    // 1. Tự động bật CC YouTube để lấy phụ đề gốc và yêu cầu replay timedtext từ youtube-hook
    if (!st.subMuted) {
      autoEnsureYouTubeCC(video);
    }
    requestYouTubeHookReplay(vid);

    const token = ytCueState.navToken;

    try {
      ytCueState.loading = true;
      let tracks = getYouTubePlayerCaptionTracks(vid);
      let htmlMeta = ytCueState.cachedTracksVid === vid ? ytCueState.cachedHtmlMeta : null;
      if (!tracks && ytCueState.cachedTracksVid === vid && ytCueState.cachedTracks) {
        tracks = ytCueState.cachedTracks;
      }
      if (!tracks) {
        const hookMeta = await requestYouTubeMetaFromHook(vid);
        if (ytCueState.navToken !== token || ytCueState.vid !== vid) return;
        if (hookMeta && (!hookMeta.vid || hookMeta.vid === vid)) {
          htmlMeta = htmlMeta || {
            title: hookMeta.title || "",
            author: hookMeta.author || "",
            duration: hookMeta.duration || 0
          };
          if (Array.isArray(hookMeta.captionTracks) && hookMeta.captionTracks.length > 0) {
            tracks = hookMeta.captionTracks;
            ytCueState.cachedTracksVid = vid;
            ytCueState.cachedTracks = tracks;
            ytCueState.cachedHtmlMeta = htmlMeta;
          }
        }
      }
      if (!tracks && ytCueState.watchFetchedVid !== vid) {
        ytCueState.watchFetchedVid = vid;
        const html = await (await fetch(`/watch?v=${vid}`, { credentials: "include" })).text();
        if (ytCueState.navToken !== token || ytCueState.vid !== vid) return;
        htmlMeta = extractYouTubeMetaFromHtml(html);
        const m = html.match(/"captionTracks":(\[\{.*?\}\]),"/);
        if (m) {
          try { tracks = JSON.parse(m[1]); } catch {}
        }
        ytCueState.cachedTracksVid = vid;
        ytCueState.cachedTracks = tracks || [];
        ytCueState.cachedHtmlMeta = htmlMeta;
      }

      if (ytCueState.navToken !== token || ytCueState.vid !== vid) return;

      const title = htmlMeta?.title || getVideoTitle(vid);
      const duration = htmlMeta?.duration || video?.duration || 0;
      const isMusic = looksLikeMusicVideo(title, htmlMeta ? "hasHtml" : "", duration);

      let manualTrack = null, asrTrack = null;
      if (Array.isArray(tracks)) {
        manualTrack = tracks.find((t) => t.kind !== "asr") || null;
        asrTrack = tracks.find((t) => t.kind === "asr") || tracks[0] || null;
      }

      const chosenTrack = manualTrack || asrTrack;
      let refEvents = [];
      let directFetchFailed = false;
      if (chosenTrack) {
        try {
          const resp = await fetch(`${chosenTrack.baseUrl}&fmt=json3`, { credentials: "include" });
          const rawTxt = resp.ok ? await resp.text() : "";
          const data = rawTxt ? JSON.parse(rawTxt) : null;
          if (ytCueState.navToken === token && ytCueState.vid === vid) {
            const rawRefEvents = [];
            for (const ev of data?.events || []) {
              if (!ev.segs) continue;
              const rawText = ev.segs.map((sg) => sg.utf8 || "").join("");
              const start = (ev.tStartMs || 0) / 1000;
              rawRefEvents.push({ start, end: start + (ev.dDurationMs || 2000) / 1000, text: rawText });
            }
            refEvents = sanitizeTimedEventsWithNoiseBoundaries(rawRefEvents);
          }
          if (!refEvents.length) directFetchFailed = true;
        } catch {
          directFetchFailed = true;
        }
      }
      if (directFetchFailed && ytCueState.vid === vid) {
        ytCueState.timedtextFailedVid = vid;
        ytCueState.timedtextFailCount = (ytCueState.timedtextFailCount || 0) + 1;
      }

      if (ytCueState.navToken !== token || ytCueState.vid !== vid) return;
      refEvents.sort((a, b) => a.start - b.start);
      ytCueState.refEvents = refEvents;

      // 2. CHỈ thử tìm lyrics NẾU video thực sự là Music Video
      if (isMusic && (!manualTrack || st.userWantsAudioCapture)) {
        ytCueState.lyricsSearchedTitle = title;
        const foundSynced = await tryLoadSongLyricsForVideo(video, vid, htmlMeta, refEvents);
        if (foundSynced) return;
      }

      // 3. Nếu là video thường (vlog, bài giảng, v.v...) hoặc không tìm thấy lyrics:
      // Dùng CC/ASR của video mới và đảm bảo isLyrics = false!
      if (chosenTrack && refEvents.length > 0) {
        const cues = (chosenTrack.kind === "asr" || looksLikeFragmentedEvents(refEvents))
          ? mergeEventsIntoSentences(refEvents)
          : refEvents;
        if (ytCueState.navToken === token && ytCueState.vid === vid && cues.length > 0) {
          ytCueState.cues = cues;
          ytCueState.isLyrics = false;
          const curIdx = Math.max(0, findCueIndexAtTime(cues, video?.currentTime || 0));
          prefetchUpcomingCues(cues, curIdx, 10, true);
          if (video) renderYouTubeByTime(video);
        }
      } else if (
        ytCueState.cues.length === 0 &&
        ytCueState.navToken === token &&
        ytCueState.vid === vid &&
        ytCueState.ccRetriggeredVid !== vid &&
        !st.subMuted
      ) {
        const ccBtn = typeof document !== "undefined" ? document.querySelector(".ytp-subtitles-button") : null;
        if (ccBtn && ccBtn.style.display !== "none" && !ccBtn.hasAttribute("disabled") && ccBtn.getAttribute("aria-pressed") === "true") {
          ytCueState.ccRetriggeredVid = vid;
          try {
            ccBtn.click();
            setTimeout(() => {
              if (
                ytCueState.navToken === token &&
                ytCueState.vid === vid &&
                !getVideoState(video)?.subMuted &&
                ccBtn.getAttribute("aria-pressed") === "false"
              ) {
                try { ccBtn.click(); } catch {}
              }
            }, 150);
          } catch {}
        }
      }
    } catch {} finally {
      if (ytCueState.navToken === token) {
        ytCueState.loading = false;
      }
    }
  }

  function handleTimedCueAutoPause(video, state, cue, cueEndWithOffset) {
    if (!video || !state) return;
    if (!video._vieAutoPause) {
      state.activeAutoPauseCueKey = "";
      state.activeAutoPauseEnd = 0;
      return;
    }
    const rawNow = Number(video.currentTime) || 0;
    const rateTol = Math.min(0.09, Math.max(0.035, 0.04 * (Number(video.playbackRate) || 1)));

    if (
      state.activeAutoPauseCueKey &&
      state.lastAutoPausedCueKey !== state.activeAutoPauseCueKey &&
      rawNow >= state.activeAutoPauseEnd - rateTol &&
      rawNow <= state.activeAutoPauseEnd + 0.65 &&
      !video.paused &&
      !video.ended
    ) {
      state.lastAutoPausedCueKey = state.activeAutoPauseCueKey;
      try {
        video.pause();
        showSyncToast(video, "⏸️ Tự dừng cuối câu — Bấm Play để tiếp tục Shadowing");
      } catch {}
    }

    if (cue) {
      const key = `${cue.start.toFixed(3)}|${cue.text}`;
      if (state.activeAutoPauseCueKey !== key) {
        state.activeAutoPauseCueKey = key;
        state.activeAutoPauseEnd = cueEndWithOffset;
        video._vieLastAutoPauseOrig = cue.text;
      }
    } else if (rawNow > (state.activeAutoPauseEnd || 0) + 0.65) {
      state.activeAutoPauseCueKey = "";
    }
  }

  function renderYouTubeByTime(video) {
    const cues = ytCueState.cues;
    if (!cues.length) return false;

    const state = getVideoState(video);
    const curSettings = root.VieContent?.getCurrentSettings?.();
    if ((curSettings && curSettings.enabled === false) || state.subMuted) {
      state.hasTimedCueActive = false;
      root.VieDOM?.hideOverlay(video);
      return true;
    }

    const offset = state.subSyncOffset || 0;
    const t = Math.max(0, (video.currentTime || 0) - offset);
    const idx = findCueIndexAtTime(cues, t);

    const cue = idx >= 0 && t <= cues[idx].end ? cues[idx] : null;
    state.hasTimedCueActive = true;
    handleTimedCueAutoPause(video, state, cue, cue ? cue.end + offset : 0);

    if (!cue) {
      const ovContainer = (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) || video.parentElement || null;
      let ov = video._vieOverlay || null;
      if (!ov && ovContainer && typeof ovContainer.querySelector === "function") {
        try { ov = ovContainer.querySelector(":scope > .vie-overlay"); } catch {}
        if (!ov) ov = ovContainer.querySelector(".vie-overlay");
      }
      const hasVisibleOverlay = Boolean(ov && !ov.classList?.contains?.("vie-hidden"));
      if (!state.audioCaptureActive && (state.lastCueText || state.lastCueIndex !== -1 || hasVisibleOverlay)) {
        state.lastCueText = "";
        state.lastCueIndex = -1;
        state.lastText = "";
        state.reqSeq++;
        state.lastRenderedSeq = state.reqSeq;
        state.lastFinalRenderedSeq = state.reqSeq;
        state.aiRefinePendingSince = 0;
        state.autoHiddenForSilence = false;
        if (state.hideTimer) { clearTimeout(state.hideTimer); state.hideTimer = null; }
        if (state.silentAutoHideTimer) { clearTimeout(state.silentAutoHideTimer); state.silentAutoHideTimer = null; }
        if (state.throttleTimer) { clearTimeout(state.throttleTimer); state.throttleTimer = null; }
        if (state.aiRefineTimer) { clearTimeout(state.aiRefineTimer); state.aiRefineTimer = null; }
        root.VieDOM?.hideOverlay(video);
      }
      return true;
    }

    if (cue.text !== state.lastCueText || idx !== state.lastCueIndex) {
      state.lastCueText = cue.text;
      state.lastCueIndex = idx;
      state.hasReceivedAnySubtitle = true;
      const nextCue = cues[idx + 1];
      const nextText = nextCue ? nextCue.text : "";
      root.VieContent?.onCaptionReceived(video, cue.text, true, nextText);
      prefetchUpcomingCues(cues, idx + 1, 10, false);
    }
    return true;
  }

  function isYouTube() {
    return typeof location !== "undefined" && /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(String(location.hostname || ""));
  }

  function stopYouTubePrefetch() {
    if (ytCueState.timer) {
      clearInterval(ytCueState.timer);
      ytCueState.timer = null;
    }
    if (ytCueState.renderTimer) {
      clearInterval(ytCueState.renderTimer);
      ytCueState.renderTimer = null;
    }
  }

  function startYouTubePrefetch(video) {
    if (!isYouTube() || !isCaptionsContextAlive()) return;
    const curSettings = root.VieContent?.getCurrentSettings?.();
    if (curSettings && curSettings.enabled === false) return;
    loadYouTubeCues(video);
    if (!ytCueState.timer) {
      ytCueState.timer = setInterval(() => {
        if (!isCaptionsContextAlive()) {
          stopYouTubePrefetch();
          return;
        }
        const sNow = root.VieContent?.getCurrentSettings?.();
        if (sNow && sNow.enabled === false) return;
        if (isYouTube()) loadYouTubeCues(getActiveVideo(video));
      }, 1500);
    }
    if (!ytCueState.renderTimer) {
      let lastHref = "";
      let lastDomFallbackAt = 0;
      ytCueState.renderTimer = setInterval(() => {
        if (!isCaptionsContextAlive()) {
          stopYouTubePrefetch();
          return;
        }
        const cur = getActiveVideo(video);
        if (cur) {
          const a = cur._vieLoopA;
          const b = cur._vieLoopB;
          if (typeof a === "number" && typeof b === "number" && b > a + 0.15) {
            if (cur.currentTime >= b && cur.currentTime < b + 2.5) {
              cur.currentTime = a;
            }
          }
        }
        if (isYouTube() && location.href !== lastHref) {
          lastHref = location.href;
          const nv = extractYouTubeVideoId(lastHref);
          if (nv && nv !== ytCueState.vid) {
            resetForNewVideo(cur, nv);
            loadYouTubeCues(cur);
            return;
          }
        }
        const sNow = root.VieContent?.getCurrentSettings?.();
        if (sNow && sNow.enabled === false) return;
        const rendered = renderYouTubeByTime(cur);
        // Live DOM polling safety net when timedtext cues haven't arrived yet (e.g. PO-token restricted or lazy CC container)
        if (!rendered && cur && typeof document !== "undefined") {
          const now = Date.now();
          if (now - lastDomFallbackAt >= 200) {
            lastDomFallbackAt = now;
            const st = getVideoState(cur);
            const cb = st.onCaptionCallback || root.VieContent?.onCaptionReceived;
            if (cb && !st.subMuted) {
              observePlatformCaptions(cur, cb);
              if (isYouTube()) {
                const capWin = document.querySelector(".ytp-caption-window-container .caption-window, .ytp-caption-window-container");
                if (capWin && !capWin.closest(".vie-overlay")) {
                  const txt = extractCaptionContainerText(capWin, PLATFORM_CAPTION_CONFIGS[0]);
                  if (txt && !looksLikePlayerChromeOrTimestampText(txt)) cb(cur, txt, false);
                }
              }
            }
          }
        }
      }, 60);
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = String(reader.result || "");
        resolve(dataUrl.includes(",") ? dataUrl.split(",")[1] : "");
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function getVideoMediaSrc(video) {
    if (!video) return "";
    const direct = String(video.currentSrc || video.src || "").trim();
    if (direct) return direct;
    try {
      return String(video.querySelector?.("source[src]")?.getAttribute?.("src") || "").trim();
    } catch {
      return "";
    }
  }

  function syncVideoSourceState(video) {
    if (!video) return;
    const state = getVideoState(video);
    const curSrc = getVideoMediaSrc(video);
    if (!curSrc) return;
    if (!state.lastKnownSrc) {
      state.lastKnownSrc = curSrc;
      state.lastSrcSetAt = Date.now();
      return;
    }
    if (state.lastKnownSrc && state.lastKnownSrc !== curSrc) {
      const justReceivedMediaSub =
        Boolean(state.lastMediaSubtitleArrivedAt) &&
        Date.now() - state.lastMediaSubtitleArrivedAt <= 1800 &&
        state.syncedCues?.length > 0;

      video._vieLoopA = null;
      video._vieLoopB = null;
      video._vieLastAutoPauseOrig = "";
      const loopBtn = video._vieOverlay?.querySelector?.(".vie-learn-loop-btn");
      if (loopBtn) {
        loopBtn.classList?.remove?.("active");
        loopBtn.textContent = "🔁 Lặp A-B";
      }
      if (!isYouTube()) {
        if (state.audioCaptureActive || state.userWantsAudioCapture) {
          stopVideoAudioCapture(video, true);
        }
        state.userWantsAudioCapture = false;
        if (!justReceivedMediaSub) {
          state.syncedCues = [];
          state.syncedCuesKey = "";
          state.syncedCuesKeys = new Set();
          state.syncedCuesLang = "";
          state.hasReceivedAnySubtitle = false;
        }
        state.liveHistoryCues = [];
        state.currentOrigText = "";
        state.mediaTranscribeInFlight = false;
        state.mediaReqToken = (state.mediaReqToken || 0) + 1;
        state.lastCueText = "";
        state.lastCueIndex = -1;
        state.lastText = "";
        state.reqSeq++;
        state.lastRenderedSeq = state.reqSeq;
        state.lastFinalRenderedSeq = state.reqSeq;
        state.mseBufferedEnd = 0;
        state.msePendingFollowupEnd = 0;
        state.mseFollowupAttemptAt = 0;
        state.shownNoKeyToast = false;
        state.subSyncOffset = 0;
        state.autoSynced = false;
        state.autoSyncSource = "";
        state.activeAutoPauseCueKey = "";
        state.activeAutoPauseEnd = 0;
        state.lastAutoPausedCueKey = "";
        if (state.mseFollowupTimer) {
          clearTimeout(state.mseFollowupTimer);
          state.mseFollowupTimer = null;
        }
        if (state.hideTimer) {
          clearTimeout(state.hideTimer);
          state.hideTimer = null;
        }
        if (state.throttleTimer) {
          clearTimeout(state.throttleTimer);
          state.throttleTimer = null;
        }
        if (!justReceivedMediaSub) {
          try { root.VieDOM?.hideOverlay?.(video); } catch {}
        } else {
          renderVideoSyncedCuesByTime(video);
        }
        updateToadButtonUI(video);
      } else {
        state.syncedCues = [];
        state.syncedCuesKey = "";
        state.syncedCuesKeys = new Set();
        state.syncedCuesLang = "";
        state.liveHistoryCues = [];
        state.activeCueTiming = null;
        state.hasTimedCueActive = false;
        state.mediaTranscribeInFlight = false;
      }
      state.lastSrcSetAt = Date.now();
    }
    state.lastKnownSrc = curSrc;
  }

  function getActiveTargetLang(state = null) {
    const curSettings = root.VieContent?.getCurrentSettings?.();
    return curSettings?.targetLang || state?.syncedCuesLang || "";
  }

  function renderVideoSyncedCuesByTime(video) {
    if (!video) return false;
    syncVideoSourceState(video);
    const state = getVideoState(video);
    const cues = state.syncedCues;
    if (!Array.isArray(cues) || !cues.length) {
      if (!state.activeCueTiming) {
        state.hasTimedCueActive = false;
      }
      return false;
    }

    if (state.subMuted) {
      state.hasTimedCueActive = false;
      root.VieDOM?.hideOverlay?.(video);
      return true;
    }

    const activeTargetLang = getActiveTargetLang(state);
    if (activeTargetLang) {
      if (state.syncedCuesLang && state.syncedCuesLang !== activeTargetLang) {
        for (const c of cues) {
          if (c && (!c.viLang || c.viLang !== activeTargetLang)) {
            c.vi = "";
            c.sub2 = "";
            c.viLang = "";
          }
        }
      }
      state.syncedCuesLang = activeTargetLang;
    }

    const offset = state.subSyncOffset || 0;
    const t = Math.max(0, (Number(video.currentTime) || 0) - offset);
    const idx = findCueIndexAtTime(cues, t);
    const cue = idx >= 0 && t <= cues[idx].end ? cues[idx] : null;
    state.hasTimedCueActive = true;
    handleTimedCueAutoPause(video, state, cue, cue ? cue.end + offset : 0);

    if (!cue) {
      const ovContainer = (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) || video.parentElement || null;
      let ov = video._vieOverlay || null;
      if (!ov && ovContainer && typeof ovContainer.querySelector === "function") {
        try { ov = ovContainer.querySelector(":scope > .vie-overlay"); } catch {}
        if (!ov) ov = ovContainer.querySelector(".vie-overlay");
      }
      const hasVisibleOverlay = Boolean(ov && !ov.classList?.contains?.("vie-hidden"));
      if (!state.audioCaptureActive && (state.lastCueText || state.lastCueIndex !== -1 || hasVisibleOverlay)) {
        state.lastCueText = "";
        state.lastCueIndex = -1;
        state.lastText = "";
        state.reqSeq++;
        state.lastRenderedSeq = state.reqSeq;
        state.lastFinalRenderedSeq = state.reqSeq;
        state.aiRefinePendingSince = 0;
        state.autoHiddenForSilence = false;
        if (state.hideTimer) { clearTimeout(state.hideTimer); state.hideTimer = null; }
        if (state.silentAutoHideTimer) { clearTimeout(state.silentAutoHideTimer); state.silentAutoHideTimer = null; }
        if (state.throttleTimer) { clearTimeout(state.throttleTimer); state.throttleTimer = null; }
        if (state.aiRefineTimer) { clearTimeout(state.aiRefineTimer); state.aiRefineTimer = null; }
        root.VieDOM?.hideOverlay?.(video);
      }
      return true;
    }

    if (cue.text !== state.lastCueText || idx !== state.lastCueIndex) {
      state.lastCueText = cue.text;
      state.lastCueIndex = idx;
      state.hasReceivedAnySubtitle = true;
      const nextCue = cues[idx + 1];
      const nextText = nextCue ? nextCue.text : "";

      const isStaleLang = Boolean(cue.viLang && activeTargetLang && cue.viLang !== activeTargetLang);
      if (isStaleLang) {
        cue.vi = "";
        cue.sub2 = "";
        cue.viLang = "";
      }

      if (cue.vi && !isStaleLang) {
        if (!cue.viLang && activeTargetLang) cue.viLang = activeTargetLang;
        root.VieContent?.ingestBatchTranslations?.(
          { [cue.text]: cue.vi },
          cue.sub2 ? { [cue.text]: cue.sub2 } : {}
        );
        if (typeof root.VieContent?.onCaptionReceived === "function") {
          root.VieContent.onCaptionReceived(video, cue.text, true, nextText);
        } else {
          root.VieContent?.renderSubtitles?.(video, cue.text, cue.vi, cue.sub2 || "", false, false);
        }
      } else if (typeof root.VieContent?.onCaptionReceived === "function") {
        root.VieContent.onCaptionReceived(video, cue.text, true, nextText);
      }

      prefetchUpcomingCues(cues, idx + 1, 10, false);
    }
    return true;
  }

  function uint8ToBase64(bytes) {
    if (!bytes) return "";
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!u8.length) return "";
    const CHUNK = 0x8000;
    let bin = "";
    for (let i = 0; i < u8.length; i += CHUNK) {
      const slice = u8.subarray(i, Math.min(i + CHUNK, u8.length));
      bin += String.fromCharCode.apply(null, slice);
    }
    return btoa(bin);
  }

  function requestMseAudio(blobUrl, fromTime = 0, maxDurationSec = 120) {
    if (!blobUrl || typeof window === "undefined" || typeof window.postMessage !== "function") {
      return Promise.resolve({ ok: false, reason: "NO_WINDOW" });
    }
    const reqId = `mse_${Date.now()}_${++mseReqCounter}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingMseRequests.delete(reqId);
        resolve({ ok: false, reason: "TIMEOUT" });
      }, 2500);
      pendingMseRequests.set(reqId, { resolve, timer });
      try {
        window.postMessage(
          {
            source: "vie-content-media",
            type: "REQUEST_MSE_AUDIO",
            reqId,
            blobUrl,
            fromTime: Math.max(0, Number(fromTime) || 0),
            maxDurationSec: Number(maxDurationSec) || 120
          },
          "*"
        );
      } catch {
        clearTimeout(timer);
        pendingMseRequests.delete(reqId);
        resolve({ ok: false, reason: "POST_FAILED" });
      }
    });
  }

  function sendTranscribeMediaSegments(payload) {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      return Promise.resolve({ ok: false, error: "NO_RUNTIME" });
    }
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: "TRANSCRIBE_MEDIA_SEGMENTS",
            ...payload
          },
          (res) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message || "RUNTIME_ERR" });
            } else {
              resolve(res || { ok: false, error: "EMPTY_RESPONSE" });
            }
          }
        );
      } catch (err) {
        resolve({ ok: false, error: err?.message || "SEND_FAILED" });
      }
    });
  }

  function mergeSyncedCues(video, rawCues) {
    if (!video || !Array.isArray(rawCues) || !rawCues.length) return 0;
    const state = getVideoState(video);
    const activeTargetLang = getActiveTargetLang(state) || "vi";
    const cleaned = [];
    const viMap = {};
    const sub2Map = {};

    for (const c of rawCues) {
      if (!c) continue;
      const text = normalizeSubtitleText(c.text || "");
      if (!text) continue;
      const start = Math.max(0, Number(c.start) || 0);
      const end = Number(c.end) > start ? Number(c.end) : start + 2.0;
      const vi = String(c.vi || "").trim();
      const sub2 = String(c.sub2 || "").trim();
      const viLang = vi ? String(c.viLang || activeTargetLang) : "";
      cleaned.push({ start, end, text, vi, sub2, viLang });
      if (vi) {
        viMap[text] = vi;
        if (sub2) sub2Map[text] = sub2;
        ytCueState.sent.add(text);
      }
    }
    if (!cleaned.length) return 0;

    state.syncedCuesLang = activeTargetLang;
    if (Object.keys(viMap).length > 0) {
      root.VieContent?.ingestBatchTranslations?.(viMap, sub2Map);
    }

    state.syncedCues = mergeSegmentedCuesList(state.syncedCues || [], cleaned);
    state.hasReceivedAnySubtitle = true;
    state.lastCueText = "";
    state.lastCueIndex = -1;
    updateToadButtonUI(video);
    ensureVideoPlaybackTicker(video);
    renderVideoSyncedCuesByTime(video);
    return cleaned.length;
  }

  function recordLiveHistoryCue(video, origText, viText = "", sub2Text = "", startTimeSec = null) {
    if (!video) return;
    const state = getVideoState(video);
    if (!Array.isArray(state.liveHistoryCues)) state.liveHistoryCues = [];
    const cleanOrig = String(origText || "").trim();
    const cleanVi = String(viText || "").trim();
    const textKey = cleanOrig || cleanVi;
    if (!textKey) return;

    const rawNow =
      startTimeSec !== null && Number.isFinite(Number(startTimeSec))
        ? Number(startTimeSec)
        : Number(video.currentTime);
    const fallbackPrevEnd =
      state.liveHistoryCues.length > 0
        ? state.liveHistoryCues[state.liveHistoryCues.length - 1].end
        : 0;
    const start = Math.max(0, Number.isFinite(rawNow) && rawNow >= 0 ? rawNow : fallbackPrevEnd);
    const prev = state.liveHistoryCues[state.liveHistoryCues.length - 1];
    const activeTargetLang = getActiveTargetLang(state) || "vi";

    if (prev && (prev.text === textKey || (cleanOrig && prev.text === cleanOrig)) && Math.abs(start - prev.start) < 8) {
      if (cleanVi) {
        prev.vi = cleanVi;
        prev.viLang = activeTargetLang;
      }
      if (sub2Text) prev.sub2 = String(sub2Text).trim();
      prev.end = Math.max(prev.end, start + 2.5, prev.start + 2.0);
      return;
    }

    if (prev && prev.end > start && start >= prev.start) {
      prev.end = Math.max(prev.start + 0.4, start);
    }

    state.liveHistoryCues.push({
      start,
      end: start + 2.8,
      text: textKey,
      vi: cleanOrig ? cleanVi : "",
      viLang: cleanOrig && cleanVi ? activeTargetLang : "",
      sub2: String(sub2Text || "").trim()
    });
    if (state.liveHistoryCues.length > 500) {
      state.liveHistoryCues.splice(0, state.liveHistoryCues.length - 500);
    }
  }

  async function triggerMseFollowupSafely(video, state) {
    if (!video || !state || state.mediaTranscribeInFlight || state.msePendingFollowupEnd <= 0) return;
    const now = Date.now();
    if (now - (state.mseFollowupAttemptAt || 0) < 1500) return;
    state.mseFollowupAttemptAt = now;
    const targetEnd = state.msePendingFollowupEnd;
    const nextFrom = Math.max(0, targetEnd - 0.5);
    const expectedSrc = getVideoMediaSrc(video);
    state.msePendingFollowupEnd = 0;
    const res = await tryTranscribeVideoMedia(video, { manual: false, fromTime: nextFrom, allowLiveFallback: false });
    if (getVideoMediaSrc(video) !== expectedSrc || video.ended) return;
    if (!res?.ok && res?.reason !== "IN_FLIGHT" && res?.error !== "NO_KEY") {
      if (state.msePendingFollowupEnd <= 0) {
        state.msePendingFollowupEnd = targetEnd;
      }
    }
  }

  function scheduleMseFollowup(video, bufferedEnd) {
    if (!video || !Number.isFinite(bufferedEnd)) return;
    const state = getVideoState(video);
    const dur = Number(video.duration);
    if (!Number.isFinite(dur) || dur <= bufferedEnd + 3) {
      state.msePendingFollowupEnd = 0;
      return;
    }
    state.mseBufferedEnd = Math.max(state.mseBufferedEnd || 0, bufferedEnd);
    state.msePendingFollowupEnd = bufferedEnd;
    if (state.mseFollowupTimer) {
      clearTimeout(state.mseFollowupTimer);
      state.mseFollowupTimer = null;
    }
    const cur = Number(video.currentTime) || 0;
    const waitMs = Math.max(1500, Math.min(120000, Math.round(((bufferedEnd - 5) - cur) * 1000)));
    const expectedSrc = getVideoMediaSrc(video);
    state.mseFollowupTimer = setTimeout(() => {
      state.mseFollowupTimer = null;
      if (state.mediaTranscribeInFlight || state.msePendingFollowupEnd <= 0) return;
      if (getVideoMediaSrc(video) !== expectedSrc || video.ended) return;
      const nowCur = Number(video.currentTime) || 0;
      if (nowCur >= state.msePendingFollowupEnd - 5) {
        triggerMseFollowupSafely(video, state);
      }
    }, waitMs);
  }

  function stopVideoAudioCapture(video, disableUserIntent = true) {
    const state = getVideoState(video);
    if (disableUserIntent) state.userWantsAudioCapture = false;
    state.audioCaptureActive = false;
    if (state.audioLoopTimer) {
      clearTimeout(state.audioLoopTimer);
      state.audioLoopTimer = null;
    }
    if (state.mseFollowupTimer) {
      clearTimeout(state.mseFollowupTimer);
      state.mseFollowupTimer = null;
    }
    if (state.audioRecorder && state.audioRecorder.state !== "inactive") {
      try { state.audioRecorder.stop(); } catch {}
    }
    state.audioRecorder = null;
    updateToadButtonUI(video);
  }

  function isCrossOriginWithoutCors(video) {
    if (!video) return false;
    const src = String(video.currentSrc || video.src || "").trim();
    if (!/^https?:\/\//i.test(src)) return false;
    if (video.crossOrigin) return false;
    try {
      const locHref = typeof location !== "undefined" ? location.href : "";
      const pageOrigin =
        (typeof location !== "undefined" && location.origin && location.origin !== "null"
          ? location.origin
          : "") ||
        (locHref ? new URL(locHref).origin : "");
      if (!pageOrigin || pageOrigin === "null") return true;
      const srcOrigin = new URL(src, locHref || undefined).origin;
      return srcOrigin !== pageOrigin;
    } catch {
      return false;
    }
  }

  async function getAudioStreamFromVideo(video) {
    if (!video) return null;

    // Tầng 1: Native captureStream hoặc mozCaptureStream
    const captureFn = video.captureStream || video.mozCaptureStream;
    if (typeof captureFn === "function") {
      try {
        const full = captureFn.call(video);
        if (full) {
          const audioTracks = full.getAudioTracks().filter((t) => t.readyState !== "ended");
          if (audioTracks.length) {
            return new MediaStream(audioTracks);
          }
        }
      } catch (e) {
        // captureStream may fail on cross-origin media
      }
    }

    // Tầng 2: Web Audio API createMediaElementSource (chỉ dùng khi cùng origin hoặc có CORS để tránh lỗi tắt tiếng Chromium)
    if (!isCrossOriginWithoutCors(video)) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!video._vieAudioCtx) {
            const ctx = new AudioCtx();
            const srcNode = ctx.createMediaElementSource(video);
            const destNode = ctx.createMediaStreamDestination();
            srcNode.connect(destNode);
            srcNode.connect(ctx.destination);
            video._vieAudioCtx = ctx;
            video._vieAudioDest = destNode;
          }
          if (video._vieAudioCtx.state === "suspended") {
            await video._vieAudioCtx.resume().catch(() => {});
          }
          if (video._vieAudioDest && video._vieAudioDest.stream) {
            const tracks = video._vieAudioDest.stream.getAudioTracks().filter((t) => t.readyState !== "ended");
            if (tracks.length) {
              return new MediaStream(tracks);
            }
          }
        }
      } catch (e) {
        // createMediaElementSource fallback
      }
    }

    // Tầng 3: video.srcObject (WebRTC / live media stream)
    if (typeof MediaStream !== "undefined" && video.srcObject instanceof MediaStream) {
      const tracks = video.srcObject.getAudioTracks().filter((t) => t.readyState !== "ended");
      if (tracks.length) return new MediaStream(tracks);
    }

    return null;
  }

  async function startLiveMediaRecorderCapture(video, { manual = true } = {}) {
    const state = getVideoState(video);
    state.userWantsAudioCapture = true;
    state.audioCaptureActive = true;
    updateToadButtonUI(video, "listening");

    // Nếu trên YouTube và có ID video, tìm kiếm lyrics nền nhưng KHÔNG TẮT LẮNG NGHE của người dùng!
    if (isYouTube() && ytCueState.vid) {
      tryLoadSongLyricsForVideo(video, ytCueState.vid)
        .then((foundSynced) => {
          if (foundSynced && state.audioCaptureActive) {
            showSyncToast(video, "🎵 Đã tải lời bài hát đồng bộ! AI tiếp tục nghe hỗ trợ bạn.");
            renderYouTubeByTime(video);
          }
        })
        .catch(() => {});
    }

    // Lấy stream âm thanh qua 3 tầng bảo vệ
    const stream = await getAudioStreamFromVideo(video);

    if (!stream) {
      state.userWantsAudioCapture = false;
      state.audioCaptureActive = false;
      updateToadButtonUI(video, "idle");
      if (manual) {
        showSyncToast(video, "⚠️ Không thể trích xuất âm thanh từ video. Vui lòng bấm Play video và thử lại!");
      }
      return { ok: false, error: "NO_AUDIO_STREAM" };
    }

    const mimeType = typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4");

    let chunkIndex = 0;
    const recordNext = () => {
      if (!state.audioCaptureActive || !state.userWantsAudioCapture) {
        stopVideoAudioCapture(video, false);
        return;
      }
      if (video.paused || video.ended || video.muted || video.volume === 0) {
        state.audioLoopTimer = setTimeout(recordNext, 500);
        return;
      }

      try {
        const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 });
        const chunks = [];
        const sliceMs = chunkIndex === 0 ? 2200 : 3000;
        chunkIndex++;
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = async () => {
          if (!state.audioCaptureActive || !chunks.length) return;
          const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          if (blob.size < 1500) return;
          const b64 = await blobToBase64(blob);
          const sliceTime = video.currentTime || 0;
          chrome.runtime.sendMessage(
            {
              type: "TRANSCRIBE_AUDIO",
              audioBase64: b64,
              mimeType: recorder.mimeType || "audio/webm",
              videoTitle: getVideoTitle()
            },
            (res) => {
              if (res?.error === "NO_KEY") {
                stopVideoAudioCapture(video, true);
                if (manual) {
                  state.shownNoKeyToast = true;
                  showSyncToast(video, "🔑 AI nghe cần API Key miễn phí (Groq khuyên dùng hoặc Gemini). Bấm icon Toad để lấy Key — hoặc dùng video có CC!");
                }
                return;
              }
              if (!chrome.runtime.lastError && (res?.vi || res?.orig)) {
                if (res.orig && ytCueState.cues.length > 0) {
                  correlateLiveAudioWithCues(video, res.orig, Math.max(0, sliceTime - 0.9));
                }
                recordLiveHistoryCue(video, res.orig || "", res.vi || "", res.sub2 || "", Math.max(0, sliceTime - 1.5));
                root.VieContent?.renderSubtitles(video, res.orig || "", res.vi || "", res.sub2 || "", false);
              }
            }
          );
        };

        state.audioRecorder = recorder;
        recorder.start();
        state.audioLoopTimer = setTimeout(() => {
          if (recorder.state === "recording") {
            try {
              recorder.stop();
            } catch {}
          }
          if (state.audioCaptureActive && state.userWantsAudioCapture) recordNext();
        }, sliceMs);
      } catch {
        state.audioLoopTimer = setTimeout(recordNext, 800);
      }
    };
    recordNext();
    return { ok: true, tier: 3 };
  }

  async function tryTranscribeVideoMedia(video, { manual = false, fromTime = 0, allowLiveFallback = true } = {}) {
    if (!video || isYouTube()) return { ok: false, reason: "UNSUPPORTED" };
    syncVideoSourceState(video);
    const state = getVideoState(video);
    if (state.mediaTranscribeInFlight) return { ok: false, reason: "IN_FLIGHT" };

    const mediaSrc = getVideoMediaSrc(video);
    const isDirectHttp = /^https?:\/\//i.test(mediaSrc);
    const isBlobMse = /^blob:/i.test(mediaSrc);

    const notifyNoKey = () => {
      state.userWantsAudioCapture = false;
      if (manual) {
        state.shownNoKeyToast = true;
        showSyncToast(video, "🔑 AI nghe cần API Key miễn phí (Groq khuyên dùng hoặc Gemini). Bấm icon Toad để lấy Key — hoặc dùng video có CC!");
      }
    };

    // Tier 1: Direct HTTP(S) Media URL (Messenger sent clips, Discord, Telegram, Reddit...)
    if (isDirectHttp) {
      state.mediaTranscribeInFlight = true;
      const token = ++state.mediaReqToken;
      updateToadButtonUI(video);
      if (manual) showSyncToast(video, "⏳ Đang tạo phụ đề AI đồng bộ cho video...");

      const res = await sendTranscribeMediaSegments({
        mediaUrl: mediaSrc,
        mimeType: "",
        videoTitle: getVideoTitle(),
        videoContext: getVideoContext(),
        durationSec: Number.isFinite(video.duration) ? video.duration : 0,
        timeOffsetSec: 0
      });

      if (state.mediaReqToken !== token) {
        if (state.mediaTranscribeInFlight) state.mediaTranscribeInFlight = false;
        updateToadButtonUI(video);
        return { ok: false, reason: "CANCELLED" };
      }

      state.mediaTranscribeInFlight = false;
      if (res?.ok && Array.isArray(res.cues) && res.cues.length > 0) {
        state.syncedCuesKey = mediaSrc;
        state.userWantsAudioCapture = false;
        const added = mergeSyncedCues(video, res.cues);
        if (manual) showSyncToast(video, `✨ Đã tạo ${added} câu phụ đề AI đồng bộ!`);
        return { ok: true, tier: 1, count: added };
      }
      updateToadButtonUI(video);
      if (res?.error === "NO_KEY") {
        notifyNoKey();
        return { ok: false, error: "NO_KEY" };
      }
      // Fall through to Tier 3 when direct fetch is too large or fails
      if (allowLiveFallback && !video.paused && !video.ended) {
        return startLiveMediaRecorderCapture(video, { manual });
      }
      return { ok: false, error: res?.error || "TIER1_FAILED" };
    }

    // Tier 2: blob: MSE Audio via REQUEST_MSE_AUDIO to content/media-hook.js
    if (isBlobMse) {
      state.mediaTranscribeInFlight = true;
      const token = ++state.mediaReqToken;
      updateToadButtonUI(video);
      if (manual) showSyncToast(video, "⏳ Đang trích xuất âm thanh MSE để tạo phụ đề AI...");

      const reqFrom = Math.max(0, Math.floor(Number(fromTime) || 0));
      const mseRes = await requestMseAudio(mediaSrc, reqFrom, 120);

      if (state.mediaReqToken !== token) {
        if (state.mediaTranscribeInFlight) state.mediaTranscribeInFlight = false;
        updateToadButtonUI(video);
        return { ok: false, reason: "CANCELLED" };
      }

      if (mseRes?.ok && mseRes.bytes && mseRes.bytes.length > 0 && mseRes.bytes.length <= 24 * 1024 * 1024) {
        const audioBase64 = uint8ToBase64(mseRes.bytes);
        if (audioBase64) {
          const offsetSec = Number.isFinite(mseRes.bufferedStart) ? Math.max(0, mseRes.bufferedStart) : reqFrom;
          const res = await sendTranscribeMediaSegments({
            audioBase64,
            mimeType: mseRes.mimeType || "audio/mp4",
            videoTitle: getVideoTitle(),
            videoContext: getVideoContext(),
            durationSec: Number.isFinite(video.duration) ? video.duration : 0,
            timeOffsetSec: offsetSec
          });

          if (state.mediaReqToken !== token) {
            if (state.mediaTranscribeInFlight) state.mediaTranscribeInFlight = false;
            updateToadButtonUI(video);
            return { ok: false, reason: "CANCELLED" };
          }

          state.mediaTranscribeInFlight = false;
          if (res?.ok && Array.isArray(res.cues) && res.cues.length > 0) {
            state.syncedCuesKey = mediaSrc;
            state.userWantsAudioCapture = false;
            const added = mergeSyncedCues(video, res.cues);
            if (Number.isFinite(mseRes.bufferedEnd)) {
              scheduleMseFollowup(video, mseRes.bufferedEnd);
            }
            if (manual) showSyncToast(video, `✨ Đã tạo ${added} câu phụ đề AI đồng bộ!`);
            return { ok: true, tier: 2, count: added };
          }
          updateToadButtonUI(video);
          if (res?.error === "NO_KEY") {
            notifyNoKey();
            return { ok: false, error: "NO_KEY" };
          }
        }
      }
      state.mediaTranscribeInFlight = false;
      updateToadButtonUI(video);
    }

    // Tier 3: Live captureStream() / MediaRecorder fallback (live stream, srcObject, or MEDIA_TOO_LARGE)
    if (allowLiveFallback && (!video.paused || manual) && !video.ended) {
      return startLiveMediaRecorderCapture(video, { manual });
    }
    state.userWantsAudioCapture = false;
    updateToadButtonUI(video);
    return { ok: false, error: "UNAVAILABLE" };
  }

  async function startVideoAudioCapture(video) {
    if (!video) return;
    syncVideoSourceState(video);
    const state = getVideoState(video);

    if (state.mediaTranscribeInFlight) {
      state.mediaReqToken = (state.mediaReqToken || 0) + 1;
      state.mediaTranscribeInFlight = false;
      state.userWantsAudioCapture = false;
      if (state.mseFollowupTimer) {
        clearTimeout(state.mseFollowupTimer);
        state.mseFollowupTimer = null;
      }
      updateToadButtonUI(video, "idle");
      showSyncToast(video, "⏹️ Đã dừng tạo phụ đề AI.");
      return;
    }

    if (state.audioCaptureActive || state.userWantsAudioCapture) {
      stopVideoAudioCapture(video, true);
      return;
    }

    if (state.syncedCues.length === 0 && !isYouTube()) {
      state.userWantsAudioCapture = true;
      const res = await tryTranscribeVideoMedia(video, {
        manual: true,
        fromTime: Math.max(0, Math.floor(video.currentTime || 0)),
        allowLiveFallback: true
      });
      if (res?.ok && res.tier !== 3) {
        state.userWantsAudioCapture = false;
        updateToadButtonUI(video, "idle");
      }
      return;
    }

    return startLiveMediaRecorderCapture(video, { manual: true });
  }

  function isSubActiveForVideo(video) {
    if (!video) return false;
    const st = getVideoState(video);
    const curSettings = root.VieContent?.getCurrentSettings?.();
    const globalOn = curSettings ? curSettings.enabled !== false : true;
    return Boolean(globalOn && !st.subMuted);
  }

  function syncVideoNativeCcVisibility(video) {
    if (!video) return;
    const st = getVideoState(video);
    const active = isSubActiveForVideo(video);
    const container =
      (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) ||
      video.parentElement ||
      null;
    const ytPlayer = video.closest?.(".html5-video-player") || (container?.classList?.contains?.("html5-video-player") ? container : null);

    if (active) {
      if (!root.VieDOM?.isUnlaidOutVideoInRealDom?.(video) && !root.VieDOM?.isDecorativeOrTinyVideo?.(video)) {
        container?.classList?.add?.("vie-player-active");
        if (container?.classList?.contains?.("html5-video-player")) {
          container.classList.add("vie-yt-active");
        }
        if (ytPlayer) {
          ytPlayer.classList?.add?.("vie-player-active", "vie-yt-active");
        }
      }
      if (video.textTracks) {
        for (const track of video.textTracks) {
          if (!track || (track.kind !== "subtitles" && track.kind !== "captions")) continue;
          if (track.mode === "showing") {
            st.activeTrack = track;
            track._vieWasShowing = true;
            track._vieExpectedMode = "hidden";
            track.mode = "hidden";
          }
        }
      }
    } else {
      container?.classList?.remove?.("vie-player-active", "vie-yt-active");
      if (ytPlayer) {
        ytPlayer.classList?.remove?.("vie-player-active", "vie-yt-active");
      }
      if (video.textTracks) {
        for (const track of video.textTracks) {
          if (!track || (track.kind !== "subtitles" && track.kind !== "captions")) continue;
          if (st.activeTrack && track !== st.activeTrack) continue;
          if (track._vieWasShowing && track.mode === "hidden") {
            track._vieExpectedMode = "showing";
            track.mode = "showing";
          }
        }
      }
    }
  }

  function resyncActiveCaptions(video) {
    if (!video) return false;
    syncVideoSourceState(video);
    if (renderYouTubeByTime(video)) return true;
    if (renderVideoSyncedCuesByTime(video)) return true;

    const st = getVideoState(video);
    if (st.subMuted) return false;
    const cb = st.onCaptionCallback || root.VieContent?.onCaptionReceived;
    if (typeof cb !== "function") return false;

    if (video.textTracks) {
      const t = Math.max(0, Number(video.currentTime) || 0);
      const allTracks = Array.from(video.textTracks);
      const orderedTracks = [
        ...allTracks.filter((tr) => tr && tr.mode === "showing"),
        ...(st.activeTrack ? [st.activeTrack] : []),
        ...allTracks
      ].filter((tr, i, arr) => tr && arr.indexOf(tr) === i);

      for (const track of orderedTracks) {
        if (!track || (track.kind !== "subtitles" && track.kind !== "captions")) continue;
        if (track.mode === "disabled") continue;
        if (st.activeTrack && st.activeTrack !== track && st.activeTrack.mode !== "disabled" && track.mode !== "showing") {
          continue;
        }
        if (track.mode === "showing" && isSubActiveForVideo(video)) {
          st.activeTrack = track;
          track._vieWasShowing = true;
          track._vieExpectedMode = "hidden";
          track.mode = "hidden";
        }

        let cues = track.activeCues ? Array.from(track.activeCues) : [];
        if (!cues.length && track.cues && track.cues.length) {
          cues = Array.from(track.cues).filter(
            (c) => c && Number.isFinite(c.startTime) && Number.isFinite(c.endTime) && c.startTime <= t && t < c.endTime
          );
        }
        const text = cues.map((c) => normalizeSubtitleText(c.text || "")).filter(Boolean).join(" ");
        if (text) {
          st.hasReceivedAnySubtitle = true;
          let nextText = "";
          if (track.cues && track.cues.length > 1) {
            const allCues = Array.from(track.cues);
            const lastActive = cues[cues.length - 1];
            const curIdx = allCues.indexOf(lastActive);
            if (curIdx >= 0 && curIdx + 1 < allCues.length) {
              nextText = normalizeSubtitleText(allCues[curIdx + 1].text || "");
            }
          }
          cb(video, text, true, nextText);
          return true;
        }
      }
    }

    if (typeof document !== "undefined") {
      const scopeRoot =
        (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) ||
        (root.VieDOM?.findBestVideoContainer && root.VieDOM.findBestVideoContainer(video)) ||
        video.parentElement ||
        document;
      for (const cfg of getApplicableCaptionConfigs()) {
        if (isYouTube() && ytCueState.cues.length) break;
        const matchedPlayer = video.closest?.(cfg.playerSelector);
        const useMatched = matchedPlayer && (
          cfg.name === "youtube" ||
          (!matchedPlayer.querySelector?.("[role='textbox'][contenteditable='true']") &&
           (matchedPlayer.querySelectorAll?.("video")?.length || 0) <= 1)
        );
        const player = cfg.name === "generic" ? scopeRoot : (useMatched ? matchedPlayer : (scopeRoot || document));
        if (!player || typeof player.querySelectorAll !== "function") continue;
        const containers = player.querySelectorAll(cfg.containerSelector);
        for (const captionContainer of containers) {
          if (isIgnoredCaptionCandidate(captionContainer)) continue;
          const text = extractCaptionContainerText(captionContainer, cfg);
          if (text && !looksLikePlayerChromeOrTimestampText(text)) {
            st.hasReceivedAnySubtitle = true;
            cb(video, text, true);
            return true;
          }
        }
      }
    }

    return false;
  }

  function queryScopedButtons(container, className) {
    if (!container) return [];
    if (typeof container.querySelectorAll === "function") {
      try {
        return Array.from(container.querySelectorAll(`:scope > .${className}`));
      } catch {}
    }
    if (container.children) {
      return Array.from(container.children).filter(
        (el) => el?.classList?.contains?.(className) || String(el?.className || "").split(/\s+/).includes(className)
      );
    }
    return [];
  }

  function toggleQuickSubMute(video) {
    if (!video) return false;
    const st = getVideoState(video);
    st.subMuted = !st.subMuted;
    const container =
      (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) ||
      video.parentElement ||
      null;
    const ov =
      video._vieOverlay ||
      container?.querySelector?.(":scope > .vie-overlay") ||
      container?.querySelector?.(".vie-overlay") ||
      null;
    if (ov) ov._subMuted = st.subMuted;

    syncVideoNativeCcVisibility(video);

    if (st.subMuted) {
      root.VieDOM?.playUiSound?.("toggle_off");
      root.VieDOM?.hideOverlay(video);
      showSyncToast(video, "🙈 Đã tạm ẩn phụ đề trên video");
    } else {
      root.VieDOM?.playUiSound?.("toggle_on");
      st.lastCueText = "";
      st.lastCueIndex = -1;
      st.lastText = "";
      st.lastRenderedSeq = 0;
      if (st.hideTimer) {
        clearTimeout(st.hideTimer);
        st.hideTimer = null;
      }
      if (st.throttleTimer) {
        clearTimeout(st.throttleTimer);
        st.throttleTimer = null;
      }
      const restored = resyncActiveCaptions(video);
      if (!restored && st.audioCaptureActive && ov?.querySelector?.(".vie-vi")?.textContent?.trim()) {
        ov.classList.remove("vie-hidden");
      }
      showSyncToast(video, "👁️ Đã bật lại phụ đề — Bắt kịp ngay nhịp phim hiện tại!");
    }
    root.ViePlayerToolbar?.syncVideoUI?.(video);
    return st.subMuted;
  }

  function ensureToadAudioButton(video) {
    if (!video || !isCaptionsContextAlive()) return;
    if (root.VieDOM?.isUnlaidOutVideoInRealDom?.(video)) return;
    if (root.VieDOM?.isDecorativeOrTinyVideo?.(video)) return;

    const state = getVideoState(video);
    const container =
      (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) ||
      (root.VieDOM?.findBestVideoContainer && root.VieDOM.findBestVideoContainer(video)) ||
      video.closest?.(".html5-video-player, .video-js, .jwplayer, .plyr") ||
      video.parentElement ||
      document.body;
    if (!container) return;

    // Xoá bỏ hoàn toàn 2 khung tròn góc video cũ (Sub: BẬT & AI Nghe/Đang dịch phụ đề)
    // vì đã có thanh công cụ gọn nhẹ ViePlayerToolbar bên cạnh / trên thanh điều khiển video.
    queryScopedButtons(container, "vie-toad-audio-btn").forEach((b) => b.remove?.());
    queryScopedButtons(container, "vie-quick-sub-toggle").forEach((b) => b.remove?.());
    state.toadBtnEl = null;
    state.subToggleBtnEl = null;

    root.ViePlayerToolbar?.mountForVideo?.(video);
    updateToadButtonUI(video);
  }

  function updateToadButtonUI(video, _mode = "idle") {
    if (!video) return;
    root.ViePlayerToolbar?.syncVideoUI?.(video);
  }

  function extractCaptionContainerText(captionContainer, cfg = null) {
    if (!captionContainer) return "";
    let raw = "";
    try {
      if (typeof captionContainer.querySelectorAll === "function") {
        const visualLines = captionContainer.querySelectorAll(".caption-visual-line");
        if (visualLines && visualLines.length > 0) {
          const lineTexts = [];
          visualLines.forEach((line) => {
            const segs = line.querySelectorAll?.(".ytp-caption-segment");
            if (segs && segs.length > 0) {
              const joined = Array.from(segs)
                .map((s) => (s.textContent || "").trim())
                .filter(Boolean)
                .join(" ");
              if (joined) lineTexts.push(joined);
            } else {
              const lt = (line.textContent || "").trim();
              if (lt) lineTexts.push(lt);
            }
          });
          raw = lineTexts.join("\n");
        } else if (cfg?.segmentSelector) {
          const segs = captionContainer.querySelectorAll(cfg.segmentSelector);
          if (segs && segs.length > 0) {
            raw = Array.from(segs)
              .map((s) => (s.textContent || "").trim())
              .filter(Boolean)
              .join(" ");
          }
        }
      }
    } catch {}
    if (!raw) {
      raw = captionContainer.textContent || "";
    }
    const cleaned = String(raw).replace(/[\u200B-\u200D\uFEFF]/g, "");
    return normalizeSubtitleText(cleaned);
  }

  const OWN_EXTENSION_UI_SELECTOR =
    ".vie-overlay, .vie-player-panel, .vie-player-ctrl-dock, .vie-player-ctrl-btn, .vie-toad-audio-btn, .vie-quick-sub-toggle, .vie-sync-toast, #vie-mobile-dock, #vie-selection-bubble, .vie-chat-bilingual-card, .vie-chat-pill, .vie-web-pill, #vie-manga-toolbar";
  const INTERACTIVE_NON_CAPTION_SELECTOR =
    "button, input, select, textarea, a, [role='button'], [role='switch'], [role='checkbox'], [role='radio'], [role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio'], [role='group'], [role='slider'], [role='toolbar'], [role='menu'], [role='dialog']";
  const PLAYER_CHROME_NON_CAPTION_SELECTOR =
    ".ytp-chrome-bottom, .ytp-chrome-top, .ytp-progress-bar-container, .ytp-progress-bar, .ytp-time-display, .ytp-time-wrapper, .ytp-tooltip, .ytp-chapter-container, .ytp-chapter-hover-container, .ytp-scrubber-container, .ytp-bezel-text-wrapper, .ytp-a11y-announce, .ytp-settings-menu, .ytp-popup, .vjs-control-bar, .plyr__controls, .jw-controlbar, .shaka-bottom-controls, .bpx-player-control-wrap, .art-bottom, .dplayer-controller, [role='progressbar'], [role='status'], [role='alert']";
  const NON_PLAYER_HEADING_SELECTOR =
    "h1, h2, h3, h4, h5, h6, [class*='lesson-subtitle' i], [class*='course-subtitle' i], [class*='section-subtitle' i], [class*='page-subtitle' i]";

  function looksLikePlayerChromeOrTimestampText(rawText) {
    const s = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!s) return false;
    if (/^(?:\d{1,2}:)?\d{1,2}:\d{2}(?:\s*[\/\-–—•·|]\s*(?:\d{1,2}:)?\d{1,2}:\d{2})*$/.test(s)) return true;
    if (/\b(?:\d{1,2}:)?\d{1,2}:\d{2}\s*\/\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\b/.test(s)) return true;
    if (/^(?:seek slider|playback rate|volume)\b/i.test(s)) return true;
    if (/\b\d+\s+(?:hours?|minutes?|seconds?|giờ|phút|giây)\b.*\b(?:of|trên)\s+\d+\s+(?:hours?|minutes?|seconds?|giờ|phút|giây)\b/i.test(s)) {
      return true;
    }
    return false;
  }

  function getApplicableCaptionConfigs() {
    if (isYouTube()) {
      return PLATFORM_CAPTION_CONFIGS.filter((c) => c.name === "youtube");
    }
    const host = typeof location !== "undefined" ? String(location.hostname || "") : "";
    return PLATFORM_CAPTION_CONFIGS.filter(
      (c) => c.name !== "youtube" && (!c.hostPattern || !host || c.hostPattern.test(host))
    );
  }

  function hasWatchedCaptionAncestor(el, stopAt = null) {
    let cur = el?.parentElement || null;
    while (cur && cur !== stopAt) {
      if (watchedCaptionContainers.has(cur)) return true;
      cur = cur.parentElement || null;
    }
    return false;
  }

  function isIgnoredCaptionCandidate(el) {
    if (!el) return true;
    if (el.closest?.(OWN_EXTENSION_UI_SELECTOR)) return true;
    if (el.matches?.(INTERACTIVE_NON_CAPTION_SELECTOR)) return true;
    if (el.matches?.(PLAYER_CHROME_NON_CAPTION_SELECTOR)) return true;
    if (el.closest?.(PLAYER_CHROME_NON_CAPTION_SELECTOR)) return true;
    if (el.matches?.(NON_PLAYER_HEADING_SELECTOR) || el.closest?.(NON_PLAYER_HEADING_SELECTOR)) return true;
    if (el.closest?.("button, [role='button'], [role='menu'], [role='toolbar']")) return true;
    return false;
  }

  function observePlatformCaptions(video, onCaption) {
    if (!video || typeof onCaption !== "function") return;
    const scopeRoot =
      (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) ||
      (root.VieDOM?.findBestVideoContainer && root.VieDOM.findBestVideoContainer(video)) ||
      video.parentElement ||
      document;
    for (const cfg of getApplicableCaptionConfigs()) {
      const matchedPlayer = video.closest?.(cfg.playerSelector);
      const useMatched = matchedPlayer && (
        cfg.name === "youtube" ||
        (!matchedPlayer.querySelector?.("[role='textbox'][contenteditable='true']") &&
         (matchedPlayer.querySelectorAll?.("video")?.length || 0) <= 1)
      );
      const player = cfg.name === "generic" ? scopeRoot : (useMatched ? matchedPlayer : (scopeRoot || document));
      if (!player || typeof player.querySelectorAll !== "function") continue;
      const containers = player.querySelectorAll(cfg.containerSelector);
      containers.forEach((captionContainer) => {
        if (isIgnoredCaptionCandidate(captionContainer)) return;
        if (watchedCaptionContainers.has(captionContainer)) return;
        if (hasWatchedCaptionAncestor(captionContainer, player)) return;
        watchedCaptionContainers.add(captionContainer);

        if (isSubActiveForVideo(video)) {
          player.classList?.add("vie-player-active");
          if (player.classList?.contains?.("html5-video-player")) {
            player.classList.add("vie-yt-active");
          }
        }

        let captionObserver = null;
        const readCaption = () => {
          if (!isCaptionsContextAlive()) {
            captionObserver?.disconnect?.();
            return;
          }
          if (isYouTube() && ytCueState.cues.length) return;
          const stCur = getVideoState(video);
          if (!isYouTube() && stCur.syncedCues?.length > 0) return;
          const text = extractCaptionContainerText(captionContainer, cfg);
          if (text && looksLikePlayerChromeOrTimestampText(text)) return;
          if (text) {
            stCur.hasReceivedAnySubtitle = true;
          }
          onCaption(video, text, !cfg.isStreaming);
        };

        if (typeof MutationObserver !== "undefined") {
          captionObserver = new MutationObserver(readCaption);
          captionObserver.observe(captionContainer, { childList: true, subtree: true, characterData: true });
        }
        readCaption();
      });
    }
  }

  function bindTextTrack(video, track, onCaption) {
    if (watchedTracks.has(track)) return;
    if (track.kind !== "subtitles" && track.kind !== "captions") return;
    watchedTracks.add(track);

    const emitActiveCues = () => {
      const st = getVideoState(video);
      if (!isYouTube() && st.syncedCues?.length > 0) return;
      if (st.activeTrack && st.activeTrack !== track && st.activeTrack.mode !== "disabled" && track.mode !== "showing") {
        return;
      }
      if (track.mode === "showing" && isSubActiveForVideo(video)) {
        st.activeTrack = track;
        track._vieWasShowing = true;
        track._vieExpectedMode = "hidden";
        track.mode = "hidden";
      }
      const cues = track.activeCues ? Array.from(track.activeCues) : [];
      const text = cues.map((c) => normalizeSubtitleText(c.text || "")).filter(Boolean).join(" ");
      if (text && cues.length > 0) {
        st.hasReceivedAnySubtitle = true;
        const activeCue = cues[cues.length - 1];
        const cueStart = Number(activeCue?.startTime);
        const cueEnd = Number(activeCue?.endTime);
        if (Number.isFinite(cueStart) && Number.isFinite(cueEnd) && cueEnd > cueStart) {
          st.activeCueTiming = { start: cueStart, end: cueEnd, text };
          st.hasTimedCueActive = true;
          const offset = st.subSyncOffset || 0;
          handleTimedCueAutoPause(video, st, st.activeCueTiming, cueEnd + offset);
          ensureVideoPlaybackTicker(video);
        }
      } else {
        if (st.activeCueTiming) {
          handleTimedCueAutoPause(video, st, null, 0);
        }
        st.activeCueTiming = null;
        st.hasTimedCueActive = Boolean(st.syncedCues?.length > 0 || (isYouTube() && ytCueState.cues.length > 0));
      }

      let nextText = "";
      if (cues.length > 0 && track.cues && track.cues.length > 1) {
        const lastActive = cues[cues.length - 1];
        const allCues = Array.from(track.cues);
        const curIdx = allCues.indexOf(lastActive);
        if (curIdx >= 0 && curIdx + 1 < allCues.length) {
          nextText = normalizeSubtitleText(allCues[curIdx + 1].text || "");
          if (!st.subMuted) {
            const upcoming = allCues
              .slice(curIdx + 1, curIdx + 11)
              .map((c) => ({ text: normalizeSubtitleText(c.text || "") }))
              .filter((c) => c.text);
            if (upcoming.length > 0) {
              prefetchUpcomingCues(upcoming, 0, 8, false);
            }
          }
        }
      }

      onCaption(video, text, true, nextText);
    };

    if (track.mode === "showing" && isSubActiveForVideo(video)) {
      const st = getVideoState(video);
      st.activeTrack = track;
      track._vieWasShowing = true;
      track._vieExpectedMode = "hidden";
      track.mode = "hidden";
    }
    track.addEventListener("cuechange", emitActiveCues);
    if (track.activeCues && track.activeCues.length > 0) {
      emitActiveCues();
    }
  }

  function hasActiveTextTracks(video) {
    if (!video?.textTracks) return false;
    for (const t of video.textTracks) {
      if ((t?.kind === "subtitles" || t?.kind === "captions") && t.mode !== "disabled") {
        if ((t.cues && t.cues.length > 0) || (t.activeCues && t.activeCues.length > 0)) {
          return true;
        }
      }
    }
    return false;
  }

  function syncActiveTrackCueTiming(video, state) {
    if (!video || !state?.activeCueTiming) return;
    if ((isYouTube() && ytCueState.cues.length > 0) || state.syncedCues?.length > 0) return;
    const offset = state.subSyncOffset || 0;
    const t = Math.max(0, (Number(video.currentTime) || 0) - offset);
    const timing = state.activeCueTiming;
    const cue = t >= timing.start - 0.15 && t <= timing.end + 0.65 ? timing : null;
    state.hasTimedCueActive = true;
    handleTimedCueAutoPause(video, state, cue, cue ? timing.end + offset : 0);
  }

  function ensureVideoPlaybackTicker(video) {
    if (!video || typeof setInterval !== "function") return;
    const state = getVideoState(video);
    const shouldTick =
      !video.paused &&
      !video.ended &&
      video.isConnected !== false &&
      (state.syncedCues?.length > 0 ||
        Boolean(state.activeCueTiming) ||
        (typeof video._vieLoopA === "number" && typeof video._vieLoopB === "number") ||
        Boolean(video._vieAutoPause));

    if (!shouldTick) {
      if (state.playbackTicker) {
        clearInterval(state.playbackTicker);
        state.playbackTicker = null;
      }
      return;
    }
    if (state.playbackTicker) return;
    state.playbackTicker = setInterval(() => {
      if (
        !isCaptionsContextAlive() ||
        video.paused ||
        video.ended ||
        video.isConnected === false
      ) {
        clearInterval(state.playbackTicker);
        state.playbackTicker = null;
        return;
      }
      const a = video._vieLoopA;
      const b = video._vieLoopB;
      if (typeof a === "number" && typeof b === "number" && b > a + 0.15) {
        if (video.currentTime >= b && video.currentTime < b + 2.5) {
          video.currentTime = a;
        }
      }
      if (!isYouTube()) {
        if (!renderVideoSyncedCuesByTime(video)) {
          syncActiveTrackCueTiming(video, state);
        }
      } else {
        syncActiveTrackCueTiming(video, state);
      }
    }, 65);
  }

  function getActiveCuesForVideo(video) {
    if (!video) return [];
    const st = getVideoState(video);
    if (isYouTube() && ytCueState.cues.length > 0) {
      return ytCueState.cues;
    }
    if (st.syncedCues && st.syncedCues.length > 0) {
      return st.syncedCues;
    }
    if (video.textTracks) {
      const allTracks = Array.from(video.textTracks);
      const preferred =
        (st.activeTrack && st.activeTrack.mode !== "disabled" && st.activeTrack.cues?.length ? st.activeTrack : null) ||
        allTracks.find((t) => (t?.kind === "subtitles" || t?.kind === "captions") && t.mode !== "disabled" && t.cues?.length);
      if (preferred?.cues?.length) {
        return Array.from(preferred.cues).map((c) => ({
          start: Number(c.startTime) || 0,
          end: Number(c.endTime) || (Number(c.startTime) || 0) + 2.0,
          text: normalizeSubtitleText(c.text || "")
        })).filter((c) => c.text);
      }
    }
    if (st.liveHistoryCues && st.liveHistoryCues.length > 0) {
      return st.liveHistoryCues;
    }
    return [];
  }

  function loopCueByTime(video, startSec, endSec, labels = {}) {
    if (!video) return false;
    const a = Math.max(0, Number(startSec) || 0);
    const b = Math.max(a + 0.5, Number(endSec) || (a + 2.0));
    const ov = getScopedVideoOverlay(video);
    const loopBtn = ov?.querySelector?.(".vie-learn-loop-btn");

    if (
      typeof video._vieLoopA === "number" &&
      typeof video._vieLoopB === "number" &&
      Math.abs(video._vieLoopA - a) < 0.2 &&
      Math.abs(video._vieLoopB - b) < 0.2
    ) {
      video._vieLoopA = null;
      video._vieLoopB = null;
      if (loopBtn) {
        loopBtn.classList?.remove?.("active");
        loopBtn.textContent = "🔁 Lặp A-B";
      }
      ensureVideoPlaybackTicker(video);
      showSyncToast(video, labels.offToast || "⏹️ Đã tắt Lặp câu thoại");
      return false;
    }

    video._vieLoopA = a;
    video._vieLoopB = b;
    try { video.currentTime = a; } catch {}
    if (video.paused) {
      try {
        const p = video.play?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch {}
    }
    if (loopBtn) {
      loopBtn.classList?.add?.("active");
      loopBtn.textContent = `🔁 ${a.toFixed(0)}-${b.toFixed(0)}s`;
    }
    ensureVideoPlaybackTicker(video);
    showSyncToast(
      video,
      labels.onToast || `🔁 Đang lặp câu thoại (${a.toFixed(1)}s – ${b.toFixed(1)}s)`
    );
    return true;
  }

  function loopCurrentCue(video) {
    if (!video) return false;
    const st = getVideoState(video);
    const cues = getActiveCuesForVideo(video);
    const cur = Number(video.currentTime) || 0;
    const offset = st.subSyncOffset || 0;
    const t = Math.max(0, cur - offset);
    let cue = null;
    if (cues.length > 0) {
      const idx = findCueIndexAtTime(cues, t);
      if (idx >= 0) {
        cue = cues[idx];
      } else {
        cue = cues[0];
      }
    }
    const a = cue ? Math.max(0, cue.start + offset) : Math.max(0, cur - 2.5);
    const b = cue ? Math.max(a + 0.5, cue.end + offset) : Math.max(a + 0.6, cur + 0.2);
    return loopCueByTime(video, a, b, {
      offToast: "⏹️ Đã tắt Lặp câu hiện tại",
      onToast: `🔁 Đang lặp câu hiện tại (${a.toFixed(1)}s – ${b.toFixed(1)}s)`
    });
  }

  function stepCue(video, dir = 1) {
    if (!video) return false;
    const st = getVideoState(video);
    const cues = getActiveCuesForVideo(video);
    const cur = Number(video.currentTime) || 0;
    const offset = st.subSyncOffset || 0;
    const t = Math.max(0, cur - offset);
    const step = Number(dir) < 0 ? -1 : 1;

    if (!cues.length) {
      const nextTime = Math.max(0, cur + step * 3);
      try { video.currentTime = nextTime; } catch {}
      showSyncToast(video, step < 0 ? "⏪ Lùi 3s" : "⏩ Tiến 3s");
      return true;
    }

    const idx = findCueIndexAtTime(cues, t);
    const targetIdx = step > 0
      ? (idx < 0 ? 0 : Math.min(cues.length - 1, idx + 1))
      : (idx <= 0 ? 0 : idx - 1);
    const targetCue = cues[targetIdx];
    if (!targetCue) return false;

    const seekAt = Math.max(0, (Number(targetCue.start) || 0) + offset + 0.02);
    try { video.currentTime = seekAt; } catch {}
    st.lastCueText = "";
    st.lastText = "";
    if (!renderYouTubeByTime(video) && !renderVideoSyncedCuesByTime(video)) {
      resyncActiveCaptions(video);
    }
    showSyncToast(video, step < 0 ? "⏮️ Câu trước" : "⏭️ Câu tiếp theo");
    return true;
  }

  function watchVideo(video, onCaption) {
    if (!video) return;
    const st = getVideoState(video);
    if (typeof onCaption === "function") st.onCaptionCallback = onCaption;
    syncVideoSourceState(video);

    if (watchedVideos.has(video)) {
      observePlatformCaptions(video, st.onCaptionCallback || onCaption);
      ensureToadAudioButton(video);
      ensureVideoPlaybackTicker(video);
      return;
    }
    watchedVideos.add(video);

    const player = (root.VieDOM?.getContainer ? root.VieDOM.getContainer(video) : video.closest?.(".html5-video-player")) || video.parentElement;
    if (isSubActiveForVideo(video) && player && !root.VieDOM?.isUnlaidOutVideoInRealDom?.(video) && !root.VieDOM?.isDecorativeOrTinyVideo?.(video)) {
      player.classList?.add("vie-player-active");
      if (player.classList?.contains?.("html5-video-player")) {
        player.classList.add("vie-yt-active");
      }
    }

    observePlatformCaptions(video, onCaption);
    if (isYouTube()) startYouTubePrefetch(video);
    autoEnsureYouTubeCC(video);
    ensureToadAudioButton(video);

    if (video.textTracks) {
      for (const t of video.textTracks) bindTextTrack(video, t, onCaption);
      video.textTracks.addEventListener?.("addtrack", (e) => {
        if (e.track) bindTextTrack(video, e.track, onCaption);
      });
      video.textTracks.addEventListener?.("change", () => {
        const tracks = Array.from(video.textTracks || []).filter(
          (t) => t && (t.kind === "subtitles" || t.kind === "captions")
        );
        const externalShowing = tracks.find(
          (t) => t.mode === "showing" && t._vieExpectedMode !== "showing"
        );
        if (externalShowing) {
          st.activeTrack = externalShowing;
          externalShowing._vieWasShowing = true;
          for (const other of tracks) {
            if (other !== externalShowing && (other._vieWasShowing || other.mode === "hidden")) {
              other._vieWasShowing = false;
              other._vieExpectedMode = "disabled";
              try { other.mode = "disabled"; } catch {}
            }
          }
          if (isSubActiveForVideo(video)) {
            externalShowing._vieExpectedMode = "hidden";
            try { externalShowing.mode = "hidden"; } catch {}
          }
          st.lastCueText = "";
          st.lastCueIndex = -1;
          st.lastText = "";
          resyncActiveCaptions(video);
        } else if (tracks.every((t) => t.mode === "disabled")) {
          st.activeTrack = null;
          for (const t of tracks) t._vieWasShowing = false;
        }
      });
    }

    const handleSeek = () => {
      syncVideoSourceState(video);
      const state = getVideoState(video);
      state.lastCueText = "";
      state.lastCueIndex = -1;
      state.lastText = "";
      state.lastAutoPausedCueKey = "";
      state.activeAutoPauseCueKey = "";
      state.reqSeq = (state.reqSeq || 0) + 1;
      state.lastRenderedSeq = state.reqSeq;
      state.lastFinalRenderedSeq = state.reqSeq;
      state.aiRefinePendingSince = 0;
      if (state.hideTimer) {
        clearTimeout(state.hideTimer);
        state.hideTimer = null;
      }
      if (state.throttleTimer) {
        clearTimeout(state.throttleTimer);
        state.throttleTimer = null;
      }
      if (state.aiRefineTimer) {
        clearTimeout(state.aiRefineTimer);
        state.aiRefineTimer = null;
      }
      if (!renderYouTubeByTime(video) && !renderVideoSyncedCuesByTime(video)) {
        setTimeout(() => {
          if (!renderYouTubeByTime(video) && !renderVideoSyncedCuesByTime(video)) {
            resyncActiveCaptions(video);
          }
        }, 70);
      } else if (!isYouTube() && state.syncedCues.length > 0 && /^blob:/i.test(getVideoMediaSrc(video)) && !state.mediaTranscribeInFlight) {
        const t = Math.max(0, Number(video.currentTime) || 0);
        const idx = findCueIndexAtTime(state.syncedCues, t);
        const hasCueAtSeek = idx >= 0 && t <= state.syncedCues[idx].end + 3;
        if (!hasCueAtSeek && t > (state.mseBufferedEnd || 0) + 1) {
          tryTranscribeVideoMedia(video, { manual: false, fromTime: Math.floor(t), allowLiveFallback: false });
        }
      }
    };

    video.addEventListener("seeking", handleSeek);
    video.addEventListener("seeked", handleSeek);

    const hasAudioTranscriptionCapability = (s) => {
      if (!s || typeof s !== "object") return false;
      if (s.whisperEnabled) return true;
      const pool = [s.apiKey, s.groqApiKey, s.geminiApiKey, ...(String(s.backupKeys || "").split(/[\r\n,;|\s]+/))];
      for (const raw of pool) {
        const k = String(raw || "").trim();
        if (!k) continue;
        if (/^(?:gsk_|AIza|AQ\.)/.test(k)) return true;
        const det = root.VieStorage?.detectProviderFromKey?.(k);
        if (det === "gemini" || det === "groq") return true;
      }
      return false;
    };

    let autoAudioTimer = null;
    const checkAutoTranslate = async () => {
      syncVideoSourceState(video);
      autoEnsureYouTubeCC(video);
      ensureToadAudioButton(video);
      ensureVideoPlaybackTicker(video);
      if (!renderYouTubeByTime(video)) renderVideoSyncedCuesByTime(video);
      updateToadButtonUI(video);

      if (root.VieDOM?.isDecorativeOrTinyVideo?.(video)) return;

      // Nếu sau 900ms phát mà video không có phụ đề CC và không có synced cues (Facebook, Messenger, Discord, Telegram, TikTok, HTML5)
      // Tự động kích hoạt pipeline 3 tầng chỉ khi có nguồn nghe AI / Whisper khả dụng (không bật thông báo hỏi key vô cớ)
      if (autoAudioTimer) clearTimeout(autoAudioTimer);
      autoAudioTimer = setTimeout(async () => {
        const curSt = getVideoState(video);
        if (
          video.paused ||
          video.ended ||
          curSt.hasReceivedAnySubtitle ||
          hasActiveTextTracks(video) ||
          (isYouTube() && (ytCueState.loading || ytCueState.cues.length > 0)) ||
          curSt.syncedCues.length > 0 ||
          curSt.audioCaptureActive ||
          curSt.mediaTranscribeInFlight
        ) {
          return;
        }
        const s = await root.VieStorage?.getSettings?.();
        if (
          s?.enabled !== false &&
          s?.autoAudioNoCC !== false &&
          !curSt.userWantsAudioCapture &&
          hasAudioTranscriptionCapability(s)
        ) {
          if (!isYouTube()) {
            tryTranscribeVideoMedia(video, {
              manual: false,
              fromTime: Math.max(0, Math.floor(video.currentTime || 0)),
              allowLiveFallback: true
            });
          } else {
            const ccBtn = typeof document !== "undefined" ? document.querySelector(".ytp-subtitles-button") : null;
            const hasNativeYtCcBtn = Boolean(ccBtn && ccBtn.style.display !== "none" && !ccBtn.hasAttribute("disabled"));
            if (!hasNativeYtCcBtn) {
              startLiveMediaRecorderCapture(video, { manual: false });
            }
          }
        }
      }, 900);
    };

    video.addEventListener("play", checkAutoTranslate);
    video.addEventListener("playing", checkAutoTranslate);
    video.addEventListener("pause", () => ensureVideoPlaybackTicker(video));
    video.addEventListener("ended", () => ensureVideoPlaybackTicker(video));
    video.addEventListener("loadedmetadata", () => {
      syncVideoSourceState(video);
      ensureToadAudioButton(video);
    });
    video.addEventListener("loadeddata", () => {
      syncVideoSourceState(video);
      autoEnsureYouTubeCC(video);
      ensureToadAudioButton(video);
      if (isYouTube()) startYouTubePrefetch(video);
    });
    video.addEventListener("loadstart", () => syncVideoSourceState(video));
    video.addEventListener("emptied", () => syncVideoSourceState(video));

    video.addEventListener("timeupdate", () => {
      syncVideoSourceState(video);
      const curSt = getVideoState(video);
      if (!renderYouTubeByTime(video)) {
        if (!renderVideoSyncedCuesByTime(video)) {
          syncActiveTrackCueTiming(video, curSt);
        }
      } else {
        syncActiveTrackCueTiming(video, curSt);
      }
      if (
        !isYouTube() &&
        !curSt.mediaTranscribeInFlight &&
        curSt.msePendingFollowupEnd > 0 &&
        /^blob:/i.test(getVideoMediaSrc(video)) &&
        Number.isFinite(video.duration) &&
        video.duration > curSt.msePendingFollowupEnd + 3 &&
        (video.currentTime || 0) >= curSt.msePendingFollowupEnd - 5
      ) {
        triggerMseFollowupSafely(video, curSt);
      }
    });
  }

  root.VieCaptions = {
    isYouTube,
    getBestTargetVideo,
    getVideoTitle,
    getVideoDescription,
    parseDescriptionSongQuery,
    getVideoContext,
    resetForNewVideo,
    getChannelName,
    looksLikeMusicVideo,
    normalizeSubtitleText,
    parseSubtitleFileToCues,
    renderVideoSyncedCuesByTime,
    recordLiveHistoryCue,
    isCrossOriginWithoutCors,
    tryTranscribeVideoMedia,
    watchVideo,
    getVideoState,
    autoEnsureYouTubeCC,
    loadYouTubeCues,
    stopYouTubePrefetch,
    renderYouTubeByTime,
    ensureToadAudioButton,
    updateToadButtonUI,
    updateOverlaySyncUI,
    adjustSubSyncOffset,
    resetSubSyncOffset,
    autoAlignSubtitleWithAudio,
    showSyncToast,
    correlateCuesWithReferenceTracks,
    correlateLiveAudioWithCues,
    isIncompleteClause,
    findCueIndexAtTime,
    prefetchUpcomingCues,
    looksLikeFragmentedEvents,
    mergeEventsIntoSentences,
    sanitizeTimedEventsWithNoiseBoundaries,
    requestYouTubeHookReplay,
    startVideoAudioCapture,
    extractYouTubeVideoId,
    ingestYouTubeTimedtext,
    observePlatformCaptions,
    isIgnoredCaptionCandidate,
    looksLikePlayerChromeOrTimestampText,
    extractCaptionContainerText,
    resyncActiveCaptions,
    toggleQuickSubMute,
    syncVideoNativeCcVisibility,
    ensureVideoPlaybackTicker,
    getActiveCuesForVideo,
    loopCueByTime,
    loopCurrentCue,
    stepCue,
    ytCueState
  };
})(typeof self !== "undefined" ? self : this);

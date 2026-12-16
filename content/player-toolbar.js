/**
 * VIE-Translate — Translate Toad AI
 * content/player-toolbar.js — Native video player toolbar button & sleek dark popover control panel
 * Works inside YouTube's control bar (.ytp-right-controls), major web video players
 * (Bilibili, Twitch, Video.js, Plyr, JWPlayer, Artplayer, DPlayer, Shaka, Vimeo, Netflix),
 * and as a clean auto-hiding bottom-right dock on generic HTML5 video websites.
 */

(function (root) {
  "use strict";

  const PLAYER_CONTROL_TARGETS = [
    {
      name: "youtube",
      barSelector: ".ytp-right-controls",
      insertMode: "prepend",
      extraClasses: ["ytp-button", "vie-ctrl-yt"]
    },
    {
      name: "twitch",
      barSelector: ".player-controls__right-control-group",
      insertMode: "prepend",
      extraClasses: ["vie-ctrl-native"]
    },
    {
      name: "bilibili",
      barSelector: ".bpx-player-control-bottom-right, .bilibili-player-video-control-bottom-right",
      insertMode: "prepend",
      extraClasses: ["vie-ctrl-native"]
    },
    {
      name: "videojs",
      barSelector: ".vjs-control-bar",
      insertBeforeSelector: ".vjs-picture-in-picture-control, .vjs-fullscreen-control",
      extraClasses: ["vjs-control", "vjs-button", "vie-ctrl-native"]
    },
    {
      name: "plyr",
      barSelector: ".plyr__controls",
      insertBeforeSelector: '.plyr__menu, [data-plyr="settings"], [data-plyr="pip"], [data-plyr="fullscreen"]',
      extraClasses: ["plyr__control", "vie-ctrl-native"]
    },
    {
      name: "jwplayer",
      barSelector: ".jw-button-container",
      insertBeforeSelector: ".jw-icon-settings, .jw-icon-fullscreen",
      extraClasses: ["jw-icon", "jw-icon-inline", "jw-button-color", "vie-ctrl-native"]
    },
    {
      name: "artplayer",
      barSelector: ".art-controls-right",
      insertMode: "prepend",
      extraClasses: ["art-control", "vie-ctrl-native"]
    },
    {
      name: "dplayer",
      barSelector: ".dplayer-icons-right",
      insertMode: "prepend",
      extraClasses: ["dplayer-icon", "vie-ctrl-native"]
    },
    {
      name: "shaka",
      barSelector: ".shaka-controls-button-panel",
      insertBeforeSelector: ".shaka-overflow-menu-button, .shaka-fullscreen-button",
      extraClasses: ["vie-ctrl-native"]
    },
    {
      name: "vimeo",
      barSelector: '[data-testid="controls-right"], .vp-controls',
      insertMode: "prepend",
      extraClasses: ["vie-ctrl-native"]
    },
    {
      name: "netflix",
      barSelector: '[data-uia="controls-standard"], .watch-video--bottom-controls-container, .NFPlayer .controls',
      insertMode: "append",
      extraClasses: ["vie-ctrl-native"]
    }
  ];

  const SIZE_PRESETS = [
    { value: "80", label: "80%" },
    { value: "90", label: "90%" },
    { value: "100", label: "100%" },
    { value: "115", label: "115%" },
    { value: "130", label: "130%" }
  ];

  const SPEED_PRESETS = ["0.75", "1", "1.25", "1.5", "2"];

  const STYLE_OPTIONS = [
    { value: "natural", label: "Tự nhiên" },
    { value: "cinema", label: "Điện ảnh" },
    { value: "academic", label: "Học thuật" },
    { value: "genz", label: "GenZ" },
    { value: "literal", label: "Sát nghĩa" },
    { value: "unhinged", label: "Unhinged" }
  ];

  const PROVIDER_OPTIONS = [
    { value: "free_ai", label: "Free AI 0-Key" },
    { value: "gemini", label: "Gemini" },
    { value: "groq", label: "Groq" },
    { value: "openai", label: "14+ Cloud AI" },
    { value: "ollama", label: "Local AI" },
    { value: "gtx", label: "5-Mirror GTX" }
  ];

  const BG_STYLE_OPTIONS = [
    { value: "toad", label: "Toad" },
    { value: "dark", label: "Tối đặc" },
    { value: "glass", label: "Kính mờ" },
    { value: "emerald", label: "Ngọc lục" },
    { value: "cinema", label: "Điện ảnh" },
    { value: "outline", label: "Không nền" }
  ];

  const FONT_STYLE_OPTIONS = [
    { value: "default", label: "Mặc định" },
    { value: "cinematic", label: "Điện ảnh" },
    { value: "comic", label: "Truyện" },
    { value: "handwritten", label: "Viết tay" },
    { value: "serif", label: "Serif" },
    { value: "mono", label: "Mono" }
  ];

  const STROKE_OPTIONS = [
    { value: "none", label: "Không" },
    { value: "soft", label: "Mảnh" },
    { value: "normal", label: "Vừa" },
    { value: "bold", label: "Đậm" },
    { value: "heavy", label: "Siêu nét" }
  ];

  const ALIGN_OPTIONS = [
    { value: "left", label: "Trái" },
    { value: "center", label: "Giữa" },
    { value: "right", label: "Phải" }
  ];

  function normalizeBgStyle(val) {
    if (val === "solid") return "dark";
    if (val === "transparent") return "outline";
    return val || "toad";
  }

  function isDualSubEffective(s = currentSettings) {
    return s?.dualSub !== false && s?.secondaryLang !== "none";
  }

  const POS_PRESETS = [
    { label: "Đáy", value: "6" },
    { label: "Thấp", value: "18" },
    { label: "Cao", value: "45" },
    { label: "Đỉnh", value: "76" }
  ];

  const hadRuntimeId = Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
  const docElForGen = typeof document !== "undefined" ? document.documentElement : null;
  let myToolbarGen = "";
  if (docElForGen && typeof docElForGen.getAttribute === "function" && typeof docElForGen.setAttribute === "function") {
    const nextGen = (Number(docElForGen.getAttribute("data-vie-toolbar-gen")) || 0) + 1;
    myToolbarGen = String(nextGen);
    docElForGen.setAttribute("data-vie-toolbar-gen", myToolbarGen);
  }

  function isToolbarContextAlive() {
    if (hadRuntimeId) {
      try {
        if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) return false;
      } catch {
        return false;
      }
    }
    if (myToolbarGen && typeof document !== "undefined" && typeof document.documentElement?.getAttribute === "function") {
      const cur = document.documentElement.getAttribute("data-vie-toolbar-gen");
      if (cur && cur !== myToolbarGen) return false;
    }
    return true;
  }

  const mountedVideos = new WeakMap();
  const activeVideoSet = new Set();
  let currentSettings = root.VieStorage ? { ...root.VieStorage.DEFAULT_SETTINGS } : {};
  let globalListenersBound = false;

  function escapeHtml(str) {
    if (root.VieDOM?.escapeHtml) return root.VieDOM.escapeHtml(str);
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getAppLogoUrl() {
    try {
      if (typeof chrome !== "undefined" && typeof chrome.runtime?.getURL === "function") {
        return chrome.runtime.getURL("assets/translate-toad.png");
      }
    } catch {}
    return "";
  }

  function getToadLogoHtml(size = 24, variant = "ctrl") {
    const logoUrl = getAppLogoUrl();
    const imgCls = variant === "panel" ? "vie-pp-logo-img" : "vie-ctrl-logo-img";
    if (logoUrl) {
      return `<img class="${imgCls}" src="${escapeHtml(logoUrl)}" width="${size}" height="${size}" alt="Translate Toad" draggable="false" />`;
    }
    return `<svg class="vie-ctrl-svg ${imgCls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.5"/>
      <circle cx="8.6" cy="9.2" r="1.7" fill="#0f172a"/>
      <circle cx="15.4" cy="9.2" r="1.7" fill="#0f172a"/>
      <path d="M8.5 14.2c1.2 1.6 5.8 1.6 7 0" stroke="#059669" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
  }

  function getLanguageShortName(code) {
    const list = root.VieStorage?.SUPPORTED_LANGUAGES || [];
    const found = list.find((l) => l.code === code);
    if (found) {
      return found.name.replace(/\s*\([^)]*\)\s*$/, "").trim();
    }
    return code === "vi" ? "Tiếng Việt" : String(code || "Tiếng Việt");
  }

  function getStyleLabel(style) {
    return STYLE_OPTIONS.find((s) => s.value === style)?.label || "Tự nhiên";
  }

  function isNativeControlBarUsable(bar) {
    if (!bar) return false;
    if (bar.style?.display === "none" || bar.style?.visibility === "hidden") return false;
    try {
      if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
        const cs = window.getComputedStyle(bar);
        if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
      }
      const chromeBottom = bar.closest?.(".ytp-chrome-bottom");
      if (chromeBottom) {
        if (chromeBottom.style?.display === "none" || chromeBottom.style?.visibility === "hidden") return false;
        if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
          const cbCs = window.getComputedStyle(chromeBottom);
          if (cbCs && (cbCs.display === "none" || cbCs.visibility === "hidden")) return false;
        }
      }
    } catch {}
    try {
      const pathname = typeof location !== "undefined" ? String(location.pathname || "") : "";
      const isShortsDom =
        pathname.startsWith("/shorts/") ||
        Boolean(bar.closest?.("#shorts-player, ytd-reel-video-renderer, ytd-shorts"));
      if (isShortsDom && typeof bar.getBoundingClientRect === "function") {
        const rect = bar.getBoundingClientRect();
        if (rect && (rect.width === 0 || rect.height === 0)) return false;
      }
    } catch {}
    return true;
  }

  function findPlayerControlTarget(video, container) {
    const scope = container || video?.parentElement || null;
    if (scope && typeof scope.querySelector === "function") {
      for (const cfg of PLAYER_CONTROL_TARGETS) {
        const bar = scope.querySelector(cfg.barSelector);
        if (bar && isNativeControlBarUsable(bar)) {
          return { mode: "native", platform: cfg.name, bar, config: cfg };
        }
      }
    }
    // Secondary check: sometimes YouTube/Twitch wraps video one level deeper inside the player
    const ytPlayer = video?.closest?.(".html5-video-player");
    if (ytPlayer) {
      const bar = ytPlayer.querySelector(".ytp-right-controls");
      if (bar && isNativeControlBarUsable(bar)) {
        return {
          mode: "native",
          platform: "youtube",
          bar,
          config: PLAYER_CONTROL_TARGETS[0]
        };
      }
    }
    return { mode: "floating", platform: "generic", bar: null, config: null };
  }

  function isVideoTooSmall(video) {
    if (!video || typeof video.getBoundingClientRect !== "function") return false;
    if (root.VieDOM?.isUnlaidOutVideoInRealDom?.(video)) return true;
    if (root.VieDOM?.isDecorativeOrTinyVideo) {
      return root.VieDOM.isDecorativeOrTinyVideo(video);
    }
    try {
      const r = video.getBoundingClientRect();
      // In real browsers, skip tiny decorative/icon clips; in 0x0 headless/mock DOM, allow mounting
      if (r.width > 0 && r.height > 0 && (r.width < 88 || r.height < 64)) {
        return true;
      }
    } catch {}
    return false;
  }

  function syncCompactContainerClass(container) {
    if (!container || typeof container.getBoundingClientRect !== "function") return;
    try {
      const r = container.getBoundingClientRect();
      if (r && r.width > 0 && r.height > 0) {
        const isCompact = r.width < 320 || r.height < 230 || (r.width < 380 && r.height <= r.width * 1.15);
        container.classList?.toggle?.("vie-compact-video", isCompact);
      }
    } catch {}
  }

  function isSubEnabledForVideo(video, s = currentSettings) {
    if (s?.enabled === false) return false;
    const st = root.VieCaptions?.getVideoState?.(video);
    if (st?.subMuted) return false;
    return true;
  }

  function saveSettingPatch(patch) {
    currentSettings = { ...currentSettings, ...patch };
    if (root.VieStorage?.setSettings) {
      root.VieStorage.setSettings(patch);
    }
    root.VieDOM?.applySettingsToDOM?.(currentSettings);
    syncAll(currentSettings);
  }

  function stopPlayerPropagation(el) {
    if (!el || typeof el.addEventListener !== "function") return;
    const stop = (e) => {
      e.stopPropagation();
    };
    ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "dblclick", "touchstart", "touchend", "wheel"].forEach((ev) => {
      el.addEventListener(ev, stop);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" && !e.altKey) e.stopPropagation();
    });
  }

  function closeAllPanels(exceptPanel = null) {
    for (const video of Array.from(activeVideoSet)) {
      const inst = mountedVideos.get(video);
      if (!inst) {
        activeVideoSet.delete(video);
        continue;
      }
      if (inst.panel && inst.panel !== exceptPanel && inst.panel.classList.contains("vie-open")) {
        setPanelOpen(inst, false);
      }
    }
  }

  function restorePanelToContainer(inst) {
    if (!inst?.panel) return;
    inst.panel.classList?.remove?.("vie-panel-portaled", "vie-panel-bottom-sheet");
    if (inst.panel.style) {
      inst.panel.style.position = "";
      inst.panel.style.left = "";
      inst.panel.style.right = "";
      inst.panel.style.top = "";
      inst.panel.style.bottom = "";
      inst.panel.style.width = "";
      inst.panel.style.maxWidth = "";
      inst.panel.style.maxHeight = "";
    }
    if (inst.container && inst.panel.parentElement !== inst.container && typeof inst.container.appendChild === "function") {
      try { inst.container.appendChild(inst.panel); } catch {}
    }
  }

  function getPanelPortalHost(inst) {
    if (typeof document === "undefined") return null;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
    if (fsEl && fsEl !== document.body && fsEl !== document.documentElement) {
      if (inst?.container && typeof fsEl.contains === "function" && fsEl.contains(inst.container)) {
        return fsEl;
      }
    }
    return document.body || document.documentElement || null;
  }

  function setPanelOpen(inst, open) {
    if (!inst?.panel) return;
    inst.open = Boolean(open);
    inst.panel.classList.toggle("vie-open", inst.open);
    inst.panel.setAttribute("aria-hidden", inst.open ? "false" : "true");
    inst.button?.classList.toggle("vie-btn-open", inst.open);
    inst.button?.setAttribute("aria-expanded", inst.open ? "true" : "false");
    inst.container?.classList.toggle("vie-panel-open", inst.open);
    if (inst.open) {
      inst.subView = "main";
      inst.transcriptSearch = "";
      renderPanelContent(inst);
      positionPanel(inst);
    } else {
      restorePanelToContainer(inst);
    }
  }

  function positionPanel(inst) {
    if (!inst?.panel || !inst?.container) return;
    try {
      const vw = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 1280;
      const vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 800;
      const cRect = inst.container.getBoundingClientRect?.();
      const bRect = inst.button?.getBoundingClientRect?.();

      let hasOverflowHidden = false;
      try {
        if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
          const cs = window.getComputedStyle(inst.container);
          const ovStr = `${cs?.overflow || ""} ${cs?.overflowX || ""} ${cs?.overflowY || ""}`;
          hasOverflowHidden = /hidden|clip/i.test(ovStr);
        }
      } catch {}

      const isCoarseOrNoHover = Boolean(
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        (window.matchMedia("(hover: none)")?.matches || window.matchMedia("(pointer: coarse)")?.matches)
      );
      const isNarrowViewport = vw <= 600 || vh <= 480 || (isCoarseOrNoHover && (vw <= 640 || vh <= 540));
      const isCompactContainer = Boolean(
        cRect &&
        cRect.width > 0 &&
        cRect.height > 0 &&
        (cRect.width < 320 || cRect.height < 280 || (cRect.width < 380 && cRect.height <= cRect.width * 1.15))
      );
      const isClippedPlayer = Boolean(hasOverflowHidden && cRect && cRect.height > 0 && cRect.height < 380);
      const portalHost = getPanelPortalHost(inst);

      if ((isNarrowViewport || isCompactContainer || isClippedPlayer) && portalHost && typeof portalHost.appendChild === "function") {
        if (inst.panel.parentElement !== portalHost) {
          try { portalHost.appendChild(inst.panel); } catch {}
        }
        inst.panel.classList?.add?.("vie-panel-portaled");

        if (isNarrowViewport || (isCompactContainer && vw <= 680)) {
          inst.panel.classList?.add?.("vie-panel-bottom-sheet");
          Object.assign(inst.panel.style, {
            position: "fixed",
            left: "8px",
            right: "8px",
            bottom: "max(10px, env(safe-area-inset-bottom))",
            top: "auto",
            width: "auto",
            maxWidth: "none",
            maxHeight: "60dvh"
          });
          return;
        }

        inst.panel.classList?.remove?.("vie-panel-bottom-sheet");
        const panelW = Math.min(324, Math.max(240, vw - 16));
        const anchorRight = bRect && bRect.width > 0 ? bRect.right : (cRect ? cRect.right : vw - 12);
        const fixedLeft = Math.max(8, Math.min(vw - panelW - 8, anchorRight - panelW));
        const anchorTop = bRect && bRect.height > 0 ? bRect.top : (cRect ? cRect.bottom : vh - 48);
        const anchorBottom = bRect && bRect.height > 0 ? bRect.bottom : (cRect ? cRect.bottom : vh - 48);
        const spaceAbove = anchorTop - 16;
        const spaceBelow = vh - anchorBottom - 16;

        Object.assign(inst.panel.style, {
          position: "fixed",
          left: `${Math.round(fixedLeft)}px`,
          right: "auto",
          width: `${Math.round(panelW)}px`,
          maxWidth: "calc(100vw - 16px)"
        });
        if (spaceAbove >= 260 || spaceAbove >= spaceBelow) {
          inst.panel.style.bottom = `${Math.max(8, Math.round(vh - anchorTop + 8))}px`;
          inst.panel.style.top = "auto";
          inst.panel.style.maxHeight = `${Math.max(180, Math.min(460, Math.round(spaceAbove)))}px`;
        } else {
          inst.panel.style.top = `${Math.max(8, Math.round(anchorBottom + 8))}px`;
          inst.panel.style.bottom = "auto";
          inst.panel.style.maxHeight = `${Math.max(180, Math.min(460, Math.round(spaceBelow)))}px`;
        }
        return;
      }

      if (inst.panel.classList?.contains?.("vie-panel-portaled")) {
        restorePanelToContainer(inst);
      }

      if (cRect && cRect.width > 0 && cRect.height > 0 && bRect && bRect.width > 0) {
        const panelW = Math.min(324, Math.max(240, cRect.width - 20));
        const btnCenterX = bRect.left - cRect.left + bRect.width / 2;
        const desiredRight = Math.max(10, Math.min(cRect.width - panelW - 10, cRect.width - (btnCenterX + panelW / 2)));
        const bottomFromControls = Math.max(54, Math.round(cRect.bottom - bRect.top + 10));
        const maxBottom = Math.max(54, Math.round(cRect.height * 0.25));
        inst.panel.style.right = `${Math.round(desiredRight)}px`;
        inst.panel.style.bottom = `${Math.min(maxBottom, bottomFromControls)}px`;
        return;
      }
    } catch {}
    inst.panel.style.right = "12px";
    inst.panel.style.bottom = "58px";
  }

  function bindGlobalListeners() {
    if (globalListenersBound || typeof document === "undefined") return;
    globalListenersBound = true;
    document.addEventListener("pointerdown", (e) => {
      if (!isToolbarContextAlive()) return;
      const target = e.target;
      if (target?.closest?.(".vie-player-panel, .vie-player-ctrl-btn, .vie-player-ctrl-dock")) return;
      closeAllPanels();
    }, true);
    document.addEventListener("keydown", (e) => {
      if (!isToolbarContextAlive()) return;
      if (e.key === "Escape") closeAllPanels();
    }, true);
    const repositionOpenPanels = () => {
      if (!isToolbarContextAlive()) return;
      for (const video of Array.from(activeVideoSet)) {
        const inst = mountedVideos.get(video);
        if (inst?.open) positionPanel(inst);
      }
    };
    const handleFullscreenChange = () => {
      if (!isToolbarContextAlive()) return;
      for (const video of Array.from(activeVideoSet)) {
        const inst = mountedVideos.get(video);
        if (!inst) continue;
        const nextContainer =
          (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) ||
          video.closest?.(".html5-video-player, .video-js, .jwplayer, .plyr") ||
          video.parentElement ||
          inst.container;
        if (nextContainer && nextContainer !== inst.container) {
          inst.container?.classList?.remove?.("vie-panel-open", "vie-toolbar-mounted");
          inst.container = nextContainer;
          syncCompactContainerClass(nextContainer);
          const target = findPlayerControlTarget(video, nextContainer);
          inst.bar = target.bar || null;
          const mounted = insertButtonIntoTarget(inst.button, target, nextContainer);
          inst.mountMode = mounted.mode;
          inst.platform = mounted.platform;
          inst.dock = mounted.dock;
          nextContainer.classList.add("vie-toolbar-mounted");
          if (inst.open) nextContainer.classList.add("vie-panel-open");
          if (inst.panel && !inst.panel.classList?.contains?.("vie-panel-portaled")) {
            nextContainer.appendChild(inst.panel);
          }
        }
        if (inst.open) positionPanel(inst);
      }
    };
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("resize", repositionOpenPanels, { passive: true });
    }
    if (typeof document.addEventListener === "function") {
      document.addEventListener("fullscreenchange", handleFullscreenChange);
      document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    }
  }

  function getStatusBadgeInfo(video, s) {
    const st = root.VieCaptions?.getVideoState?.(video);
    const enabled = isSubEnabledForVideo(video, s);
    if (!enabled) return { text: "Tắt", cls: "off" };
    if (st?.mediaTranscribeInFlight) return { text: "Đang tạo Sub", cls: "listening" };
    if (st?.audioCaptureActive) return { text: "AI Nghe", cls: "listening" };
    if (root.VieCaptions?.ytCueState?.isLyrics) return { text: "Lyrics", cls: "active" };
    if (root.VieCaptions?.ytCueState?.cues?.length > 0 || st?.hasReceivedAnySubtitle || st?.syncedCues?.length > 0) {
      return { text: "CC AI", cls: "active" };
    }
    return { text: "Sẵn sàng", cls: "ready" };
  }

  function computePanelStateSig(inst) {
    const video = inst?.video;
    const s = currentSettings || {};
    const st = root.VieCaptions?.getVideoState?.(video);
    const status = getStatusBadgeInfo(video, s);
    const subOn = isSubEnabledForVideo(video, s);
    const dualEff = isDualSubEffective(s);
    const syncOffset = Number(st?.subSyncOffset ?? st?.syncOffsetSec ?? 0) || 0;
    const chatOn = Boolean(root.VieChatTranslate?.isActive?.());
    const curRate = Number(video?.playbackRate || 1).toFixed(2);
    const cuesLen = root.VieCaptions?.getActiveCuesForVideo?.(video)?.length || 0;
    const loopSig =
      typeof video?._vieLoopA === "number" && typeof video?._vieLoopB === "number"
        ? `${video._vieLoopA.toFixed(2)}-${video._vieLoopB.toFixed(2)}`
        : "";
    return [
      inst?.subView || "main",
      subOn ? "1" : "0",
      status.cls,
      status.text,
      st?.mediaTranscribeInFlight ? "1" : "0",
      st?.audioCaptureActive ? "1" : "0",
      s.targetLang || "vi",
      s.secondaryLang || "orig",
      dualEff ? "1" : "0",
      s.translationStyle || "natural",
      s.provider || "gemini",
      String(s.subSize || "100"),
      s.subBoxFit === "fixed" ? "fixed" : "auto",
      normalizeBgStyle(s.subBgStyle),
      s.subFont || "default",
      String(s.subBgOpacity || "86"),
      s.subTextStroke || "normal",
      s.subLineOrder || "orig_top",
      s.subTextAlign || "center",
      s.filterNonSpeechSubtitles !== false ? "1" : "0",
      String(s.subBottomPos ?? "6"),
      video?._vieAutoPause ? "1" : "0",
      syncOffset.toFixed(1),
      chatOn ? "1" : "0",
      curRate,
      String(cuesLen),
      loopSig
    ].join("|");
  }

  function formatTranscriptTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function renderMainView(inst) {
    const { video } = inst;
    const s = currentSettings || {};
    const subOn = isSubEnabledForVideo(video, s);
    const st = root.VieCaptions?.getVideoState?.(video);
    const isTransInFlight = Boolean(st?.mediaTranscribeInFlight);
    const isListening = Boolean(st?.audioCaptureActive);
    const status = getStatusBadgeInfo(video, s);
    const langShort = getLanguageShortName(s.targetLang || "vi");
    const styleShort = getStyleLabel(s.translationStyle || "natural");
    const curSize = String(s.subSize || "100");
    const nearestSize = SIZE_PRESETS.reduce((best, p) =>
      Math.abs(Number(p.value) - Number(curSize)) < Math.abs(Number(best.value) - Number(curSize)) ? p : best,
      SIZE_PRESETS[2]
    ).value;
    const curRate = Number(video?.playbackRate || 1);
    const nearestRate = SPEED_PRESETS.reduce((best, r) =>
      Math.abs(Number(r) - curRate) < Math.abs(Number(best) - curRate) ? r : best,
      "1"
    );
    const isDualEffective = isDualSubEffective(s);
    const displayLabel = !subOn ? "Tắt" : (isDualEffective ? "Song ngữ" : "1 dòng");
    const boxFitSub = s.subBoxFit === "fixed" ? "Khung cố định" : "Tự ôm chữ";

    return `
      <div class="vie-pp-header">
        <div class="vie-pp-brand">
          <span class="vie-pp-logo ${subOn ? "is-on" : ""}">${getToadLogoHtml(24, "panel")}</span>
          <span class="vie-pp-title">VIE-Translate</span>
        </div>
        <span class="vie-pp-status vie-pp-status-${status.cls}">${escapeHtml(status.text)}</span>
      </div>

      <div class="vie-pp-divider"></div>

      <div class="vie-pp-row vie-pp-row-toggle" data-action="toggle-sub">
        <span class="vie-pp-label">Phụ đề dịch</span>
        <button type="button" class="vie-pp-switch ${subOn ? "on" : ""}" data-action="toggle-sub" role="switch" aria-checked="${subOn ? "true" : "false"}" aria-label="Bật tắt phụ đề dịch">
          <span class="vie-pp-switch-thumb"></span>
        </button>
      </div>

      <div class="vie-pp-divider"></div>

      <button type="button" class="vie-pp-row vie-pp-row-nav" data-nav="lang">
        <span class="vie-pp-label">Ngôn ngữ dịch</span>
        <span class="vie-pp-value">${escapeHtml(langShort)} · ${escapeHtml(styleShort)} <span class="vie-pp-chev">›</span></span>
      </button>

      <div class="vie-pp-divider"></div>

      <div class="vie-pp-row vie-pp-row-seg">
        <div class="vie-pp-label-col">
          <span class="vie-pp-label">Cỡ phụ đề</span>
          <span class="vie-pp-sublabel">${escapeHtml(boxFitSub)}</span>
        </div>
        <div class="vie-pp-seg" role="group" aria-label="Cỡ chữ phụ đề">
          ${SIZE_PRESETS.map((p) => `<button type="button" class="vie-pp-seg-btn ${nearestSize === p.value ? "active" : ""}" data-size="${p.value}">${p.label}</button>`).join("")}
        </div>
      </div>

      <div class="vie-pp-row vie-pp-row-seg">
        <div class="vie-pp-label-col">
          <span class="vie-pp-label">Tốc độ</span>
        </div>
        <div class="vie-pp-seg" role="group" aria-label="Tốc độ phát">
          ${SPEED_PRESETS.map((r) => `<button type="button" class="vie-pp-seg-btn ${nearestRate === r ? "active" : ""}" data-rate="${r}">${r}x</button>`).join("")}
        </div>
      </div>

      <button type="button" class="vie-pp-row vie-pp-row-pill" data-nav="display">
        <span class="vie-pp-label">Phụ đề</span>
        <span class="vie-pp-value">${escapeHtml(displayLabel)} <span class="vie-pp-chev">›</span></span>
      </button>

      <div class="vie-pp-actions">
        <button type="button" class="vie-pp-action-btn ${(isListening || isTransInFlight) ? "is-listening" : ""}" data-action="audio-capture">
          <span>${isTransInFlight ? "⏳ Đang tạo Sub AI..." : (isListening ? "🎙️ Đang nghe..." : "🎙️ AI Nghe & Dịch")}</span>
        </button>
        <button type="button" class="vie-pp-action-btn" data-action="download-srt">
          <span>⬇ Tải phụ đề</span>
        </button>
      </div>

      <div class="vie-pp-shortcut-row">
        <div class="vie-pp-shortcut-hint">
          <kbd>Alt</kbd> + <kbd>V</kbd> <span>bật/tắt phụ đề</span>
        </div>
        <button type="button" class="vie-pp-link-btn" data-action="open-settings" title="Mở bảng cài đặt đầy đủ VIE-Translate">
          ⚙ Cài đặt
        </button>
      </div>

      <div class="vie-pp-divider"></div>

      <div class="vie-pp-footer">
        <span class="vie-pp-footer-label">Nhanh</span>
        <div class="vie-pp-footer-btns">
          <button type="button" class="vie-pp-chip-btn" data-nav="transcript" title="Xem toàn bộ bản ghi phụ đề &amp; bấm nhảy tới đoạn bất kỳ">📜 Bản ghi</button>
          <button type="button" class="vie-pp-chip-btn" data-action="loop-cue" title="Lặp 1-click câu thoại hiện tại (Alt+R)">🔁 Lặp câu</button>
          <button type="button" class="vie-pp-chip-btn" data-action="ocr-scene" title="Quét chữ & biển hiệu trên khung hình (Alt+S)">🔍 OCR</button>
          <button type="button" class="vie-pp-chip-btn" data-action="explain-scene" title="Phân tích ngữ cảnh câu phụ đề hiện tại">🎓 Ngữ cảnh</button>
          <button type="button" class="vie-pp-chip-btn ${root.VieChatTranslate?.isActive?.() ? "is-active" : ""}" data-action="toggle-chat" title="Dịch song ngữ khung chat trực tiếp (YouTube Live Chat, Twitch...)">💬 Chat</button>
        </div>
      </div>
    `;
  }

  function buildTranscriptRowsHtml(video, query = "") {
    const cues = root.VieCaptions?.getActiveCuesForVideo?.(video) || [];
    if (!cues.length) {
      return `<div class="vie-transcript-empty">Chưa có dữ liệu phụ đề. Hãy bật CC hoặc dùng AI Nghe &amp; Dịch!</div>`;
    }
    const q = String(query || "").trim().toLowerCase();
    const st = root.VieCaptions?.getVideoState?.(video);
    const offset = Number(st?.subSyncOffset || 0) || 0;
    const t = Math.max(0, (Number(video?.currentTime) || 0) - offset);
    const targetLang = currentSettings?.targetLang || "vi";
    const resolved = cues.map((c) => {
      const cueVi = (c.vi && (!c.viLang || !targetLang || c.viLang === targetLang)) ? c.vi : "";
      const cached = cueVi ? null : root.VieContent?.getCachedTranslation?.(c.text || "", targetLang);
      const hydratedVi = cueVi || (typeof cached === "string" ? cached : (cached?.vi || ""));
      if (hydratedVi && !c.vi) {
        c.vi = hydratedVi;
        c.viLang = targetLang;
      }
      return { cue: c, vi: hydratedVi };
    });
    const filtered = resolved.filter(
      ({ cue: c, vi }) =>
        !q ||
        String(c.text || "").toLowerCase().includes(q) ||
        String(vi || "").toLowerCase().includes(q)
    );
    if (!filtered.length) {
      return `<div class="vie-transcript-empty">Không tìm thấy câu phù hợp với "${escapeHtml(query)}".</div>`;
    }
    return filtered
      .slice(0, 500)
      .map(({ cue: c, vi }) => {
        const isActive = t >= c.start && t <= c.end;
        const seekAt = Math.max(0, c.start + offset + 0.02);
        const rawStart = Number(c.start) || 0;
        const rawEnd = Number(c.end) > rawStart ? Number(c.end) : rawStart + 2.0;
        const loopStart = Math.max(0, rawStart + offset);
        const loopEnd = Math.max(loopStart + 0.5, rawEnd + offset);
        const isLoopingThis =
          typeof video?._vieLoopA === "number" &&
          typeof video?._vieLoopB === "number" &&
          Math.abs(video._vieLoopA - loopStart) < 0.25 &&
          Math.abs(video._vieLoopB - loopEnd) < 0.25;
        return `
          <div class="vie-transcript-row-wrap">
            <button type="button" class="vie-transcript-row ${isActive ? "is-active" : ""}" data-seek="${seekAt.toFixed(2)}">
              <span class="vie-transcript-ts">${escapeHtml(formatTranscriptTime(c.start + offset))}</span>
              <span class="vie-transcript-orig">${escapeHtml(c.text || "")}</span>
              ${vi ? `<span class="vie-transcript-vi">${escapeHtml(vi)}</span>` : ""}
            </button>
            <button type="button" class="vie-transcript-loop-btn ${isLoopingThis ? "active" : ""}" data-loop-cue="${loopStart.toFixed(2)},${loopEnd.toFixed(2)}" title="Lặp đoạn câu này">🔁</button>
          </div>
        `;
      })
      .join("");
  }

  function renderTranscriptSubView(inst) {
    const cues = root.VieCaptions?.getActiveCuesForVideo?.(inst.video) || [];
    return `
      <div class="vie-pp-subhead">
        <button type="button" class="vie-pp-back" data-nav="main">‹ Quay lại</button>
        <span class="vie-pp-subtitle">📜 Bản ghi phụ đề (${cues.length})</span>
      </div>
      <input type="text" class="vie-pp-search vie-transcript-search" placeholder="Tìm trong bản ghi..." value="${escapeHtml(inst.transcriptSearch || "")}" />
      <div class="vie-transcript-drawer">
        ${buildTranscriptRowsHtml(inst.video, inst.transcriptSearch || "")}
      </div>
    `;
  }

  function getFilteredLanguages(rawQuery = "") {
    const filterQ = String(rawQuery || "").trim().toLowerCase();
    return (root.VieStorage?.SUPPORTED_LANGUAGES || [
      { code: "vi", label: "🇻🇳 Tiếng Việt", name: "Tiếng Việt" },
      { code: "en", label: "🇬🇧 Tiếng Anh (English)", name: "Tiếng Anh" }
    ]).filter(
      (l) =>
        !filterQ ||
        String(l.label || "").toLowerCase().includes(filterQ) ||
        String(l.name || "").toLowerCase().includes(filterQ) ||
        String(l.code || "").toLowerCase().includes(filterQ)
    );
  }

  function renderLangListItemsHtml(langs, curLang) {
    return langs
      .map(
        (l) => `
            <button type="button" class="vie-pp-lang-item ${curLang === l.code ? "active" : ""}" data-lang="${escapeHtml(l.code)}">
              <span>${escapeHtml(l.label)}</span>
              ${curLang === l.code ? '<span class="vie-pp-check">✓</span>' : ""}
            </button>
          `
      )
      .join("");
  }

  function renderLangSubView(inst) {
    const s = currentSettings || {};
    const curLang = s.targetLang || "vi";
    const curStyle = s.translationStyle || "natural";
    const curProv = s.provider || "gemini";
    const langs = getFilteredLanguages(inst.langSearch || "");

    return `
      <div class="vie-pp-subhead">
        <button type="button" class="vie-pp-back" data-nav="main">‹ Quay lại</button>
        <span class="vie-pp-subtitle">Ngôn ngữ & Phong cách</span>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">Phong cách dịch</div>
        <div class="vie-pp-chip-grid">
          ${STYLE_OPTIONS.map((st) => `<button type="button" class="vie-pp-opt-chip ${curStyle === st.value ? "active" : ""}" data-style="${st.value}">${escapeHtml(st.label)}</button>`).join("")}
        </div>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">AI Engine</div>
        <div class="vie-pp-chip-grid">
          ${PROVIDER_OPTIONS.map((pr) => `<button type="button" class="vie-pp-opt-chip ${curProv === pr.value ? "active" : ""}" data-provider="${pr.value}">${escapeHtml(pr.label)}</button>`).join("")}
        </div>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title vie-pp-lang-count-title">Ngôn ngữ đích (${langs.length})</div>
        <input type="text" class="vie-pp-search" placeholder="Tìm ngôn ngữ..." value="${escapeHtml(inst.langSearch || "")}" />
        <div class="vie-pp-lang-list">
          ${renderLangListItemsHtml(langs, curLang)}
        </div>
      </div>
    `;
  }

  function renderDisplaySubView(inst) {
    const { video } = inst;
    const s = currentSettings || {};
    const dualOn = isDualSubEffective(s);
    const boxFitAuto = s.subBoxFit !== "fixed";
    const autoPauseOn = Boolean(video?._vieAutoPause);
    const noiseFilterOn = s.filterNonSpeechSubtitles !== false;
    const viTopOn = s.subLineOrder === "vi_top";
    const curBg = normalizeBgStyle(s.subBgStyle);
    const curFont = s.subFont || "default";
    const curOpacity = String(s.subBgOpacity || "86");
    const curStroke = s.subTextStroke || "normal";
    const curAlign = s.subTextAlign || "center";
    const curPos = String(s.subBottomPos ?? "6");
    const st = root.VieCaptions?.getVideoState?.(video);
    const syncOffset = Number(st?.subSyncOffset ?? st?.syncOffsetSec ?? 0) || 0;
    const syncLabel = Math.abs(syncOffset) < 0.05 ? "0s" : `${syncOffset > 0 ? "+" : ""}${syncOffset.toFixed(1)}s`;

    return `
      <div class="vie-pp-subhead">
        <button type="button" class="vie-pp-back" data-nav="main">‹ Quay lại</button>
        <span class="vie-pp-subtitle">Phụ đề & Hiển thị</span>
      </div>

      <div class="vie-pp-row vie-pp-row-toggle" data-action="toggle-dual">
        <span class="vie-pp-label">Phụ đề song ngữ (2 dòng)</span>
        <button type="button" class="vie-pp-switch ${dualOn ? "on" : ""}" data-action="toggle-dual" role="switch" aria-checked="${dualOn ? "true" : "false"}">
          <span class="vie-pp-switch-thumb"></span>
        </button>
      </div>

      <div class="vie-pp-row vie-pp-row-toggle" data-action="toggle-boxfit">
        <span class="vie-pp-label">Khung tự ôm gọn chữ</span>
        <button type="button" class="vie-pp-switch ${boxFitAuto ? "on" : ""}" data-action="toggle-boxfit" role="switch" aria-checked="${boxFitAuto ? "true" : "false"}">
          <span class="vie-pp-switch-thumb"></span>
        </button>
      </div>

      <div class="vie-pp-row vie-pp-row-toggle" data-action="toggle-line-order">
        <span class="vie-pp-label">Đưa tiếng Việt lên trên</span>
        <button type="button" class="vie-pp-switch ${viTopOn ? "on" : ""}" data-action="toggle-line-order" role="switch" aria-checked="${viTopOn ? "true" : "false"}">
          <span class="vie-pp-switch-thumb"></span>
        </button>
      </div>

      <div class="vie-pp-row vie-pp-row-toggle" data-action="toggle-noise-filter">
        <span class="vie-pp-label">Lọc tạp âm CC ([Music]...)</span>
        <button type="button" class="vie-pp-switch ${noiseFilterOn ? "on" : ""}" data-action="toggle-noise-filter" role="switch" aria-checked="${noiseFilterOn ? "true" : "false"}">
          <span class="vie-pp-switch-thumb"></span>
        </button>
      </div>

      <div class="vie-pp-row vie-pp-row-toggle" data-action="toggle-autopause">
        <span class="vie-pp-label">Tự dừng sau mỗi câu</span>
        <button type="button" class="vie-pp-switch ${autoPauseOn ? "on" : ""}" data-action="toggle-autopause" role="switch" aria-checked="${autoPauseOn ? "true" : "false"}">
          <span class="vie-pp-switch-thumb"></span>
        </button>
      </div>

      <div class="vie-pp-divider"></div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">Vị trí phụ đề</div>
        <div class="vie-pp-chip-grid">
          ${POS_PRESETS.map((p) => `<button type="button" class="vie-pp-opt-chip ${curPos === p.value ? "active" : ""}" data-pos="${p.value}">${p.label}</button>`).join("")}
          <button type="button" class="vie-pp-opt-chip" data-action="reset-pos">↺ Đặt lại</button>
        </div>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">Kiểu nền</div>
        <div class="vie-pp-chip-grid">
          ${BG_STYLE_OPTIONS.map((b) => `<button type="button" class="vie-pp-opt-chip ${curBg === b.value ? "active" : ""}" data-bg="${b.value}">${b.label}</button>`).join("")}
        </div>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">Phông chữ</div>
        <div class="vie-pp-chip-grid">
          ${FONT_STYLE_OPTIONS.map((f) => `<button type="button" class="vie-pp-opt-chip ${curFont === f.value ? "active" : ""}" data-font="${f.value}">${f.label}</button>`).join("")}
        </div>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">Độ mờ nền & Viền chữ</div>
        <div class="vie-pp-chip-grid">
          ${["60", "75", "86", "95"].map((op) => `<button type="button" class="vie-pp-opt-chip ${curOpacity === op ? "active" : ""}" data-opacity="${op}">${op}%</button>`).join("")}
        </div>
        <div class="vie-pp-chip-grid" style="margin-top:5px;">
          ${STROKE_OPTIONS.map((stOpt) => `<button type="button" class="vie-pp-opt-chip ${curStroke === stOpt.value ? "active" : ""}" data-stroke="${stOpt.value}">${stOpt.label}</button>`).join("")}
        </div>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">Căn lề phụ đề</div>
        <div class="vie-pp-chip-grid">
          ${ALIGN_OPTIONS.map((a) => `<button type="button" class="vie-pp-opt-chip ${curAlign === a.value ? "active" : ""}" data-align="${a.value}">${a.label}</button>`).join("")}
        </div>
      </div>

      <div class="vie-pp-section">
        <div class="vie-pp-sec-title">Căn nhịp phụ đề (${escapeHtml(syncLabel)})</div>
        <div class="vie-pp-sync-bar">
          <button type="button" class="vie-pp-opt-chip" data-sync="-0.5">⏪ -0.5s</button>
          <button type="button" class="vie-pp-opt-chip" data-sync="0">0s</button>
          <button type="button" class="vie-pp-opt-chip" data-sync="0.5">+0.5s ⏩</button>
          <button type="button" class="vie-pp-opt-chip" data-action="auto-sync">🎯 Tự căn</button>
        </div>
      </div>
    `;
  }

  function renderPanelContent(inst) {
    if (!inst?.panel) return;
    if (inst.subView === "lang") {
      const prevList = inst.panel.querySelector?.(".vie-pp-lang-list");
      const prevScrollTop = prevList ? prevList.scrollTop || 0 : 0;
      inst.panel.innerHTML = renderLangSubView(inst);
      const nextList = inst.panel.querySelector?.(".vie-pp-lang-list");
      if (nextList && prevScrollTop > 0) {
        nextList.scrollTop = prevScrollTop;
      }
      const searchInput = inst.panel.querySelector?.(".vie-pp-search");
      if (searchInput) {
        searchInput.addEventListener("input", (e) => {
          inst.langSearch = e.target?.value || "";
          const langs = getFilteredLanguages(inst.langSearch);
          const curLang = currentSettings?.targetLang || "vi";
          const listEl = inst.panel.querySelector?.(".vie-pp-lang-list");
          if (listEl) {
            const savedScroll = listEl.scrollTop || 0;
            listEl.innerHTML = renderLangListItemsHtml(langs, curLang);
            listEl.scrollTop = inst.langSearch ? 0 : savedScroll;
          }
          const titleEl = inst.panel.querySelector?.(".vie-pp-lang-count-title");
          if (titleEl) {
            titleEl.textContent = `Ngôn ngữ đích (${langs.length})`;
          }
          inst.lastRenderedSig = computePanelStateSig(inst);
        });
      }
    } else if (inst.subView === "transcript") {
      const prevDrawer = inst.panel.querySelector?.(".vie-transcript-drawer");
      const prevScroll = prevDrawer ? prevDrawer.scrollTop || 0 : -1;
      inst.panel.innerHTML = renderTranscriptSubView(inst);
      const drawer = inst.panel.querySelector?.(".vie-transcript-drawer");
      if (drawer && prevScroll >= 0) {
        drawer.scrollTop = prevScroll;
      } else {
        const activeRow = drawer?.querySelector?.(".vie-transcript-row.is-active");
        try { activeRow?.scrollIntoView?.({ block: "nearest" }); } catch {}
      }
      const searchInput = inst.panel.querySelector?.(".vie-transcript-search");
      if (searchInput) {
        searchInput.addEventListener("input", (e) => {
          inst.transcriptSearch = e.target?.value || "";
          if (drawer) {
            drawer.innerHTML = buildTranscriptRowsHtml(inst.video, inst.transcriptSearch);
          }
          inst.lastRenderedSig = computePanelStateSig(inst);
        });
      }
    } else if (inst.subView === "display") {
      inst.panel.innerHTML = renderDisplaySubView(inst);
    } else {
      inst.panel.innerHTML = renderMainView(inst);
    }
    inst.lastRenderedSig = computePanelStateSig(inst);
  }

  function handlePanelClick(inst, e) {
    const target = e.target.closest?.(
      "[data-action], [data-nav], [data-size], [data-rate], [data-seek], [data-loop-cue], [data-style], [data-provider], [data-lang], [data-pos], [data-bg], [data-font], [data-opacity], [data-stroke], [data-align], [data-sync]"
    );
    if (!target) return;
    e.preventDefault();
    e.stopPropagation();

    const { video } = inst;

    if (target.dataset.nav) {
      inst.subView = target.dataset.nav;
      if (inst.subView !== "lang") inst.langSearch = "";
      if (inst.subView !== "transcript") inst.transcriptSearch = "";
      root.VieDOM?.playUiSound?.("pop");
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.loopCue !== undefined) {
      const [sRaw, eRaw] = String(target.dataset.loopCue || "").split(",");
      const startSec = Number(sRaw);
      const endSec = Number(eRaw);
      root.VieDOM?.playUiSound?.("tick");
      if (Number.isFinite(startSec) && Number.isFinite(endSec)) {
        root.VieCaptions?.loopCueByTime?.(video, startSec, endSec);
      }
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.seek !== undefined) {
      const seekSec = Math.max(0, Number(target.dataset.seek) || 0);
      root.VieDOM?.playUiSound?.("tick");
      try { video.currentTime = seekSec; } catch {}
      const st = root.VieCaptions?.getVideoState?.(video);
      if (st) {
        st.lastCueText = "";
        st.lastCueIndex = -1;
        st.lastText = "";
      }
      if (!root.VieCaptions?.renderYouTubeByTime?.(video) && !root.VieCaptions?.renderVideoSyncedCuesByTime?.(video)) {
        root.VieCaptions?.resyncActiveCaptions?.(video);
      }
      inst.panel.querySelectorAll?.(".vie-transcript-row")?.forEach((row) => {
        row.classList?.toggle?.("is-active", row === target);
      });
      return;
    }

    if (target.dataset.rate !== undefined) {
      const rate = Math.max(0.25, Math.min(4, Number(target.dataset.rate) || 1));
      root.VieDOM?.playUiSound?.("pop");
      try { video.playbackRate = rate; } catch {}
      root.VieCaptions?.showSyncToast?.(video, `⚡ Tốc độ phát: ${rate}x`);
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.size) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ subSize: target.dataset.size });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.style) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ translationStyle: target.dataset.style });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.provider) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ provider: target.dataset.provider });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.lang) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ targetLang: target.dataset.lang });
      inst.subView = "main";
      inst.langSearch = "";
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.pos) {
      root.VieDOM?.playUiSound?.("pop");
      const ov = video?._vieOverlay || inst.container?.querySelector?.(".vie-overlay");
      if (ov?.dataset) delete ov.dataset.customDragged;
      saveSettingPatch({ subBottomPos: target.dataset.pos, subLeftPos: "50", customSubPos: false });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.bg) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ subBgStyle: normalizeBgStyle(target.dataset.bg) });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.font) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ subFont: target.dataset.font });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.opacity) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ subBgOpacity: target.dataset.opacity });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.stroke) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ subTextStroke: target.dataset.stroke });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.align) {
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ subTextAlign: target.dataset.align });
      renderPanelContent(inst);
      return;
    }

    if (target.dataset.sync !== undefined) {
      const delta = Number(target.dataset.sync);
      if (delta === 0) root.VieCaptions?.resetSubSyncOffset?.(video);
      else root.VieCaptions?.adjustSubSyncOffset?.(video, delta, e.shiftKey);
      renderPanelContent(inst);
      return;
    }

    const action = target.dataset.action;
    if (action === "toggle-sub") {
      if (currentSettings?.enabled === false) {
        saveSettingPatch({ enabled: true });
        const st = root.VieCaptions?.getVideoState?.(video);
        if (st?.subMuted) root.VieCaptions?.toggleQuickSubMute?.(video);
        else root.VieCaptions?.resyncActiveCaptions?.(video);
      } else {
        root.VieCaptions?.toggleQuickSubMute?.(video);
      }
      syncVideoUI(video);
      renderPanelContent(inst);
    } else if (action === "toggle-dual") {
      const nextDual = !isDualSubEffective(currentSettings);
      root.VieDOM?.playUiSound?.(nextDual ? "toggle_on" : "toggle_off");
      const patch = { dualSub: nextDual };
      if (nextDual && currentSettings?.secondaryLang === "none") {
        patch.secondaryLang = "orig";
      }
      saveSettingPatch(patch);
      renderPanelContent(inst);
    } else if (action === "toggle-line-order") {
      const nextOrder = currentSettings?.subLineOrder === "vi_top" ? "orig_top" : "vi_top";
      root.VieDOM?.playUiSound?.(nextOrder === "vi_top" ? "toggle_on" : "toggle_off");
      saveSettingPatch({ subLineOrder: nextOrder });
      renderPanelContent(inst);
    } else if (action === "toggle-noise-filter") {
      const nextFilter = currentSettings?.filterNonSpeechSubtitles === false;
      root.VieDOM?.playUiSound?.(nextFilter ? "toggle_on" : "toggle_off");
      saveSettingPatch({ filterNonSpeechSubtitles: nextFilter });
      root.VieCaptions?.resyncActiveCaptions?.(video);
      renderPanelContent(inst);
    } else if (action === "toggle-boxfit") {
      const nextFit = currentSettings?.subBoxFit === "fixed" ? "auto" : "fixed";
      root.VieDOM?.playUiSound?.("pop");
      saveSettingPatch({ subBoxFit: nextFit });
      renderPanelContent(inst);
    } else if (action === "toggle-autopause") {
      video._vieAutoPause = !video._vieAutoPause;
      const ov = video?._vieOverlay || inst.container?.querySelector?.(".vie-overlay");
      const origEl = ov?.querySelector?.(".vie-orig");
      if (origEl) {
        video._vieLastAutoPauseOrig = (origEl.dataset?.rawText || origEl.textContent || "").trim();
      }
      ov?.querySelector?.(".vie-learn-autopause-btn")?.classList?.toggle?.("active", Boolean(video._vieAutoPause));
      root.VieCaptions?.ensureVideoPlaybackTicker?.(video);
      root.VieDOM?.playUiSound?.(video._vieAutoPause ? "toggle_on" : "toggle_off");
      root.VieCaptions?.showSyncToast?.(
        video,
        video._vieAutoPause ? "⏸️ Đã bật Tự dừng sau mỗi câu (Shadowing)" : "▶️ Đã tắt Tự dừng"
      );
      renderPanelContent(inst);
    } else if (action === "loop-cue") {
      root.VieDOM?.playUiSound?.("tick");
      root.VieCaptions?.loopCurrentCue?.(video);
      renderPanelContent(inst);
    } else if (action === "reset-pos") {
      const ov = video?._vieOverlay || inst.container?.querySelector?.(".vie-overlay");
      if (ov?.dataset) delete ov.dataset.customDragged;
      saveSettingPatch({ subBottomPos: "6", subLeftPos: "50", overlayWidth: 72, subSize: "100", subBoxFit: "auto", customSubPos: false });
      root.VieCaptions?.showSyncToast?.(video, "↺ Đã đặt lại vị trí & kích thước phụ đề");
      renderPanelContent(inst);
    } else if (action === "auto-sync") {
      root.VieCaptions?.autoAlignSubtitleWithAudio?.(video);
      renderPanelContent(inst);
    } else if (action === "audio-capture") {
      root.VieDOM?.playUiSound?.("frog");
      root.VieCaptions?.startVideoAudioCapture?.(video);
      setTimeout(() => {
        syncVideoUI(video);
      }, 120);
    } else if (action === "download-srt") {
      root.VieDOM?.playUiSound?.("chime");
      setPanelOpen(inst, false);
      root.VieContent?.exportBilingualSrt?.(video);
    } else if (action === "open-settings") {
      root.VieDOM?.playUiSound?.("croak");
      setPanelOpen(inst, false);
      try {
        chrome?.runtime?.sendMessage?.({ type: "OPEN_KEY_SETUP" }, () => void chrome.runtime?.lastError);
      } catch {}
    } else if (action === "ocr-scene") {
      root.VieDOM?.playUiSound?.("croak");
      setPanelOpen(inst, false);
      const ov = video?._vieOverlay || root.VieDOM?.getOrCreateOverlay?.(video, currentSettings);
      root.VieDOM?.triggerVisualSceneOCR?.(video, ov);
    } else if (action === "toggle-chat") {
      const res = root.VieChatTranslate?.toggle?.();
      const nextActive = Boolean(res?.active);
      root.VieDOM?.playUiSound?.(nextActive ? "toggle_on" : "toggle_off");
      try {
        chrome?.runtime?.sendMessage?.({
          type: "RELAY_TAB_FRAMES",
          payload: { type: "SET_CHAT_TRANSLATE", active: nextActive }
        }, () => void chrome.runtime?.lastError);
      } catch {}
      root.VieCaptions?.showSyncToast?.(
        video,
        nextActive ? "💬 Đã bật dịch song ngữ khung chat trực tiếp!" : "💬 Đã tắt dịch khung chat"
      );
      renderPanelContent(inst);
    } else if (action === "explain-scene") {
      setPanelOpen(inst, false);
      const ov = video?._vieOverlay || inst.container?.querySelector?.(".vie-overlay");
      const origEl = ov?.querySelector?.(".vie-orig");
      const viEl = ov?.querySelector?.(".vie-vi");
      const dictCard = ov?._dictCard || ov?.querySelector?.(".vie-dict-card");
      const sentence = origEl?.dataset?.rawText || origEl?.textContent?.trim() || "";
      const viText = viEl?.textContent?.trim() || "";
      if (ov && dictCard && (sentence || viText)) {
        root.VieDOM?.openSceneExplanation?.(video, ov, dictCard, sentence || viText, viText, "");
      } else {
        root.VieCaptions?.showSyncToast?.(video, "💡 Hãy phát video có phụ đề để phân tích ngữ cảnh!");
      }
    }
  }

  function dedupeToolbarButtons(keepBtn, target, container) {
    if (target?.mode === "native" && target.bar) {
      target.bar.querySelectorAll?.(".vie-player-ctrl-btn")?.forEach((el) => {
        if (el !== keepBtn) el.remove?.();
      });
      if (target.platform === "youtube") {
        const ytRoot =
          target.bar.closest?.(".html5-video-player") ||
          container?.closest?.(".html5-video-player") ||
          (container?.classList?.contains?.("html5-video-player") ? container : null);
        ytRoot?.querySelectorAll?.(".vie-player-ctrl-btn")?.forEach((el) => {
          if (el !== keepBtn) el.remove?.();
        });
      }
      container?.querySelectorAll?.(":scope > .vie-player-ctrl-dock")?.forEach((el) => el.remove?.());
      return;
    }

    const docks = container?.querySelectorAll
      ? Array.from(container.querySelectorAll(":scope > .vie-player-ctrl-dock"))
      : [];
    const primaryDock = docks[0] || null;
    for (let i = 1; i < docks.length; i++) {
      docks[i].remove?.();
    }
    primaryDock?.querySelectorAll?.(".vie-player-ctrl-btn")?.forEach((el) => {
      if (el !== keepBtn) el.remove?.();
    });
  }

  function insertButtonIntoTarget(btn, target, container) {
    if (target.mode === "native" && target.bar) {
      dedupeToolbarButtons(btn, target, container);
      btn.className = ["vie-player-ctrl-btn", ...(target.config?.extraClasses || [])].join(" ");
      const insertBeforeEl = target.config?.insertBeforeSelector
        ? target.bar.querySelector(target.config.insertBeforeSelector)
        : null;
      let directBeforeEl = insertBeforeEl;
      while (directBeforeEl && directBeforeEl.parentElement && directBeforeEl.parentElement !== target.bar) {
        directBeforeEl = directBeforeEl.parentElement;
      }
      if (directBeforeEl && directBeforeEl.parentElement === target.bar) {
        target.bar.insertBefore(btn, directBeforeEl);
      } else if (target.config?.insertMode === "prepend" && target.bar.firstChild) {
        target.bar.insertBefore(btn, target.bar.firstChild);
      } else {
        target.bar.appendChild(btn);
      }
      dedupeToolbarButtons(btn, target, container);
      return { mode: "native", platform: target.platform, dock: null };
    }

    // Fallback: sleek bottom-right floating launcher dock for generic HTML5 / Facebook / TikTok players
    btn.className = "vie-player-ctrl-btn vie-ctrl-floating";
    dedupeToolbarButtons(btn, target, container);
    let dock = container?.querySelector?.(":scope > .vie-player-ctrl-dock") || null;
    if (!dock) {
      dock = document.createElement("div");
      dock.className = "vie-player-ctrl-dock";
      stopPlayerPropagation(dock);
      container.appendChild(dock);
    }
    if (btn.parentElement !== dock) {
      dock.appendChild(btn);
    }
    dedupeToolbarButtons(btn, target, container);
    return { mode: "floating", platform: "generic", dock };
  }

  function isActiveElementInsidePanelInput(inst) {
    if (!inst?.panel || typeof document === "undefined") return false;
    const activeEl = document.activeElement;
    if (!activeEl) return false;
    if (activeEl.classList?.contains?.("vie-pp-search")) {
      if (typeof inst.panel.contains === "function") return inst.panel.contains(activeEl);
      let cur = activeEl;
      while (cur) {
        if (cur === inst.panel) return true;
        cur = cur.parentElement;
      }
      return true;
    }
    if (typeof inst.panel.contains === "function" && inst.panel.contains(activeEl)) {
      const tag = String(activeEl.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || activeEl.isContentEditable) return true;
    }
    return false;
  }

  function syncVideoUI(video, settingsOverride = null) {
    if (!isToolbarContextAlive()) return;
    if (settingsOverride) currentSettings = { ...currentSettings, ...settingsOverride };
    if (!video) return;
    const inst = mountedVideos.get(video);
    if (!inst) return;
    syncCompactContainerClass(inst.container);
    const subOn = isSubEnabledForVideo(video, currentSettings);
    const st = root.VieCaptions?.getVideoState?.(video);
    const isTransInFlight = Boolean(st?.mediaTranscribeInFlight);
    const isListening = Boolean(st?.audioCaptureActive);

    if (inst.button) {
      inst.button.classList.toggle("vie-ctrl-active", subOn);
      inst.button.classList.toggle("vie-ctrl-off", !subOn);
      inst.button.classList.toggle("vie-ctrl-listening", isListening || isTransInFlight);
      const stateLabel = isTransInFlight ? "Đang tạo Sub AI..." : isListening ? "Đang nghe & dịch" : subOn ? "Đang bật" : "Đang tắt";
      inst.button.title = `VIE-Translate (${stateLabel}) — Alt+V bật/tắt`;
      inst.button.setAttribute("aria-label", `VIE-Translate (${stateLabel})`);
    }
    if (inst.open) {
      if (isActiveElementInsidePanelInput(inst)) return;
      const nextSig = computePanelStateSig(inst);
      if (nextSig !== inst.lastRenderedSig) {
        renderPanelContent(inst);
      }
    }
  }

  function mountForVideo(video, settingsOverride = null) {
    if (!isToolbarContextAlive()) return null;
    if (!video || typeof document === "undefined") return null;
    if (settingsOverride) currentSettings = { ...currentSettings, ...settingsOverride };
    if (isVideoTooSmall(video)) return null;

    bindGlobalListeners();

    const container =
      (root.VieDOM?.getContainer && root.VieDOM.getContainer(video)) ||
      video.closest?.(".html5-video-player, .video-js, .jwplayer, .plyr") ||
      video.parentElement ||
      null;
    if (!container) return null;
    if (container === document.body && document.querySelectorAll("video").length > 1) return null;
    syncCompactContainerClass(container);

    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      try {
        if (window.getComputedStyle(container).position === "static") {
          container.style.position = "relative";
        }
      } catch {}
    }

    const target = findPlayerControlTarget(video, container);

    // Clean up stale/disconnected toolbar instances or older video instances sharing the same container or native control bar
    for (const oldVideo of Array.from(activeVideoSet)) {
      const oldInst = mountedVideos.get(oldVideo);
      const sharesContainer = oldInst && oldInst.container === container && oldVideo !== video;
      const sharesBar = Boolean(oldInst && target.bar && oldInst.bar === target.bar && oldVideo !== video);
      if ((sharesContainer || sharesBar) && oldInst?.open && oldVideo.isConnected) {
        return oldInst;
      }
      if (!oldInst || !oldVideo.isConnected || sharesContainer || sharesBar) {
        try { oldInst?.button?.remove?.(); } catch {}
        try { oldInst?.panel?.remove?.(); } catch {}
        if (oldVideo !== video) {
          mountedVideos.delete(oldVideo);
          activeVideoSet.delete(oldVideo);
        }
      }
    }

    let inst = mountedVideos.get(video);

    if (inst && inst.button) {
      const needReattach =
        !inst.button.isConnected ||
        (target.mode === "native" && inst.mountMode !== "native") ||
        (target.mode === "native" && target.bar && inst.button.parentElement !== target.bar) ||
        (inst.container !== container);

      if (needReattach) {
        inst.container = container;
        inst.bar = target.bar || null;
        const mounted = insertButtonIntoTarget(inst.button, target, container);
        inst.mountMode = mounted.mode;
        inst.platform = mounted.platform;
        inst.dock = mounted.dock;
        if (inst.panel && !inst.panel.classList?.contains?.("vie-panel-portaled") && inst.panel.parentElement !== container) {
          container.appendChild(inst.panel);
        } else if (inst.open) {
          positionPanel(inst);
        }
      } else {
        dedupeToolbarButtons(inst.button, target, container);
      }
      container.classList.add("vie-toolbar-mounted");
      syncVideoUI(video);
      return inst;
    }

    // Deduplicate any orphaned toolbar buttons inside the same target bar / floating dock / container
    dedupeToolbarButtons(null, target, container);
    container.querySelectorAll?.(":scope > .vie-player-panel").forEach((el) => el.remove?.());

    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = `<span class="vie-ctrl-logo-wrap">${getToadLogoHtml(24, "ctrl")}</span><span class="vie-ctrl-dot" aria-hidden="true"></span>`;
    stopPlayerPropagation(btn);

    const panel = document.createElement("div");
    panel.className = "vie-player-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Bảng điều khiển VIE-Translate");
    panel.setAttribute("aria-hidden", "true");
    stopPlayerPropagation(panel);

    const mounted = insertButtonIntoTarget(btn, target, container);
    container.appendChild(panel);
    container.classList.add("vie-toolbar-mounted");

    inst = {
      video,
      container,
      bar: target.bar || null,
      button: btn,
      panel,
      dock: mounted.dock,
      mountMode: mounted.mode,
      platform: mounted.platform,
      open: false,
      subView: "main",
      langSearch: "",
      transcriptSearch: ""
    };

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const willOpen = !inst.open;
      closeAllPanels(inst.panel);
      root.VieDOM?.playUiSound?.(willOpen ? "croak" : "toggle_off");
      setPanelOpen(inst, willOpen);
    });

    panel.addEventListener("click", (e) => handlePanelClick(inst, e));

    mountedVideos.set(video, inst);
    activeVideoSet.add(video);
    syncVideoUI(video);
    return inst;
  }

  function syncAll(settingsOverride = null) {
    if (!isToolbarContextAlive()) return;
    if (settingsOverride) currentSettings = { ...currentSettings, ...settingsOverride };
    if (typeof document !== "undefined") {
      document.querySelectorAll("video").forEach((v) => {
        if (mountedVideos.has(v)) {
          mountForVideo(v, currentSettings);
        }
      });
    }
  }

  root.ViePlayerToolbar = {
    PLAYER_CONTROL_TARGETS,
    SIZE_PRESETS,
    BG_STYLE_OPTIONS,
    normalizeBgStyle,
    findPlayerControlTarget,
    mountForVideo,
    syncVideoUI,
    syncAll,
    closeAllPanels
  };
})(typeof self !== "undefined" ? self : this);

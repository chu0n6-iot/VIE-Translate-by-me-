/**
 * VIE-Translate — Translate Toad AI
 * content/selection.js — Text selection listener & quick translate floating bubble
 */

(function (root) {
  "use strict";

  let lastSelectedText = "";
  let lastCoords = { x: 0, y: 0 };
  let isEnabled = true;
  let selectionReqId = 0;

  function syncSelectionSetting(s) {
    if (!s) return;
    isEnabled = s.enabled !== false && s.selectionTranslate !== false;
    if (!isEnabled) {
      root.VieDOM?.hideSelectionBubble();
    }
  }

  function initSelectionListener() {
    root.VieStorage?.getSettings?.().then(syncSelectionSetting).catch(() => {});
    root.VieStorage?.onChanged?.((changes) => {
      if ("enabled" in changes || "selectionTranslate" in changes) {
        root.VieStorage?.getSettings?.().then(syncSelectionSetting).catch(() => {});
      }
    });

    const OWN_SEL_IGNORE =
      "#vie-selection-bubble, .vie-overlay, .vie-toad-audio-btn, #vie-mobile-dock, .vie-player-ctrl-btn, .vie-player-ctrl-dock, .vie-player-panel";
    const PLAYER_CHROME_IGNORE_SELECTOR =
      ".ytp-chrome-bottom, .ytp-chrome-top, .ytp-progress-bar-container, .ytp-progress-bar, .ytp-time-display, .ytp-time-wrapper, .ytp-tooltip, .ytp-chapter-container, .ytp-chapter-hover-container, .ytp-scrubber-container, .ytp-settings-menu, .ytp-popup, .vjs-control-bar, .plyr__controls, .jw-controlbar, .shaka-bottom-controls, .bpx-player-control-wrap, .art-bottom, .dplayer-controller, [role='slider'], [role='progressbar'], video";

    let selTimer = null;
    const scheduleSelectionEvaluate = (targetEl, delayMs = 30) => {
      if (!isEnabled) return;
      if (targetEl?.closest?.(OWN_SEL_IGNORE)) {
        return;
      }
      if (targetEl?.closest?.(PLAYER_CHROME_IGNORE_SELECTOR)) {
        if (selTimer) {
          clearTimeout(selTimer);
          selTimer = null;
        }
        root.VieDOM?.hideSelectionBubble();
        return;
      }
      if (selTimer) clearTimeout(selTimer);
      selTimer = setTimeout(() => {
        selTimer = null;
        if (!isEnabled) {
          root.VieDOM?.hideSelectionBubble();
          return;
        }
        const sel = window.getSelection();
        const anchorNode = sel?.anchorNode;
        const focusNode = sel?.focusNode;
        const anchorEl = anchorNode?.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
        const focusEl = focusNode?.nodeType === 1 ? focusNode : focusNode?.parentElement;
        if (
          anchorEl?.closest?.(PLAYER_CHROME_IGNORE_SELECTOR) ||
          focusEl?.closest?.(PLAYER_CHROME_IGNORE_SELECTOR) ||
          anchorEl?.closest?.(OWN_SEL_IGNORE) ||
          focusEl?.closest?.(OWN_SEL_IGNORE)
        ) {
          root.VieDOM?.hideSelectionBubble();
          return;
        }
        const text = sel ? sel.toString().trim() : "";

        if (!text || text.length < 2 || text.length > 2500) {
          root.VieDOM?.hideSelectionBubble();
          return;
        }

        // Avoid triggering on purely digits, timestamps, or symbols
        if (/^[\d\s.,!?;:()\-+/*=•·|–—]+$/.test(text)) {
          root.VieDOM?.hideSelectionBubble();
          return;
        }

        const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
        if (!range) return;

        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;

        lastSelectedText = text;
        lastCoords = {
          x: rect.left + window.scrollX + rect.width / 2,
          y: rect.top + window.scrollY
        };

        root.VieDOM?.showSelectionBubble(text, lastCoords, handleSelectionAction);
      }, delayMs);
    };

    document.addEventListener("mouseup", (e) => {
      scheduleSelectionEvaluate(e.target, 30);
    });

    document.addEventListener("touchend", (e) => {
      scheduleSelectionEvaluate(e.target, 160);
    }, { passive: true });

    let scTimer = null;
    document.addEventListener("selectionchange", () => {
      if (!isEnabled) return;
      if (scTimer) clearTimeout(scTimer);
      scTimer = setTimeout(() => {
        scTimer = null;
        const sel = window.getSelection();
        const anchorNode = sel?.anchorNode;
        const anchorEl = anchorNode?.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
        if (sel && sel.toString().trim().length >= 2) {
          scheduleSelectionEvaluate(anchorEl, 20);
        }
      }, 220);
    });

    const hideIfOutside = (e) => {
      if (!e.target?.closest?.("#vie-selection-bubble")) {
        root.VieDOM?.hideSelectionBubble();
      }
    };
    document.addEventListener("mousedown", hideIfOutside);
    document.addEventListener("touchstart", hideIfOutside, { passive: true });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        root.VieDOM?.hideSelectionBubble();
      }
    });

    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === "TRIGGER_SELECTION_TRANSLATE" && msg.text) {
        const scrollX = window.scrollX || window.pageXOffset || 0;
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const coords = {
          x: scrollX + Math.max(20, window.innerWidth / 2 - 140),
          y: scrollY + Math.max(50, window.innerHeight / 3)
        };
        handleSelectionAction(msg.text, coords);
      }
    });
  }

  function handleSelectionAction(text, coords) {
    const reqId = ++selectionReqId;
    let gotFinal = false;
    const isSingleWord = text.trim().split(/\s+/).length <= 3;

    root.VieDOM?.showQuickTranslatePopup(text, coords, { vi: "⏳ Đang dịch...", isSingleWord });

    chrome.runtime.sendMessage({ type: "TRANSLATE", text, fastPreviewOnly: true }, (previewRes) => {
      if (reqId !== selectionReqId) return;
      if (!chrome.runtime.lastError && previewRes?.vi && !gotFinal) {
        if (previewRes.isFinalAi) gotFinal = true;
        root.VieDOM?.showQuickTranslatePopup(text, coords, { ...previewRes, isSingleWord });
      }
    });

    chrome.runtime.sendMessage({ type: "TRANSLATE", text, fastPreviewOnly: false }, (res) => {
      if (reqId !== selectionReqId) return;
      if (chrome.runtime.lastError || !res) {
        if (!gotFinal) {
          root.VieDOM?.showQuickTranslatePopup(text, coords, { vi: "Lỗi kết nối dịch thuật.", isSingleWord });
        }
        return;
      }
      gotFinal = true;
      root.VieDOM?.showQuickTranslatePopup(text, coords, { ...res, isSingleWord });
    });
  }

  root.VieSelection = {
    init: initSelectionListener
  };
})(typeof self !== "undefined" ? self : this);

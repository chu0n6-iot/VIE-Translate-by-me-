/**
 * VIE-Translate — Translate Toad AI
 * content/selection.js — Text selection listener & quick translate floating bubble
 */

(function (root) {
  "use strict";

  let lastSelectedText = "";
  let dismissedText = "";
  let lastCoords = { x: 0, y: 0 };
  let isEnabled = true;
  let selectionReqId = 0;

  function syncSelectionSetting(s) {
    if (!s) return;
    isEnabled = s.enabled !== false && s.selectionTranslate !== false;
    if (!isEnabled) {
      selectionReqId++;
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

    const EDITABLE_IGNORE_SELECTOR =
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], [role="textbox"]';
    const OWN_SEL_IGNORE =
      "#vie-selection-bubble, .vie-overlay, .vie-toad-audio-btn, #vie-mobile-dock, .vie-player-ctrl-btn, .vie-player-ctrl-dock, .vie-player-panel, #vie-manga-toolbar, .vie-manga-toolbar, .vie-manga-layer, .vie-manga-capture-overlay, .vie-manga-region, .vie-web-pill, #vie-web-pill, .vie-chat-pill, #vie-chat-pill, .vie-chat-composer-wrap, .vie-chat-bilingual-card";
    const PLAYER_CHROME_IGNORE_SELECTOR =
      ".ytp-chrome-bottom, .ytp-chrome-top, .ytp-progress-bar-container, .ytp-progress-bar, .ytp-time-display, .ytp-time-wrapper, .ytp-tooltip, .ytp-chapter-container, .ytp-chapter-hover-container, .ytp-scrubber-container, .ytp-settings-menu, .ytp-popup, .vjs-control-bar, .plyr__controls, .jw-controlbar, .shaka-bottom-controls, .bpx-player-control-wrap, .art-bottom, .dplayer-controller, [role='slider'], [role='progressbar'], video";

    const getDeepTarget = (e) => {
      if (typeof e?.composedPath === "function") {
        const path = e.composedPath();
        if (path && path.length > 0) return path[0];
      }
      return e?.target || null;
    };

    const toElement = (node) => {
      if (!node) return null;
      return node.nodeType === 1 ? node : node.parentElement || null;
    };

    const isEditableElement = (node) => {
      let el = toElement(node);
      while (el) {
        if (el.isContentEditable === true) return true;
        const tag = String(el.tagName || "").toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
        const ce = typeof el.getAttribute === "function" ? el.getAttribute("contenteditable") : null;
        if (ce === "true" || ce === "" || ce === "plaintext-only") return true;
        const role = typeof el.getAttribute === "function" ? el.getAttribute("role") : null;
        if (role === "textbox") return true;
        if (el.closest?.(EDITABLE_IGNORE_SELECTOR)) return true;
        const rootNode = typeof el.getRootNode === "function" ? el.getRootNode() : null;
        el = rootNode && rootNode.host ? toElement(rootNode.host) : null;
      }
      return false;
    };

    const isActiveElementEditable = () => {
      let active = document.activeElement || null;
      while (active) {
        if (isEditableElement(active)) return true;
        active = active.shadowRoot?.activeElement || null;
      }
      return false;
    };

    const isOwnUiElement = (node) => {
      const el = toElement(node);
      return Boolean(el?.closest?.(OWN_SEL_IGNORE));
    };

    let isPointerDown = false;
    let touchStartPos = null;
    let touchMovedDist = 0;
    let selTimer = null;
    let scTimer = null;

    const clearPendingTimers = () => {
      if (selTimer) {
        clearTimeout(selTimer);
        selTimer = null;
      }
      if (scTimer) {
        clearTimeout(scTimer);
        scTimer = null;
      }
    };

    const hideBubbleAndCancel = () => {
      selectionReqId++;
      clearPendingTimers();
      root.VieDOM?.hideSelectionBubble();
    };

    const scheduleSelectionEvaluate = (targetNode, delayMs = 30) => {
      if (!isEnabled || isPointerDown) return;
      const targetEl = toElement(targetNode);
      if (targetEl?.closest?.("#vie-selection-bubble")) {
        return;
      }
      if (
        isOwnUiElement(targetEl) ||
        isEditableElement(targetEl) ||
        isActiveElementEditable() ||
        targetEl?.closest?.(PLAYER_CHROME_IGNORE_SELECTOR)
      ) {
        hideBubbleAndCancel();
        return;
      }
      if (selTimer) clearTimeout(selTimer);
      selTimer = setTimeout(() => {
        selTimer = null;
        if (!isEnabled || isPointerDown) {
          if (!isEnabled) hideBubbleAndCancel();
          return;
        }
        if (isActiveElementEditable()) {
          hideBubbleAndCancel();
          return;
        }
        const sel = window.getSelection();
        const anchorNode = sel?.anchorNode;
        const focusNode = sel?.focusNode;
        const anchorEl = toElement(anchorNode);
        const focusEl = toElement(focusNode);
        if (anchorEl?.closest?.("#vie-selection-bubble") || focusEl?.closest?.("#vie-selection-bubble")) {
          return;
        }
        if (
          anchorEl?.closest?.(PLAYER_CHROME_IGNORE_SELECTOR) ||
          focusEl?.closest?.(PLAYER_CHROME_IGNORE_SELECTOR) ||
          isOwnUiElement(anchorEl) ||
          isOwnUiElement(focusEl) ||
          isEditableElement(anchorEl) ||
          isEditableElement(focusEl)
        ) {
          hideBubbleAndCancel();
          return;
        }
        const text = sel ? sel.toString().trim() : "";

        if (!text || text.length < 2 || text.length > 2500) {
          if (!text) dismissedText = "";
          hideBubbleAndCancel();
          return;
        }

        if (dismissedText && text === dismissedText) {
          return;
        }
        dismissedText = "";

        // Avoid triggering on purely digits, timestamps, or symbols
        if (/^[\d\s.,!?;:()\-+/*=•·|–—]+$/.test(text)) {
          hideBubbleAndCancel();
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

    document.addEventListener?.("mouseup", (e) => {
      isPointerDown = false;
      scheduleSelectionEvaluate(getDeepTarget(e), 30);
    });

    document.addEventListener?.("mousemove", (e) => {
      if (isPointerDown && e.buttons === 0) {
        isPointerDown = false;
      }
    }, { passive: true });

    window.addEventListener?.("blur", () => {
      isPointerDown = false;
      touchStartPos = null;
      touchMovedDist = 0;
    });

    document.addEventListener?.("touchmove", (e) => {
      if (!touchStartPos || !e.touches || e.touches.length === 0) return;
      const t = e.touches[0];
      const dx = t.clientX - touchStartPos.x;
      const dy = t.clientY - touchStartPos.y;
      const dist = Math.hypot(dx, dy);
      if (dist > touchMovedDist) touchMovedDist = dist;
    }, { passive: true });

    document.addEventListener?.("touchend", (e) => {
      isPointerDown = false;
      const moved = touchMovedDist;
      touchStartPos = null;
      touchMovedDist = 0;
      if (moved >= 10) return;
      scheduleSelectionEvaluate(getDeepTarget(e), 160);
    }, { passive: true });

    document.addEventListener?.("touchcancel", () => {
      isPointerDown = false;
      touchStartPos = null;
      touchMovedDist = 0;
    }, { passive: true });

    document.addEventListener?.("dragend", () => {
      isPointerDown = false;
    });

    document.addEventListener?.("selectionchange", () => {
      if (!isEnabled || isPointerDown) return;
      if (scTimer) clearTimeout(scTimer);
      scTimer = setTimeout(() => {
        scTimer = null;
        if (!isEnabled || isPointerDown) return;
        if (isActiveElementEditable()) {
          hideBubbleAndCancel();
          return;
        }
        const sel = window.getSelection();
        const anchorEl = toElement(sel?.anchorNode);
        const focusEl = toElement(sel?.focusNode);
        if (anchorEl?.closest?.("#vie-selection-bubble") || focusEl?.closest?.("#vie-selection-bubble")) {
          return;
        }
        if (isEditableElement(anchorEl) || isEditableElement(focusEl) || isOwnUiElement(anchorEl) || isOwnUiElement(focusEl)) {
          hideBubbleAndCancel();
          return;
        }
        const rawText = sel ? sel.toString().trim() : "";
        if (!rawText) {
          dismissedText = "";
          return;
        }
        if (dismissedText && rawText === dismissedText) {
          return;
        }
        if (rawText.length >= 2) {
          scheduleSelectionEvaluate(anchorEl, 20);
        }
      }, 220);
    });

    document.addEventListener?.("click", (e) => {
      const deepTarget = toElement(getDeepTarget(e));
      if (deepTarget?.closest?.("#vie-selection-bubble .vie-quick-close")) {
        selectionReqId++;
        if (lastSelectedText) dismissedText = lastSelectedText;
      }
    }, true);

    const onPressStart = (e) => {
      const deepTarget = toElement(getDeepTarget(e));
      if (!deepTarget?.closest?.("#vie-selection-bubble")) {
        if (e.type === "mousedown" && (e.button === undefined || e.button === 0)) {
          isPointerDown = true;
        } else if (e.type === "touchstart" && e.touches && e.touches.length > 0) {
          touchStartPos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          touchMovedDist = 0;
        }
        hideBubbleAndCancel();
      }
    };
    document.addEventListener?.("mousedown", onPressStart);
    document.addEventListener?.("touchstart", onPressStart, { passive: true });

    document.addEventListener?.("keydown", (e) => {
      if (e.key === "Escape") {
        isPointerDown = false;
        if (lastSelectedText) dismissedText = lastSelectedText;
        hideBubbleAndCancel();
      }
    });

    chrome?.runtime?.onMessage?.addListener?.((msg) => {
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

    const isBubbleVisible = () => {
      const bubble = document.getElementById("vie-selection-bubble");
      return Boolean(bubble && bubble.style.display !== "none");
    };

    const hasOpenDictBox = () => {
      const dictBox = document.querySelector("#vie-selection-bubble .vie-quick-dict-box");
      return Boolean(dictBox && dictBox.style.display !== "none" && dictBox.innerHTML.trim() !== "");
    };

    root.VieDOM?.showQuickTranslatePopup(text, coords, { vi: "⏳ Đang dịch...", isSingleWord });

    chrome.runtime.sendMessage({ type: "TRANSLATE", text, fastPreviewOnly: true }, (previewRes) => {
      if (reqId !== selectionReqId || !isBubbleVisible()) return;
      if (!chrome.runtime.lastError && previewRes?.vi && !gotFinal) {
        if (previewRes.isFinalAi) gotFinal = true;
        if (hasOpenDictBox()) {
          const transEl = document.querySelector("#vie-selection-bubble .vie-quick-trans");
          if (transEl) transEl.textContent = previewRes.vi;
          return;
        }
        root.VieDOM?.showQuickTranslatePopup(text, coords, { ...previewRes, isSingleWord });
      }
    });

    chrome.runtime.sendMessage({ type: "TRANSLATE", text, fastPreviewOnly: false }, (res) => {
      if (reqId !== selectionReqId || !isBubbleVisible()) return;
      if (chrome.runtime.lastError || !res) {
        if (!gotFinal && !hasOpenDictBox()) {
          root.VieDOM?.showQuickTranslatePopup(text, coords, { vi: "Lỗi kết nối dịch thuật.", isSingleWord });
        }
        return;
      }
      gotFinal = true;
      if (hasOpenDictBox()) {
        const transEl = document.querySelector("#vie-selection-bubble .vie-quick-trans");
        if (transEl && res.vi) transEl.textContent = res.vi;
        return;
      }
      root.VieDOM?.showQuickTranslatePopup(text, coords, { ...res, isSingleWord });
    });
  }

  root.VieSelection = {
    init: initSelectionListener
  };
})(typeof self !== "undefined" ? self : this);

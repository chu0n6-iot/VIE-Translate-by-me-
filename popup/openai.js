/**
 * VIE-Translate — Translate Toad AI
 * popup/openai.js — 14+ Cloud AI & Zero-Key OpenAI-Compatible settings panel
 */
(function () {
  const providerSel = document.getElementById("provider");
  const section = document.getElementById("openaiSection");
  const urlInput = document.getElementById("openaiBaseUrl");
  const keyInput = document.getElementById("openaiApiKey");
  const keyLabel = document.getElementById("openaiKeyLabel");
  const getKeyLink = document.getElementById("openaiGetKeyLink");
  const presetNoteEl = document.getElementById("openaiPresetNote");
  const toggleKeyBtn = document.getElementById("toggleOpenaiKeyBtn");
  const modelSel = document.getElementById("openaiModel");
  const badgesEl = document.getElementById("openaiModelBadges");
  const testBtn = document.getElementById("openaiTestBtn");
  const scanBtn = document.getElementById("openaiLocalScanBtn");
  const scanResultsEl = document.getElementById("openaiLocalScanResults");
  const statusEl = document.getElementById("openaiStatus");
  const presetBtns = document.querySelectorAll(".openai-preset-btn");
  if (!providerSel || !section) return;

  let currentOpenAiModels = [];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function classifyModel(modelId) {
    if (window.VieLocalScan?.classifyModelCapabilities) {
      return window.VieLocalScan.classifyModelCapabilities(modelId);
    }
    const id = String(modelId || "").trim();
    if (/embed|bge-|nomic-embed|mxbai-embed|text-embedding/i.test(id)) {
      return { primary: "Embed", tags: ["Embed"], isVision: false, isEmbed: true, isText: false };
    }
    if (/vision|llava|[-_/]vl\b|pixtral|gpt-4o|gpt-4\.1|gemini|claude-3|llama-?4|gemma-?3-?(?:4b|12b|27b)/i.test(id)) {
      return { primary: "Vision", tags: ["Vision", "Text"], isVision: true, isEmbed: false, isText: true };
    }
    return { primary: "Text", tags: ["Text"], isVision: false, isEmbed: false, isText: true };
  }

  function renderCapBadgesHtml(modelId) {
    if (window.VieLocalScan?.renderCapabilityBadgeHtml) {
      return window.VieLocalScan.renderCapabilityBadgeHtml(modelId);
    }
    const cap = classifyModel(modelId);
    return cap.tags
      .map((tag) => {
        const cls = tag === "Vision" ? "is-vision" : tag === "Embed" ? "is-embed" : "is-text";
        return `<span class="model-cap-badge ${cls}">${tag}</span>`;
      })
      .join("");
  }

  function refreshModelBadges(models) {
    if (window.VieLocalScan?.renderModelBadgesContainer) {
      window.VieLocalScan.renderModelBadgesContainer(badgesEl, models, modelSel.value, (picked) => {
        if (modelSel.value !== picked) {
          modelSel.value = picked;
          modelSel.dispatchEvent(new Event("change"));
        }
      });
      return;
    }
    if (!badgesEl) return;
    const list = (Array.isArray(models) ? models : []).filter(Boolean);
    if (!list.length && !modelSel.value) {
      badgesEl.innerHTML = "";
      return;
    }
    const items = list.length ? list.slice(0, 8) : [modelSel.value];
    badgesEl.innerHTML = items
      .map((m) => `<span class="model-cap-pill"><span>${escapeHtml(m)}</span>${renderCapBadgesHtml(m)}</span>`)
      .join("");
  }

  const toggle = () => {
    section.style.display = providerSel.value === "openai" ? "block" : "none";
  };

  function isZeroKeyEndpoint(url) {
    if (typeof VieOpenAI !== "undefined" && VieOpenAI?.isZeroKeyBaseUrl) {
      return VieOpenAI.isZeroKeyBaseUrl(url);
    }
    const u = String(url || "").toLowerCase();
    return u.includes("pollinations.ai") || u.includes("localhost") || u.includes("127.0.0.1");
  }

  function updatePresetButtons(currentUrl) {
    const norm = (currentUrl || "").trim().replace(/\/+$/, "");
    presetBtns.forEach((btn) => {
      const target = (btn.getAttribute("data-url") || "").trim().replace(/\/+$/, "");
      btn.classList.toggle("active", target === norm);
    });

    const preset = typeof VieOpenAI !== "undefined" && VieOpenAI?.getPresetForUrl
      ? VieOpenAI.getPresetForUrl(norm)
      : null;

    if (preset) {
      if (keyLabel) {
        keyLabel.textContent = preset.zeroKey
          ? `${preset.name} — Không cần Key (tùy chọn):`
          : `${preset.name} API Key:`;
      }
      if (getKeyLink && preset.keyUrl) {
        getKeyLink.href = preset.keyUrl;
        getKeyLink.textContent = preset.zeroKey ? "Lấy key tăng tốc ↗" : "Lấy key Free ↗";
        getKeyLink.style.display = "inline-block";
      }
      if (keyInput) {
        keyInput.placeholder = preset.zeroKey
          ? "Để trống chạy 0-Key ngay, hoặc dán pk_... nếu có"
          : `Dán API Key của ${preset.name}`;
      }
      if (presetNoteEl && preset.freeNote) {
        presetNoteEl.innerHTML = `💡 <b>${escapeHtml(preset.name)}:</b> ${escapeHtml(preset.freeNote)}`;
      }
      if (Array.isArray(preset.defaultModels) && preset.defaultModels.length && modelSel.options.length <= 1) {
        fillModels(preset.defaultModels, modelSel.value);
      }
    } else if (isZeroKeyEndpoint(norm)) {
      if (keyLabel) keyLabel.textContent = "API Key (Không bắt buộc cho endpoint này):";
    } else {
      if (keyLabel) keyLabel.textContent = "Custom OpenAI-Compatible API Key:";
    }
  }

  function fillModels(models, selected) {
    currentOpenAiModels = Array.isArray(models) ? [...models] : [];
    modelSel.innerHTML = "";
    modelSel.add(new Option("(tự chọn model tốt nhất / :free)", ""));
    currentOpenAiModels.forEach((m) => {
      const cap = classifyModel(m);
      let label = `${m} [${cap.primary}]`;
      if (
        m === "openrouter/free" ||
        m.endsWith(":free") ||
        m.toLowerCase().endsWith("-free") ||
        m === "openai-fast" ||
        m === "glm-4.5-flash" ||
        m === "glm-4-flash"
      ) {
        label += " 🆓";
      } else if (
        m.includes("gemma-4") ||
        m.includes("gpt-oss-120b") ||
        m.includes("deepseek-chat") ||
        m.includes("aya-expanse") ||
        m.includes("command-a")
      ) {
        label += " ⭐";
      }
      modelSel.add(new Option(label, m));
    });
    modelSel.value = currentOpenAiModels.includes(selected) ? selected : "";
    refreshModelBadges(currentOpenAiModels);
  }

  function save() {
    chrome.storage.local.set({
      provider: providerSel.value,
      openaiBaseUrl: urlInput.value.trim() || "https://openrouter.ai/api/v1",
      openaiApiKey: keyInput.value.trim(),
      openaiModel: modelSel.value
    });
  }

  function clearTranslateCache() {
    try {
      chrome.runtime.sendMessage({ type: "CLEAR_TRANSLATE_CACHE" }, () => void chrome.runtime.lastError);
    } catch {}
  }

  function testConnection() {
    const baseUrl = urlInput.value.trim() || "https://openrouter.ai/api/v1";
    const apiKey = keyInput.value.trim();
    if (!apiKey && !isZeroKeyEndpoint(baseUrl)) {
      statusEl.innerHTML = `<span style="color:#f87171">✗ Vui lòng dán API Key (hoặc chọn 🌸 Pollinations 0-Key).</span>`;
      keyInput.focus();
      return;
    }
    statusEl.innerHTML = `⏳ Đang kết nối tới <code>${escapeHtml(baseUrl)}</code>...`;
    chrome.runtime.sendMessage(
      { type: "TEST_API", provider: "openai", baseUrl, apiKey, model: modelSel.value || "auto" },
      (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          const errText = res?.error || chrome.runtime.lastError?.message || "Lỗi kết nối API";
          statusEl.innerHTML = `<span style="color:#f87171">✗ ${escapeHtml(errText)}</span>`;
          return;
        }
        fillModels(res.availableModels || [], modelSel.value || res.modelUsed);
        const warnHtml = res.warning
          ? `<br/><span style="color:#fef08a;font-size:11px;">⚡ ${escapeHtml(res.warning)}</span>`
          : "";
        statusEl.innerHTML = `<span style="color:#34d399;font-weight:600">✓ Kết nối thành công! [${escapeHtml(res.modelUsed || "")}]</span><br/><span style="opacity:0.9">Bản dịch thử: "${escapeHtml(res.sample || "")}"</span>${warnHtml}`;
        save();
      }
    );
  }

  async function scanLocalEndpoints() {
    if (scanBtn) scanBtn.disabled = true;
    if (scanResultsEl) {
      scanResultsEl.innerHTML = `<div class="ollama-hint">⏳ Đang quét các cổng 11434 / 1234 / 1337 / 8000 / 8001...</div>`;
    }
    try {
      const scanFn = window.VieLocalScan?.scanLocalAiPorts;
      const discovered = typeof scanFn === "function" ? await scanFn() : [];
      if (!discovered.length) {
        if (scanResultsEl) {
          scanResultsEl.innerHTML = `<div class="ollama-hint" style="color:#fca5a5;">✗ Không thấy Local AI / Whisper đang chạy trên 11434, 1234, 1337, 8000, 8001.</div>`;
        }
        return;
      }

      const openAiCompatible = discovered.filter((d) => (d.kind === "openai" || d.kind === "ollama") && !d.corsBlocked);
      if (openAiCompatible.length > 0) {
        const first = openAiCompatible[0];
        urlInput.value = first.openAiUrl || first.baseUrl;
        updatePresetButtons(urlInput.value);
        const preferred = first.models.find((m) => !classifyModel(m).isEmbed) || first.models[0] || "";
        fillModels(first.models, preferred);
        save();
        clearTranslateCache();
      }

      if (scanResultsEl) {
        scanResultsEl.innerHTML = discovered
          .map((item, idx) => {
            if (item.kind === "whisper") {
              const vj =
                item.supports_verbose_json === true
                  ? `<span class="model-cap-badge is-text">✓ verbose_json</span>`
                  : `<span class="model-cap-badge is-embed">⚠ thiếu verbose_json</span>`;
              return `<div class="local-scan-item"><div class="local-scan-meta"><div><b>🎧 ${escapeHtml(item.label)}</b> ${vj}</div><div><code>${escapeHtml(item.baseUrl)}</code></div></div></div>`;
            }
            const badges = item.models
              .slice(0, 3)
              .map((m) => `<span><code>${escapeHtml(m)}</code> ${renderCapBadgesHtml(m)}</span>`)
              .join(" ");
            return `<div class="local-scan-item">
              <div class="local-scan-meta">
                <div><b>🤖 ${escapeHtml(item.label)}</b> (${item.models.length} model)</div>
                <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;">${badges || "<code>0 model</code>"}</div>
              </div>
              ${item.corsBlocked ? "" : `<button type="button" class="local-scan-apply-btn" data-oai-scan-idx="${idx}">Dùng /v1</button>`}
            </div>`;
          })
          .join("");

        scanResultsEl.querySelectorAll(".local-scan-apply-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const item = discovered[Number(btn.getAttribute("data-oai-scan-idx"))];
            if (!item) return;
            urlInput.value = item.openAiUrl || item.baseUrl;
            updatePresetButtons(urlInput.value);
            const preferred = item.models.find((m) => !classifyModel(m).isEmbed) || item.models[0] || "";
            fillModels(item.models, preferred);
            save();
            clearTranslateCache();
          });
        });
      }
    } finally {
      if (scanBtn) scanBtn.disabled = false;
    }
  }

  toggleKeyBtn?.addEventListener("click", () => {
    const hidden = keyInput.type === "password";
    keyInput.type = hidden ? "text" : "password";
    toggleKeyBtn.textContent = hidden ? "Ẩn" : "Hiện";
  });

  testBtn?.addEventListener("click", testConnection);
  scanBtn?.addEventListener("click", scanLocalEndpoints);

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      urlInput.value = btn.getAttribute("data-url") || "https://openrouter.ai/api/v1";
      modelSel.innerHTML = '<option value="">(tự chọn model tốt nhất / :free)</option>';
      currentOpenAiModels = [];
      refreshModelBadges([]);
      updatePresetButtons(urlInput.value);
      save();
    });
  });

  providerSel.addEventListener("change", () => {
    toggle();
    if (providerSel.value === "openai") save();
  });

  let saveDebounceTimer = null;
  function scheduleSave() {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      saveDebounceTimer = null;
      save();
    }, 250);
  }

  urlInput.addEventListener("input", () => {
    updatePresetButtons(urlInput.value);
    scheduleSave();
  });
  urlInput.addEventListener("change", () => {
    if (saveDebounceTimer) {
      clearTimeout(saveDebounceTimer);
      saveDebounceTimer = null;
    }
    updatePresetButtons(urlInput.value);
    save();
  });

  function inferBaseUrlFromKeyInput(raw, currentUrl) {
    if (typeof VieOpenAI !== "undefined" && VieOpenAI?.resolveKeyAndBase) {
      return VieOpenAI.resolveKeyAndBase(raw, currentUrl).baseUrl;
    }
    if (typeof VieStorage !== "undefined" && VieStorage?.inferOpenAiBaseUrlFromKey) {
      if (VieStorage.detectProviderFromKey?.(raw) === "openai") {
        return VieStorage.inferOpenAiBaseUrlFromKey(raw, currentUrl);
      }
    }
    const colon = raw.match(/^([a-z_]{2,16}):(.*)$/i);
    if (colon) {
      const alias = colon[1].toLowerCase();
      if (alias === "hf" || alias === "huggingface") return "https://router.huggingface.co/v1";
    }
    return currentUrl;
  }

  keyInput.addEventListener("input", () => {
    const raw = keyInput.value.trim();
    if (!raw) {
      scheduleSave();
      return;
    }
    const detected = typeof VieStorage !== "undefined" ? VieStorage.detectProviderFromKey?.(raw) : "";
    if (detected === "gemini" || detected === "groq") {
      const mainKeyEl = document.getElementById("apiKey");
      keyInput.value = "";
      chrome.storage.local.set({ openaiApiKey: "" });
      providerSel.value = detected;
      providerSel.dispatchEvent(new Event("change"));
      if (mainKeyEl) {
        mainKeyEl.value = raw;
        mainKeyEl.dispatchEvent(new Event("input"));
      }
      return;
    }
    const is2CharPrefix = /^([a-z_]{2,16}):.+$/i.test(raw);
    if (detected === "openai" || is2CharPrefix) {
      const currentUrl = urlInput.value.trim();
      const inferred = inferBaseUrlFromKeyInput(raw, currentUrl);
      if (inferred && inferred !== currentUrl) {
        urlInput.value = inferred;
        modelSel.innerHTML = '<option value="">(tự chọn model tốt nhất / :free)</option>';
        currentOpenAiModels = [];
        refreshModelBadges([]);
        updatePresetButtons(inferred);
      }
    }
    scheduleSave();
  });

  keyInput.addEventListener("change", () => {
    if (saveDebounceTimer) {
      clearTimeout(saveDebounceTimer);
      saveDebounceTimer = null;
    }
    save();
  });
  modelSel.addEventListener("change", () => {
    save();
    refreshModelBadges(currentOpenAiModels.length ? currentOpenAiModels : (modelSel.value ? [modelSel.value] : []));
    clearTranslateCache();
  });

  chrome.storage.onChanged?.addListener?.((changes, area) => {
    if (area !== "local") return;
    if (changes.openaiBaseUrl && typeof changes.openaiBaseUrl.newValue === "string") {
      const nextUrl = changes.openaiBaseUrl.newValue || "https://openrouter.ai/api/v1";
      if (document.activeElement !== urlInput && urlInput.value.trim() !== nextUrl) {
        urlInput.value = nextUrl;
        updatePresetButtons(nextUrl);
      }
    }
    if (changes.openaiApiKey && typeof changes.openaiApiKey.newValue === "string") {
      const nextKey = changes.openaiApiKey.newValue || "";
      if (document.activeElement !== keyInput && keyInput.value.trim() !== nextKey) {
        keyInput.value = nextKey;
      }
    }
    if (changes.provider) toggle();
  });

  chrome.storage.local.get(
    { openaiBaseUrl: "https://openrouter.ai/api/v1", openaiApiKey: "", openaiModel: "" },
    (s) => {
      urlInput.value = s.openaiBaseUrl || "https://openrouter.ai/api/v1";
      keyInput.value = s.openaiApiKey || "";
      const savedModel = s.openaiModel && s.openaiModel !== "auto" ? s.openaiModel : "";
      if (savedModel) {
        const preset =
          typeof VieOpenAI !== "undefined" && VieOpenAI?.getPresetForUrl
            ? VieOpenAI.getPresetForUrl(urlInput.value)
            : null;
        const seedModels =
          preset && Array.isArray(preset.defaultModels) && preset.defaultModels.length
            ? (preset.defaultModels.includes(savedModel) ? preset.defaultModels : [savedModel, ...preset.defaultModels])
            : [savedModel];
        fillModels(seedModels, savedModel);
      }
      updatePresetButtons(urlInput.value);
      toggle();
    }
  );
})();


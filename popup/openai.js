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
  const testBtn = document.getElementById("openaiTestBtn");
  const statusEl = document.getElementById("openaiStatus");
  const presetBtns = document.querySelectorAll(".openai-preset-btn");
  if (!providerSel || !section) return;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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
    modelSel.innerHTML = "";
    modelSel.add(new Option("(tự chọn model tốt nhất / :free)", ""));
    models.forEach((m) => {
      let label = m;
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
    modelSel.value = models.includes(selected) ? selected : "";
  }

  function save() {
    chrome.storage.local.set({
      provider: providerSel.value,
      openaiBaseUrl: urlInput.value.trim() || "https://openrouter.ai/api/v1",
      openaiApiKey: keyInput.value.trim(),
      openaiModel: modelSel.value
    });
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

  toggleKeyBtn?.addEventListener("click", () => {
    const hidden = keyInput.type === "password";
    keyInput.type = hidden ? "text" : "password";
    toggleKeyBtn.textContent = hidden ? "Ẩn" : "Hiện";
  });

  testBtn?.addEventListener("click", testConnection);

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      urlInput.value = btn.getAttribute("data-url") || "https://openrouter.ai/api/v1";
      modelSel.innerHTML = '<option value="">(tự chọn model tốt nhất / :free)</option>';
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
  modelSel.addEventListener("change", save);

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

/**
 * VIE-Translate — Translate Toad AI
 * popup/ollama.js — Universal Local AI (Ollama, LM Studio, Jan) settings panel & Local AI Port Scanner
 */
(function () {
  const VISION_MODEL_RE = /vision|llava|[-_/]vl\b|vl[-_:]|minicpm-v|moondream|bakllava|granite.*vision|llama-?3\.2.*(?:vision|11b|90b)|llama-?4|gemma-?3-?(?:4b|12b|27b)|gemma3:(?:4b|12b|27b)|qwen2\.5-?vl|qwen3-?vl|pixtral|gpt-4o|gpt-4\.1|gemini|claude-3|internvl|molmo|cogvlm/i;
  const EMBED_MODEL_RE = /embed|bge-|nomic-embed|mxbai-embed|snowflake-arctic-embed|text-embedding|e5-|gte-|all-minilm/i;
  const LOCAL_SCAN_PORTS = [11434, 1234, 1337, 8000, 8001];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function classifyModelCapabilities(modelId) {
    const id = String(modelId || "").trim();
    if (!id) return { primary: "Text", tags: ["Text"], isVision: false, isEmbed: false, isText: true };
    if (EMBED_MODEL_RE.test(id)) {
      return { primary: "Embed", tags: ["Embed"], isVision: false, isEmbed: true, isText: false };
    }
    if (VISION_MODEL_RE.test(id)) {
      return { primary: "Vision", tags: ["Vision", "Text"], isVision: true, isEmbed: false, isText: true };
    }
    return { primary: "Text", tags: ["Text"], isVision: false, isEmbed: false, isText: true };
  }

  function renderCapabilityBadgeHtml(modelId) {
    const cap = classifyModelCapabilities(modelId);
    return cap.tags
      .map((tag) => {
        const cls = tag === "Vision" ? "is-vision" : tag === "Embed" ? "is-embed" : "is-text";
        return `<span class="model-cap-badge ${cls}">${tag}</span>`;
      })
      .join("");
  }

  function renderModelBadgesContainer(containerEl, models, selectedValue, onSelectModel) {
    if (!containerEl) return;
    const list = (Array.isArray(models) ? models : []).filter(Boolean);
    if (!list.length && !selectedValue) {
      containerEl.innerHTML = "";
      return;
    }
    const items = list.length ? list.slice(0, 8) : [selectedValue];
    containerEl.innerHTML = items
      .map((m) => {
        const isSel = selectedValue && m === selectedValue;
        const shortName = m.length > 26 ? `${m.slice(0, 23)}…` : m;
        return `<button type="button" class="model-cap-pill ${isSel ? "is-selected" : ""}" data-cap-model="${escapeHtml(m)}" title="${escapeHtml(m)}"><span>${escapeHtml(shortName)}</span>${renderCapabilityBadgeHtml(m)}</button>`;
      })
      .join("");
    containerEl.querySelectorAll(".model-cap-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const m = pill.getAttribute("data-cap-model") || "";
        if (m && typeof onSelectModel === "function") onSelectModel(m);
      });
    });
  }

  async function fetchJsonWithTimeout(url, timeoutMs = 1300) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async function probeLocalPort(port) {
    const origin = `http://localhost:${port}`;
    if (port === 11434) {
      const [tagsRes, v1Res] = await Promise.all([
        fetchJsonWithTimeout(`${origin}/api/tags`, 1300),
        fetchJsonWithTimeout(`${origin}/v1/models`, 1300)
      ]);
      if (tagsRes.status === 403 || v1Res.status === 403) {
        return {
          port,
          kind: "ollama",
          label: "Ollama (11434)",
          baseUrl: origin,
          openAiUrl: `${origin}/v1`,
          models: [],
          corsBlocked: true
        };
      }
      if (tagsRes.ok && Array.isArray(tagsRes.data?.models)) {
        const models = tagsRes.data.models.map((m) => m?.name || m?.id).filter(Boolean);
        return {
          port,
          kind: "ollama",
          label: "Ollama (11434)",
          baseUrl: origin,
          openAiUrl: `${origin}/v1`,
          models
        };
      }
      if (v1Res.ok && Array.isArray(v1Res.data?.data)) {
        const models = v1Res.data.data.map((m) => m?.id || m?.name).filter(Boolean);
        return {
          port,
          kind: "openai",
          label: "Ollama /v1 (11434)",
          baseUrl: `${origin}/v1`,
          openAiUrl: `${origin}/v1`,
          models
        };
      }
      return null;
    }

    if (port === 1234 || port === 1337) {
      const v1Res = await fetchJsonWithTimeout(`${origin}/v1/models`, 1300);
      if (v1Res.ok && Array.isArray(v1Res.data?.data)) {
        const models = v1Res.data.data.map((m) => m?.id || m?.name).filter(Boolean);
        return {
          port,
          kind: "openai",
          label: port === 1234 ? "LM Studio (1234)" : "Jan (1337)",
          baseUrl: `${origin}/v1`,
          openAiUrl: `${origin}/v1`,
          models
        };
      }
      return null;
    }

    // Ports 8000 / 8001: distinguish Whisper /health (supports_verbose_json) vs OpenAI-compat /v1/models (vLLM/LocalAI)
    const [healthRes, v1Res] = await Promise.all([
      fetchJsonWithTimeout(`${origin}/health`, 1300),
      fetchJsonWithTimeout(`${origin}/v1/models`, 1300)
    ]);
    const h = healthRes.data && typeof healthRes.data === "object" ? healthRes.data : null;
    const hasOpenAiList = v1Res.ok && Array.isArray(v1Res.data?.data);
    const looksLikeWhisper =
      healthRes.ok &&
      h &&
      (typeof h.supports_verbose_json === "boolean" ||
        (h.device && h.model) ||
        (!hasOpenAiList && (h.ok === true || h.model || h.device)));

    if (looksLikeWhisper) {
      const device = h.device || (port === 8000 ? "gpu" : "cpu");
      return {
        port,
        kind: "whisper",
        label: `Whisper ${String(device).toLowerCase() === "cuda" || port === 8000 ? "GPU" : "CPU"} (${port})`,
        baseUrl: origin,
        device,
        model: h.model || "whisper",
        supports_verbose_json: h.supports_verbose_json,
        models: h.model ? [h.model] : []
      };
    }

    if (hasOpenAiList) {
      const models = v1Res.data.data.map((m) => m?.id || m?.name).filter(Boolean);
      return {
        port,
        kind: "openai",
        label: `vLLM / LocalAI (${port})`,
        baseUrl: `${origin}/v1`,
        openAiUrl: `${origin}/v1`,
        models
      };
    }
    return null;
  }

  async function scanLocalAiPorts(ports = LOCAL_SCAN_PORTS) {
    const found = await Promise.all(ports.map((p) => probeLocalPort(p).catch(() => null)));
    return found.filter(Boolean);
  }

  window.VieLocalScan = {
    LOCAL_SCAN_PORTS,
    classifyModelCapabilities,
    renderCapabilityBadgeHtml,
    renderModelBadgesContainer,
    scanLocalAiPorts
  };

  const providerSel = document.getElementById("provider");
  const section = document.getElementById("ollamaSection");
  const urlInput = document.getElementById("ollamaUrl");
  const modelSel = document.getElementById("ollamaModel");
  const testBtn = document.getElementById("ollamaTestBtn");
  const scanBtn = document.getElementById("localAiScanBtn");
  const scanResultsEl = document.getElementById("localScanResults");
  const badgesEl = document.getElementById("ollamaModelBadges");
  const statusEl = document.getElementById("ollamaStatus");
  const presetBtns = document.querySelectorAll(".ollama-preset-btn");
  if (!providerSel || !section) return;

  let currentOllamaModels = [];

  const toggle = () => {
    section.style.display = providerSel.value === "ollama" ? "block" : "none";
  };

  function updatePresetButtons(currentUrl) {
    const norm = (currentUrl || "").trim().replace(/\/+$/, "");
    presetBtns.forEach((btn) => {
      const target = (btn.getAttribute("data-url") || "").trim().replace(/\/+$/, "");
      btn.classList.toggle("active", target === norm);
    });
  }

  function ensureVisionWarnEl() {
    let el = document.getElementById("ollamaVisionWarn");
    if (!el && statusEl && statusEl.parentNode) {
      el = document.createElement("div");
      el.id = "ollamaVisionWarn";
      el.className = "ollama-vision-warn";
      el.style.display = "none";
      statusEl.insertAdjacentElement("afterend", el);
    }
    return el;
  }

  function updateVisionWarning(modelsList = null) {
    const warnEl = ensureVisionWarnEl();
    if (!warnEl) return;
    const selected = (modelSel.value || "").trim();
    if (selected) {
      const cap = classifyModelCapabilities(selected);
      if (cap.isVision) {
        warnEl.style.display = "none";
      } else if (cap.isEmbed) {
        warnEl.innerHTML = `⚠ Model <code>${escapeHtml(selected)}</code> là model <b>Embed</b> (embedding vector), không dùng để dịch câu! Hãy chọn model <b>Text</b> hoặc <b>Vision</b>.`;
        warnEl.style.display = "block";
      } else {
        warnEl.innerHTML = `⚠ Model <code>${escapeHtml(selected)}</code> chỉ hỗ trợ văn bản — để quét OCR Manga/khung hình, hãy cài thêm model Vision (VD: <code>qwen2.5vl</code>, <code>llava</code>, <code>gemma3:4b</code>).`;
        warnEl.style.display = "block";
      }
      return;
    }
    if (Array.isArray(modelsList) && modelsList.length > 0 && !modelsList.some((m) => classifyModelCapabilities(m).isVision)) {
      warnEl.innerHTML = `⚠ Chưa thấy model Vision trong danh sách — để quét OCR Manga/khung hình, hãy cài thêm model Vision (VD: <code>ollama pull qwen2.5vl</code>).`;
      warnEl.style.display = "block";
    } else {
      warnEl.style.display = "none";
    }
  }

  function renderCorsHelperHtml() {
    const cmds = [
      { label: "Win (PowerShell)", cmd: '$env:OLLAMA_ORIGINS="*"; ollama serve' },
      { label: "macOS", cmd: 'launchctl setenv OLLAMA_ORIGINS "*"' },
      { label: "Linux (systemd)", cmd: 'Environment="OLLAMA_ORIGINS=*"' }
    ];
    return `
      <div class="ollama-cors-box">
        <div>🔒 <b>Bị chặn CORS (403):</b> Hãy cấp quyền <code>OLLAMA_ORIGINS</code> rồi khởi động lại Ollama:</div>
        ${cmds
          .map(
            (c, idx) => `
          <div class="ollama-cors-cmd-row">
            <span><b>${escapeHtml(c.label)}:</b> <code>${escapeHtml(c.cmd)}</code></span>
            <button type="button" class="ollama-cors-copy-btn" data-cors-idx="${idx}">📋 Copy</button>
          </div>`
          )
          .join("")}
      </div>`;
  }

  function refreshBadges(models) {
    renderModelBadgesContainer(badgesEl, models, modelSel.value, (pickedModel) => {
      if (modelSel.value !== pickedModel) {
        modelSel.value = pickedModel;
        modelSel.dispatchEvent(new Event("change"));
      }
    });
  }

  function fillModels(models, selected) {
    currentOllamaModels = Array.isArray(models) ? [...models] : [];
    modelSel.innerHTML = "";
    modelSel.add(new Option("(tự chọn model tốt nhất)", ""));
    currentOllamaModels.forEach((m) => {
      const cap = classifyModelCapabilities(m);
      let label = `${m} [${cap.primary}]`;
      const lower = m.toLowerCase();
      if (lower.includes("qwen2.5:3b") || lower.includes("qwen2.5-3b")) {
        label += " ⭐";
      } else if (lower.includes("qwen2.5:7b") || lower.includes("qwen2.5-7b")) {
        label += " 🎬";
      } else if (lower.includes("llama3.2:3b") || lower.includes("llama3.2-3b")) {
        label += " ⚡";
      }
      modelSel.add(new Option(label, m));
    });
    modelSel.value = currentOllamaModels.includes(selected) ? selected : "";
    refreshBadges(currentOllamaModels);
    updateVisionWarning(currentOllamaModels);
  }

  function save() {
    chrome.storage.local.set({
      provider: providerSel.value,
      ollamaBaseUrl: urlInput.value.trim() || "http://localhost:11434",
      ollamaModel: modelSel.value
    });
  }

  function clearTranslateCache() {
    try {
      chrome.runtime.sendMessage({ type: "CLEAR_TRANSLATE_CACHE" }, () => void chrome.runtime.lastError);
    } catch {}
  }

  function testConnection() {
    const rawUrl = urlInput.value.trim() || "http://localhost:11434";
    statusEl.innerHTML = `⏳ Đang kết nối Local AI tại <code>${escapeHtml(rawUrl)}</code>...`;
    chrome.runtime.sendMessage(
      { type: "TEST_API", provider: "ollama", baseUrl: rawUrl, model: modelSel.value, forceRefresh: true },
      (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          const errText = res?.error || chrome.runtime.lastError?.message || "Lỗi kết nối Local AI";
          const isCorsOr403 = /403|cors|origin|forbidden/i.test(errText);
          statusEl.innerHTML = `<span style="color:#f87171">✗ ${escapeHtml(errText)}</span>${isCorsOr403 ? renderCorsHelperHtml() : ""}`;
          if (isCorsOr403) {
            const cmds = [
              '$env:OLLAMA_ORIGINS="*"; ollama serve',
              'launchctl setenv OLLAMA_ORIGINS "*"',
              'Environment="OLLAMA_ORIGINS=*"'
            ];
            statusEl.querySelectorAll(".ollama-cors-copy-btn").forEach((btn) => {
              btn.addEventListener("click", async () => {
                const idx = Number(btn.getAttribute("data-cors-idx")) || 0;
                const textToCopy = String(cmds[idx] || "");
                let copied = false;
                try {
                  const ta = document.createElement("textarea");
                  ta.value = textToCopy;
                  ta.setAttribute("readonly", "");
                  ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
                  document.body.appendChild(ta);
                  ta.focus({ preventScroll: true });
                  ta.select();
                  ta.setSelectionRange(0, ta.value.length);
                  copied = Boolean(document.execCommand && document.execCommand("copy"));
                  ta.remove();
                } catch {}
                if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                  try {
                    await navigator.clipboard.writeText(textToCopy);
                    copied = true;
                  } catch {}
                }
                if (copied) {
                  btn.textContent = "✓ Đã copy";
                  setTimeout(() => { btn.textContent = "📋 Copy"; }, 1200);
                }
              });
            });
          }
          return;
        }
        fillModels(res.availableModels || [], modelSel.value || res.modelUsed);
        statusEl.innerHTML = `<span style="color:#34d399;font-weight:600">✓ Kết nối thành công! [${escapeHtml(res.modelUsed || "")}]</span><br/><span style="opacity:0.9">Bản dịch thử: "${escapeHtml(res.sample || "")}"</span>`;
        save();
      }
    );
  }

  async function runLocalPortScan() {
    if (scanBtn) scanBtn.disabled = true;
    if (scanResultsEl) {
      scanResultsEl.innerHTML = `<div class="ollama-hint">⏳ Đang quét các cổng 11434 / 1234 / 1337 / 8000 / 8001...</div>`;
    }
    try {
      const discovered = await scanLocalAiPorts();
      if (!discovered.length) {
        if (scanResultsEl) {
          scanResultsEl.innerHTML = `<div class="ollama-hint" style="color:#fca5a5;">✗ Không tìm thấy server Local AI hoặc Whisper nào đang chạy trên các cổng 11434, 1234, 1337, 8000, 8001.</div>`;
        }
        return;
      }

      const llmServices = discovered.filter((d) => d.kind === "ollama" || d.kind === "openai");
      const whisperServices = discovered.filter((d) => d.kind === "whisper");

      // Sync Whisper URLs if detected
      const whisperPatch = {};
      for (const w of whisperServices) {
        if (String(w.device).toLowerCase() === "cuda" || w.port === 8000) {
          whisperPatch.whisperGpuUrl = w.baseUrl;
          const gpuEl = document.getElementById("whisperGpuUrl");
          if (gpuEl) gpuEl.value = w.baseUrl;
        } else {
          whisperPatch.whisperCpuUrl = w.baseUrl;
          const cpuEl = document.getElementById("whisperCpuUrl");
          if (cpuEl) cpuEl.value = w.baseUrl;
        }
      }
      if (Object.keys(whisperPatch).length) {
        chrome.storage.local.set(whisperPatch);
      }

      // Auto-select first working LLM service
      const firstLlm = llmServices.find((d) => !d.corsBlocked) || llmServices[0];
      if (firstLlm && !firstLlm.corsBlocked) {
        urlInput.value = firstLlm.baseUrl;
        updatePresetButtons(urlInput.value);
        const preferred =
          firstLlm.models.find((m) => !classifyModelCapabilities(m).isEmbed) ||
          firstLlm.models[0] ||
          "";
        fillModels(firstLlm.models, preferred);
        save();
        clearTranslateCache();
      }

      if (scanResultsEl) {
        scanResultsEl.innerHTML = discovered
          .map((item, idx) => {
            if (item.kind === "whisper") {
              const vjTag =
                item.supports_verbose_json === true
                  ? `<span class="model-cap-badge is-text">✓ verbose_json</span>`
                  : item.supports_verbose_json === false
                  ? `<span class="model-cap-badge is-embed">⚠ thiếu verbose_json</span>`
                  : `<span class="model-cap-badge is-text">Whisper</span>`;
              return `<div class="local-scan-item">
                <div class="local-scan-meta">
                  <div><b>🎧 ${escapeHtml(item.label)}</b> ${vjTag}</div>
                  <div style="opacity:0.8;"><code>${escapeHtml(item.baseUrl)}</code> • model: ${escapeHtml(item.model || "whisper")}</div>
                </div>
              </div>`;
            }
            if (item.corsBlocked) {
              return `<div class="local-scan-item">
                <div class="local-scan-meta">
                  <div><b>🔒 ${escapeHtml(item.label)}</b> <span class="model-cap-badge is-embed">CORS 403</span></div>
                  <div style="opacity:0.85;">Chạy <code>OLLAMA_ORIGINS=*</code> để mở quyền gọi từ extension.</div>
                </div>
              </div>`;
            }
            const badgesPreview = item.models
              .slice(0, 3)
              .map((m) => `<span><code>${escapeHtml(m)}</code> ${renderCapabilityBadgeHtml(m)}</span>`)
              .join(" ");
            return `<div class="local-scan-item">
              <div class="local-scan-meta">
                <div><b>🤖 ${escapeHtml(item.label)}</b> (${item.models.length} model)</div>
                <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;">${badgesPreview || "<code>Chưa có model</code>"}</div>
              </div>
              <button type="button" class="local-scan-apply-btn" data-scan-idx="${idx}">Dùng</button>
            </div>`;
          })
          .join("");

        scanResultsEl.querySelectorAll(".local-scan-apply-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const item = discovered[Number(btn.getAttribute("data-scan-idx"))];
            if (!item) return;
            urlInput.value = item.baseUrl;
            updatePresetButtons(urlInput.value);
            const preferred =
              item.models.find((m) => !classifyModelCapabilities(m).isEmbed) ||
              item.models[0] ||
              "";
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

  testBtn?.addEventListener("click", testConnection);
  scanBtn?.addEventListener("click", runLocalPortScan);

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      urlInput.value = btn.getAttribute("data-url") || "http://localhost:11434";
      updatePresetButtons(urlInput.value);
      save();
      testConnection();
    });
  });

  providerSel.addEventListener("change", () => {
    toggle();
    if (providerSel.value === "ollama") save();
  });

  urlInput.addEventListener("input", () => {
    updatePresetButtons(urlInput.value);
  });
  urlInput.addEventListener("change", () => {
    updatePresetButtons(urlInput.value);
    save();
  });
  modelSel.addEventListener("change", () => {
    save();
    refreshBadges(currentOllamaModels.length ? currentOllamaModels : (modelSel.value ? [modelSel.value] : []));
    updateVisionWarning();
    clearTranslateCache();
  });

  chrome.storage.local.get({ ollamaBaseUrl: "http://localhost:11434", ollamaModel: "" }, (s) => {
    urlInput.value = s.ollamaBaseUrl || "http://localhost:11434";
    updatePresetButtons(urlInput.value);
    if (s.ollamaModel) fillModels([s.ollamaModel], s.ollamaModel);
    toggle();
  });
})();


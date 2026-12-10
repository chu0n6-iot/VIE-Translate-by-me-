/**
 * VIE-Translate — Translate Toad AI
 * popup/ollama.js — Universal Local AI (Ollama, LM Studio, Jan) settings panel
 */
(function () {
  const providerSel = document.getElementById("provider");
  const section = document.getElementById("ollamaSection");
  const urlInput = document.getElementById("ollamaUrl");
  const modelSel = document.getElementById("ollamaModel");
  const testBtn = document.getElementById("ollamaTestBtn");
  const statusEl = document.getElementById("ollamaStatus");
  const presetBtns = document.querySelectorAll(".ollama-preset-btn");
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
    section.style.display = providerSel.value === "ollama" ? "block" : "none";
  };

  function updatePresetButtons(currentUrl) {
    const norm = (currentUrl || "").trim().replace(/\/+$/, "");
    presetBtns.forEach((btn) => {
      const target = (btn.getAttribute("data-url") || "").trim().replace(/\/+$/, "");
      btn.classList.toggle("active", target === norm);
    });
  }

  const VISION_MODEL_RE = /vision|llava|vl\b|minicpm-v|moondream|bakllava|granite.*vision|llama3\.2-vision|gemma3:(?:4b|12b|27b)|gemma-3-(?:4b|12b|27b)/i;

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
      if (VISION_MODEL_RE.test(selected)) {
        warnEl.style.display = "none";
      } else {
        warnEl.innerHTML = `⚠ Model <code>${escapeHtml(selected)}</code> chỉ hỗ trợ văn bản — để quét OCR Manga/khung hình, hãy cài thêm model Vision (VD: <code>qwen2.5vl</code>, <code>llava</code>, <code>gemma3:4b</code>).`;
        warnEl.style.display = "block";
      }
      return;
    }
    if (Array.isArray(modelsList) && modelsList.length > 0 && !modelsList.some((m) => VISION_MODEL_RE.test(m))) {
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

  function fillModels(models, selected) {
    modelSel.innerHTML = "";
    modelSel.add(new Option("(tự chọn model tốt nhất)", ""));
    models.forEach((m) => {
      let label = m;
      const lower = m.toLowerCase();
      if (lower.includes("qwen2.5:3b") || lower.includes("qwen2.5-3b")) {
        label += " ⭐ [Khuyên dùng: Siêu nhanh]";
      } else if (lower.includes("qwen2.5:7b") || lower.includes("qwen2.5-7b")) {
        label += " 🎬 [Điện ảnh sâu sắc]";
      } else if (lower.includes("llama3.2:3b") || lower.includes("llama3.2-3b")) {
        label += " ⚡ [Rất nhẹ]";
      }
      modelSel.add(new Option(label, m));
    });
    modelSel.value = models.includes(selected) ? selected : "";
    updateVisionWarning(models);
  }

  function save() {
    chrome.storage.local.set({
      provider: providerSel.value,
      ollamaBaseUrl: urlInput.value.trim() || "http://localhost:11434",
      ollamaModel: modelSel.value
    });
  }

  function testConnection() {
    const rawUrl = urlInput.value.trim() || "http://localhost:11434";
    statusEl.innerHTML = `⏳ Đang kết nối Local AI tại <code>${escapeHtml(rawUrl)}</code>...`;
    chrome.runtime.sendMessage(
      { type: "TEST_API", provider: "ollama", baseUrl: rawUrl, model: modelSel.value },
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
                try {
                  await navigator.clipboard.writeText(cmds[idx] || "");
                  btn.textContent = "✓ Đã copy";
                  setTimeout(() => { btn.textContent = "📋 Copy"; }, 1200);
                } catch {}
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

  testBtn.addEventListener("click", testConnection);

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
    updateVisionWarning();
  });

  chrome.storage.local.get({ ollamaBaseUrl: "http://localhost:11434", ollamaModel: "" }, (s) => {
    urlInput.value = s.ollamaBaseUrl || "http://localhost:11434";
    updatePresetButtons(urlInput.value);
    if (s.ollamaModel) fillModels([s.ollamaModel], s.ollamaModel);
    toggle();
  });
})();

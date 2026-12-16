/**
 * VIE-Translate — Translate Toad AI
 * popup/whisper.js — Local Whisper (CPU/GPU) settings panel & Local Port Auto-Scan
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const ids = { whisperEnabled: "checkbox", whisperMode: "v", whisperGpuUrl: "v", whisperCpuUrl: "v" };
  if (!$("whisperEnabled")) return;

  const save = () =>
    chrome.storage.local.set({
      whisperEnabled: $("whisperEnabled").checked,
      whisperMode: $("whisperMode").value,
      whisperGpuUrl: $("whisperGpuUrl").value.trim(),
      whisperCpuUrl: $("whisperCpuUrl").value.trim()
    });

  chrome.storage.local.get(
    { whisperEnabled: false, whisperMode: "auto", whisperGpuUrl: "http://localhost:8000", whisperCpuUrl: "http://localhost:8001" },
    (s) => {
      $("whisperEnabled").checked = s.whisperEnabled;
      $("whisperMode").value = s.whisperMode;
      $("whisperGpuUrl").value = s.whisperGpuUrl;
      $("whisperCpuUrl").value = s.whisperCpuUrl;
    }
  );
  Object.keys(ids).forEach((id) => $(id).addEventListener("change", save));

  $("whisperTestBtn")?.addEventListener("click", () => {
    $("whisperStatus").textContent = "⏳ Đang kiểm tra...";
    chrome.runtime.sendMessage({ type: "TEST_WHISPER", gpuUrl: $("whisperGpuUrl").value, cpuUrl: $("whisperCpuUrl").value }, (r) => {
      const f = (x, n) => {
        if (!x) return `✗ ${n} chưa chạy`;
        const vj =
          x.supports_verbose_json === true
            ? " • ✓ verbose_json"
            : x.supports_verbose_json === false
            ? " • ⚠ thiếu verbose_json"
            : "";
        return `✓ ${n} (${x.model || "ok"}${vj})`;
      };
      $("whisperStatus").textContent = r ? `${f(r.gpu, "GPU")} · ${f(r.cpu, "CPU")}` : "✗ Lỗi";
    });
  });

  async function fallbackScanLocalPorts() {
    const fetchJson = async (url) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1300);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        return { ok: res.ok, data: await res.json().catch(() => null) };
      } catch {
        return { ok: false, data: null };
      } finally {
        clearTimeout(timer);
      }
    };
    const results = await Promise.all(
      [11434, 1234, 1337, 8000, 8001].map(async (port) => {
        const origin = `http://localhost:${port}`;
        if (port === 8000 || port === 8001) {
          const [hRes, v1Res] = await Promise.all([fetchJson(`${origin}/health`), fetchJson(`${origin}/v1/models`)]);
          const h = hRes.data && typeof hRes.data === "object" ? hRes.data : null;
          const hasV1 = v1Res.ok && Array.isArray(v1Res.data?.data);
          if (hRes.ok && h && (typeof h.supports_verbose_json === "boolean" || (h.device && h.model) || !hasV1)) {
            const dev = h.device || (port === 8000 ? "gpu" : "cpu");
            return {
              port,
              kind: "whisper",
              label: `Whisper ${String(dev).toLowerCase() === "cuda" || port === 8000 ? "GPU" : "CPU"} (${port})`,
              baseUrl: origin,
              device: dev,
              model: h.model || "whisper",
              supports_verbose_json: h.supports_verbose_json,
              models: h.model ? [h.model] : []
            };
          }
          if (hasV1) {
            return {
              port,
              kind: "openai",
              label: `vLLM / LocalAI (${port})`,
              baseUrl: `${origin}/v1`,
              models: v1Res.data.data.map((m) => m?.id || m?.name).filter(Boolean)
            };
          }
          return null;
        }
        if (port === 11434) {
          const tRes = await fetchJson(`${origin}/api/tags`);
          if (tRes.ok && Array.isArray(tRes.data?.models)) {
            return {
              port,
              kind: "ollama",
              label: "Ollama (11434)",
              baseUrl: origin,
              models: tRes.data.models.map((m) => m?.name || m?.id).filter(Boolean)
            };
          }
        }
        const v1Res = await fetchJson(`${origin}/v1/models`);
        if (v1Res.ok && Array.isArray(v1Res.data?.data)) {
          return {
            port,
            kind: "openai",
            label: port === 1234 ? "LM Studio (1234)" : port === 1337 ? "Jan (1337)" : `OpenAI (${port})`,
            baseUrl: `${origin}/v1`,
            models: v1Res.data.data.map((m) => m?.id || m?.name).filter(Boolean)
          };
        }
        return null;
      })
    );
    return results.filter(Boolean);
  }

  $("whisperScanBtn")?.addEventListener("click", async () => {
    const statusEl = $("whisperStatus");
    const scanBtn = $("whisperScanBtn");
    if (scanBtn) scanBtn.disabled = true;
    if (statusEl) statusEl.textContent = "⏳ Đang quét AI Local (11434/1234/1337/8000/8001)...";
    try {
      const scanFn = window.VieLocalScan?.scanLocalAiPorts;
      const discovered = typeof scanFn === "function" ? await scanFn() : await fallbackScanLocalPorts();
      const whisperList = discovered.filter((d) => d.kind === "whisper");
      const llmList = discovered.filter((d) => d.kind === "ollama" || d.kind === "openai");

      for (const w of whisperList) {
        if (String(w.device).toLowerCase() === "cuda" || w.port === 8000) {
          $("whisperGpuUrl").value = w.baseUrl;
        } else {
          $("whisperCpuUrl").value = w.baseUrl;
        }
      }
      if (whisperList.length > 0) save();

      if (!discovered.length) {
        if (statusEl) statusEl.textContent = "✗ Không thấy Whisper hay Local AI trên 11434/1234/1337/8000/8001";
        return;
      }

      const parts = [];
      for (const w of whisperList) {
        const vj =
          w.supports_verbose_json === true
            ? " • ✓ verbose_json"
            : w.supports_verbose_json === false
            ? " • ⚠ thiếu verbose_json"
            : "";
        parts.push(`✓ ${w.label} (${w.model || "ok"}${vj})`);
      }
      for (const llm of llmList) {
        parts.push(`🤖 ${llm.label} (${llm.models.length} model)`);
      }
      if (statusEl) statusEl.textContent = parts.join(" · ");
    } finally {
      if (scanBtn) scanBtn.disabled = false;
    }
  });
})();


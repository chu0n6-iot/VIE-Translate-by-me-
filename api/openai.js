/**
 * VIE-Translate — Translate Toad AI
 * api/openai.js — Universal OpenAI-Compatible Cloud API client (OpenRouter, DeepSeek, Cerebras, Mistral & Custom endpoints)
 */

(function (root) {
  "use strict";

  const PRESETS = {
    openrouter: {
      name: "OpenRouter (:free)",
      baseUrl: "https://openrouter.ai/api/v1",
      keyUrl: "https://openrouter.ai/keys",
      freeNote: "Miễn phí 25+ model :free (Llama 3.3 70B, Gemma 3 27B, Qwen 3, DeepSeek Free) — không cần thẻ",
      defaultModels: [
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemma-3-27b-it:free",
        "qwen/qwen3-32b:free",
        "deepseek/deepseek-chat-v3-0324:free"
      ]
    },
    pollinations: {
      name: "Pollinations AI (Không cần Key!)",
      baseUrl: "https://text.pollinations.ai/openai",
      keyUrl: "https://enter.pollinations.ai",
      zeroKey: true,
      freeNote: "Chạy NGAY không cần Key! (Hoặc lấy key miễn phí tại enter.pollinations.ai để tăng tốc độ không chờ cooldown)",
      defaultModels: ["openai-fast", "openai"]
    },
    github: {
      name: "GitHub Models (Free)",
      baseUrl: "https://models.inference.ai.azure.com",
      keyUrl: "https://github.com/settings/tokens",
      freeNote: "Miễn phí cho mọi tài khoản GitHub! Dùng Personal Access Token (ghp_... / github_pat_...) chạy GPT-4.1-mini, GPT-4o-mini, Llama 3.3 70B",
      defaultModels: ["gpt-4.1-mini", "gpt-4o-mini", "Llama-3.3-70B-Instruct", "Phi-4"]
    },
    cerebras: {
      name: "Cerebras (Free 1M tok/ngày)",
      baseUrl: "https://api.cerebras.ai/v1",
      keyUrl: "https://cloud.cerebras.ai/",
      freeNote: "Miễn phí 1.000.000 token/ngày (~2.500 tok/s siêu tốc), key dạng csk-...",
      defaultModels: ["llama-3.3-70b", "qwen-3-32b", "llama3.1-8b"]
    },
    mistral: {
      name: "Mistral AI (Free 1B tok/tháng)",
      baseUrl: "https://api.mistral.ai/v1",
      keyUrl: "https://console.mistral.ai/api-keys",
      freeNote: "Gói Experiment miễn phí 1 tỷ token/tháng, dịch Anh/Pháp/Âu/Việt cực mượt (dùng mistral:KEY trong Key dự phòng)",
      defaultModels: ["mistral-small-latest", "open-mistral-nemo", "pixtral-12b-2409"]
    },
    nvidia: {
      name: "NVIDIA NIM (Free Credits)",
      baseUrl: "https://integrate.api.nvidia.com/v1",
      keyUrl: "https://build.nvidia.com/explore/discover",
      freeNote: "Tặng 1.000–5.000 credit miễn phí khi đăng ký, key dạng nvapi-...",
      defaultModels: ["meta/llama-3.3-70b-instruct", "google/gemma-3-27b-it", "qwen/qwen2.5-72b-instruct"]
    },
    sambanova: {
      name: "SambaNova (Free Tier)",
      baseUrl: "https://api.sambanova.ai/v1",
      keyUrl: "https://cloud.sambanova.ai/apis",
      freeNote: "Free Developer Tier tốc độ RDU siêu nhanh (dùng sambanova:KEY trong Key dự phòng)",
      defaultModels: ["Meta-Llama-3.3-70B-Instruct", "DeepSeek-V3-0324", "Qwen2.5-72B-Instruct"]
    },
    huggingface: {
      name: "HuggingFace Router (Free)",
      baseUrl: "https://router.huggingface.co/v1",
      keyUrl: "https://huggingface.co/settings/tokens",
      freeNote: "Hạn mức miễn phí hàng tháng với token Read/Inference (hf_...)",
      defaultModels: ["Qwen/Qwen2.5-72B-Instruct", "meta-llama/Llama-3.3-70B-Instruct", "google/gemma-3-27b-it"]
    },
    cohere: {
      name: "Cohere Aya (Free 1.000 req/tháng)",
      baseUrl: "https://api.cohere.com/compatibility/v1",
      keyUrl: "https://dashboard.cohere.com/api-keys",
      freeNote: "Trial Key miễn phí 1.000 lượt/tháng; model Aya Expanse 32B tối ưu riêng cho Tiếng Việt! (cohere:KEY)",
      defaultModels: ["c4ai-aya-expanse-32b", "command-r-08-2024", "command-r7b-12-2024"]
    },
    siliconflow: {
      name: "SiliconFlow (Free Qwen/GLM)",
      baseUrl: "https://api.siliconflow.cn/v1",
      keyUrl: "https://cloud.siliconflow.cn/account/ak",
      freeNote: "Miễn phí vĩnh viễn Qwen2.5-7B & GLM-4-9B, dịch Trung/Nhật/Hàn/Việt cực tốt (siliconflow:KEY)",
      defaultModels: ["Qwen/Qwen2.5-7B-Instruct", "THUDM/glm-4-9b-chat", "deepseek-ai/DeepSeek-V3"]
    },
    together: {
      name: "Together AI (-Free Models)",
      baseUrl: "https://api.together.xyz/v1",
      keyUrl: "https://api.together.ai/settings/api-keys",
      freeNote: "Có model Llama-3.3-70B-Instruct-Turbo-Free & credit dùng thử (tgp_v1_... hoặc together:KEY)",
      defaultModels: ["meta-llama/Llama-3.3-70B-Instruct-Turbo-Free", "Qwen/Qwen2.5-72B-Instruct-Turbo"]
    },
    fireworks: {
      name: "Fireworks AI (Free Trial)",
      baseUrl: "https://api.fireworks.ai/inference/v1",
      keyUrl: "https://fireworks.ai/account/api-keys",
      freeNote: "Tặng credit miễn phí khi tạo tài khoản, tốc độ rất nhanh (fw_...)",
      defaultModels: ["accounts/fireworks/models/llama-v3p3-70b-instruct", "accounts/fireworks/models/qwen2p5-72b-instruct"]
    },
    deepseek: {
      name: "DeepSeek Official",
      baseUrl: "https://api.deepseek.com/v1",
      keyUrl: "https://platform.deepseek.com/api_keys",
      freeNote: "DeepSeek-V3 chính chủ chi phí siêu rẻ (dùng deepseek:KEY trong Key dự phòng)",
      defaultModels: ["deepseek-chat"]
    },
    xai: {
      name: "xAI Grok",
      baseUrl: "https://api.x.ai/v1",
      keyUrl: "https://console.x.ai/",
      freeNote: "Grok AI tốc độ cao, dịch tiếng lóng/meme cực tự nhiên (key dạng xai-...)",
      defaultModels: ["grok-2-latest", "grok-3-mini-beta"]
    },
    openai_official: {
      name: "OpenAI Official",
      baseUrl: "https://api.openai.com/v1",
      keyUrl: "https://platform.openai.com/api-keys",
      freeNote: "GPT-4.1-mini / GPT-4o-mini chính chủ OpenAI (key dạng sk-proj-...)",
      defaultModels: ["gpt-4.1-mini", "gpt-4o-mini"]
    }
  };

  const discoveredModelsByKey = new Map();
  const inFlightDiscovery = new Map();
  const cooldownModels = new Map();
  const lastWorkingModelByKey = new Map();

  function cleanBase(url) {
    const raw = (url || PRESETS.openrouter.baseUrl).trim().replace(/\/+$/, "");
    if (!raw) return PRESETS.openrouter.baseUrl;
    if (/\/v\d+$/i.test(raw)) return raw;
    if (raw.includes("openrouter.ai/api")) return raw.endsWith("/v1") ? raw : `${raw}/v1`;
    return raw;
  }

  function isZeroKeyBaseUrl(baseUrl) {
    const u = (baseUrl || "").toLowerCase();
    return (
      u.includes("pollinations.ai") ||
      u.includes("localhost") ||
      u.includes("127.0.0.1")
    );
  }

  function resolveKeyAndBase(rawKey, fallbackBaseUrl) {
    const raw = (rawKey || "").trim();
    const fallback = cleanBase(fallbackBaseUrl || PRESETS.openrouter.baseUrl);

    if (!raw || raw === "pollinations_free" || raw === "free_no_key") {
      const targetBase = raw === "pollinations_free" ? PRESETS.pollinations.baseUrl : fallback;
      return { apiKey: "", baseUrl: targetBase, zeroKey: isZeroKeyBaseUrl(targetBase) };
    }

    // 1. Explicit URL|KEY format: https://api.example.com/v1|sk-xxx
    const pipeIdx = raw.indexOf("|");
    if (pipeIdx > 6 && /^https?:\/\//i.test(raw.slice(0, pipeIdx))) {
      const customBase = cleanBase(raw.slice(0, pipeIdx));
      const actualKey = raw.slice(pipeIdx + 1).trim();
      return { apiKey: actualKey, baseUrl: customBase, zeroKey: isZeroKeyBaseUrl(customBase) };
    }

    // 2. Preset prefix format: hf:xxx, mistral:xxx, cohere:xxx, sambanova:xxx, siliconflow:sk-xxx, deepseek:sk-xxx, pollinations:pk_xxx
    const colonMatch = raw.match(/^([a-z_]{2,16}):(.*)$/i);
    if (colonMatch) {
      const alias = colonMatch[1].toLowerCase();
      const presetKey = alias === "openai" ? "openai_official" : alias === "hf" ? "huggingface" : alias;
      if (PRESETS[presetKey]) {
        const actualKey = colonMatch[2].trim();
        const pBase = PRESETS[presetKey].baseUrl;
        return { apiKey: actualKey, baseUrl: pBase, zeroKey: Boolean(PRESETS[presetKey].zeroKey) };
      }
    }

    // 3. Distinctive key-prefix auto-routing across 10+ AI clouds!
    if (raw.startsWith("sk-or-")) return { apiKey: raw, baseUrl: PRESETS.openrouter.baseUrl, zeroKey: false };
    if (raw.startsWith("csk-")) return { apiKey: raw, baseUrl: PRESETS.cerebras.baseUrl, zeroKey: false };
    if (raw.startsWith("nvapi-")) return { apiKey: raw, baseUrl: PRESETS.nvidia.baseUrl, zeroKey: false };
    if (raw.startsWith("github_pat_") || raw.startsWith("ghp_")) {
      return { apiKey: raw, baseUrl: PRESETS.github.baseUrl, zeroKey: false };
    }
    if (raw.startsWith("hf_")) return { apiKey: raw, baseUrl: PRESETS.huggingface.baseUrl, zeroKey: false };
    if (raw.startsWith("fw_")) return { apiKey: raw, baseUrl: PRESETS.fireworks.baseUrl, zeroKey: false };
    if (raw.startsWith("tgp_v1_")) return { apiKey: raw, baseUrl: PRESETS.together.baseUrl, zeroKey: false };
    if (raw.startsWith("xai-")) return { apiKey: raw, baseUrl: PRESETS.xai.baseUrl, zeroKey: false };
    if (raw.startsWith("sk-proj-")) return { apiKey: raw, baseUrl: PRESETS.openai_official.baseUrl, zeroKey: false };
    if (raw.startsWith("pk_")) return { apiKey: raw, baseUrl: PRESETS.pollinations.baseUrl, zeroKey: true };

    return { apiKey: raw, baseUrl: fallback, zeroKey: isZeroKeyBaseUrl(fallback) };
  }

  function getPresetForUrl(baseUrl) {
    const u = (baseUrl || "").toLowerCase();
    for (const p of Object.values(PRESETS)) {
      const host = p.baseUrl.replace(/^https?:\/\//i, "").split("/")[0].toLowerCase();
      if (host && u.includes(host)) return p;
    }
    return null;
  }

  function getDefaultModelsForUrl(baseUrl) {
    const preset = getPresetForUrl(baseUrl);
    if (preset && Array.isArray(preset.defaultModels)) {
      return [...preset.defaultModels];
    }
    return [...PRESETS.openrouter.defaultModels];
  }

  function isModelInCooldown(cacheKey, modelId) {
    const k = `${cacheKey}:${modelId}`;
    const until = cooldownModels.get(k);
    if (!until) return false;
    if (Date.now() > until) {
      cooldownModels.delete(k);
      return false;
    }
    return true;
  }

  function markModelCooldown(cacheKey, modelId, durationMs = 180000) {
    cooldownModels.set(`${cacheKey}:${modelId}`, Date.now() + durationMs);
  }

  function resetCooldowns(apiKey = "") {
    const raw = String(apiKey || "").trim();
    if (!raw) {
      cooldownModels.clear();
      return;
    }
    const resolved = resolveKeyAndBase(raw, "");
    const clean = resolved.apiKey || raw;
    for (const k of cooldownModels.keys()) {
      if (k.includes(`:${clean}:`) || k.includes(`:${raw}:`)) {
        cooldownModels.delete(k);
      }
    }
  }

  function scoreOpenAIModel(modelId, baseUrl = "") {
    const m = (modelId || "").toLowerCase();
    if (
      m.includes("whisper") ||
      m.includes("embedding") ||
      m.includes("tts") ||
      m.includes("dall-e") ||
      m.includes("moderation") ||
      m.includes("guard") ||
      m.includes("rerank") ||
      m.includes("reasoner")
    ) {
      return -9999;
    }
    const u = (baseUrl || "").toLowerCase();
    const isOpenRouter = u.includes("openrouter.ai");
    const isTogether = u.includes("together.xyz");
    let score = 50;
    if (isOpenRouter && m.endsWith(":free")) score += 3000;
    if (isTogether && m.endsWith("-free")) score += 3000;
    if (m === "openai-fast") score += 2500;
    if (m.includes("aya-expanse")) score += 1300;
    if (m.includes("llama-3.3-70b")) score += 1200;
    else if (m.includes("deepseek-chat") || m.includes("deepseek-v3")) score += 1150;
    else if (m.includes("gemma-3-27b")) score += 1100;
    else if (m.includes("qwen3") || m.includes("qwen-3")) score += 1050;
    else if (m.includes("gpt-4.1-mini") || m.includes("gpt-4o-mini")) score += 1020;
    else if (m.includes("qwen2.5") || m.includes("qwen2p5")) score += 950;
    else if (m.includes("mistral-small") || m.includes("grok-")) score += 900;
    else if (m.includes("llama-3.1-8b") || m.includes("llama3.1-8b") || m.includes("phi-4")) score += 850;
    return score;
  }

  async function discoverModels(baseUrl, apiKey) {
    const resolved = resolveKeyAndBase(apiKey, baseUrl);
    const base = resolved.baseUrl;
    const cleanKey = resolved.apiKey;
    const cacheId = `${base}:${cleanKey || "zerokey"}`;
    const defaults = getDefaultModelsForUrl(base);

    if (!cleanKey && !resolved.zeroKey) return defaults;
    if (discoveredModelsByKey.has(cacheId)) {
      return discoveredModelsByKey.get(cacheId);
    }
    if (inFlightDiscovery.has(cacheId)) {
      return inFlightDiscovery.get(cacheId);
    }

    const promise = (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      try {
        const modelsUrl = base.toLowerCase().includes("text.pollinations.ai")
          ? "https://text.pollinations.ai/models"
          : `${base}/models`;
        const headers = {};
        if (cleanKey) headers.Authorization = `Bearer ${cleanKey}`;
        const res = await fetch(modelsUrl, {
          signal: ctrl.signal,
          headers
        });
        clearTimeout(timer);
        if (!res.ok) return defaults;
        const data = await res.json();
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.models)
          ? data.models
          : [];
        const list = rawList
          .filter((m) => !base.toLowerCase().includes("pollinations.ai") || cleanKey || !m.tier || m.tier === "anonymous")
          .map((m) => (typeof m === "string" ? m : m.id || m.name || ""))
          .filter((id) => id && scoreOpenAIModel(id, base) > 0)
          .sort((a, b) => scoreOpenAIModel(b, base) - scoreOpenAIModel(a, base))
          .slice(0, 40);
        const finalModels = list.length ? list : defaults;
        discoveredModelsByKey.set(cacheId, finalModels);
        return finalModels;
      } catch {
        clearTimeout(timer);
        return defaults;
      } finally {
        inFlightDiscovery.delete(cacheId);
      }
    })();

    inFlightDiscovery.set(cacheId, promise);
    return promise;
  }

  async function callChat({
    baseUrl,
    model,
    apiKey,
    messages,
    temperature = 0.2,
    maxTokens = 1024,
    timeoutMs = 9000
  }) {
    const resolved = resolveKeyAndBase(apiKey, baseUrl);
    const base = resolved.baseUrl;
    const cleanKey = resolved.apiKey;
    if (!cleanKey && !resolved.zeroKey) {
      throw new Error("Vui lòng nhập API Key (hoặc chọn Pollinations / Free AI không cần Key).");
    }

    const headers = {
      "Content-Type": "application/json"
    };
    if (cleanKey) {
      headers.Authorization = `Bearer ${cleanKey}`;
    }
    if (base.toLowerCase().includes("openrouter.ai")) {
      headers["HTTP-Referer"] = "https://github.com/chu0n6-iot/VIE-Translate-by-me-";
      headers["X-Title"] = "VIE-Translate Toad AI";
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        signal: ctrl.signal,
        headers,
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens
        })
      });
      clearTimeout(timer);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const rawMsg = errJson?.error?.message || "";
        let msg = rawMsg;
        if (!msg) {
          if (res.status === 429) msg = "Máy chủ AI tạm chạm giới hạn lượt gọi (HTTP 429)";
          else if (res.status === 402) msg = "Gói AI hiện tại đã chạm hạn mức (HTTP 402)";
          else if (res.status === 401 || res.status === 403) msg = `API Key không hợp lệ hoặc không có quyền truy cập (HTTP ${res.status})`;
          else if (res.status >= 500) msg = `Máy chủ AI đang bận hoặc quá tải (HTTP ${res.status})`;
          else msg = `Lỗi máy chủ AI (HTTP ${res.status})`;
        } else if (!new RegExp(`\\b${res.status}\\b`).test(msg)) {
          msg = `${msg} (HTTP ${res.status})`;
        }
        const err = new Error(msg);
        err.status = res.status;
        err.isQuotaExceeded =
          res.status === 429 ||
          res.status === 402 ||
          /rate_limit|free_limit|quota|credit|insufficient|tokens per|requests per/i.test(msg);
        throw err;
      }
      const data = await res.json();
      return (data?.choices?.[0]?.message?.content || "").trim();
    } catch (err) {
      clearTimeout(timer);
      if (err && !err.status) {
        const em = String(err.message || "");
        if (err.name === "AbortError" || /aborted|abort|timed?\s*out/i.test(em)) {
          const tErr = new Error("Quá thời gian phản hồi từ máy chủ AI (Timeout)");
          tErr.name = "AbortError";
          tErr.isTimeout = true;
          throw tErr;
        }
        if (/failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(em)) {
          const nErr = new Error("Không thể kết nối tới máy chủ AI (Failed to fetch)");
          nErr.isNetworkError = true;
          throw nErr;
        }
      }
      throw err;
    }
  }

  async function translateWithOpenAIAuto({
    text,
    texts,
    nextText = "",
    videoTitle = "",
    videoPersona = "",
    glossary = [],
    history = [],
    baseUrl,
    apiKey,
    preferredModel = "auto",
    targetLang = "vi",
    translationStyle = "natural",
    pronounStyle = "auto",
    lockedPronounPair = "",
    softenProfanity = true,
    multiSpeakerSplit = true
  }) {
    const resolved = resolveKeyAndBase(apiKey, baseUrl);
    const base = resolved.baseUrl;
    const effectiveKey = resolved.apiKey;
    const cacheId = `${base}:${effectiveKey || "zerokey"}`;
    const S = root.VieStorage || {};

    const { systemPrompt, userPrompt, isBatch } = S.buildTranslationPrompts
      ? S.buildTranslationPrompts({
          text,
          texts,
          nextText,
          videoTitle,
          videoPersona,
          glossary,
          targetLang,
          translationStyle,
          pronounStyle,
          lockedPronounPair,
          softenProfanity,
          multiSpeakerSplit
        })
      : {
          systemPrompt: `You are an expert bilingual subtitle translator. Target language: ${targetLang}.`,
          userPrompt: Array.isArray(texts) && texts.length ? texts.map((t, i) => `[[${i + 1}]] ${t}`).join("\n") : (text || ""),
          isBatch: Array.isArray(texts) && texts.length > 0
        };

    const candidates = await discoverModels(base, effectiveKey);
    const ordered = [];
    const effectivePreferred = cleanBase(baseUrl) !== base ? "auto" : preferredModel;
    const stickyModel = lastWorkingModelByKey.get(cacheId);
    if (effectivePreferred && effectivePreferred !== "auto") {
      ordered.push(effectivePreferred);
    } else if (stickyModel && candidates.includes(stickyModel) && !isModelInCooldown(cacheId, stickyModel)) {
      ordered.push(stickyModel);
    }
    for (const m of candidates) {
      if (!ordered.includes(m)) ordered.push(m);
    }

    const historyMessages = history.slice(-6).flatMap((h) => [
      { role: "user", content: h.src },
      { role: "assistant", content: h.vi }
    ]);

    const cleanFn = S.cleanTranslatedOutput || ((s) => (s || "").trim());
    const parseBatchFn =
      S.parseBatchTranslations ||
      ((raw) => raw.split("\n").map((l) => l.replace(/^\d+[\.\)]\s*/, "").trim()).filter(Boolean));
    const maxTokens = isBatch ? 1536 : 320;
    const timeoutMs = isBatch ? 12000 : 7500;

    const MAX_ATTEMPTS = 3;
    let attempts = 0;
    let lastErr = null;
    const isZeroNoKey = Boolean(resolved.zeroKey && !effectiveKey);
    for (const m of ordered) {
      if (isModelInCooldown(cacheId, m)) continue;
      if (attempts >= MAX_ATTEMPTS) break;
      attempts++;

      const sysMsg = m.toLowerCase().includes("qwen3") ? `${systemPrompt} /no_think` : systemPrompt;
      const messages = [
        { role: "system", content: sysMsg },
        ...historyMessages,
        { role: "user", content: userPrompt }
      ];

      try {
        const out = await callChat({ baseUrl: base, model: m, apiKey: effectiveKey, messages, maxTokens, timeoutMs });
        if (!out || root.VieGemini?.looksLikeRefusal?.(out)) {
          throw new Error("Máy chủ AI trả về kết quả rỗng hoặc từ chối dịch.");
        }
        lastWorkingModelByKey.set(cacheId, m);
        if (isBatch) {
          const lines = parseBatchFn(out, texts.length);
          return { translations: lines, modelUsed: m };
        }
        return { vi: cleanFn(out), modelUsed: m };
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403) {
          break;
        }
        const isQuota =
          err?.isQuotaExceeded || err?.status === 429 || err?.status === 402 || /rate_limit|free_limit|quota|429|402/i.test(err?.message || "");
        const isTransientOrServer =
          isQuota ||
          (err?.status >= 500) ||
          err?.isTimeout ||
          err?.isNetworkError ||
          err?.name === "AbortError";
        if (isZeroNoKey && isTransientOrServer) {
          markModelCooldown(cacheId, m, 45000);
          break;
        }
        markModelCooldown(cacheId, m, isQuota ? (isZeroNoKey ? 45000 : 600000) : 120000);
      }
    }

    if (lastErr) throw lastErr;
    const cd = new Error("Các model AI hiện tại đang tạm nghỉ hồi nhịp (429 cooldown).");
    cd.isQuotaExceeded = true;
    throw cd;
  }

  async function callOpenAIJson({ prompt, baseUrl, apiKey, preferredModel = "auto", maxTokens = 1100 }) {
    const resolved = resolveKeyAndBase(apiKey, baseUrl);
    const base = resolved.baseUrl;
    const effectiveKey = resolved.apiKey;
    const cacheId = `${base}:${effectiveKey || "zerokey"}`;
    const candidates = await discoverModels(base, effectiveKey);
    const effectivePreferred = cleanBase(baseUrl) !== base ? "auto" : preferredModel;
    const ordered = [];
    if (effectivePreferred && effectivePreferred !== "auto") ordered.push(effectivePreferred);
    for (const m of candidates) if (!ordered.includes(m)) ordered.push(m);

    const isZeroNoKey = Boolean(resolved.zeroKey && !effectiveKey);
    let lastErr = null;
    for (const m of ordered.slice(0, 3)) {
      if (isModelInCooldown(cacheId, m)) continue;
      try {
        const sys = m.toLowerCase().includes("qwen3")
          ? "Return ONLY valid JSON without markdown or commentary. /no_think"
          : "Return ONLY valid JSON without markdown or commentary.";
        const raw = await callChat({
          baseUrl: base,
          model: m,
          apiKey: effectiveKey,
          messages: [
            { role: "system", content: sys },
            { role: "user", content: prompt }
          ],
          temperature: 0.2,
          maxTokens,
          timeoutMs: 10000
        });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(String(raw).replace(/```json|```/g, "").trim());
        if (parsed && typeof parsed === "object") {
          return { ok: true, ...parsed, modelUsed: m };
        }
        throw new Error("Invalid JSON from OpenAI-Compatible API");
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403) break;
        const isQuota =
          err?.isQuotaExceeded || err?.status === 429 || err?.status === 402 || /rate_limit|free_limit|quota|429|402/i.test(err?.message || "");
        const isTransientOrServer =
          isQuota ||
          (err?.status >= 500) ||
          err?.isTimeout ||
          err?.isNetworkError ||
          err?.name === "AbortError";
        if (isZeroNoKey && isTransientOrServer) {
          markModelCooldown(cacheId, m, 45000);
          break;
        }
        markModelCooldown(cacheId, m, isQuota ? (isZeroNoKey ? 45000 : 600000) : 60000);
      }
    }
    throw lastErr || new Error("Yêu cầu JSON từ máy chủ AI thất bại.");
  }

  async function lookupWordWithOpenAI(word, sentence, baseUrl, apiKey, preferredModel = "auto", targetLang = "vi", sourceLangHint = "") {
    const prompt = root.VieStorage?.buildLookupPrompt
      ? root.VieStorage.buildLookupPrompt(word, sentence, targetLang, sourceLangHint)
      : `Explain word "${word}" in "${sentence}" in ${targetLang}. Return JSON.`;
    return await callOpenAIJson({ prompt, baseUrl, apiKey, preferredModel, maxTokens: 1200 });
  }

  function isVisionModel(modelId) {
    const m = String(modelId || "").toLowerCase();
    return /vision|[-_.]vl\b|gemma-3|gpt-4o|gpt-4\.1|gpt-4\.5|gemini|claude-3|pixtral|llava|minicpm|llama-4|llama-3\.2-(11b|90b)/i.test(m);
  }

  async function scanMangaPageWithOpenAI({ imageBase64, mimeType = "image/jpeg", baseUrl, apiKey, preferredModel = "auto", targetLang = "vi", previousLines = [], glossary = [], translationStyle = "natural", pronounStyle = "auto", seriesPronouns = "" }) {
    if (!imageBase64) throw new Error("Không có dữ liệu ảnh truyện.");
    const resolved = resolveKeyAndBase(apiKey, baseUrl);
    const base = resolved.baseUrl;
    const effectiveKey = resolved.apiKey;
    const cacheId = `${base}:${effectiveKey || "zerokey"}`;
    const discovered = await discoverModels(base, effectiveKey);
    const effectivePreferred = cleanBase(baseUrl) !== base ? "auto" : preferredModel;
    const visionCandidates = [];
    if (effectivePreferred && effectivePreferred !== "auto" && isVisionModel(effectivePreferred)) {
      visionCandidates.push(effectivePreferred);
    }
    for (const m of discovered) {
      if (isVisionModel(m) && !visionCandidates.includes(m)) visionCandidates.push(m);
    }
    if (base.toLowerCase().includes("openrouter.ai")) {
      for (const fallbackM of ["google/gemma-3-27b-it:free", "qwen/qwen2.5-vl-72b-instruct:free", "meta-llama/llama-3.2-11b-vision-instruct:free"]) {
        if (!visionCandidates.includes(fallbackM)) visionCandidates.push(fallbackM);
      }
    }
    if (!visionCandidates.length) {
      throw new Error("Endpoint hiện tại chưa có Vision model cho OCR truyện.");
    }

    const glossaryHint = Array.isArray(glossary) && glossary.length
      ? `\nGlossary: ${glossary.filter((g) => g && g.enabled !== false && g.src && g.target).slice(0, 15).map((g) => `"${g.src}"->"${g.target}"`).join(", ")}`
      : "";
    const prevHint = Array.isArray(previousLines) && previousLines.length
      ? `\nPrevious lines: ${previousLines.slice(-4).join(" | ")}`
      : "";
    const effectivePronoun = String(seriesPronouns || "").trim() || pronounStyle || "auto";
    const seriesPronounHint = String(seriesPronouns || "").trim()
      ? `\nSeries pronoun lock (MUST enforce consistently): ${String(seriesPronouns).trim()}`
      : "";
    const prompt = `Analyze this manga/comic/webtoon page and detect EVERY readable speech bubble, thought bubble, narration box, and prominent SFX.
Return ONLY valid JSON:
{"language":"ja|ko|zh-CN|zh-TW|en|es|other","readingOrder":"rtl|ltr","regions":[{"x":0,"y":0,"w":100,"h":100,"text":"recovered original text","translation":"concise natural ${targetLang} translation","confidence":0.9,"type":"dialogue|thought|sfx|narration","font":"normal|italic|brush","kind":"bubble|caption|sfx","bgTone":"light|dark|transparent","shape":"oval|rect|cloud|spiky|open"}]}
Coordinates (x,y,w,h) must be percentages (0-100) tightly fitting each bubble. Style: ${translationStyle}, pronoun: ${effectivePronoun}.${seriesPronounHint}${prevHint}${glossaryHint}`;

    let lastErr = null;
    for (const m of visionCandidates.slice(0, 3)) {
      if (isModelInCooldown(cacheId, m)) continue;
      try {
        const finalPrompt = m.toLowerCase().includes("qwen3") ? `${prompt} /no_think` : prompt;
        const raw = await callChat({
          baseUrl: base,
          model: m,
          apiKey: effectiveKey,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: finalPrompt },
                { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } }
              ]
            }
          ],
          temperature: 0.1,
          maxTokens: 2800,
          timeoutMs: 25000
        });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(String(raw).replace(/```json|```/g, "").trim());
        if (parsed && Array.isArray(parsed.regions)) {
          return { ok: true, ...parsed, modelUsed: m };
        }
        throw new Error("Invalid Vision JSON from OpenAI-Compatible API");
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403) break;
        markModelCooldown(cacheId, m, err?.status === 429 || err?.status === 402 ? 600000 : 120000);
      }
    }
    throw lastErr || new Error("OpenAI-Compatible Vision OCR failed.");
  }

  async function explainSceneWithOpenAI({ sentence, vi, focusWord, baseUrl, apiKey, preferredModel = "auto", targetLang = "vi" }) {
    const prompt = root.VieStorage?.buildExplainScenePrompt
      ? root.VieStorage.buildExplainScenePrompt(sentence, vi, focusWord, targetLang)
      : `Analyze subtitle "${sentence}" (${vi}) in ${targetLang}. Return JSON.`;
    return await callOpenAIJson({ prompt, baseUrl, apiKey, preferredModel, maxTokens: 850 });
  }

  root.VieOpenAI = {
    PRESETS,
    cleanBase,
    isZeroKeyBaseUrl,
    resolveKeyAndBase,
    getPresetForUrl,
    isVisionModel,
    resetCooldowns,
    discoverModels,
    callChat,
    translateWithOpenAIAuto,
    lookupWordWithOpenAI,
    explainSceneWithOpenAI,
    scanMangaPageWithOpenAI
  };
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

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
      freeNote: "Miễn phí 15+ model :free & openrouter/free (Gemma 4 31B, Nemotron 3.5, GLM 5.3, Llama 3.3 70B) — không cần thẻ",
      defaultModels: [
        "openrouter/free",
        "google/gemma-4-31b-it:free",
        "google/gemma-4-26b-a4b-it:free",
        "nvidia/nemotron-3.5-super-vl:free",
        "z-ai/glm-5.3:free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemma-3-27b-it:free"
      ]
    },
    pollinations: {
      name: "Pollinations AI (Không cần Key!)",
      baseUrl: "https://text.pollinations.ai/openai",
      keyUrl: "https://enter.pollinations.ai",
      zeroKey: true,
      freeNote: "Chạy NGAY không cần Key! (Hoặc lấy key miễn phí tại enter.pollinations.ai — pk_.../sk_... để tăng tốc độ không chờ cooldown)",
      defaultModels: ["openai-fast", "openai", "gemini-fast", "mistral"]
    },
    cloudflare: {
      name: "Cloudflare Workers AI (Free 10K/ngày)",
      baseUrl: "https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/v1",
      keyUrl: "https://dash.cloudflare.com/profile/api-tokens",
      freeNote: "Miễn phí vĩnh viễn 10.000 Neurons/ngày (~50+ model mở, không cần thẻ)! Dán dạng cf:ACCOUNT_ID|API_TOKEN hoặc URL đầy đủ",
      defaultModels: [
        "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "@cf/openai/gpt-oss-120b",
        "@cf/qwen/qwen3-30b-a3b-fp8",
        "@cf/google/gemma-3-12b-it"
      ]
    },
    nvidia: {
      name: "NVIDIA NIM (Free Credits)",
      baseUrl: "https://integrate.api.nvidia.com/v1",
      keyUrl: "https://build.nvidia.com/explore/discover",
      freeNote: "Miễn phí ~1.000–5.000 credit (~40 req/phút, 100+ model mở: Gemma 4, GPT-OSS 120B, Qwen 3, Llama 3.3), key dạng nvapi-...",
      defaultModels: [
        "google/gemma-4-31b-it",
        "openai/gpt-oss-120b",
        "meta/llama-3.3-70b-instruct",
        "qwen/qwen3-32b"
      ]
    },
    mistral: {
      name: "Mistral AI (Experiment Free)",
      baseUrl: "https://api.mistral.ai/v1",
      keyUrl: "https://console.mistral.ai/api-keys",
      freeNote: "Gói Experiment miễn phí (không cần thẻ, xác minh SĐT), dịch Anh/Pháp/Âu/Việt cực mượt (dùng mistral:KEY trong Key dự phòng)",
      defaultModels: ["mistral-small-latest", "mistral-medium-latest", "open-mistral-nemo"]
    },
    cerebras: {
      name: "Cerebras (Siêu tốc 3000 tok/s)",
      baseUrl: "https://api.cerebras.ai/v1",
      keyUrl: "https://cloud.cerebras.ai/",
      freeNote: "Tốc độ phần cứng 1.850–3.000 tok/s (GPT-OSS 120B, Qwen 3.8 27B, Inkling 2 Small; có $5 Free Trial), key dạng csk-...",
      defaultModels: ["gpt-oss-120b", "qwen-3.8-27b", "inkling-2-small", "llama-3.3-70b"]
    },
    sambanova: {
      name: "SambaNova (Free Tier)",
      baseUrl: "https://api.sambanova.ai/v1",
      keyUrl: "https://cloud.sambanova.ai/apis",
      freeNote: "Free Developer Tier chạy GPT-OSS 120B & Gemma 4 31B tốc độ RDU siêu nhanh (dùng sambanova:KEY trong Key dự phòng)",
      defaultModels: ["gpt-oss-120b", "gemma-4-31b-it", "Meta-Llama-3.3-70B-Instruct", "DeepSeek-V3-0324"]
    },
    cohere: {
      name: "Cohere Aya (Free 1.000 req/tháng)",
      baseUrl: "https://api.cohere.com/compatibility/v1",
      keyUrl: "https://dashboard.cohere.com/api-keys",
      freeNote: "Trial Key miễn phí 1.000 lượt/tháng (20 req/phút, không cần thẻ); Command A & Aya Expanse 32B tối ưu Tiếng Việt! (cohere:KEY)",
      defaultModels: ["command-a-03-2025", "c4ai-aya-expanse-32b", "command-r7b-12-2024"]
    },
    zai: {
      name: "Z.ai / Zhipu GLM (Free Flash)",
      baseUrl: "https://api.z.ai/api/paas/v4",
      keyUrl: "https://z.ai/manage-apikey/apikey-list",
      freeNote: "Có model GLM-4.5-Flash miễn phí & GLM-5 tốc độ cao, dịch Trung/Anh/Việt tự nhiên (dùng zai:KEY trong Key dự phòng)",
      defaultModels: ["glm-4.5-flash", "glm-4.5-air", "glm-4-flash"]
    },
    siliconflow: {
      name: "SiliconFlow (Free Qwen3/GLM)",
      baseUrl: "https://api.siliconflow.cn/v1",
      keyUrl: "https://cloud.siliconflow.cn/account/ak",
      freeNote: "Miễn phí vĩnh viễn Qwen3-8B, Qwen2.5-7B & GLM-4-9B, dịch Trung/Nhật/Hàn/Việt cực tốt (siliconflow:KEY)",
      defaultModels: ["Qwen/Qwen3-8B", "Qwen/Qwen2.5-7B-Instruct", "THUDM/GLM-4-9B-0414", "deepseek-ai/DeepSeek-V3"]
    },
    huggingface: {
      name: "HuggingFace Router",
      baseUrl: "https://router.huggingface.co/v1",
      keyUrl: "https://huggingface.co/settings/tokens",
      freeNote: "Cổng định tuyến Inference Providers của HuggingFace (token dạng hf_...)",
      defaultModels: ["Qwen/Qwen3-32B", "meta-llama/Llama-3.3-70B-Instruct", "google/gemma-4-31b-it"]
    },
    together: {
      name: "Together AI",
      baseUrl: "https://api.together.xyz/v1",
      keyUrl: "https://api.together.ai/settings/api-keys",
      freeNote: "Chạy GPT-OSS 120B, Llama 3.3 70B & Qwen 3 tốc độ cao (tgp_v1_... hoặc together:KEY)",
      defaultModels: ["openai/gpt-oss-120b", "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free", "Qwen/Qwen3-32B"]
    },
    fireworks: {
      name: "Fireworks AI (Free Trial)",
      baseUrl: "https://api.fireworks.ai/inference/v1",
      keyUrl: "https://fireworks.ai/account/api-keys",
      freeNote: "Tặng credit dùng thử khi tạo tài khoản, tốc độ rất nhanh (fw_...)",
      defaultModels: ["accounts/fireworks/models/gpt-oss-120b", "accounts/fireworks/models/llama-v3p3-70b-instruct", "accounts/fireworks/models/deepseek-v3"]
    },
    deepseek: {
      name: "DeepSeek Official",
      baseUrl: "https://api.deepseek.com/v1",
      keyUrl: "https://platform.deepseek.com/api_keys",
      freeNote: "DeepSeek V3/V4 chính chủ chi phí siêu rẻ, dịch phim & truyện cực hay (dùng deepseek:KEY trong Key dự phòng)",
      defaultModels: ["deepseek-chat"]
    },
    xai: {
      name: "xAI Grok",
      baseUrl: "https://api.x.ai/v1",
      keyUrl: "https://console.x.ai/",
      freeNote: "Grok 4.7 / Grok 4 tốc độ cao, dịch tiếng lóng/meme cực tự nhiên (key dạng xai-...)",
      defaultModels: ["grok-4.7", "grok-4-latest", "grok-4.3"]
    },
    openai_official: {
      name: "OpenAI Official",
      baseUrl: "https://api.openai.com/v1",
      keyUrl: "https://platform.openai.com/api-keys",
      freeNote: "GPT-5.4-nano / GPT-5.4-mini / GPT-5-nano / GPT-4.1-mini chính chủ OpenAI (key dạng sk-proj-...)",
      defaultModels: ["gpt-5.4-nano", "gpt-5.4-mini", "gpt-5-nano", "gpt-5-mini", "gpt-4.1-mini"]
    },
    github: {
      name: "GitHub Models (Đã ngừng 07/2026)",
      baseUrl: "https://models.inference.ai.azure.com",
      keyUrl: "https://github.com/settings/tokens",
      freeNote: "Lưu ý: GitHub Models đã ngừng dịch vụ từ 30/07/2026 — khuyến nghị dùng Gemini, Groq, OpenRouter :free, NVIDIA NIM, Mistral hoặc Cloudflare!",
      defaultModels: ["gpt-4.1-mini", "gpt-4o-mini", "Llama-3.3-70B-Instruct"]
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

    // 2. Cloudflare Workers AI shorthand: cf:ACCOUNT_ID|API_TOKEN or cloudflare:ACCOUNT_ID|API_TOKEN
    const cfMatch = raw.match(/^(?:cf|cloudflare):([a-z0-9_-]{4,64})\|(.+)$/i);
    if (cfMatch) {
      const cfBase = `https://api.cloudflare.com/client/v4/accounts/${cfMatch[1].trim()}/ai/v1`;
      return { apiKey: cfMatch[2].trim(), baseUrl: cfBase, zeroKey: false };
    }

    // 3. Preset prefix format: hf:xxx, mistral:xxx, cohere:xxx, sambanova:xxx, siliconflow:sk-xxx, deepseek:sk-xxx, zai:xxx, pollinations:pk_xxx
    const colonMatch = raw.match(/^([a-z_]{2,16}):(.*)$/i);
    if (colonMatch) {
      const alias = colonMatch[1].toLowerCase();
      const presetKey =
        alias === "openai"
          ? "openai_official"
          : alias === "hf"
          ? "huggingface"
          : alias === "cf"
          ? "cloudflare"
          : alias === "zhipu"
          ? "zai"
          : alias;
      if (PRESETS[presetKey]) {
        const actualKey = colonMatch[2].trim();
        const pBase = PRESETS[presetKey].baseUrl;
        return { apiKey: actualKey, baseUrl: pBase, zeroKey: Boolean(PRESETS[presetKey].zeroKey) };
      }
    }

    // 4. Distinctive key-prefix auto-routing across 12+ AI clouds!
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

  function computeOpenAiCooldownMs(err, isZeroNoKey = false) {
    if (!err) return isZeroNoKey ? 45000 : 120000;
    if (err.isNetworkError || err.isTransientNetwork || err.isTimeout || err.name === "AbortError") {
      return isZeroNoKey ? 45000 : 20000;
    }
    if (err.status === 404) return 3600000;
    if (isZeroNoKey) return 45000;
    const msg = String(err.message || "");
    const retryMatch = msg.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds|m|min)?/i);
    if (retryMatch) {
      const val = Number(retryMatch[1]);
      const unit = String(retryMatch[2] || "s").toLowerCase();
      if (Number.isFinite(val) && val > 0) {
        const ms = unit.startsWith("ms") ? val : unit.startsWith("m") ? val * 60000 : val * 1000;
        return Math.max(15000, Math.min(600000, Math.ceil(ms + 2000)));
      }
    }
    const isQuota = err.isQuotaExceeded || err.status === 429 || err.status === 402 || /rate_limit|free_limit|quota|429|402/i.test(msg);
    if (isQuota) {
      return /per\s*day|daily|credit|balance|402/i.test(msg) ? 600000 : 90000;
    }
    return 120000;
  }

  function getShortestModelCooldownMs(apiKey = "", baseUrl = "") {
    const raw = String(apiKey || "").trim();
    const resolved = raw ? resolveKeyAndBase(raw, baseUrl) : null;
    const clean = resolved ? (resolved.apiKey || (resolved.zeroKey ? "zerokey" : raw)) : "";
    const now = Date.now();
    let minMs = Infinity;
    for (const [k, until] of cooldownModels.entries()) {
      if (!until || until <= now) {
        cooldownModels.delete(k);
        continue;
      }
      if (raw && !k.includes(`:${clean}:`) && !k.includes(`:${raw}:`)) continue;
      const rem = until - now;
      if (rem < minMs) minMs = rem;
    }
    return Number.isFinite(minMs) ? Math.max(1000, minMs) : 0;
  }

  function hasHealthyModels(apiKey, baseUrl = "", excludeModels = null) {
    const resolved = resolveKeyAndBase(apiKey, baseUrl);
    const base = resolved.baseUrl;
    const effectiveKey = resolved.apiKey;
    const cacheId = `${base}:${effectiveKey || "zerokey"}`;
    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);
    const list = discoveredModelsByKey.get(cacheId) || getDefaultModelsForUrl(base);
    return list.some((m) => m && !excludedSet.has(m) && !isModelInCooldown(cacheId, m));
  }

  function splitOpenAiCooldownKey(k) {
    const m = String(k || "").match(/^(https?:\/\/.+?:[^:]*):(.+)$/i);
    if (m) return { cachePart: m[1], model: m[2] };
    const sepIdx = String(k || "").lastIndexOf(":");
    return {
      cachePart: sepIdx > 0 ? k.slice(0, sepIdx) : "",
      model: sepIdx > 0 ? k.slice(sepIdx + 1) : k
    };
  }

  function getCooldownStatus(apiKey = "") {
    const raw = String(apiKey || "").trim();
    const resolved = raw ? resolveKeyAndBase(raw, "") : null;
    const clean = resolved ? (resolved.apiKey || (resolved.zeroKey ? "zerokey" : raw)) : "";
    const now = Date.now();
    const models = [];
    for (const [k, until] of cooldownModels.entries()) {
      if (!until || until <= now) {
        cooldownModels.delete(k);
        continue;
      }
      if (raw && !k.includes(`:${clean}:`) && !k.includes(`:${raw}:`)) continue;
      const { cachePart, model } = splitOpenAiCooldownKey(k);
      models.push({
        key: cachePart,
        model,
        cooldownSec: Math.max(1, Math.ceil((until - now) / 1000))
      });
    }
    return { count: models.length, models };
  }

  function resetCooldowns(apiKey = "") {
    const raw = String(apiKey || "").trim();
    if (!raw) {
      cooldownModels.clear();
      lastWorkingModelByKey.clear();
      return;
    }
    const resolved = resolveKeyAndBase(raw, "");
    const clean = resolved.apiKey || (resolved.zeroKey ? "zerokey" : raw);
    for (const k of cooldownModels.keys()) {
      if (
        k.includes(`:${clean}:`) ||
        k.includes(`:${raw}:`) ||
        (resolved.zeroKey && k.startsWith(`${resolved.baseUrl}:zerokey:`))
      ) {
        cooldownModels.delete(k);
      }
    }
    for (const k of lastWorkingModelByKey.keys()) {
      if (k.endsWith(`:${clean}`) || k.endsWith(`:${raw}`) || (resolved.zeroKey && k === `${resolved.baseUrl}:zerokey`)) {
        lastWorkingModelByKey.delete(k);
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
      m.includes("lyria") ||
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
    if (isOpenRouter && m === "openrouter/free") score += 3200;
    if (isOpenRouter && m.endsWith(":free")) score += 3000;
    if (isTogether && m.endsWith("-free")) score += 3000;
    if (m === "openai-fast") score += 2500;
    if (m.includes("gemma-4-31b") || m.includes("gemma-4-26b")) score += 1450;
    else if (m.includes("gemma-4")) score += 1380;
    if (m.includes("gpt-oss-120b")) score += 1360;
    else if (m.includes("nemotron-3.5") || m.includes("nemotron-3")) score += 1340;
    else if (m.includes("aya-expanse") || m.includes("command-a")) score += 1320;
    else if (m.includes("qwen3.8") || m.includes("qwen-3.8") || m.includes("qwen4")) score += 1310;
    else if (m.includes("glm-5") || m.includes("glm-4.5-flash")) score += 1290;
    else if (m.includes("gpt-6") || m.includes("gpt-5.4-mini") || m.includes("gpt-5.4-nano") || m.includes("gpt-5-mini") || m.includes("gpt-5-nano")) score += 1260;
    else if (m.includes("llama-3.3-70b")) score += 1200;
    else if (m.includes("deepseek-chat") || m.includes("deepseek-v4") || m.includes("deepseek-v3")) score += 1180;
    else if (m.includes("gemma-3-27b")) score += 1100;
    else if (m.includes("grok-4")) score += 1080;
    else if (m.includes("qwen3") || m.includes("qwen-3")) score += 1050;
    else if (m.includes("gpt-4.1-mini") || m.includes("gpt-4o-mini")) score += 1020;
    else if (m.includes("qwen2.5") || m.includes("qwen2p5")) score += 950;
    else if (m.includes("mistral-small") || m.includes("mistral-medium") || m.includes("grok-")) score += 900;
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

    for (let attempt = 0; attempt < 3; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: "POST",
          cache: "no-store",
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
          if (err instanceof TypeError || /failed to fetch|networkerror|load failed|fetch failed|err_http2|err_connection|socket|network request failed/i.test(em)) {
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, attempt === 0 ? 350 : 900));
              continue;
            }
            const nErr = new Error("Không thể kết nối tới máy chủ AI (Failed to fetch)");
            nErr.isNetworkError = true;
            nErr.isTransientNetwork = true;
            throw nErr;
          }
        }
        throw err;
      }
    }
    throw new Error("Không thể kết nối tới máy chủ AI (Failed to fetch)");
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
    excludeModels = null,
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

    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);
    const candidates = await discoverModels(base, effectiveKey);
    const ordered = [];
    const effectivePreferred = cleanBase(baseUrl) !== base ? "auto" : preferredModel;
    const stickyModel = lastWorkingModelByKey.get(cacheId);
    if (effectivePreferred && effectivePreferred !== "auto" && !excludedSet.has(effectivePreferred)) {
      ordered.push(effectivePreferred);
    } else if (stickyModel && candidates.includes(stickyModel) && !excludedSet.has(stickyModel) && !isModelInCooldown(cacheId, stickyModel)) {
      ordered.push(stickyModel);
    }
    for (const m of candidates) {
      if (!ordered.includes(m) && !excludedSet.has(m)) ordered.push(m);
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

    const MAX_SLOW_FAILURES = 2;
    let slowFailures = 0;
    let lastErr = null;
    let quotaErr = null;
    const exhaustedModels = [];
    const initialModel =
      (effectivePreferred && effectivePreferred !== "auto" ? effectivePreferred : stickyModel) || ordered[0] || "";
    const isZeroNoKey = Boolean(resolved.zeroKey && !effectiveKey);
    for (const m of ordered) {
      if (isModelInCooldown(cacheId, m)) continue;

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
        const initialCooledOrExcluded =
          Boolean(initialModel && initialModel !== m && (isModelInCooldown(cacheId, initialModel) || excludedSet.has(initialModel)));
        const switchedFromModel =
          (exhaustedModels.length > 0 ||
            initialCooledOrExcluded ||
            (effectivePreferred && effectivePreferred !== "auto" && m !== effectivePreferred)) &&
          initialModel &&
          initialModel !== m
            ? initialModel
            : "";
        if (isBatch) {
          const lines = parseBatchFn(out, texts.length);
          return { translations: lines, modelUsed: m, switchedFromModel, exhaustedModels };
        }
        return { vi: cleanFn(out), modelUsed: m, switchedFromModel, exhaustedModels };
      } catch (err) {
        lastErr = err;
        if (lastWorkingModelByKey.get(cacheId) === m) {
          lastWorkingModelByKey.delete(cacheId);
        }
        if (err?.status === 401 || err?.status === 403) {
          break;
        }
        const isQuota =
          err?.isQuotaExceeded || err?.status === 429 || err?.status === 402 || /rate_limit|free_limit|quota|429|402/i.test(err?.message || "");
        const isSlowNet = Boolean(err?.isTimeout || err?.isNetworkError || err?.isTransientNetwork || err?.name === "AbortError");
        const isTransientOrServer = isQuota || (err?.status >= 500) || isSlowNet;
        if (isQuota && !quotaErr) quotaErr = err;
        if (isQuota || err?.status === 503) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        if (isZeroNoKey && isTransientOrServer) {
          markModelCooldown(cacheId, m, 45000);
          break;
        }
        markModelCooldown(cacheId, m, computeOpenAiCooldownMs(err, isZeroNoKey));
        if (isSlowNet) {
          slowFailures++;
          if (slowFailures >= MAX_SLOW_FAILURES) break;
        }
      }
    }

    const anyHealthyLeft = ordered.some((m) => !isModelInCooldown(cacheId, m));
    if (quotaErr || lastErr) {
      const outErr = quotaErr || lastErr;
      if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
      if (!anyHealthyLeft && outErr?.status !== 401 && outErr?.status !== 403) {
        outErr.allModelsCoolingDown = true;
        outErr.shortestCooldownMs = getShortestModelCooldownMs(apiKey, base);
      } else if (anyHealthyLeft && !isZeroNoKey && outErr?.status !== 401 && outErr?.status !== 403 && outErr?.status !== 402) {
        outErr.hasHealthyModelsRemaining = true;
      }
      throw outErr;
    }
    const cd = new Error("Các model AI hiện tại đang tạm nghỉ hồi nhịp (429 cooldown).");
    cd.isQuotaExceeded = true;
    cd.allModelsCoolingDown = true;
    cd.shortestCooldownMs = getShortestModelCooldownMs(apiKey, base);
    if (exhaustedModels.length) cd.exhaustedModels = exhaustedModels;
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
    let slowFailures = 0;
    for (const m of ordered) {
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
        const isSlowNet = Boolean(err?.isTimeout || err?.isNetworkError || err?.isTransientNetwork || err?.name === "AbortError");
        const isTransientOrServer = isQuota || (err?.status >= 500) || isSlowNet;
        if (isZeroNoKey && isTransientOrServer) {
          markModelCooldown(cacheId, m, 45000);
          break;
        }
        markModelCooldown(cacheId, m, computeOpenAiCooldownMs(err, isZeroNoKey));
        if (isSlowNet) {
          slowFailures++;
          if (slowFailures >= 2) break;
        }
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
    return /vision|[-_.]vl\b|gemma-[34]|gpt-4o|gpt-4\.1|gpt-4\.5|gpt-[56]|gemini|claude-[34]|pixtral|llava|minicpm|llama-4|llama-3\.2-(11b|90b)|grok-4/i.test(m);
  }

  async function scanMangaPageWithOpenAI({ imageBase64, mimeType = "image/jpeg", baseUrl, apiKey, preferredModel = "auto", excludeModels = null, targetLang = "vi", previousLines = [], glossary = [], translationStyle = "natural", pronounStyle = "auto", seriesPronouns = "", seriesTitle = "", chapterLabel = "", pageTitle = "" }) {
    if (!imageBase64) throw new Error("Không có dữ liệu ảnh truyện.");
    const resolved = resolveKeyAndBase(apiKey, baseUrl);
    const base = resolved.baseUrl;
    const effectiveKey = resolved.apiKey;
    const cacheId = `${base}:${effectiveKey || "zerokey"}`;
    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);
    const discovered = await discoverModels(base, effectiveKey);
    const effectivePreferred = cleanBase(baseUrl) !== base ? "auto" : preferredModel;
    const visionCandidates = [];
    if (effectivePreferred && effectivePreferred !== "auto" && isVisionModel(effectivePreferred) && !excludedSet.has(effectivePreferred)) {
      visionCandidates.push(effectivePreferred);
    }
    for (const m of discovered) {
      if (isVisionModel(m) && !visionCandidates.includes(m) && !excludedSet.has(m)) visionCandidates.push(m);
    }
    if (base.toLowerCase().includes("openrouter.ai")) {
      for (const fallbackM of ["google/gemma-4-31b-it:free", "nvidia/nemotron-3.5-super-vl:free", "google/gemma-3-27b-it:free", "qwen/qwen2.5-vl-72b-instruct:free"]) {
        if (!visionCandidates.includes(fallbackM) && !excludedSet.has(fallbackM)) visionCandidates.push(fallbackM);
      }
    }
    if (!visionCandidates.length) {
      throw new Error("Endpoint hiện tại chưa có Vision model cho OCR truyện.");
    }

    const prompt = root.VieStorage?.buildMangaOcrPrompt
      ? root.VieStorage.buildMangaOcrPrompt({
          targetLang,
          seriesTitle,
          chapterLabel,
          pageTitle,
          previousLines,
          glossary,
          translationStyle,
          pronounStyle,
          seriesPronouns,
          compact: false
        })
      : `Analyze this manga/comic/webtoon page and detect EVERY readable speech bubble, thought bubble, narration box, and prominent SFX. Return ONLY valid JSON: {"language":"ja|ko|zh-CN|zh-TW|en|es|other","readingOrder":"rtl|ltr","regions":[{"x":0,"y":0,"w":100,"h":100,"text":"recovered original text","translation":"concise natural ${targetLang} translation","confidence":0.9,"type":"dialogue|thought|sfx|narration","font":"normal|italic|brush","kind":"bubble|caption|sfx","bgTone":"light|dark|transparent","shape":"oval|rect|cloud|spiky|open"}]}`;

    let lastErr = null;
    let quotaErr = null;
    let slowFailures = 0;
    const exhaustedModels = [];
    const initialModel = (effectivePreferred && effectivePreferred !== "auto" ? effectivePreferred : visionCandidates[0]) || "";
    for (const m of visionCandidates) {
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
          maxTokens: 3200,
          timeoutMs: 28000
        });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(String(raw).replace(/```json|```/g, "").trim());
        if (parsed && Array.isArray(parsed.regions)) {
          const switchedFromModel =
            initialModel && initialModel !== m && (exhaustedModels.length > 0 || isModelInCooldown(cacheId, initialModel))
              ? initialModel
              : "";
          return { ok: true, ...parsed, modelUsed: m, switchedFromModel, exhaustedModels };
        }
        throw new Error("Invalid Vision JSON from OpenAI-Compatible API");
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403) break;
        const isQuota = err?.isQuotaExceeded || err?.status === 429 || err?.status === 402 || /rate_limit|quota|429|402/i.test(err?.message || "");
        if (isQuota && !quotaErr) quotaErr = err;
        if (isQuota || err?.status === 503) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        markModelCooldown(cacheId, m, computeOpenAiCooldownMs(err, false));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= 2) break;
        }
      }
    }
    const anyHealthyLeft = visionCandidates.some((m) => !isModelInCooldown(cacheId, m));
    const outErr = quotaErr || lastErr || new Error("OpenAI-Compatible Vision OCR failed.");
    if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
    if (!anyHealthyLeft && outErr?.status !== 401 && outErr?.status !== 403) {
      outErr.allModelsCoolingDown = !hasHealthyModels(apiKey, base, excludedSet);
      outErr.shortestCooldownMs = getShortestModelCooldownMs(apiKey, base);
    } else if (anyHealthyLeft && outErr?.status !== 401 && outErr?.status !== 403 && outErr?.status !== 402) {
      outErr.hasHealthyModelsRemaining = true;
    }
    throw outErr;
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
    getCooldownStatus,
    resetCooldowns,
    hasHealthyModels,
    getShortestModelCooldownMs,
    discoverModels,
    callChat,
    translateWithOpenAIAuto,
    lookupWordWithOpenAI,
    explainSceneWithOpenAI,
    scanMangaPageWithOpenAI
  };
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

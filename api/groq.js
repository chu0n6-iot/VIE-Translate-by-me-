/**
 * VIE-Translate — Translate Toad AI
 * api/groq.js — Groq Cloud API integration (Llama translation & Whisper audio)
 */

(function (root) {
  "use strict";

  const FALLBACK_GROQ_MODELS = [
    "openai/gpt-oss-120b",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-20b",
    "qwen/qwen3-32b",
    "llama-3.1-8b-instant",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "meta-llama/llama-4-maverick-17b-128e-instruct"
  ];

  const discoveredGroqModelsByKey = new Map();
  const inFlightGroqDiscovery = new Map();
  const cooldownGroqModels = new Map();
  const lastWorkingGroqModelByKey = new Map();

  function isModelInCooldown(apiKey, modelId) {
    const key = `${apiKey}:${modelId}`;
    const until = cooldownGroqModels.get(key);
    if (!until) return false;
    if (Date.now() > until) {
      cooldownGroqModels.delete(key);
      return false;
    }
    return true;
  }

  function markModelCooldown(apiKey, modelId, durationMs = 180000) {
    cooldownGroqModels.set(`${apiKey}:${modelId}`, Date.now() + durationMs);
  }

  function computeGroqCooldownMs(err) {
    if (!err) return 120000;
    if (err.isNetworkError || err.isTransientNetwork || err.isTimeout || err.name === "AbortError") {
      return 20000;
    }
    if (err.status === 404) return 3600000;
    const msg = String(err.message || "");
    const retryMinSec = msg.match(/try again in\s+(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
    if (retryMinSec) {
      const mins = Number(retryMinSec[1] || 0);
      const secs = Number(retryMinSec[2] || 0);
      const ms = (mins * 60 + secs) * 1000;
      if (Number.isFinite(ms) && ms > 0) {
        return Math.max(15000, Math.min(600000, Math.ceil(ms + 2000)));
      }
    }
    const isQuota = err.isQuotaExceeded || err.status === 429 || /rate_limit|quota|429/i.test(msg);
    if (isQuota) {
      return /tokens per day|requests per day|tpd|rpd/i.test(msg) ? 600000 : 90000;
    }
    return 120000;
  }

  function getShortestModelCooldownMs(apiKey = "") {
    const clean = String(apiKey || "").trim();
    const prefix = clean ? `${clean}:` : "";
    const now = Date.now();
    let minMs = Infinity;
    for (const [k, until] of cooldownGroqModels.entries()) {
      if (!until || until <= now) {
        cooldownGroqModels.delete(k);
        continue;
      }
      if (prefix && !k.startsWith(prefix)) continue;
      const rem = until - now;
      if (rem < minMs) minMs = rem;
    }
    return Number.isFinite(minMs) ? Math.max(1000, minMs) : 0;
  }

  function hasHealthyModels(apiKey, excludeModels = null) {
    const clean = String(apiKey || "").trim();
    if (!clean) return false;
    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);
    const list = discoveredGroqModelsByKey.get(clean) || FALLBACK_GROQ_MODELS;
    return list.some((m) => m && !excludedSet.has(m) && !isModelInCooldown(clean, m));
  }

  function getCooldownStatus(apiKey = "") {
    const clean = String(apiKey || "").trim();
    const prefix = clean ? `${clean}:` : "";
    const now = Date.now();
    const models = [];
    for (const [k, until] of cooldownGroqModels.entries()) {
      if (!until || until <= now) {
        cooldownGroqModels.delete(k);
        continue;
      }
      if (prefix && !k.startsWith(prefix)) continue;
      const sepIdx = k.indexOf(":");
      const kPart = sepIdx > 0 ? k.slice(0, sepIdx) : "";
      const model = sepIdx > 0 ? k.slice(sepIdx + 1) : k;
      models.push({
        key: kPart,
        model,
        cooldownSec: Math.max(1, Math.ceil((until - now) / 1000))
      });
    }
    return { count: models.length, models };
  }

  function resetCooldowns(apiKey = "") {
    const clean = String(apiKey || "").trim();
    if (!clean) {
      cooldownGroqModels.clear();
      lastWorkingGroqModelByKey.clear();
      return;
    }
    const prefix = `${clean}:`;
    for (const k of cooldownGroqModels.keys()) {
      if (k.startsWith(prefix)) cooldownGroqModels.delete(k);
    }
    lastWorkingGroqModelByKey.delete(clean);
  }

  function scoreGroqModel(modelId) {
    const m = (modelId || "").toLowerCase();
    if (
      m.includes("whisper") ||
      m.includes("guard") ||
      m.includes("vision") ||
      m.includes("distil") ||
      m.includes("orpheus") ||
      m.includes("-tts") ||
      m.includes("compound")
    ) {
      return -9999;
    }
    let score = 0;
    if (m.includes("gpt-oss-120b")) score += 2150;
    else if (m.includes("qwen3.8") || m.includes("qwen-3.8")) score += 2080;
    else if (m.includes("llama-3.3-70b")) score += 2000;
    else if (m.includes("gpt-oss-20b")) score += 1920;
    else if (m.includes("llama-3.1-70b")) score += 1800;
    else if (m.includes("llama-4-maverick")) score += 1750;
    else if (m.includes("llama-4-scout")) score += 1650;
    else if (m.includes("qwen3") || m.includes("qwen-3")) score += 1550;
    else if (m.includes("llama-3.1-8b")) score += 1400;
    else if (m.includes("gemma-4")) score += 1350;
    else if (m.includes("kimi")) score += 1300;
    else if (m.includes("gemma2-9b")) score += 1100;
    return score;
  }

  async function discoverGroqModels(apiKey) {
    const cleanKey = (apiKey || "").trim();
    if (!cleanKey) return [...FALLBACK_GROQ_MODELS];
    if (discoveredGroqModelsByKey.has(cleanKey)) {
      return discoveredGroqModelsByKey.get(cleanKey);
    }
    if (inFlightGroqDiscovery.has(cleanKey)) {
      return inFlightGroqDiscovery.get(cleanKey);
    }
    const promise = (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      try {
        const res = await fetch("https://api.groq.com/openai/v1/models", {
          signal: ctrl.signal,
          headers: { Authorization: `Bearer ${cleanKey}` }
        });
        clearTimeout(timer);
        if (!res.ok) return [...FALLBACK_GROQ_MODELS];
        const data = await res.json();
        const list = (data?.data || [])
          .map((m) => m.id)
          .filter((id) => id && scoreGroqModel(id) > 0)
          .sort((a, b) => scoreGroqModel(b) - scoreGroqModel(a));
        const finalModels = list.length ? list : [...FALLBACK_GROQ_MODELS];
        discoveredGroqModelsByKey.set(cleanKey, finalModels);
        return finalModels;
      } catch {
        clearTimeout(timer);
        return [...FALLBACK_GROQ_MODELS];
      } finally {
        inFlightGroqDiscovery.delete(cleanKey);
      }
    })();
    inFlightGroqDiscovery.set(cleanKey, promise);
    return promise;
  }

  async function callGroqChat({ model, apiKey, messages, temperature = 0.2, maxTokens = 1024, timeoutMs = 8000 }) {
    const isTransientNetErr = (e) => {
      if (!e || e.status) return false;
      const m = String(e.message || "");
      return e instanceof TypeError || /failed to fetch|networkerror|load failed|fetch failed|err_http2|err_connection|socket|network request failed/i.test(m);
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          cache: "no-store",
          signal: ctrl.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey.trim()}`
          },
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
          const msg = errJson?.error?.message || `Groq HTTP ${res.status}`;
          const err = new Error(msg);
          err.status = res.status;
          err.isQuotaExceeded = res.status === 429 || /rate_limit|quota|tokens per minute|requests per/i.test(msg);
          throw err;
        }
        const data = await res.json();
        return (data?.choices?.[0]?.message?.content || "").trim();
      } catch (err) {
        clearTimeout(timer);
        if (isTransientNetErr(err)) {
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, attempt === 0 ? 350 : 900));
            continue;
          }
          const nErr = new Error("Mạng tạm gián đoạn khi kết nối Groq (Failed to fetch)");
          nErr.isNetworkError = true;
          nErr.isTransientNetwork = true;
          throw nErr;
        }
        if (err && !err.status && (err.name === "AbortError" || /aborted|timed?\s*out/i.test(String(err.message || "")))) {
          err.isTimeout = true;
        }
        throw err;
      }
    }
    throw new Error("Groq API call failed.");
  }

  async function translateWithGroqAuto({
    text,
    texts,
    nextText = "",
    videoTitle,
    videoPersona = "",
    glossary = [],
    history = [],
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
    const { systemPrompt, userPrompt, isBatch } = root.VieStorage?.buildTranslationPrompts
      ? root.VieStorage.buildTranslationPrompts({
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
    const candidates = await discoverGroqModels(apiKey);
    const ordered = [];
    const stickyModel = lastWorkingGroqModelByKey.get(apiKey);
    if (preferredModel && preferredModel !== "auto" && candidates.includes(preferredModel) && !excludedSet.has(preferredModel)) {
      ordered.push(preferredModel);
    } else if (stickyModel && candidates.includes(stickyModel) && !excludedSet.has(stickyModel) && !isModelInCooldown(apiKey, stickyModel)) {
      ordered.push(stickyModel);
    }
    for (const m of candidates) {
      if (!ordered.includes(m) && !excludedSet.has(m)) ordered.push(m);
    }

    const historyMessages = history.slice(-6).map((h) => [
      { role: "user", content: h.src },
      { role: "assistant", content: h.vi }
    ]).flat();

    const cleanFn = root.VieStorage?.cleanTranslatedOutput || ((s) => (s || "").trim());
    const parseBatchFn =
      root.VieStorage?.parseBatchTranslations ||
      ((raw) => raw.split("\n").map((l) => l.replace(/^\d+[\.\)]\s*/, "").trim()).filter(Boolean));
    const maxTokens = isBatch ? 1536 : 320;
    const timeoutMs = isBatch ? 8500 : 5000;

    const MAX_SLOW_FAILURES = 2;
    let slowFailures = 0;
    let lastErr = null;
    let quotaErr = null;
    const exhaustedModels = [];
    const initialModel =
      (preferredModel && preferredModel !== "auto" ? preferredModel : stickyModel) || ordered[0] || "";
    for (const m of ordered) {
      if (isModelInCooldown(apiKey, m)) continue;

      const sysMsg = m.toLowerCase().includes("qwen3") ? `${systemPrompt} /no_think` : systemPrompt;
      const messages = [
        { role: "system", content: sysMsg },
        ...historyMessages,
        { role: "user", content: userPrompt }
      ];

      try {
        const out = await callGroqChat({ model: m, apiKey, messages, maxTokens, timeoutMs });
        if (!out || root.VieGemini?.looksLikeRefusal?.(out)) {
          throw new Error("Groq returned empty or refused output.");
        }
        lastWorkingGroqModelByKey.set(apiKey, m);
        const initialCooledOrExcluded =
          Boolean(initialModel && initialModel !== m && (isModelInCooldown(apiKey, initialModel) || excludedSet.has(initialModel)));
        const switchedFromModel =
          (exhaustedModels.length > 0 ||
            initialCooledOrExcluded ||
            (preferredModel && preferredModel !== "auto" && m !== preferredModel)) &&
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
        if (lastWorkingGroqModelByKey.get(apiKey) === m) {
          lastWorkingGroqModelByKey.delete(apiKey);
        }
        if (err?.status === 401 || err?.status === 403) {
          break;
        }
        const isQuota = err?.isQuotaExceeded || err?.status === 429 || /rate_limit|quota|429/i.test(err?.message || "");
        if (isQuota && !quotaErr) quotaErr = err;
        if (isQuota || err?.status === 503) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        markModelCooldown(apiKey, m, computeGroqCooldownMs(err));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= MAX_SLOW_FAILURES) break;
        }
      }
    }
    const anyHealthyLeft = ordered.some((m) => !isModelInCooldown(apiKey, m));
    if (quotaErr || lastErr) {
      const outErr = quotaErr || lastErr;
      if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
      if (!anyHealthyLeft && outErr?.status !== 401 && outErr?.status !== 403) {
        outErr.allModelsCoolingDown = true;
        outErr.shortestCooldownMs = getShortestModelCooldownMs(apiKey);
      } else if (anyHealthyLeft && outErr?.status !== 401 && outErr?.status !== 403) {
        outErr.hasHealthyModelsRemaining = true;
      }
      throw outErr;
    }
    const cd = new Error("All Groq models are cooling down (rate_limit).");
    cd.isQuotaExceeded = true;
    cd.allModelsCoolingDown = true;
    cd.shortestCooldownMs = getShortestModelCooldownMs(apiKey);
    if (exhaustedModels.length) cd.exhaustedModels = exhaustedModels;
    throw cd;
  }

  function extFromMime(mimeType) {
    const m = String(mimeType || "").toLowerCase();
    if (m.includes("mp4") || m.includes("m4a") || m.includes("aac")) return "audio.mp4";
    if (m.includes("mpeg") || m.includes("mp3")) return "audio.mp3";
    if (m.includes("webm")) return "audio.webm";
    if (m.includes("ogg") || m.includes("opus")) return "audio.ogg";
    if (m.includes("wav")) return "audio.wav";
    return "audio.webm";
  }

  function toAudioBlob(audioInput, mimeType) {
    const cleanMime = String(mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
    if (typeof Blob !== "undefined" && audioInput instanceof Blob) {
      return audioInput.type ? audioInput : new Blob([audioInput], { type: cleanMime });
    }
    if (audioInput instanceof Uint8Array) {
      return new Blob([audioInput], { type: cleanMime });
    }
    if (audioInput instanceof ArrayBuffer) {
      return new Blob([new Uint8Array(audioInput)], { type: cleanMime });
    }
    if (ArrayBuffer.isView(audioInput)) {
      return new Blob([new Uint8Array(audioInput.buffer, audioInput.byteOffset, audioInput.byteLength)], { type: cleanMime });
    }
    if (Array.isArray(audioInput)) {
      return new Blob([new Uint8Array(audioInput)], { type: cleanMime });
    }
    const binary = atob(String(audioInput || ""));
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: cleanMime });
  }

  async function callGroqWhisper(audioInput, mimeType, apiKey, prompt = "", responseFormat = "json") {
    const blob = toAudioBlob(audioInput, mimeType);
    const filename = extFromMime(mimeType || blob.type);

    const form = new FormData();
    form.append("file", blob, filename);
    form.append("model", "whisper-large-v3-turbo");
    form.append("response_format", responseFormat);
    if (prompt) form.append("prompt", prompt.slice(0, 200));

    const ctrl = new AbortController();
    const timeoutMs = responseFormat === "verbose_json" ? 30000 : 20000;
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        signal: ctrl.signal,
        headers: { Authorization: `Bearer ${String(apiKey || "").trim()}` },
        body: form
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson?.error?.message || `Groq Whisper error ${res.status}`;
        const err = new Error(msg);
        err.status = res.status;
        if (res.status === 429 || /rate_limit|quota/i.test(msg)) err.isQuotaExceeded = true;
        throw err;
      }
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function transcribeWithGroqWhisper(audioBase64, mimeType, apiKey, prompt = "") {
    const data = await callGroqWhisper(audioBase64, mimeType, apiKey, prompt, "json");
    return (data?.text || "").trim();
  }

  async function transcribeSegmentsWithGroqWhisper(audioInput, mimeType, apiKey, prompt = "") {
    const data = await callGroqWhisper(audioInput, mimeType, apiKey, prompt, "verbose_json");
    const fullText = String(data?.text || "").trim();
    const rawSegs = Array.isArray(data?.segments) ? data.segments : [];
    const segments = rawSegs
      .map((seg) => {
        const text = String(seg?.text || "").trim();
        if (!text) return null;
        const start = Number.isFinite(Number(seg?.start)) ? Math.max(0, Number(seg.start)) : 0;
        const rawEnd = Number.isFinite(Number(seg?.end)) ? Number(seg.end) : start + 4;
        const end = Math.max(start + 0.4, rawEnd);
        return { start, end, text };
      })
      .filter(Boolean);
    if (!segments.length && fullText) {
      segments.push({ start: 0, end: 4, text: fullText });
    }
    return {
      text: fullText || segments.map((s) => s.text).join(" "),
      segments
    };
  }

  async function callGroqJson(prompt, apiKey, maxTokens = 1200, timeoutMs = 9000) {
    const candidates = await discoverGroqModels(apiKey);
    let lastErr = null;
    let slowFailures = 0;
    for (const m of candidates) {
      if (isModelInCooldown(apiKey, m)) continue;
      try {
        const sys = m.toLowerCase().includes("qwen3")
          ? "Return ONLY valid JSON without markdown or commentary. /no_think"
          : "Return ONLY valid JSON without markdown or commentary.";
        const raw = await callGroqChat({
          model: m,
          apiKey,
          messages: [
            { role: "system", content: sys },
            { role: "user", content: prompt }
          ],
          temperature: 0.2,
          maxTokens,
          timeoutMs
        });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(String(raw).replace(/```json|```/g, "").trim());
        if (parsed && typeof parsed === "object") {
          return { ok: true, ...parsed, modelUsed: m };
        }
        throw new Error("Invalid JSON from Groq");
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403) break;
        markModelCooldown(apiKey, m, computeGroqCooldownMs(err));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= 2) break;
        }
      }
    }
    throw lastErr || new Error("Groq JSON request failed.");
  }

  async function lookupWordWithGroq(word, sentence, apiKey, targetLang = "vi") {
    const prompt = root.VieStorage?.buildLookupPrompt
      ? root.VieStorage.buildLookupPrompt(word, sentence, targetLang)
      : `Explain word "${word}" in sentence "${sentence}" in ${targetLang}. Return JSON: {"word":"${word}","pron":"","pos":"","cefr":"","meaning":"","note":"","posVariants":[],"examples":[],"collocations":[],"funFact":""}`;
    return await callGroqJson(prompt, apiKey, 1200, 9000);
  }

  async function scanMangaPageWithGroq({
    imageBase64,
    mimeType = "image/jpeg",
    apiKey,
    excludeModels = null,
    targetLang = "vi",
    previousLines = [],
    glossary = [],
    translationStyle = "natural",
    pronounStyle = "auto",
    seriesPronouns = "",
    seriesTitle = "",
    chapterLabel = "",
    pageTitle = ""
  }) {
    if (!imageBase64) throw new Error("Không có dữ liệu ảnh truyện.");
    const cleanKey = (apiKey || "").trim();
    if (!cleanKey) throw new Error("Chưa có Groq API Key.");
    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);

    const visionFallbacks = [
      "meta-llama/llama-4-scout-17b-16e-instruct",
      "meta-llama/llama-4-maverick-17b-128e-instruct",
      "llama-3.2-90b-vision-preview",
      "llama-3.2-11b-vision-preview"
    ];
    let discovered = [];
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        signal: ctrl.signal,
        headers: { Authorization: `Bearer ${cleanKey}` }
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        discovered = (data?.data || [])
          .map((m) => m.id)
          .filter((id) => /llama-4|vision/i.test(id || ""));
      }
    } catch {}

    const candidates = [];
    for (const m of [...discovered, ...visionFallbacks]) {
      if (m && !candidates.includes(m) && !excludedSet.has(m)) candidates.push(m);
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
      : `Analyze this manga/comic page and detect EVERY readable speech bubble, thought bubble, narration box, and prominent SFX. Return ONLY valid JSON: {"language":"ja|ko|zh-CN|zh-TW|en|es|other","readingOrder":"rtl|ltr","regions":[{"x":0,"y":0,"w":100,"h":100,"text":"recovered original text","translation":"concise natural ${targetLang} translation","confidence":0.9,"type":"dialogue|thought|sfx|narration","font":"normal|italic|brush","kind":"bubble|caption|sfx","bgTone":"light|dark|transparent","shape":"oval|rect|cloud|spiky|open"}]}`;

    let lastErr = null;
    let quotaErr = null;
    let slowFailures = 0;
    const exhaustedModels = [];
    const initialModel = candidates[0] || "";
    for (const m of candidates) {
      if (isModelInCooldown(cleanKey, m)) continue;
      try {
        const raw = await callGroqChat({
          model: m,
          apiKey: cleanKey,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } }
              ]
            }
          ],
          temperature: 0.1,
          maxTokens: 2800,
          timeoutMs: 24000
        });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(String(raw).replace(/```json|```/g, "").trim());
        if (parsed && Array.isArray(parsed.regions)) {
          const switchedFromModel =
            initialModel && initialModel !== m && (exhaustedModels.length > 0 || isModelInCooldown(cleanKey, initialModel))
              ? initialModel
              : "";
          return { ok: true, ...parsed, modelUsed: m, switchedFromModel, exhaustedModels };
        }
        throw new Error("Groq Vision OCR trả về JSON không hợp lệ.");
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403) break;
        const isQuota = err?.isQuotaExceeded || err?.status === 429 || /rate_limit|quota|429/i.test(err?.message || "");
        if (isQuota && !quotaErr) quotaErr = err;
        if (isQuota || err?.status === 503) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        markModelCooldown(cleanKey, m, computeGroqCooldownMs(err));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= 2) break;
        }
      }
    }
    const anyHealthyLeft = candidates.some((m) => !isModelInCooldown(cleanKey, m));
    const outErr = quotaErr || lastErr || new Error("Groq Vision OCR failed.");
    if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
    if (!anyHealthyLeft && outErr?.status !== 401 && outErr?.status !== 403) {
      outErr.allModelsCoolingDown = !hasHealthyModels(cleanKey, excludedSet);
      outErr.shortestCooldownMs = getShortestModelCooldownMs(cleanKey);
    } else if (anyHealthyLeft && outErr?.status !== 401 && outErr?.status !== 403) {
      outErr.hasHealthyModelsRemaining = true;
    }
    throw outErr;
  }

  async function explainSceneWithGroq({ sentence, vi, focusWord, apiKey, targetLang = "vi" }) {
    const prompt = root.VieStorage?.buildExplainScenePrompt
      ? root.VieStorage.buildExplainScenePrompt(sentence, vi, focusWord, targetLang)
      : `Analyze subtitle "${sentence}" (${vi}) in ${targetLang}. Return JSON: {"literal":"","nuance":"","realLife":"","keyPoints":[]}`;
    return await callGroqJson(prompt, apiKey, 800, 8000);
  }

  root.VieGroq = {
    FALLBACK_GROQ_MODELS,
    getCooldownStatus,
    resetCooldowns,
    hasHealthyModels,
    getShortestModelCooldownMs,
    discoverGroqModels,
    callGroqChat,
    translateWithGroqAuto,
    transcribeWithGroqWhisper,
    transcribeSegmentsWithGroqWhisper,
    lookupWordWithGroq,
    explainSceneWithGroq,
    scanMangaPageWithGroq
  };
})(typeof self !== "undefined" ? self : this);

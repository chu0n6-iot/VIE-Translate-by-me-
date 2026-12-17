/**
 * VIE-Translate — Translate Toad AI
 * api/gemini.js — Google Gemini API integration (REST + Vertex, Vision/Audio, Subtitle & Dict)
 */

(function (root) {
  "use strict";

  const FALLBACK_GEMINI_MODELS = [
    "gemini-4-hydrogen",
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.1-flash-lite-preview",
    "gemini-2.5-flash",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
    "gemma-4-31b-it",
    "gemma-4-26b-a4b-it",
    "gemma-3-27b-it",
    "gemini-2.0-flash-lite"
  ];

  const GEMINI_SAFETY_SETTINGS = [
    { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
    { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
    { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
    { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
    { category: "HARM_CATEGORY_CIVIC_INTEGRITY", threshold: "BLOCK_NONE" }
  ];

  const discoveredGeminiModelsByKey = new Map();
  const inFlightGeminiDiscovery = new Map();
  const cooldownGeminiModels = new Map();
  const workingEndpointByKey = new Map();
  const lastWorkingModelByKey = new Map();

  function isModelInCooldown(apiKey, modelId) {
    const key = `${apiKey}:${modelId}`;
    const until = cooldownGeminiModels.get(key);
    if (!until) return false;
    if (Date.now() > until) {
      cooldownGeminiModels.delete(key);
      return false;
    }
    return true;
  }

  function markModelCooldown(apiKey, modelId, durationMs = 180000) {
    cooldownGeminiModels.set(`${apiKey}:${modelId}`, Date.now() + durationMs);
  }

  function isUnavailableModelError(err) {
    if (!err) return false;
    if (err.status === 404) return true;
    const msg = String(err.message || "");
    return err.status === 400 && /not found|is not supported for generateContent|does not exist|model.*not available/i.test(msg);
  }

  function computeGeminiCooldownMs(err) {
    if (!err) return 120000;
    if (err.isNetworkError || err.isTransientNetwork || err.isTimeout || err.name === "AbortError") {
      return 20000;
    }
    if (isUnavailableModelError(err)) return 3600000;
    if (isBillingRequiredError(err)) return 3600000;
    const msg = String(err.message || "");
    const retryMatch = msg.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds|m|min|minutes)?/i);
    if (retryMatch) {
      const val = Number(retryMatch[1]);
      const unit = String(retryMatch[2] || "s").toLowerCase();
      if (Number.isFinite(val) && val > 0) {
        const ms = unit.startsWith("ms") ? val : unit.startsWith("m") ? val * 60000 : val * 1000;
        return Math.max(15000, Math.min(600000, Math.ceil(ms + 2000)));
      }
    }
    const isQuota =
      err.isQuotaExceeded ||
      err.status === 429 ||
      /quota|resource_exhausted|rate_limit|429/i.test(msg);
    if (isQuota) {
      const isDailyOrZero =
        /per\s*day|daily|GenerateRequestsPerDay|limit:\s*0|free_tier_requests.*day|exceeded your current quota.*billing/i.test(msg);
      return isDailyOrZero ? 1800000 : 90000;
    }
    return 120000;
  }

  function getShortestModelCooldownMs(apiKey = "") {
    const clean = String(apiKey || "").trim();
    const prefix = clean ? `${clean}:` : "";
    const now = Date.now();
    let minMs = Infinity;
    for (const [k, until] of cooldownGeminiModels.entries()) {
      if (!until || until <= now) {
        cooldownGeminiModels.delete(k);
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
    const list = discoveredGeminiModelsByKey.get(clean) || FALLBACK_GEMINI_MODELS;
    return list.some((m) => m && !excludedSet.has(m) && !isModelInCooldown(clean, m));
  }

  function getCooldownStatus(apiKey = "") {
    const clean = String(apiKey || "").trim();
    const prefix = clean ? `${clean}:` : "";
    const now = Date.now();
    const models = [];
    for (const [k, until] of cooldownGeminiModels.entries()) {
      if (!until || until <= now) {
        cooldownGeminiModels.delete(k);
        continue;
      }
      if (prefix && !k.startsWith(prefix)) continue;
      const sepIdx = k.lastIndexOf(":");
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
      cooldownGeminiModels.clear();
      lastWorkingModelByKey.clear();
      workingEndpointByKey.clear();
      return;
    }
    const prefix = `${clean}:`;
    for (const k of cooldownGeminiModels.keys()) {
      if (k.startsWith(prefix)) cooldownGeminiModels.delete(k);
    }
    lastWorkingModelByKey.delete(clean);
    workingEndpointByKey.delete(clean);
  }

  function looksLikeRefusal(text) {
    const s = (text || "").trim();
    if (!s) return true;
    return /^(tôi không thể|tôi xin lỗi|xin lỗi,? tôi|sorry,? i can'?t|i cannot (translate|fulfill|assist)|i apologize|as an ai)/i.test(
      s
    );
  }

  function isBillingRequiredError(err) {
    return Boolean(
      err &&
        (err.isBillingRequired ||
          /requires billing|billing to be enabled|BILLING_DISABLED/i.test(err.message || ""))
    );
  }

  function isInvalidKeyError(err) {
    return Boolean(
      err &&
        !err.isBillingRequired &&
        (err.status === 401 ||
          /API_KEY_INVALID|API key not valid|invalid api key/i.test(err.message || ""))
    );
  }

  function scoreGeminiModel(modelId) {
    const m = (modelId || "").toLowerCase();
    if (
      m.includes("gemini-1.5") ||
      m.includes("gemini-1.0") ||
      m.includes("vision") ||
      m.includes("embedding") ||
      m.includes("-tts") ||
      m.includes("-image") ||
      m.includes("imagen") ||
      m.includes("veo") ||
      m.includes("lyria") ||
      m.includes("learnlm") ||
      m.includes("aqa") ||
      m.includes("robotics") ||
      m.includes("audio-dialog") ||
      m.includes("-live")
    ) {
      return -9999;
    }
    let score = 100;
    // Ưu tiên cao nhất các model flash-lite / thế hệ mới có quota cao (Gemini 4 / 3.5-3.8 / 2.5 Flash-Lite)
    if (/gemini-[4-9](?:\.\d+)?.*flash-lite/.test(m)) score += 2700;
    else if (/gemini-[4-9](?:\.\d+)?.*flash/.test(m)) score += 2650;
    else if (/gemini-[4-9](?:\.\d+)?.*hydrogen/.test(m)) score += 2630;
    else if (/gemini-3\.[5-9].*flash-lite/.test(m)) score += 2620;
    else if (/gemini-3\.[5-9].*flash/.test(m)) score += 2610;
    else if (m.includes("2.5-flash-lite")) score += 2600;
    else if (m.includes("3.1-flash-lite") || m.includes("3.1-flash")) score += 2580;
    else if (m.includes("3-flash") || m.includes("3.0-flash")) score += 2550;
    else if (m.includes("2.0-flash-lite")) score += 2400;
    else if (m.includes("flash-lite-latest")) score += 2300;
    else if (/gemini-[4-9](?:\.\d+)?/.test(m)) score += 2200;
    else if (m.includes("2.0-flash")) score += 2000;
    else if (m.includes("2.5-flash")) score += 1900;
    else if (m.includes("flash-latest")) score += 1800;
    else if (m.includes("gemma-4-31b")) score += 1700;
    else if (m.includes("gemma-4-26b")) score += 1650;
    else if (m.includes("gemma-4")) score += 1600;
    else if (m.includes("gemma-3-27b")) score += 1500;
    else if (m.includes("gemma-3-12b")) score += 1400;
    else if (m.includes("flash")) score += 1000;
    return score;
  }

  async function discoverGeminiModels(apiKey) {
    const cleanKey = (apiKey || "").trim();
    if (!cleanKey) return [...FALLBACK_GEMINI_MODELS];
    if (discoveredGeminiModelsByKey.has(cleanKey)) {
      return discoveredGeminiModelsByKey.get(cleanKey);
    }
    if (inFlightGeminiDiscovery.has(cleanKey)) {
      return inFlightGeminiDiscovery.get(cleanKey);
    }
    const promise = (async () => {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${cleanKey}`;
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) return [...FALLBACK_GEMINI_MODELS];
        const data = await res.json();
        const list = (data?.models || [])
          .filter((m) => {
            if (!m) return false;
            if (
              Array.isArray(m.supportedGenerationMethods) &&
              !m.supportedGenerationMethods.includes("generateContent")
            ) {
              return false;
            }
            return true;
          })
          .map((m) => (m.name || "").replace(/^models\//, ""))
          .filter((id) => id && scoreGeminiModel(id) > 0)
          .sort((a, b) => scoreGeminiModel(b) - scoreGeminiModel(a));
        const finalModels = list.length ? list : [...FALLBACK_GEMINI_MODELS];
        discoveredGeminiModelsByKey.set(cleanKey, finalModels);
        return finalModels;
      } catch {
        return [...FALLBACK_GEMINI_MODELS];
      } finally {
        inFlightGeminiDiscovery.delete(cleanKey);
      }
    })();
    inFlightGeminiDiscovery.set(cleanKey, promise);
    return promise;
  }

  async function callGeminiEndpoint({ model, apiKey, body, timeoutMs = 6000 }) {
    const cleanKey = (apiKey || "").trim();
    const developerEp = {
      type: "developer",
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${cleanKey}`
    };
    const vertexEp = {
      type: "vertex",
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${cleanKey}`
    };

    let endpoints;
    if (cleanKey.startsWith("AIza")) {
      endpoints = [developerEp];
    } else if (cleanKey.startsWith("AQ.")) {
      endpoints =
        workingEndpointByKey.get(cleanKey) === "developer"
          ? [developerEp, vertexEp]
          : [vertexEp, developerEp];
    } else if (workingEndpointByKey.get(cleanKey) === "developer") {
      endpoints = [developerEp, vertexEp];
    } else if (workingEndpointByKey.get(cleanKey) === "vertex") {
      endpoints = [vertexEp, developerEp];
    } else {
      endpoints = [developerEp, vertexEp];
    }

    const isTransientNetErr = (e) => {
      if (!e || e.status) return false;
      const m = String(e.message || "");
      return e instanceof TypeError || /failed to fetch|networkerror|load failed|fetch failed|err_http2|err_connection|socket|network request failed/i.test(m);
    };

    let lastError = null;
    let quotaError = null;
    let billingError = null;
    for (const ep of endpoints) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          const res = await fetch(ep.url, {
            method: "POST",
            cache: "no-store",
            signal: ctrl.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...body,
              safetySettings: GEMINI_SAFETY_SETTINGS
            })
          });
          clearTimeout(timer);
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            const errMsg = errData?.error?.message || `Gemini HTTP ${res.status}`;
            const err = new Error(errMsg);
            err.status = res.status;
            err.isQuotaExceeded = res.status === 429 || /quota|resource_exhausted|rate_limit|exceeded your current quota/i.test(errMsg);
            err.isBillingRequired = /requires billing|billing to be enabled|BILLING_DISABLED/i.test(errMsg);
            throw err;
          }
          workingEndpointByKey.set(cleanKey, ep.type);
          const data = await res.json();
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const nonThoughtText = parts
            .filter((p) => !p?.thought && typeof p?.text === "string")
            .map((p) => p.text)
            .join("");
          const text =
            nonThoughtText ||
            (!parts[0]?.thought && typeof parts[0]?.text === "string" ? parts[0].text : "") ||
            "";
          return text.trim();
        } catch (err) {
          clearTimeout(timer);
          if (isTransientNetErr(err)) {
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, attempt === 0 ? 350 : 900));
              continue;
            }
            const nErr = new Error("Mạng tạm gián đoạn khi kết nối Gemini (Failed to fetch)");
            nErr.isNetworkError = true;
            nErr.isTransientNetwork = true;
            lastError = nErr;
            break;
          }
          if (err && !err.status && (err.name === "AbortError" || /aborted|timed?\s*out/i.test(String(err.message || "")))) {
            err.isTimeout = true;
          }
          if (err?.isQuotaExceeded && !quotaError) quotaError = err;
          if (err?.isBillingRequired && !billingError) billingError = err;
          lastError = err;
          break;
        }
      }
    }
    throw quotaError || billingError || lastError || new Error("Gemini API call failed.");
  }

  async function translateWithGeminiAuto({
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
          systemPrompt: `You are an elite subtitle translator. Target language: ${targetLang}.`,
          userPrompt: Array.isArray(texts) && texts.length ? texts.map((t, i) => `[[${i + 1}]] ${t}`).join("\n") : (text || ""),
          isBatch: Array.isArray(texts) && texts.length > 0
        };

    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);
    const candidates = await discoverGeminiModels(apiKey);
    const ordered = [];
    const stickyModel = lastWorkingModelByKey.get(apiKey);
    if (preferredModel && preferredModel !== "auto" && candidates.includes(preferredModel) && !excludedSet.has(preferredModel)) {
      ordered.push(preferredModel);
    } else if (stickyModel && candidates.includes(stickyModel) && !excludedSet.has(stickyModel) && !isModelInCooldown(apiKey, stickyModel)) {
      ordered.push(stickyModel);
    }
    for (const m of candidates) {
      if (!ordered.includes(m) && !excludedSet.has(m)) ordered.push(m);
    }

    const baseContents = [
      ...history.slice(-6).map((h) => [
        { role: "user", parts: [{ text: h.src }] },
        { role: "model", parts: [{ text: h.vi }] }
      ]).flat(),
      { role: "user", parts: [{ text: userPrompt }] }
    ];

    const generationConfig = {
      temperature: 0.2,
      maxOutputTokens: isBatch ? 1536 : 320
    };
    const timeoutMs = isBatch ? 8000 : 4200;

    const cleanFn = root.VieStorage?.cleanTranslatedOutput || ((s) => (s || "").trim());
    const parseBatchFn =
      root.VieStorage?.parseBatchTranslations ||
      ((raw) => raw.split("\n").map((l) => l.replace(/^\d+[\.\)]\s*/, "").trim()).filter(Boolean));

    const MAX_SLOW_FAILURES = 2;
    let slowFailures = 0;
    let lastErr = null;
    let quotaErr = null;
    let billingErr = null;
    const exhaustedModels = [];
    const initialModel =
      (preferredModel && preferredModel !== "auto" ? preferredModel : stickyModel) || ordered[0] || "";
    for (const m of ordered) {
      if (isModelInCooldown(apiKey, m)) continue;

      const isGemma = m.toLowerCase().startsWith("gemma");
      const modelGenConfig = { ...generationConfig };
      if (!isGemma && /gemini-(?:2\.[5-9]|[3-9])/i.test(m)) {
        modelGenConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      let reqBody;
      if (isGemma) {
        const gemmaContents = baseContents.map((item, idx) => {
          if (idx !== 0) return item;
          const origTxt = item?.parts?.[0]?.text || "";
          return {
            role: item.role || "user",
            parts: [{ text: `${systemPrompt}\n\n${origTxt}` }]
          };
        });
        reqBody = { contents: gemmaContents, generationConfig: modelGenConfig };
      } else {
        reqBody = {
          contents: baseContents,
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: modelGenConfig
        };
      }

      try {
        const out = await callGeminiEndpoint({ model: m, apiKey, body: reqBody, timeoutMs });
        if (!out || looksLikeRefusal(out)) {
          throw new Error("Gemini returned empty or refused output.");
        }
        lastWorkingModelByKey.set(apiKey, m);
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
        if (lastWorkingModelByKey.get(apiKey) === m) {
          lastWorkingModelByKey.delete(apiKey);
        }
        if (isBillingRequiredError(err) && !billingErr) billingErr = err;
        if (isInvalidKeyError(err)) {
          break;
        }
        const isQuotaOrBilling =
          err.isQuotaExceeded ||
          isBillingRequiredError(err) ||
          err.status === 429 ||
          /quota|resource_exhausted|429/i.test(err.message || "");
        if (isQuotaOrBilling && !quotaErr) quotaErr = err;
        if ((isQuotaOrBilling || err.status === 503) && !isUnavailableModelError(err)) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        markModelCooldown(apiKey, m, computeGeminiCooldownMs(err));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= MAX_SLOW_FAILURES) break;
        }
      }
    }
    const anyHealthyLeft = ordered.some((m) => !isModelInCooldown(apiKey, m));
    if (billingErr || quotaErr || lastErr) {
      const outErr = billingErr || quotaErr || lastErr;
      if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
      if (!anyHealthyLeft && !isInvalidKeyError(outErr)) {
        outErr.allModelsCoolingDown = true;
        outErr.shortestCooldownMs = getShortestModelCooldownMs(apiKey);
      } else if (anyHealthyLeft && !isInvalidKeyError(outErr) && !isBillingRequiredError(outErr)) {
        outErr.hasHealthyModelsRemaining = true;
      }
      throw outErr;
    }
    const cd = new Error("All Gemini models are cooling down (quota).");
    cd.isQuotaExceeded = true;
    cd.allModelsCoolingDown = true;
    cd.shortestCooldownMs = getShortestModelCooldownMs(apiKey);
    if (exhaustedModels.length) cd.exhaustedModels = exhaustedModels;
    throw cd;
  }

  function isAiMetaOrPromptLeak(text) {
    if (!text) return false;
    if (root.VieStorage?.isAiMetaOrPromptLeak) {
      return root.VieStorage.isAiMetaOrPromptLeak(text);
    }
    const s = String(text).trim();
    const lower = s.toLowerCase();
    return (
      lower.includes("listen to this audio") ||
      lower.includes("transcribe the spoken speech") ||
      lower.includes("format json") ||
      /^(?:tôi đang dịch|đang dịch\b|dưới đây là bản dịch)/i.test(s)
    );
  }

  function sanitizeAudioText(t) {
    if (!t || isAiMetaOrPromptLeak(t)) return "";
    return (t || "")
      .replace(/^(?:\*{1,2})?(?:ORIG(?:INAL)?|GỐC|TRANS(?:LATION)?|DỊCH)\s*:\s*(?:\*{1,2})?/i, "")
      .replace(/^(?:ORIG|GỐC|ORIGINAL)\b[:\s-]*/i, "")
      .replace(/^(?:Tôi đang dịch|Đang dịch|Dưới đây là bản dịch)\s*[:\s-]*/i, "")
      .trim();
  }

  async function transcribeAndTranslateWithGeminiAudio({ audioBase64, mimeType, geminiKey, targetLang = "vi" }) {
    const candidates = await discoverGeminiModels(geminiKey);
    const body = {
      systemInstruction: {
        parts: [
          {
            text: `You are an accurate live speech captioner and translator. Listen to the audio clip, transcribe the exact spoken words into 'orig', and translate them into ${targetLang} into 'vi'. Never output prompt instructions, meta commentary, or disclaimers. If there is no clear speech (silence, music, noise), return {"orig":"","vi":""}. Return JSON ONLY: {"orig": "...", "vi": "..."}`
          }
        ]
      },
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "audio/webm",
                data: audioBase64
              }
            },
            {
              text: `Transcribe and translate to ${targetLang}. JSON format: {"orig": "...", "vi": "..."}`
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 256,
        responseMimeType: "application/json"
      }
    };

    let lastErr = null;
    let billingErr = null;
    for (const m of candidates) {
      if (isModelInCooldown(geminiKey, m)) continue;
      try {
        const raw = await callGeminiEndpoint({ model: m, apiKey: geminiKey, body, timeoutMs: 6000 });
        let parsed = null;
        try {
          parsed = JSON.parse(raw);
        } catch {
          const matchOrig = raw.match(/(?:orig|gốc)\s*["':]\s*([^"\n\r}]+)/i);
          const matchVi = raw.match(/(?:vi|trans|dịch)\s*["':]\s*([^"\n\r}]+)/i);
          if (matchOrig || matchVi) {
            parsed = { orig: matchOrig ? matchOrig[1] : "", vi: matchVi ? matchVi[1] : "" };
          }
        }
        if (parsed) {
          let orig = sanitizeAudioText(parsed.orig || "");
          let vi = sanitizeAudioText(parsed.vi || "");
          if (isAiMetaOrPromptLeak(orig) || isAiMetaOrPromptLeak(vi)) {
            continue;
          }
          const gtxFn = self.VieGTX?.translate || self.VieGtx?.translateWithGoogleFree;
          if (orig && !vi && gtxFn) {
            try {
              vi = await gtxFn(orig, targetLang);
              if (isAiMetaOrPromptLeak(vi)) vi = "";
            } catch {
              vi = orig;
            }
          }
          if (vi || orig) {
            return { orig, vi: sanitizeAudioText(vi) };
          }
        }
      } catch (err) {
        lastErr = err;
        if (isBillingRequiredError(err) && !billingErr) billingErr = err;
        if (isInvalidKeyError(err)) break;
        markModelCooldown(geminiKey, m, computeGeminiCooldownMs(err));
      }
    }
    const surfErr = billingErr || lastErr;
    if (
      surfErr &&
      (isBillingRequiredError(surfErr) ||
        isInvalidKeyError(surfErr) ||
        surfErr.isQuotaExceeded ||
        surfErr.status >= 400 ||
        /quota|resource_exhausted|429/i.test(surfErr.message || ""))
    ) {
      throw surfErr;
    }
    return { orig: "", vi: "" };
  }

  async function transcribeSegmentsWithGeminiAudio({ audioBase64, mimeType, geminiKey, targetLang = "vi" }) {
    if (!audioBase64) return { segments: [] };
    const cleanMime = String(mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
    const candidates = orderGeminiCandidates(await discoverGeminiModels(geminiKey), geminiKey);
    const sysText = `You are an accurate speech-to-subtitle transcriber and translator. Listen to the entire audio/video clip, split spoken dialogue into natural timed subtitle segments, transcribe the exact spoken words into 'orig', and translate them naturally into ${targetLang} into 'vi'. Timestamps ('start' and 'end') must be numbers in seconds relative to the start of this clip. Never output prompt instructions, meta commentary, or disclaimers. If there is no clear speech (silence, music only, noise), return {"segments":[]}. Return JSON ONLY: {"segments":[{"start":0,"end":2.5,"orig":"...","vi":"..."}]}`;
    const userText = `Transcribe and translate all spoken segments with timestamps (in seconds) to ${targetLang}. Return JSON ONLY: {"segments":[{"start":0,"end":2.5,"orig":"...","vi":"..."}]}`;

    let lastErr = null;
    let billingErr = null;
    for (const m of candidates) {
      if (isModelInCooldown(geminiKey, m)) continue;
      const isGemma = String(m || "").toLowerCase().startsWith("gemma");
      if (isGemma) continue;

      const genConfig = {
        temperature: 0.1,
        maxOutputTokens: 4096,
        responseMimeType: "application/json"
      };
      if (/gemini-(?:2\.[5-9]|[3-9])/i.test(m)) {
        genConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      const body = {
        systemInstruction: { parts: [{ text: sysText }] },
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType: cleanMime, data: audioBase64 } },
              { text: userText }
            ]
          }
        ],
        generationConfig: genConfig
      };

      try {
        const raw = await callGeminiEndpoint({ model: m, apiKey: geminiKey, body, timeoutMs: 25000 });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(String(raw || "").replace(/```json|```/g, "").trim());
        if (!parsed || !Array.isArray(parsed.segments)) {
          throw new Error("Gemini segments JSON invalid.");
        }
        const segments = [];
        for (const seg of parsed.segments) {
          if (!seg || typeof seg !== "object") continue;
          const rawOrig = String(seg.orig || seg.text || "").trim();
          const rawVi = String(seg.vi || "").trim();
          if (isAiMetaOrPromptLeak(rawOrig) || isAiMetaOrPromptLeak(rawVi)) continue;
          const orig = sanitizeAudioText(rawOrig);
          const vi = sanitizeAudioText(rawVi);
          if (!orig && !vi) continue;
          const start = Number.isFinite(Number(seg.start)) ? Math.max(0, Number(seg.start)) : 0;
          const rawEnd = Number.isFinite(Number(seg.end)) ? Number(seg.end) : start + 3;
          const end = Math.max(start + 0.5, rawEnd);
          segments.push({ start, end, orig, vi });
        }
        lastWorkingModelByKey.set(geminiKey, m);
        return { segments };
      } catch (err) {
        lastErr = err;
        if (lastWorkingModelByKey.get(geminiKey) === m) {
          lastWorkingModelByKey.delete(geminiKey);
        }
        if (isBillingRequiredError(err) && !billingErr) billingErr = err;
        if (isInvalidKeyError(err)) break;
        markModelCooldown(geminiKey, m, computeGeminiCooldownMs(err));
      }
    }
    if (billingErr || lastErr) throw billingErr || lastErr;
    return { segments: [] };
  }

  async function lookupWordWithGemini(word, sentence, apiKey, targetLang = "vi") {
    const prompt = root.VieStorage?.buildLookupPrompt
      ? root.VieStorage.buildLookupPrompt(word, sentence, targetLang)
      : `Phân tích từ vựng '${word}' trong ngữ cảnh câu: "${sentence}". Trả về JSON hợp lệ.`;

    const candidates = await discoverGeminiModels(apiKey);
    const ordered = [];
    const sticky = lastWorkingModelByKey.get(apiKey);
    if (sticky && candidates.includes(sticky) && !isModelInCooldown(apiKey, sticky)) {
      ordered.push(sticky);
    }
    for (const m of candidates) {
      if (!ordered.includes(m)) ordered.push(m);
    }

    for (const m of ordered) {
      if (isModelInCooldown(apiKey, m)) continue;
      const isGemma = m.toLowerCase().startsWith("gemma");
      const genConfig = {
        temperature: 0.2,
        maxOutputTokens: 1600
      };
      if (!isGemma) {
        genConfig.responseMimeType = "application/json";
        if (/gemini-(?:2\.[5-9]|[3-9])/i.test(m)) {
          genConfig.thinkingConfig = { thinkingBudget: 0 };
        }
      }
      const body = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: genConfig
      };

      try {
        const raw = await callGeminiEndpoint({ model: m, apiKey, body, timeoutMs: 9500 });
        let parsed = root.VieStorage?.parseJsonSafe ? root.VieStorage.parseJsonSafe(raw) : null;
        if (!parsed) {
          const clean = String(raw).replace(/```json|```/g, "").trim();
          const mm = clean.match(/"meaning"\s*:\s*"([^"]+)"/);
          if (!mm) throw new Error("bad json");
          const pm = clean.match(/"pos"\s*:\s*"([^"]+)"/);
          parsed = { word, meaning: mm[1], pos: pm ? pm[1] : "" };
        }
        lastWorkingModelByKey.set(apiKey, m);
        const out = { ok: true, ...parsed, provider: "gemini", modelUsed: m };
        return root.VieStorage?.normalizeLookupResult
          ? root.VieStorage.normalizeLookupResult(out, word, sentence)
          : out;
      } catch (err) {
        if (isInvalidKeyError(err)) break;
        if (!/bad json|JSON/i.test(String(err && err.message))) {
          markModelCooldown(apiKey, m, computeGeminiCooldownMs(err));
        }
      }
    }
    throw new Error("Không thể tra từ lúc này.");
  }

  async function explainSceneWithGemini({ sentence, vi, focusWord, apiKey, targetLang = "vi" }) {
    const prompt = root.VieStorage?.buildExplainScenePrompt
      ? root.VieStorage.buildExplainScenePrompt(sentence, vi, focusWord, targetLang)
      : `Phân tích phụ đề: "${sentence}" -> "${vi}". Trả về JSON hợp lệ.`;

    const candidates = await discoverGeminiModels(apiKey);
    const ordered = [];
    const sticky = lastWorkingModelByKey.get(apiKey);
    if (sticky && candidates.includes(sticky) && !isModelInCooldown(apiKey, sticky)) {
      ordered.push(sticky);
    }
    for (const m of candidates) {
      if (!ordered.includes(m)) ordered.push(m);
    }

    for (const m of ordered) {
      if (isModelInCooldown(apiKey, m)) continue;
      const isGemma = m.toLowerCase().startsWith("gemma");
      const genConfig = {
        temperature: 0.2,
        maxOutputTokens: 900
      };
      if (!isGemma) {
        genConfig.responseMimeType = "application/json";
        if (/gemini-(?:2\.[5-9]|[3-9])/i.test(m)) {
          genConfig.thinkingConfig = { thinkingBudget: 0 };
        }
      }
      const body = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: genConfig
      };

      try {
        const raw = await callGeminiEndpoint({ model: m, apiKey, body, timeoutMs: 8000 });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(raw.replace(/```json|```/g, "").trim());
        if (!parsed) throw new Error("bad json");
        lastWorkingModelByKey.set(apiKey, m);
        return { ok: true, ...parsed, provider: "gemini", modelUsed: m };
      } catch (err) {
        if (isInvalidKeyError(err)) break;
        markModelCooldown(apiKey, m, computeGeminiCooldownMs(err));
      }
    }
    throw new Error("Không thể phân tích ngữ cảnh lúc này.");
  }

  function sanitizeMangaRegions(rawRegions) {
    if (!Array.isArray(rawRegions)) return [];

    // First pass: extract raw numeric boxes from {x,y,w,h}, box_2d [ymin,xmin,ymax,xmax], or bbox
    const extracted = rawRegions
      .map((r) => {
        if (!r || typeof r !== "object") return null;
        const text = String(r.text || r.orig || "").trim();
        if (!text) return null;

        let rx, ry, rw, rh;
        let fromBox2d = false;
        if (Array.isArray(r.box_2d) && r.box_2d.length === 4) {
          const [ymin, xmin, ymax, xmax] = r.box_2d.map(Number);
          if ([ymin, xmin, ymax, xmax].every(Number.isFinite)) {
            rx = xmin / 10;
            ry = ymin / 10;
            rw = Math.max(1.5, (xmax - xmin) / 10);
            rh = Math.max(1.5, (ymax - ymin) / 10);
            fromBox2d = true;
          }
        } else if (Array.isArray(r.bbox) && r.bbox.length === 4) {
          const [x1, y1, x2, y2] = r.bbox.map(Number);
          if ([x1, y1, x2, y2].every(Number.isFinite)) {
            rx = x1;
            ry = y1;
            rw = x2 > x1 ? x2 - x1 : x2;
            rh = y2 > y1 ? y2 - y1 : y2;
          }
        }
        if (rx === undefined) {
          rx = Number(r.x);
          ry = Number(r.y);
          rw = Number(r.w);
          rh = Number(r.h);
        }
        return { r, text, rx: Number.isFinite(rx) ? rx : 0, ry: Number.isFinite(ry) ? ry : 0, rw: Number.isFinite(rw) ? rw : 10, rh: Number.isFinite(rh) ? rh : 6, fromBox2d };
      })
      .filter(Boolean);

    if (!extracted.length) return [];

    // Auto-detect coordinate scale for non-box_2d outputs (0..1000 or 0..1)
    const nonBox2d = extracted.filter((e) => !e.fromBox2d);
    let scaleMult = 1;
    if (nonBox2d.length > 0) {
      const vals = nonBox2d.flatMap((e) => [e.rx, e.ry, e.rw, e.rh]).filter((v) => Number.isFinite(v));
      const maxVal = Math.max(...vals);
      const minVal = Math.min(...vals);
      const anyLargeDim = nonBox2d.some((e) => e.rw > 100 || e.rh > 100 || e.ry > 105);
      // Treat as 0..1000 scale only when genuinely >150 or multiple dimensions exceed 100 (preserving single out-of-bounds % clamping)
      if (maxVal > 150 || (maxVal > 105 && anyLargeDim)) {
        scaleMult = 0.1;
      } else if (minVal >= 0 && maxVal <= 1.05 && vals.some((v) => v > 0 && v < 1)) {
        scaleMult = 100;
      }
    }

    return extracted
      .map(({ r, text, rx, ry, rw, rh, fromBox2d }) => {
        const mult = fromBox2d ? 1 : scaleMult;
        const x = Math.max(0, Math.min(99, rx * mult));
        const y = Math.max(0, Math.min(99, ry * mult));
        const w = Math.max(1.5, Math.min(100 - x, rw * mult || 10));
        const h = Math.max(1.5, Math.min(100 - y, rh * mult || 6));
        const type = /^(dialogue|thought|sfx|narration)$/i.test(String(r.type || ""))
          ? String(r.type).toLowerCase()
          : r.kind === "sfx"
          ? "sfx"
          : r.kind === "caption"
          ? "narration"
          : "dialogue";
        const font = /^(normal|italic|bold|brush)$/i.test(String(r.font || ""))
          ? String(r.font).toLowerCase()
          : type === "thought"
          ? "italic"
          : type === "sfx"
          ? "brush"
          : "normal";
        return {
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          w: Number(w.toFixed(2)),
          h: Number(h.toFixed(2)),
          text,
          translation: String(r.translation || "").trim(),
          confidence: Math.max(0.1, Math.min(1, Number(r.confidence) || 0.88)),
          type,
          font,
          kind: r.kind || (type === "sfx" ? "sfx" : type === "narration" ? "caption" : "bubble"),
          bgTone: /^(light|dark|transparent)$/i.test(String(r.bgTone || "")) ? String(r.bgTone).toLowerCase() : "",
          shape: /^(oval|rect|cloud|spiky|open)$/i.test(String(r.shape || "")) ? String(r.shape).toLowerCase() : ""
        };
      })
      .filter(Boolean);
  }

  function buildMangaGenerationConfig(modelId, temperature = 0.1, maxOutputTokens = 4096) {
    const isGemma = String(modelId || "").toLowerCase().startsWith("gemma");
    const cfg = { temperature, maxOutputTokens };
    if (!isGemma) {
      cfg.responseMimeType = "application/json";
      if (/gemini-(?:2\.[5-9]|[3-9])/i.test(modelId || "")) {
        cfg.thinkingConfig = { thinkingBudget: 0 };
      }
    }
    return cfg;
  }

  function orderGeminiCandidates(candidates, apiKey, preferredModel = "auto") {
    const ordered = [];
    const sticky = lastWorkingModelByKey.get(apiKey);
    if (
      preferredModel &&
      preferredModel !== "auto" &&
      scoreGeminiModel(preferredModel) > 0 &&
      !isModelInCooldown(apiKey, preferredModel)
    ) {
      ordered.push(preferredModel);
    } else if (sticky && candidates.includes(sticky) && !isModelInCooldown(apiKey, sticky)) {
      ordered.push(sticky);
    }
    for (const m of candidates) {
      if (!ordered.includes(m)) ordered.push(m);
    }
    return ordered;
  }

  async function translateMangaRegions({ imageBase64, mimeType = "image/jpeg", regions = [], previousLines = [], apiKey, preferredModel = "auto", excludeModels = null, targetLang = "vi", translationStyle = "natural", pronounStyle = "auto", seriesPronouns = "", glossary = [], seriesTitle = "", chapterLabel = "", pageTitle = "" }) {
    if (!imageBase64) throw new Error("Không có dữ liệu ảnh truyện.");
    const prompt = root.VieStorage?.buildMangaRefinePrompt
      ? root.VieStorage.buildMangaRefinePrompt({
          targetLang,
          seriesTitle,
          chapterLabel,
          pageTitle,
          regions,
          previousLines,
          glossary,
          translationStyle,
          pronounStyle,
          seriesPronouns
        })
      : `Dịch lời thoại manga sang ${targetLang} sát nguyên tác. Trả về JSON: {"regions":[{"index":0,"text":"...","type":"dialogue","font":"normal"}]}\n${JSON.stringify(regions)}`;
    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);
    const allCandidates = orderGeminiCandidates(await discoverGeminiModels(apiKey), apiKey, preferredModel);
    const candidates = allCandidates.filter((m) => !excludedSet.has(m));
    let lastErr = null;
    let quotaErr = null;
    let billingErr = null;
    let slowFailures = 0;
    const exhaustedModels = [];
    const initialModel = (preferredModel && preferredModel !== "auto" ? preferredModel : allCandidates[0]) || "";
    for (const m of candidates) {
      if (isModelInCooldown(apiKey, m)) continue;
      try {
        const body = {
          contents: [{ role: "user", parts: [
            { inlineData: { mimeType: mimeType || "image/jpeg", data: imageBase64 } },
            { text: prompt }
          ] }],
          generationConfig: buildMangaGenerationConfig(m, 0.15, 4096)
        };
        const raw = await callGeminiEndpoint({ model: m, apiKey, body, timeoutMs: 26000 });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(raw.replace(/```json|```/g, "").trim());
        if (!parsed || !Array.isArray(parsed.regions)) throw new Error("Manga translation JSON invalid.");
        lastWorkingModelByKey.set(apiKey, m);
        const switchedFromModel =
          initialModel && initialModel !== m && (exhaustedModels.length > 0 || isModelInCooldown(apiKey, initialModel) || excludedSet.has(initialModel))
            ? initialModel
            : "";
        return { ok: true, regions: parsed.regions, modelUsed: m, switchedFromModel, exhaustedModels };
      } catch (err) {
        lastErr = err;
        if (lastWorkingModelByKey.get(apiKey) === m) {
          lastWorkingModelByKey.delete(apiKey);
        }
        if (isBillingRequiredError(err) && !billingErr) billingErr = err;
        if (isInvalidKeyError(err)) break;
        const isQuotaOrBilling =
          err.isQuotaExceeded ||
          isBillingRequiredError(err) ||
          err.status === 429 ||
          /quota|resource_exhausted|429/i.test(err.message || "");
        if (isQuotaOrBilling && !quotaErr) quotaErr = err;
        if ((isQuotaOrBilling || err.status === 503) && !isUnavailableModelError(err)) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        markModelCooldown(apiKey, m, computeGeminiCooldownMs(err));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= 2) break;
        }
      }
    }
    const anyHealthyLeft = candidates.some((m) => !isModelInCooldown(apiKey, m));
    const outErr = billingErr || quotaErr || lastErr || new Error("Không thể dịch manga bằng Gemini.");
    if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
    if (!anyHealthyLeft && !isInvalidKeyError(outErr)) {
      outErr.allModelsCoolingDown = true;
      outErr.shortestCooldownMs = getShortestModelCooldownMs(apiKey);
    } else if (anyHealthyLeft && !isInvalidKeyError(outErr) && !isBillingRequiredError(outErr)) {
      outErr.hasHealthyModelsRemaining = true;
    }
    throw outErr;
  }

  async function scanMangaPage({ imageBase64, mimeType = "image/jpeg", apiKey, preferredModel = "auto", excludeModels = null, targetLang = "vi", previousLines = [], glossary = [], translationStyle = "natural", pronounStyle = "auto", seriesPronouns = "", seriesTitle = "", chapterLabel = "", pageTitle = "" }) {
    if (!imageBase64) throw new Error("Không có dữ liệu ảnh truyện.");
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
      : `Analyze this comic page and return ONLY JSON {"language":"ja","readingOrder":"rtl","regions":[{"x":0,"y":0,"w":100,"h":100,"text":"","translation":"","confidence":0.9,"type":"dialogue","font":"normal","kind":"bubble","bgTone":"light","shape":"oval"}]}`;
    const excludedSet = excludeModels instanceof Set
      ? excludeModels
      : new Set(Array.isArray(excludeModels) ? excludeModels : []);
    const allCandidates = orderGeminiCandidates(await discoverGeminiModels(apiKey), apiKey, preferredModel);
    const candidates = allCandidates.filter((m) => !excludedSet.has(m));
    let lastErr = null;
    let quotaErr = null;
    let billingErr = null;
    let slowFailures = 0;
    const exhaustedModels = [];
    const initialModel = (preferredModel && preferredModel !== "auto" ? preferredModel : allCandidates[0]) || "";
    for (const m of candidates) {
      if (isModelInCooldown(apiKey, m)) continue;
      try {
        const body = {
          contents: [{ role: "user", parts: [
            { inlineData: { mimeType: mimeType || "image/jpeg", data: imageBase64 } },
            { text: prompt }
          ] }],
          generationConfig: buildMangaGenerationConfig(m, 0.08, 4096)
        };
        const raw = await callGeminiEndpoint({ model: m, apiKey, body, timeoutMs: 28000 });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(raw.replace(/```json|```/g, "").trim());
        if (!parsed || !Array.isArray(parsed.regions)) throw new Error("OCR JSON không hợp lệ.");
        lastWorkingModelByKey.set(apiKey, m);
        const switchedFromModel =
          initialModel && initialModel !== m && (exhaustedModels.length > 0 || isModelInCooldown(apiKey, initialModel) || excludedSet.has(initialModel))
            ? initialModel
            : "";
        return {
          ok: true,
          ...parsed,
          readingOrder: parsed.readingOrder === "rtl" ? "rtl" : parsed.readingOrder === "ltr" ? "ltr" : (/^(ja|zh)/i.test(parsed.language || "") ? "rtl" : "ltr"),
          regions: sanitizeMangaRegions(parsed.regions),
          modelUsed: m,
          switchedFromModel,
          exhaustedModels
        };
      } catch (err) {
        lastErr = err;
        if (lastWorkingModelByKey.get(apiKey) === m) {
          lastWorkingModelByKey.delete(apiKey);
        }
        if (isBillingRequiredError(err) && !billingErr) billingErr = err;
        if (isInvalidKeyError(err)) break;
        const isQuota =
          err.isQuotaExceeded ||
          isBillingRequiredError(err) ||
          err.status === 429 ||
          /quota|resource_exhausted|429/i.test(err.message || "");
        if (isQuota && !quotaErr) quotaErr = err;
        if ((isQuota || err.status === 503) && !isUnavailableModelError(err)) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        markModelCooldown(apiKey, m, computeGeminiCooldownMs(err));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= 2) break;
        }
      }
    }
    const anyHealthyLeft = candidates.some((m) => !isModelInCooldown(apiKey, m));
    const outErr = billingErr || quotaErr || lastErr || new Error("Không thể OCR trang truyện lúc này.");
    if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
    if (!anyHealthyLeft && !isInvalidKeyError(outErr)) {
      outErr.allModelsCoolingDown = true;
      outErr.shortestCooldownMs = getShortestModelCooldownMs(apiKey);
    } else if (anyHealthyLeft && !isInvalidKeyError(outErr) && !isBillingRequiredError(outErr)) {
      outErr.hasHealthyModelsRemaining = true;
    }
    throw outErr;
  }

  async function scanAndTranslateVisualText({ imageBase64, mimeType = "image/jpeg", apiKey, videoTitle = "", targetLang = "vi" }) {
    if (!imageBase64) throw new Error("Không có dữ liệu ảnh để quét chữ.");
    const prompt = `Bạn là trợ lý dịch thuật điện ảnh & bối cảnh thị giác chuyên nghiệp.
Hãy quan sát thật kỹ khung hình video này${videoTitle ? ` (thuộc video: "${videoTitle}")` : ""}:
1. Phát hiện và đọc toàn bộ chữ, biển báo, biển hiệu, tin nhắn điện thoại, thư từ, tài liệu, mốc thời gian, báo chí, nhãn hiệu hoặc dòng chữ chạy trên màn hình (On-Screen Visual Text / OCR).
2. Dịch sang tiếng Việt sát nghĩa, tự nhiên và giải thích đa hướng bối cảnh phim (ví dụ: đây là biển báo gì, tin nhắn từ ai, địa điểm/thời gian nào, ẩn ý gì trong phân cảnh phim).

Nếu trên màn hình KHÔNG CÓ chữ nào đáng kể (chỉ có phong cảnh/mặt người mà không có chữ):
Trả về JSON duy nhất: {"hasText": false}

Nếu CÓ chữ trên màn hình:
Trả về JSON duy nhất (không bọc code block markdown):
{
  "hasText": true,
  "orig": "văn bản gốc tiếng nước ngoài tìm thấy trên khung hình",
  "vi": "bản dịch tiếng Việt sát nghĩa và tự nhiên",
  "sceneType": "Biển hiệu / Tin nhắn điện thoại / Mốc thời gian / Tài liệu / Bối cảnh phim",
  "nuance": "giải thích ngắn gọn ý nghĩa bối cảnh của đoạn chữ này đối với tình tiết câu chuyện"
}`;

    const candidates = orderGeminiCandidates(await discoverGeminiModels(apiKey), apiKey);
    let lastErr = null;
    let quotaErr = null;
    let billingErr = null;
    let slowFailures = 0;
    const exhaustedModels = [];
    for (const m of candidates) {
      if (isModelInCooldown(apiKey, m)) continue;
      try {
        const body = {
          contents: [
            {
              role: "user",
              parts: [
                {
                  inlineData: {
                    mimeType: mimeType || "image/jpeg",
                    data: imageBase64
                  }
                },
                { text: prompt }
              ]
            }
          ],
          generationConfig: buildMangaGenerationConfig(m, 0.1, 1400)
        };
        const raw = await callGeminiEndpoint({ model: m, apiKey, body, timeoutMs: 9000 });
        const parsed = root.VieStorage?.parseJsonSafe
          ? root.VieStorage.parseJsonSafe(raw)
          : JSON.parse(raw.replace(/```json|```/g, "").trim());
        if (!parsed) throw new Error("Visual OCR JSON invalid.");
        lastWorkingModelByKey.set(apiKey, m);
        return { ok: true, ...parsed, modelUsed: m, exhaustedModels };
      } catch (err) {
        lastErr = err;
        if (isBillingRequiredError(err) && !billingErr) billingErr = err;
        if (isInvalidKeyError(err)) break;
        const isQuota =
          err.isQuotaExceeded ||
          isBillingRequiredError(err) ||
          err.status === 429 ||
          /quota|resource_exhausted|429/i.test(err.message || "");
        if (isQuota && !quotaErr) quotaErr = err;
        if ((isQuota || err.status === 503) && !isUnavailableModelError(err)) {
          if (!exhaustedModels.includes(m)) exhaustedModels.push(m);
        }
        markModelCooldown(apiKey, m, computeGeminiCooldownMs(err));
        if (err?.isNetworkError || err?.isTransientNetwork || err?.isTimeout || err?.name === "AbortError") {
          slowFailures++;
          if (slowFailures >= 2) break;
        }
      }
    }
    const anyHealthyLeft = candidates.some((m) => !isModelInCooldown(apiKey, m));
    const outErr = billingErr || quotaErr || lastErr || new Error("Không thể quét chữ trên màn hình lúc này.");
    if (exhaustedModels.length) outErr.exhaustedModels = exhaustedModels;
    if (!anyHealthyLeft && !isInvalidKeyError(outErr)) {
      outErr.allModelsCoolingDown = true;
      outErr.shortestCooldownMs = getShortestModelCooldownMs(apiKey);
    } else if (anyHealthyLeft && !isInvalidKeyError(outErr) && !isBillingRequiredError(outErr)) {
      outErr.hasHealthyModelsRemaining = true;
    }
    throw outErr;
  }

  root.VieGemini = {
    FALLBACK_GEMINI_MODELS,
    getCooldownStatus,
    resetCooldowns,
    hasHealthyModels,
    getShortestModelCooldownMs,
    computeGeminiCooldownMs,
    discoverGeminiModels,
    callGeminiEndpoint,
    translateWithGeminiAuto,
    transcribeAndTranslateWithGeminiAudio,
    transcribeSegmentsWithGeminiAudio,
    sanitizeMangaRegions,
    scanMangaPage,
    scanAndTranslateVisualText,
    lookupWordWithGemini,
    explainSceneWithGemini,
    translateMangaRegions,
    looksLikeRefusal,
    isBillingRequiredError,
    scoreGeminiModel,
    orderGeminiCandidates
  };
})(typeof self !== "undefined" ? self : this);

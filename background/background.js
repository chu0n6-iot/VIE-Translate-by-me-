/**
 * VIE-Translate — Translate Toad AI
 * background/background.js — Service worker coordinator: state, context menus & message routing
 */

importScripts(
  "/utils/storage.js",
  "/api/gemini.js",
  "/api/groq.js",
  "/api/ollama.js",
  "/api/openai.js",
  "/api/whisper.js",
  "/api/gtx.js",
  "/api/lyrics.js",
  "/api/updater.js"
);

const MAX_CACHE_SIZE = 2500;
const cache = new Map();
const inFlight = new Map();
const contextByTab = new Map();
const keyCooldown = new Map();

const engineStats = {
  totalTranslated: 0,
  cacheHits: 0,
  aiCalls: 0,
  gtxFallbacks: 0,
  keyRotations: 0,
  lastRotatedAt: 0,
  lastRotatedProvider: "",
  lastProvider: "",
  lastModel: "",
  startedAt: Date.now()
};

// Khôi phục cache & key cooldown từ storage khi Service Worker khởi động lại
let saveCacheTimer = null;
chrome.storage.local.get({ translationCache: [], vieKeyCooldowns: {} }, (stored) => {
  if (Array.isArray(stored.translationCache)) {
    for (const [k, v] of stored.translationCache) {
      if (k && v) cache.set(k, v);
    }
  }
  if (stored.vieKeyCooldowns && typeof stored.vieKeyCooldowns === "object") {
    const now = Date.now();
    for (const [k, until] of Object.entries(stored.vieKeyCooldowns)) {
      if (k && typeof until === "number" && until > now) {
        keyCooldown.set(k, until);
      }
    }
  }
});

function schedulePersistCache() {
  if (saveCacheTimer) return;
  saveCacheTimer = setTimeout(() => {
    saveCacheTimer = null;
    const entries = Array.from(cache.entries()).slice(-MAX_CACHE_SIZE);
    chrome.storage.local.set({ translationCache: entries });
  }, 2500);
}

function getCached(key) {
  if (!cache.has(key)) return null;
  const val = cache.get(key);
  cache.delete(key);
  cache.set(key, val);
  return val;
}

function setCached(key, val) {
  if (!val) return;
  if (cache.has(key)) cache.delete(key);
  else if (cache.size >= MAX_CACHE_SIZE) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(key, val);
  schedulePersistCache();
}

function detectVideoPersona(videoTitle) {
  const t = (videoTitle || "").toLowerCase();
  if (!t) return "general";
  if (/\b(game|gaming|gameplay|walkthrough|lets play|stream|twitch|minecraft|roblox|gta|pewdiepie|speedrun|esports|valorant|league of legends|vlog|challenge|prank|reaction)\b/i.test(t)) {
    return "gaming_vlog";
  }
  if (/\b(science|veritasium|kurzgesagt|ted|physics|chemistry|biology|math|history|documentary|explained|how it works|tutorial|coding|programming|developer|ai|machine learning|deep learning|tech|review|apple|google)\b/i.test(t)) {
    return "science_tech";
  }
  if (/\b(movie|film|trailer|scene|episode|clip|cinema|drama|netflix|series|acting|cast|season|full movie)\b/i.test(t)) {
    return "drama_movie";
  }
  if (/\b(official (music )?video|mv|m\/v|lyrics?|lyric video|official audio|visualizer|ost|soundtrack|song|acoustic|karaoke|remix|cover|album|single)\b/i.test(t)) {
    return "music_lyrics";
  }
  if (/\b(podcast|interview|talkshow|conversation|dialogue|chat|discussion)\b/i.test(t)) {
    return "podcast_interview";
  }
  return "general";
}

const CJK_OR_THAI_TERM_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af\u0e00-\u0e7f]/;

function buildUnicodeTermRegex(term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (CJK_OR_THAI_TERM_RE.test(term)) {
    return new RegExp(escaped, "giu");
  }
  try {
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "giu");
  } catch {
    return new RegExp(`\\b${escaped}\\b`, "gi");
  }
}

function applyGlossaryOverrides(viText, glossary, srcText) {
  if (!viText || !Array.isArray(glossary) || !glossary.length || !srcText) return viText;
  const active = glossary
    .filter((item) => item && item.src && item.target && item.enabled !== false && item.src.trim() && item.target.trim())
    .map((item) => ({ src: item.src.trim(), target: item.target.trim() }))
    .sort((a, b) => b.src.length - a.src.length);
  if (!active.length) return viText;

  let result = viText;
  const lowerSrc = srcText.toLowerCase();
  for (const item of active) {
    if (lowerSrc.includes(item.src.toLowerCase())) {
      const regex = buildUnicodeTermRegex(item.src);
      result = result.replace(regex, item.target);
    }
  }
  return result;
}

function getTabContext(tabId, videoTitle) {
  if (!contextByTab.has(tabId)) {
    contextByTab.set(tabId, {
      videoTitle: videoTitle || "",
      persona: detectVideoPersona(videoTitle),
      lockedPronounPair: "",
      lockedFirstPerson: "",
      items: []
    });
  }
  const ctx = contextByTab.get(tabId);
  if (videoTitle && ctx.videoTitle !== videoTitle) {
    ctx.videoTitle = videoTitle;
    ctx.persona = detectVideoPersona(videoTitle);
    ctx.lockedPronounPair = "";
    ctx.lockedFirstPerson = "";
    ctx.items = [];
  }
  return ctx;
}

const COMPOUND_PRONOUN_STRIP_RE = /(?:một|tự|giật|rùng|vươn|chuyển|ẩn|nép|dấn|thân|bên|riêng|chính|thương|quên|liều|hòa|nhún|uốn|xoay|nghiêng|cúi|gồng|thu|trở|đẫm|lắc|bản\s+thân)\s+mình|mình\s+(?:mẩy|ên|đồng)|(?:vôi|bề|phận)\s+tôi|tôi\s+(?:luyện|đòi|tớ|mọi)/giu;
const UNICODE_MINH_RE = /(?<![\p{L}\p{N}_])(mình|tụi mình|chúng mình)(?![\p{L}\p{N}_])/iu;
const UNICODE_TOI_RE = /(?<![\p{L}\p{N}_])(tôi|chúng tôi)(?![\p{L}\p{N}_])/iu;
const UNICODE_KINSHIP_RE = /(?<![\p{L}\p{N}_])(anh|em|chị|cậu|tớ)(?![\p{L}\p{N}_])/iu;

function updateContextPronounLock(ctx, viText) {
  if (ctx.lockedPronounPair) return;
  const stripped = (viText || "").replace(COMPOUND_PRONOUN_STRIP_RE, " ");
  if (UNICODE_MINH_RE.test(stripped)) {
    ctx.lockedPronounPair = "mình – các bạn";
    ctx.lockedFirstPerson = "mình";
  } else if (UNICODE_TOI_RE.test(stripped)) {
    ctx.lockedPronounPair = "tôi – các bạn";
    ctx.lockedFirstPerson = "tôi";
  } else if (UNICODE_KINSHIP_RE.test(stripped)) {
    ctx.lockedPronounPair = "anh/chị – em (hoặc cậu – tớ)";
    ctx.lockedFirstPerson = "";
  }
}

function pushTabContext(tabId, videoTitle, src, vi) {
  const ctx = getTabContext(tabId, videoTitle);
  updateContextPronounLock(ctx, vi);
  ctx.items.push({ src, vi });
  if (ctx.items.length > 10) ctx.items.shift();
}

// Danh sách từ đứng trước/sau tạo thành từ ghép tiếng Việt với "mình" hoặc "tôi" (không được đổi nhầm)
const MINH_PREFIX_COMPOUNDS = /^(?:một|tự|giật|rùng|vươn|chuyển|ẩn|nép|dấn|thân|bên|riêng|chính|thương|quên|liều|hòa|nhún|uốn|xoay|nghiêng|cúi|gồng|thu|trở|đẫm|lắc|bản\s+thân)$/i;
const MINH_SUFFIX_COMPOUNDS = /^(?:mẩy|ên|đồng)$/i;
const TOI_PREFIX_COMPOUNDS = /^(?:vôi|bề|phận)$/i;
const TOI_SUFFIX_COMPOUNDS = /^(?:luyện|đòi|tớ|mọi)$/i;

function harmonizeVietnamesePronouns(viText, pronounStyle = "auto", lockedFirstPerson = "", persona = "") {
  if (!viText || typeof viText !== "string") return viText;
  if (viText.includes("\n")) {
    return viText
      .split("\n")
      .map((line) => harmonizeVietnamesePronouns(line, pronounStyle, lockedFirstPerson, persona))
      .join("\n");
  }

  // Trong phim kịch tính (drama_movie) hoặc chế độ anh_em có nhiều tuyến nhân vật khác nhau, không ép 1 đại từ bằng regex
  if (pronounStyle === "anh_em" || (pronounStyle === "auto" && persona === "drama_movie")) {
    return viText;
  }

  let targetFirst = "";
  if (pronounStyle === "minh_ban") targetFirst = "mình";
  else if (pronounStyle === "toi_ban") targetFirst = "tôi";
  else if (lockedFirstPerson === "mình" || lockedFirstPerson === "tôi") targetFirst = lockedFirstPerson;
  else return viText;

  const otherFirst = targetFirst === "mình" ? "tôi" : "mình";
  const regex = new RegExp(`(^|[\\s"“‘'(—–-])(${otherFirst})(?=([.,!?;:\\s"”’')!]|$))`, "gi");

  return viText.replace(regex, (match, prefix, word, _lookahead, offset, fullStr) => {
    const beforeSlice = fullStr.slice(0, offset + prefix.length).trim();
    const prevWords = beforeSlice.split(/\s+/);
    const prevWord = prevWords[prevWords.length - 1]?.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "") || "";

    const afterSlice = fullStr.slice(offset + match.length).trim();
    const nextWord = (afterSlice.split(/\s+/)[0] || "").replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");

    if (otherFirst === "mình") {
      if (MINH_PREFIX_COMPOUNDS.test(prevWord) || MINH_SUFFIX_COMPOUNDS.test(nextWord)) {
        return match;
      }
    } else if (otherFirst === "tôi") {
      if (TOI_PREFIX_COMPOUNDS.test(prevWord) || TOI_SUFFIX_COMPOUNDS.test(nextWord)) {
        return match;
      }
    }

    const isCap = /^[A-ZÀ-Ỹ]/.test(word);
    const replacement = isCap ? targetFirst.charAt(0).toUpperCase() + targetFirst.slice(1) : targetFirst;
    return `${prefix}${replacement}`;
  });
}

async function resolveSecondaryTranslation(cleanText, secondaryLang, targetLang) {
  if (!secondaryLang || secondaryLang === "orig" || secondaryLang === "none" || secondaryLang === targetLang) {
    return "";
  }
  const cachedSub2 = getCached(`sub2:${secondaryLang}:${cleanText}`);
  if (cachedSub2) return cachedSub2;
  try {
    const sub2 = await self.VieGTX.translate(cleanText, secondaryLang);
    if (sub2) setCached(`sub2:${secondaryLang}:${cleanText}`, sub2);
    return sub2;
  } catch {
    return "";
  }
}

const KEY_COOLDOWN_MS = 15 * 60 * 1000;
const KEY_LONG_COOLDOWN_MS = 60 * 60 * 1000;
const FREE_AI_COOLDOWN_MS = 45 * 1000;
let saveCooldownTimer = null;

function schedulePersistKeyCooldowns() {
  if (saveCooldownTimer) return;
  saveCooldownTimer = setTimeout(() => {
    saveCooldownTimer = null;
    try {
      const now = Date.now();
      const obj = {};
      for (const [k, until] of keyCooldown.entries()) {
        if (k && until > now) obj[k] = until;
        else keyCooldown.delete(k);
      }
      chrome.storage?.local?.set?.({ vieKeyCooldowns: obj });
    } catch {}
  }, 400);
}

const BILLING_REQUIRED_HELP =
  "🔑 Key Vertex AI (AQ....) thuộc Google Cloud Project chưa bật Billing (hoặc hết hạn dùng thử). Hãy lấy Key MIỄN PHÍ không cần thẻ tại aistudio.google.com/apikey (dạng AIza...) hoặc thêm Key Groq/OpenRouter/Cerebras miễn phí trong Popup!";

function isBillingError(err) {
  return !!(
    err &&
    (err.isBillingRequired ||
      /requires billing|billing to be enabled|BILLING_DISABLED/i.test(err.message || ""))
  );
}

function isQuotaError(err) {
  return !!(err && (err.isQuotaExceeded || err.status === 429 || err.status === 402 ||
    /quota|resource_exhausted|rate_limit|free_limit|exceeded your current quota|insufficient_quota|insufficient balance|payment required|credit limit|429|402/i.test(err.message || "")));
}

function isAuthError(err) {
  return !!(err && (err.isInvalidKey || err.status === 401 ||
    /api_key_invalid|api key not valid|api_key_expired|invalid_api_key|invalid api key|unauthorized|revoked|suspended/i.test(err.message || "")));
}

function markKeyCooldown(key, err) {
  const clean = (key || "").trim();
  if (!clean) return;
  const duration = clean === "pollinations_free" || clean === "free_no_key"
    ? FREE_AI_COOLDOWN_MS
    : (isBillingError(err) || isAuthError(err) || err?.status === 402)
    ? KEY_LONG_COOLDOWN_MS
    : KEY_COOLDOWN_MS;
  keyCooldown.set(clean, Date.now() + duration);
  schedulePersistKeyCooldowns();
}

function sanitizeSingleKeyToken(raw) {
  let entry = String(raw || "").trim();
  if (!entry || entry.startsWith("#") || entry.startsWith("//")) return "";
  if (entry === "pollinations_free" || entry === "free_no_key") return entry;
  if (/^https?:\/\//i.test(entry)) {
    entry = entry.replace(/\s*\|\s*/, "|");
    const pipeIdx = entry.indexOf("|");
    if (pipeIdx <= 6 || pipeIdx === entry.length - 1) return "";
  } else {
    entry = entry.replace(/^([a-z_]{2,16})\s*:\s*/i, "$1:");
  }
  if (/\s/.test(entry) || /[^\x21-\x7E]/.test(entry)) return "";
  return entry;
}

function parseCleanBackupKeys(rawBackupText) {
  if (!rawBackupText) return [];
  const out = [];
  for (const rawLine of String(rawBackupText).split(/[\r\n,;]+/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    line = line.replace(/\s+(?:#|\/\/).*$/, "").trim();
    if (!line) continue;
    line = line
      .replace(/(https?:\/\/[^|\s]+)\s*\|\s*(?=\S)/gi, "$1|")
      .replace(/\b([a-z_]{2,16})\s*:\s*(?=\S)/gi, (m, p1) => (/^(?:https?|ftp)$/i.test(p1) ? m : `${p1}:`));
    const parts = /\s/.test(line) ? line.split(/\s+/) : [line];
    for (const part of parts) {
      const clean = sanitizeSingleKeyToken(part);
      if (clean) out.push(clean);
    }
  }
  return out;
}

function getKeyProvider(key, settings, { allowProviderFallback = true } = {}) {
  const clean = sanitizeSingleKeyToken(key);
  if (!clean) return "";
  if (clean === "pollinations_free") return "free_ai";
  if (clean === "free_no_key") return "openai";
  const detected = self.VieStorage.detectProviderFromKey(clean);
  if (detected === "gemini" || detected === "groq" || detected === "openai" || detected === "free_ai") {
    return detected;
  }
  if (clean === sanitizeSingleKeyToken(settings?.openaiApiKey)) return "openai";
  if (clean === sanitizeSingleKeyToken(settings?.groqApiKey)) return "groq";
  if (clean === sanitizeSingleKeyToken(settings?.geminiApiKey)) return "gemini";
  if (
    allowProviderFallback &&
    (settings?.provider === "groq" || settings?.provider === "gemini" || settings?.provider === "openai")
  ) {
    return settings.provider;
  }
  return "";
}

function buildKeyPool(settings, rawKey) {
  const primaryClean = sanitizeSingleKeyToken(rawKey);
  const backupItems = parseCleanBackupKeys(settings?.backupKeys);
  const storedItems = [
    sanitizeSingleKeyToken(settings?.geminiApiKey),
    sanitizeSingleKeyToken(settings?.groqApiKey),
    sanitizeSingleKeyToken(settings?.openaiApiKey)
  ];

  const out = [];
  const seen = new Set();

  if (primaryClean && getKeyProvider(primaryClean, settings, { allowProviderFallback: true })) {
    seen.add(primaryClean);
    out.push(primaryClean);
  }
  for (const bk of backupItems) {
    if (bk && !seen.has(bk) && getKeyProvider(bk, settings, { allowProviderFallback: false })) {
      seen.add(bk);
      out.push(bk);
    }
  }
  for (const sk of storedItems) {
    if (sk && !seen.has(sk) && getKeyProvider(sk, settings, { allowProviderFallback: false })) {
      seen.add(sk);
      out.push(sk);
    }
  }
  return out;
}

function promoteWorkingKey(settings, winningKey, winningProvider, failedKeys = []) {
  const cleanWin = sanitizeSingleKeyToken(winningKey);
  if (
    !cleanWin ||
    !winningProvider ||
    winningProvider === "ollama" ||
    winningProvider === "gtx" ||
    winningProvider === "free_ai" ||
    cleanWin === "pollinations_free" ||
    cleanWin === "free_no_key"
  ) {
    return;
  }
  const currentPrimary = sanitizeSingleKeyToken(
    settings?.apiKey ||
      (settings?.provider === "openai"
        ? settings?.openaiApiKey
        : settings?.provider === "groq"
        ? settings?.groqApiKey
        : settings?.geminiApiKey) ||
      ""
  );
  const prevProvider = settings?.provider || "";
  if (cleanWin === currentPrimary && (!prevProvider || prevProvider === winningProvider)) return;

  // Preserve ALL valid user keys: promote winningKey to active slot and move exhausted/previous key(s) to the back of backupKeys
  const existingBackups = parseCleanBackupKeys(settings?.backupKeys).filter((k) =>
    Boolean(getKeyProvider(k, settings, { allowProviderFallback: false }))
  );
  const rotatedToBack = [];
  for (const fk of [...failedKeys, currentPrimary]) {
    const c = sanitizeSingleKeyToken(fk);
    if (
      c &&
      c !== cleanWin &&
      c !== "pollinations_free" &&
      c !== "free_no_key" &&
      getKeyProvider(c, settings, { allowProviderFallback: false }) &&
      !rotatedToBack.includes(c)
    ) {
      rotatedToBack.push(c);
    }
  }
  const nextBackups = [];
  for (const bk of [...existingBackups, ...rotatedToBack]) {
    if (bk && bk !== cleanWin && !nextBackups.includes(bk)) nextBackups.push(bk);
  }

  const patch = {
    provider: winningProvider,
    apiKey: cleanWin,
    backupKeys: nextBackups.join("\n")
  };
  if (winningProvider === "gemini") patch.geminiApiKey = cleanWin;
  else if (winningProvider === "groq") patch.groqApiKey = cleanWin;
  else if (winningProvider === "openai") {
    patch.openaiApiKey = cleanWin;
    const inferredBase = self.VieStorage?.inferOpenAiBaseUrlFromKey?.(cleanWin, settings?.openaiBaseUrl);
    if (inferredBase && inferredBase !== (settings?.openaiBaseUrl || "").trim()) {
      patch.openaiBaseUrl = inferredBase;
      patch.openaiModel = "auto";
    }
  }
  if (prevProvider && prevProvider !== winningProvider) {
    patch.detectedModel = "";
  }

  engineStats.keyRotations++;
  engineStats.lastRotatedAt = Date.now();
  engineStats.lastRotatedProvider = winningProvider;

  try {
    const p = self.VieStorage?.setSettings?.(patch);
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch {}
}

function resolveProviderConfig(settings) {
  const p = settings.provider || "gemini";
  const now = Date.now();
  if (p === "ollama") return { provider: "ollama", rawKey: "local" };
  if (p === "gtx") return { provider: "gtx", rawKey: "" };
  if (p === "free_ai") {
    if ((keyCooldown.get("pollinations_free") || 0) <= now) {
      return { provider: "free_ai", rawKey: "pollinations_free" };
    }
    const backupPool = buildKeyPool(settings, "");
    const healthyBackup = backupPool.find((k) => (keyCooldown.get(k) || 0) <= now);
    if (healthyBackup) {
      return { provider: getKeyProvider(healthyBackup, settings) || "openai", rawKey: healthyBackup };
    }
    if (settings.fallbackToFree === false) {
      return { provider: "free_ai", rawKey: "pollinations_free" };
    }
    return { provider: "gtx", rawKey: "" };
  }

  const apiKeyTrim = (settings.apiKey || "").trim();
  const apiKeyProv = self.VieStorage.detectProviderFromKey(apiKeyTrim);
  let rawKey = "";
  if (p === "openai") {
    rawKey = (
      settings.openaiApiKey ||
      (apiKeyProv === "openai" ? apiKeyTrim : "") ||
      apiKeyTrim
    ).trim();
  } else if (p === "groq") {
    rawKey = (
      settings.groqApiKey ||
      (apiKeyProv === "groq" ? apiKeyTrim : "") ||
      apiKeyTrim
    ).trim();
  } else {
    rawKey = (
      settings.geminiApiKey ||
      (apiKeyProv === "gemini" ? apiKeyTrim : "") ||
      apiKeyTrim
    ).trim();
  }

  if (!rawKey && p === "openai" && self.VieOpenAI?.isZeroKeyBaseUrl?.(settings.openaiBaseUrl)) {
    const isPollinations = String(settings.openaiBaseUrl || "").toLowerCase().includes("pollinations.ai");
    const zeroToken = isPollinations ? "pollinations_free" : "free_no_key";
    if ((keyCooldown.get(zeroToken) || 0) <= now || settings.fallbackToFree === false) {
      return { provider: isPollinations ? "free_ai" : "openai", rawKey: zeroToken };
    }
    return { provider: "gtx", rawKey: "" };
  }

  // Auto-select a healthy backup key in the background if primary key is empty or currently on cooldown
  if (!rawKey || (keyCooldown.get(rawKey) || 0) > now) {
    const pool = buildKeyPool(settings, rawKey);
    const healthy = pool.find((k) => (keyCooldown.get(k) || 0) <= now);
    if (healthy) {
      rawKey = healthy;
    } else if (!rawKey && pool.length > 0) {
      rawKey = pool[0];
    }
  }

  const detected = getKeyProvider(rawKey, settings);
  const provider = detected || p;
  return { provider, rawKey };
}

async function withKeyPool(settings, rawKey, fn) {
  const pool = buildKeyPool(settings, rawKey);
  const now = Date.now();
  const avail = pool.filter((k) => (keyCooldown.get(k) || 0) <= now);
  const primaryKey = (rawKey || settings?.apiKey || "").trim();
  const failedKeys = [];
  let lastErr = null;
  let quotaHits = 0;
  for (const key of avail) {
    const prov = getKeyProvider(key, settings);
    try {
      const res = await fn(key, prov);
      if (failedKeys.length > 0 || (primaryKey && key !== primaryKey)) {
        promoteWorkingKey(settings, key, prov, failedKeys);
      }
      return res;
    } catch (err) {
      lastErr = err;
      failedKeys.push(key);
      const isZeroToken = key === "pollinations_free" || key === "free_no_key";
      const isZeroTransient =
        isZeroToken &&
        (err?.status >= 500 || err?.isTimeout || err?.isNetworkError || err?.name === "AbortError");
      if (isQuotaError(err) || isBillingError(err) || isAuthError(err) || isZeroTransient) {
        quotaHits++;
        markKeyCooldown(key, err);
      }
    }
  }
  const realKeysInPool = pool.filter((k) => k && k !== "pollinations_free" && k !== "free_no_key");
  const e = lastErr || new Error("no key available");
  e.allKeysExhausted = realKeysInPool.length > 0 && (avail.length === 0 || quotaHits === avail.length);
  throw e;
}

function limitTranslationLength(vi, src, style = "natural") {
  const cleanVi = (vi || "").trim();
  if (!cleanVi) return "";
  const srcStr = (src || "").trim();
  // Chữ tượng hình (Nhật/Trung/Hàn) ngắn nhưng dịch ra chữ Latin tiếng Việt sẽ dài hơn ~3-4 lần
  const hasCjk = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/.test(srcStr);
  const mult = hasCjk ? 4.8 : style === "unhinged" ? 3.4 : 2.75;
  const minFloor = style === "unhinged" || cleanVi.includes("\n-") ? 125 : 75;
  const max = Math.max(minFloor, Math.round(srcStr.length * mult));
  return cleanVi.length > max ? "" : cleanVi;
}

function postProcessTranslation(rawVi, srcText, settings, ctx, persona, targetLang, glossaryList, splitMulti) {
  if (!rawVi) return "";
  let vi = targetLang === "vi"
    ? harmonizeVietnamesePronouns(rawVi, settings.pronounStyle, ctx.lockedFirstPerson, persona)
    : rawVi;
  if (self.VieStorage?.formatMultiSpeakerDialogue) {
    vi = self.VieStorage.formatMultiSpeakerDialogue(vi, splitMulti);
  }
  return applyGlossaryOverrides(vi, glossaryList, srcText);
}

async function translateGtxMultiline(cleanText, targetLang, glossaryList = []) {
  const preText = applyGlossaryOverrides(cleanText, glossaryList, cleanText);
  const singleOut = await self.VieGTX.translate(preText, targetLang);
  if (preText.includes("\n") && (!singleOut || !singleOut.includes("\n"))) {
    const parts = preText.split("\n");
    const transParts = await Promise.all(parts.map((p) => self.VieGTX.translate(p, targetLang)));
    return transParts.join("\n");
  }
  return singleOut;
}

async function translateGtxBatch(texts, targetLang, glossaryList = []) {
  if (!Array.isArray(texts) || !texts.length) return [];
  const preTexts = texts.map((t) => applyGlossaryOverrides(t, glossaryList, t));
  if (typeof self.VieGTX?.translateBatch === "function") {
    return self.VieGTX.translateBatch(preTexts, targetLang);
  }
  return Promise.all(preTexts.map((t) => translateGtxMultiline(t, targetLang, [])));
}

async function handleTranslate(rawText, videoTitle, tabId, fastPreviewOnly = false, nextText = "", targetLangOverride = "") {
  const settings = await self.VieStorage.getSettings();
  const splitMulti = settings.multiSpeakerSplit !== false;
  const cleanText = self.VieStorage?.formatMultiSpeakerDialogue
    ? self.VieStorage.formatMultiSpeakerDialogue(rawText, splitMulti)
    : (rawText || "").trim();
  if (!cleanText) return { vi: "" };

  const { provider, rawKey } = resolveProviderConfig(settings);
  const targetProvider = fastPreviewOnly ? "gtx" : provider;

  const targetLang = (targetLangOverride || "").trim() || settings.targetLang || "vi";
  const secondaryLang = targetLangOverride ? "none" : (settings.secondaryLang || "orig");
  const effectiveSettings = targetLangOverride ? { ...settings, targetLang } : settings;
  const baseCacheKey = self.VieStorage.getCacheKey(cleanText, effectiveSettings);
  const aiCacheKey = `${provider}:${baseCacheKey}`;
  const cacheKey = `${targetProvider}:${baseCacheKey}`;

  // 0ms AI Cache Shortcut: If final AI translation is already cached, return it on fastPreviewOnly without hitting GTX
  if (fastPreviewOnly && provider !== "gtx" && rawKey) {
    const aiCached = getCached(aiCacheKey);
    if (aiCached) {
      engineStats.cacheHits++;
      engineStats.totalTranslated++;
      const sub2 = await resolveSecondaryTranslation(cleanText, secondaryLang, targetLang);
      return { vi: aiCached, sub2, provider, cached: true, isFinalAi: true };
    }
  }

  const cached = getCached(cacheKey);
  if (cached) {
    engineStats.cacheHits++;
    engineStats.totalTranslated++;
    const sub2 = await resolveSecondaryTranslation(cleanText, secondaryLang, targetLang);
    return {
      vi: cached,
      sub2,
      provider: targetProvider,
      cached: true,
      isFinalAi: targetProvider !== "gtx" || provider === "gtx" || !rawKey
    };
  }

  if (inFlight.has(cacheKey)) {
    const shared = await inFlight.get(cacheKey);
    if (
      shared &&
      !shared.sub2 &&
      secondaryLang &&
      secondaryLang !== "orig" &&
      secondaryLang !== "none" &&
      secondaryLang !== targetLang
    ) {
      const sub2 = await resolveSecondaryTranslation(cleanText, secondaryLang, targetLang);
      return { ...shared, sub2 };
    }
    return shared;
  }

  const task = (async () => {
    try {
      const sub2Promise = resolveSecondaryTranslation(cleanText, secondaryLang, targetLang);
      const ctx = getTabContext(tabId, videoTitle);

      const glossaryList = Array.isArray(settings.customGlossary) ? settings.customGlossary : [];
      const persona = settings.autoPersona !== false ? ctx.persona : "";

      if (targetProvider === "gtx" || !rawKey) {
        if (provider !== "gtx" && !rawKey && settings.fallbackToFree === false) {
          const sub2 = await sub2Promise.catch(() => "");
          return {
            vi: "",
            sub2,
            provider,
            error: "Chưa có API Key và chế độ Dự phòng Google Translate đang tắt."
          };
        }
        try {
          const [rawVi, sub2] = await Promise.all([
            translateGtxMultiline(cleanText, targetLang, glossaryList),
            sub2Promise
          ]);
          const vi = postProcessTranslation(rawVi, cleanText, settings, ctx, persona, targetLang, glossaryList, splitMulti);
          if (vi) {
            setCached(cacheKey, vi);
            if (cacheKey !== `gtx:${baseCacheKey}`) setCached(`gtx:${baseCacheKey}`, vi);
            if (!fastPreviewOnly || provider === "gtx" || !rawKey) {
              engineStats.totalTranslated++;
              engineStats.lastProvider = "gtx";
            }
          }
          return { vi, sub2, provider: "gtx" };
        } catch (err) {
          const msg = err?.message || "Lỗi dịch Google Translate";
          const sub2 = await sub2Promise.catch(() => "");
          return { vi: "", sub2, error: msg, provider: "gtx", rateLimited: /429/.test(msg) };
        }
      }

      try {
        let usedProvider = targetProvider;
        const callAI = (key, prov) => {
          usedProvider = prov || targetProvider;
          if (usedProvider === "ollama") {
            return self.VieOllama.translateWithOllama({
              text: cleanText, nextText, videoTitle, videoPersona: persona, glossary: glossaryList,
              history: ctx.items, baseUrl: settings.ollamaBaseUrl, preferredModel: settings.ollamaModel,
              targetLang, translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
              lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
              multiSpeakerSplit: splitMulti
            });
          }
          if (usedProvider === "openai" || usedProvider === "free_ai") {
            const isFreeAi = usedProvider === "free_ai" || key === "pollinations_free";
            return self.VieOpenAI.translateWithOpenAIAuto({
              text: cleanText, nextText, videoTitle, videoPersona: persona, glossary: glossaryList,
              history: ctx.items,
              baseUrl: isFreeAi ? "https://text.pollinations.ai/openai" : settings.openaiBaseUrl,
              apiKey: isFreeAi || key === "free_no_key" ? "" : key,
              preferredModel: isFreeAi ? "openai-fast" : (settings.openaiModel || settings.model || "auto"),
              targetLang, translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
              lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
              multiSpeakerSplit: splitMulti
            });
          }
          const common = {
            text: cleanText, nextText, videoTitle, videoPersona: persona, glossary: glossaryList,
            history: ctx.items, apiKey: key,
            preferredModel: settings.model || "auto", targetLang,
            translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
            lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
            multiSpeakerSplit: splitMulti
          };
          return usedProvider === "groq" ? self.VieGroq.translateWithGroqAuto(common) : self.VieGemini.translateWithGeminiAuto(common);
        };
        const aiTask = targetProvider === "ollama"
          ? callAI("local", "ollama")
          : withKeyPool(settings, rawKey, callAI);
        const [result, sub2] = await Promise.all([aiTask, sub2Promise]);

        const rawVi = limitTranslationLength(result.vi || "", cleanText, settings.translationStyle);
        if (!rawVi) throw new Error("translation too long or empty");
        const finalVi = postProcessTranslation(rawVi, cleanText, settings, ctx, persona, targetLang, glossaryList, splitMulti);
        if (finalVi) {
          setCached(cacheKey, finalVi);
          if (usedProvider !== targetProvider) setCached(`${usedProvider}:${baseCacheKey}`, finalVi);
          pushTabContext(tabId, videoTitle, cleanText, finalVi);
          engineStats.aiCalls++;
          engineStats.totalTranslated++;
          engineStats.lastProvider = usedProvider;
          if (result.modelUsed) engineStats.lastModel = result.modelUsed;
        }
        return { vi: finalVi, sub2, provider: usedProvider, modelUsed: result.modelUsed };
      } catch (err) {
        if (settings.fallbackToFree === false) {
          const sub2 = await sub2Promise.catch(() => "");
          return {
            vi: "",
            sub2,
            provider: targetProvider,
            quotaExhausted: !!err?.allKeysExhausted,
            rateLimited: isQuotaError(err),
            error: err?.message || "Lỗi dịch AI (Dự phòng Google Translate đang tắt)"
          };
        }
        // Fallback to GTX on API error
        engineStats.gtxFallbacks++;
        engineStats.totalTranslated++;
        engineStats.lastProvider = "gtx";
        try {
          const [rawVi, sub2] = await Promise.all([
            translateGtxMultiline(cleanText, targetLang, glossaryList),
            sub2Promise
          ]);
          const vi = postProcessTranslation(rawVi, cleanText, settings, ctx, persona, targetLang, glossaryList, splitMulti);
          if (vi) setCached(`gtx:${baseCacheKey}`, vi);
          return { vi, sub2, provider: "gtx", quotaExhausted: !!err.allKeysExhausted };
        } catch (gtxErr) {
          const msg = gtxErr?.message || err?.message || "Lỗi dịch thuật";
          const sub2 = await sub2Promise.catch(() => "");
          return {
            vi: "",
            sub2,
            provider: "gtx",
            quotaExhausted: !!err?.allKeysExhausted,
            rateLimited: /429/.test(msg),
            error: msg
          };
        }
      }
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, task);
  return task;
}

// Whisper hay "ảo giác" ra các câu này khi gặp im lặng/nhạc nền
function isWhisperNoise(text) {
  const t = (text || "").trim();
  if (t.length < 2) return true;
  return /^(thank(s| you)( so much)?( for watching)?[.!]?|thanks for watching|please subscribe|subscribe to|amara\.org|subtitles by|you|bye[.!]?|\.+|♪+|\[.*\]|\(.*\))$/i.test(t);
}

async function handleTranslateBatch(rawTexts, videoTitle, tabId) {
  if (!Array.isArray(rawTexts) || !rawTexts.length) return { results: {}, sub2Results: {} };
  const settings = await self.VieStorage.getSettings();
  const splitMulti = settings.multiSpeakerSplit !== false;

  const cleanList = Array.from(
    new Set(
      rawTexts
        .map((t) =>
          self.VieStorage?.formatMultiSpeakerDialogue
            ? self.VieStorage.formatMultiSpeakerDialogue(t, splitMulti)
            : (t || "").trim()
        )
        .filter(Boolean)
    )
  ).slice(0, 12);
  if (!cleanList.length) return { results: {}, sub2Results: {} };

  const { provider, rawKey } = resolveProviderConfig(settings);
  const targetLang = settings.targetLang || "vi";
  const secondaryLang = settings.secondaryLang || "orig";
  const needsSub2 = Boolean(secondaryLang && secondaryLang !== "orig" && secondaryLang !== "none" && secondaryLang !== targetLang);

  const results = {};
  const sub2Results = {};
  const uncached = [];
  const uncachedSub2 = [];

  for (const text of cleanList) {
    const ck = `${provider}:${self.VieStorage.getCacheKey(text, settings)}`;
    const cached = getCached(ck);
    if (cached) {
      results[text] = cached;
      engineStats.cacheHits++;
      engineStats.totalTranslated++;
    } else {
      uncached.push(text);
    }

    if (needsSub2) {
      const s2k = `sub2:${secondaryLang}:${text}`;
      const cachedS2 = getCached(s2k);
      if (cachedS2) sub2Results[text] = cachedS2;
      else uncachedSub2.push(text);
    }
  }

  const sub2BatchPromise = (async () => {
    if (!needsSub2 || !uncachedSub2.length) return;
    try {
      const s2List = typeof self.VieGTX?.translateBatch === "function"
        ? await self.VieGTX.translateBatch(uncachedSub2, secondaryLang)
        : await Promise.all(uncachedSub2.map((t) => self.VieGTX.translate(t, secondaryLang).catch(() => "")));
      for (let i = 0; i < uncachedSub2.length; i++) {
        const s2Val = (s2List[i] || "").trim();
        if (s2Val) {
          sub2Results[uncachedSub2[i]] = s2Val;
          setCached(`sub2:${secondaryLang}:${uncachedSub2[i]}`, s2Val);
        }
      }
    } catch {}
  })();

  if (!uncached.length) {
    await sub2BatchPromise;
    return { results, sub2Results, cached: true };
  }

  const ctx = getTabContext(tabId, videoTitle);
  const batchGlossary = Array.isArray(settings.customGlossary) ? settings.customGlossary : [];
  const persona = settings.autoPersona !== false ? ctx.persona : "";

  if (provider === "gtx" || !rawKey) {
    if (provider !== "gtx" && !rawKey && settings.fallbackToFree === false) {
      await sub2BatchPromise;
      return {
        results,
        sub2Results,
        provider,
        error: "Chưa có API Key và chế độ Dự phòng Google Translate đang tắt."
      };
    }
    let gtxError = "";
    const [rawBatch] = await Promise.all([
      translateGtxBatch(uncached, targetLang, batchGlossary).catch((err) => {
        gtxError = err?.message || "Lỗi dịch Google Translate";
        return new Array(uncached.length).fill("");
      }),
      sub2BatchPromise
    ]);
    let gtxCount = 0;
    for (let i = 0; i < uncached.length; i++) {
      const src = uncached[i];
      const vi = postProcessTranslation(rawBatch[i] || "", src, settings, ctx, persona, targetLang, batchGlossary, splitMulti);
      if (vi) {
        const baseCk = self.VieStorage.getCacheKey(src, settings);
        setCached(`gtx:${baseCk}`, vi);
        if (provider !== "gtx") setCached(`${provider}:${baseCk}`, vi);
        results[src] = vi;
        gtxCount++;
      }
    }
    if (gtxCount > 0) {
      engineStats.totalTranslated += gtxCount;
      engineStats.lastProvider = "gtx";
    }
    const out = { results, sub2Results, provider: "gtx" };
    if (gtxError) {
      out.error = gtxError;
      out.rateLimited = /429/.test(gtxError);
    }
    return out;
  }

  let usedProvider = provider;
  const batchCall = (key, prov) => {
    usedProvider = prov || provider;
    if (usedProvider === "ollama") {
      return self.VieOllama.translateWithOllama({
        texts: uncached, videoTitle, videoPersona: persona, history: ctx.items,
        glossary: batchGlossary, baseUrl: settings.ollamaBaseUrl, preferredModel: settings.ollamaModel,
        targetLang, translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
        lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
        multiSpeakerSplit: splitMulti
      });
    }
    if (usedProvider === "openai" || usedProvider === "free_ai") {
      const isFreeAi = usedProvider === "free_ai" || key === "pollinations_free";
      return self.VieOpenAI.translateWithOpenAIAuto({
        texts: uncached, videoTitle, videoPersona: persona, history: ctx.items,
        glossary: batchGlossary,
        baseUrl: isFreeAi ? "https://text.pollinations.ai/openai" : settings.openaiBaseUrl,
        apiKey: isFreeAi || key === "free_no_key" ? "" : key,
        preferredModel: isFreeAi ? "openai-fast" : (settings.openaiModel || settings.model || "auto"),
        targetLang, translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
        lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
        multiSpeakerSplit: splitMulti
      });
    }
    const common = {
      texts: uncached, videoTitle, videoPersona: persona, glossary: batchGlossary,
      history: ctx.items, apiKey: key,
      preferredModel: settings.model || "auto", targetLang,
      translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
      lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
      multiSpeakerSplit: splitMulti
    };
    return usedProvider === "groq" ? self.VieGroq.translateWithGroqAuto(common) : self.VieGemini.translateWithGeminiAuto(common);
  };

  const batchExecutionPromise = (async () => {
    const itemProviders = {};
    try {
      const batchRes = provider === "ollama"
        ? await batchCall("local", "ollama")
        : await withKeyPool(settings, rawKey, batchCall);
      engineStats.aiCalls++;
      engineStats.lastProvider = usedProvider;
      if (batchRes.modelUsed) engineStats.lastModel = batchRes.modelUsed;
      const translations = batchRes.translations || [];
      const missingSrcs = [];

      for (let i = 0; i < uncached.length; i++) {
        const src = uncached[i];
        const rawVi = limitTranslationLength((translations[i] || "").trim(), src, settings.translationStyle);
        const vi = postProcessTranslation(rawVi, src, settings, ctx, persona, targetLang, batchGlossary, splitMulti);
        if (vi) {
          setCached(`${provider}:${self.VieStorage.getCacheKey(src, settings)}`, vi);
          if (usedProvider !== provider) setCached(`${usedProvider}:${self.VieStorage.getCacheKey(src, settings)}`, vi);
          pushTabContext(tabId, videoTitle, src, vi);
          results[src] = vi;
          itemProviders[src] = usedProvider;
          engineStats.totalTranslated++;
        } else {
          missingSrcs.push(src);
        }
      }

      if (missingSrcs.length > 0 && settings.fallbackToFree !== false) {
        try {
          const recovered = await translateGtxBatch(missingSrcs, targetLang, batchGlossary);
          for (let j = 0; j < missingSrcs.length; j++) {
            const mSrc = missingSrcs[j];
            const mVi = postProcessTranslation(recovered[j] || "", mSrc, settings, ctx, persona, targetLang, batchGlossary, splitMulti);
            if (mVi) {
              setCached(`gtx:${self.VieStorage.getCacheKey(mSrc, settings)}`, mVi);
              results[mSrc] = mVi;
              itemProviders[mSrc] = "gtx";
              engineStats.totalTranslated++;
            }
          }
        } catch {}
      }

      return { results, provider: usedProvider, modelUsed: batchRes.modelUsed, itemProviders };
    } catch (err) {
      if (settings.fallbackToFree === false) {
        return {
          results,
          provider,
          modelUsed: "",
          itemProviders,
          error: err?.message || "Lỗi dịch hàng loạt (Dự phòng Google Translate đang tắt)"
        };
      }
      engineStats.gtxFallbacks++;
      engineStats.lastProvider = "gtx";
      try {
        const recovered = await translateGtxBatch(uncached, targetLang, batchGlossary);
        for (let i = 0; i < uncached.length; i++) {
          const src = uncached[i];
          const vi = postProcessTranslation(recovered[i] || "", src, settings, ctx, persona, targetLang, batchGlossary, splitMulti);
          if (vi) {
            setCached(`gtx:${self.VieStorage.getCacheKey(src, settings)}`, vi);
            results[src] = vi;
            itemProviders[src] = "gtx";
            engineStats.totalTranslated++;
          }
        }
      } catch {}
      return { results, provider: "gtx", modelUsed: "", itemProviders };
    }
  })();

  // Register per-item inFlight promises so live single-cue requests await this active batch instead of duplicating API calls
  for (const src of uncached) {
    const itemKey = `${provider}:${self.VieStorage.getCacheKey(src, settings)}`;
    if (!inFlight.has(itemKey)) {
      const itemPromise = Promise.all([batchExecutionPromise, sub2BatchPromise])
        .then(([out]) => ({
          vi: out.results[src] || "",
          sub2: sub2Results[src] || "",
          provider: out.itemProviders[src] || out.provider,
          modelUsed: out.modelUsed
        }))
        .finally(() => {
          inFlight.delete(itemKey);
        });
      inFlight.set(itemKey, itemPromise);
    }
  }

  const [batchOut] = await Promise.all([batchExecutionPromise, sub2BatchPromise]);
  const out = { results: batchOut.results, sub2Results, provider: batchOut.provider, modelUsed: batchOut.modelUsed };
  if (batchOut.error) out.error = batchOut.error;
  return out;
}

const MAX_MEDIA_SEGMENTS_CACHE = 40;
const MAX_MEDIA_FETCH_BYTES = 24 * 1024 * 1024;
const MAX_GEMINI_INLINE_BYTES = 15 * 1024 * 1024;
const mediaSegmentsCache = new Map();
const mediaInFlight = new Map();

function hashMediaInput(input) {
  let h = 2166136261;
  if (input instanceof Uint8Array) {
    const step = Math.max(1, Math.floor(input.length / 2048));
    for (let i = 0; i < input.length; i += step) {
      h ^= input[i];
      h = Math.imul(h, 16777619);
    }
    return `b:${input.length}:${(h >>> 0).toString(36)}`;
  }
  const s = String(input || "");
  const step = Math.max(1, Math.floor(s.length / 2048));
  for (let i = 0; i < s.length; i += step) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `s:${s.length}:${(h >>> 0).toString(36)}`;
}

function getCachedMediaSegments(key) {
  if (!mediaSegmentsCache.has(key)) return null;
  const val = mediaSegmentsCache.get(key);
  mediaSegmentsCache.delete(key);
  mediaSegmentsCache.set(key, val);
  return val;
}

function setCachedMediaSegments(key, val) {
  if (!val || !val.ok) return;
  if (mediaSegmentsCache.has(key)) mediaSegmentsCache.delete(key);
  else if (mediaSegmentsCache.size >= MAX_MEDIA_SEGMENTS_CACHE) {
    const oldestKey = mediaSegmentsCache.keys().next().value;
    mediaSegmentsCache.delete(oldestKey);
  }
  mediaSegmentsCache.set(key, val);
}

function inferMediaMime(contentType, mediaUrl, fallbackMime) {
  const ct = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (ct && (ct.startsWith("audio/") || ct.startsWith("video/"))) {
    return ct;
  }
  const cleanPath = String(mediaUrl || "").split(/[?#]/)[0].toLowerCase();
  if (/\.(mp4|m4v)$/i.test(cleanPath)) return "video/mp4";
  if (/\.(m4a|aac)$/i.test(cleanPath)) return "audio/mp4";
  if (/\.webm$/i.test(cleanPath)) return "video/webm";
  if (/\.mp3$/i.test(cleanPath)) return "audio/mpeg";
  if (/\.(ogg|oga|opus)$/i.test(cleanPath)) return "audio/ogg";
  if (/\.wav$/i.test(cleanPath)) return "audio/wav";
  return String(fallbackMime || "").split(";")[0].trim() || "video/mp4";
}

function uint8ToBase64(bytes) {
  if (!bytes || !bytes.length) return "";
  const CHUNK = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
  }
  return btoa(parts.join(""));
}

function base64ByteLength(b64) {
  const s = String(b64 || "").replace(/=+$/, "");
  return Math.floor((s.length * 3) / 4);
}

async function fetchMediaBytes(mediaUrl, fallbackMime) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error("MEDIA_FETCH_TIMEOUT")), 20000);
  try {
    const res = await fetch(mediaUrl, { signal: ctrl.signal, credentials: "include" });
    if (!res.ok) {
      return { ok: false, error: `MEDIA_HTTP_${res.status}` };
    }
    const contentLength = Number(res.headers.get("content-length") || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_MEDIA_FETCH_BYTES) {
      try { ctrl.abort(); } catch {}
      return { ok: false, error: "MEDIA_TOO_LARGE" };
    }
    const mimeType = inferMediaMime(res.headers.get("content-type"), mediaUrl, fallbackMime);
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const chunks = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || !value.byteLength) continue;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_MEDIA_FETCH_BYTES) {
          try { ctrl.abort(); } catch {}
          try { await reader.cancel(); } catch {}
          return { ok: false, error: "MEDIA_TOO_LARGE" };
        }
        chunks.push(value);
      }
      const combined = new Uint8Array(totalBytes);
      let offset = 0;
      for (const c of chunks) {
        combined.set(c, offset);
        offset += c.byteLength;
      }
      return { ok: true, bytes: combined, mimeType };
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_MEDIA_FETCH_BYTES) {
      return { ok: false, error: "MEDIA_TOO_LARGE" };
    }
    return { ok: true, bytes: buf, mimeType };
  } catch (err) {
    return { ok: false, error: err?.message || "MEDIA_FETCH_FAILED" };
  } finally {
    clearTimeout(timer);
  }
}

async function handleTranscribeMediaSegments(msg, tabId) {
  const rawUrl = typeof msg.mediaUrl === "string" ? msg.mediaUrl.trim() : "";
  const cleanMediaUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : "";

  let inlineBytes = null;
  let inlineBase64 = "";
  if (!cleanMediaUrl) {
    const rawByteSource = msg.audioBytes || msg.bytes || (typeof msg.audioBase64 !== "string" ? msg.audioBase64 : null);
    if (rawByteSource instanceof Uint8Array) {
      inlineBytes = rawByteSource;
    } else if (rawByteSource instanceof ArrayBuffer) {
      inlineBytes = new Uint8Array(rawByteSource);
    } else if (ArrayBuffer.isView(rawByteSource)) {
      inlineBytes = new Uint8Array(rawByteSource.buffer, rawByteSource.byteOffset, rawByteSource.byteLength);
    } else if (Array.isArray(rawByteSource)) {
      inlineBytes = new Uint8Array(rawByteSource);
    } else if (typeof msg.audioBase64 === "string" && msg.audioBase64.trim()) {
      inlineBase64 = msg.audioBase64.trim();
    }
    if (!inlineBytes && !inlineBase64) {
      return { ok: false, error: "EMPTY_MEDIA", cues: [] };
    }
    const inlineSize = inlineBytes ? inlineBytes.byteLength : base64ByteLength(inlineBase64);
    if (inlineSize > MAX_MEDIA_FETCH_BYTES) {
      return { ok: false, error: "MEDIA_TOO_LARGE", cues: [] };
    }
  }

  const s = await self.VieStorage.getSettings();
  const targetLang = s.targetLang || "vi";
  const secondaryLang = s.secondaryLang || "orig";
  const timeOffsetSec = Number(msg.timeOffsetSec) || 0;
  const sourceId = cleanMediaUrl || hashMediaInput(inlineBytes || inlineBase64);
  const cacheKey = `${sourceId}|${targetLang}|${secondaryLang}|${timeOffsetSec}`;

  const cached = getCachedMediaSegments(cacheKey);
  if (cached) return cached;
  if (mediaInFlight.has(cacheKey)) return mediaInFlight.get(cacheKey);

  const task = (async () => {
    try {
      const now = Date.now();
      const allPool = buildKeyPool(s, s.apiKey || s.groqApiKey || s.geminiApiKey || "");
      const groqKeys = allPool.filter((k) => getKeyProvider(k, s) === "groq");
      const geminiKeys = allPool.filter((k) => getKeyProvider(k, s) === "gemini");
      const availGroq = groqKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const availGemini = geminiKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const tryGroqList = availGroq.length ? availGroq : groqKeys;
      const tryGeminiList = availGemini.length ? availGemini : geminiKeys;

      if (!s.whisperEnabled && !tryGroqList.length && !tryGeminiList.length) {
        return { ok: false, error: "NO_KEY", cues: [] };
      }

      let audioInput;
      let mimeType;
      let byteLength;
      if (cleanMediaUrl) {
        const fetched = await fetchMediaBytes(cleanMediaUrl, msg.mimeType);
        if (!fetched.ok) {
          return { ok: false, error: fetched.error || "MEDIA_FETCH_FAILED", cues: [] };
        }
        audioInput = fetched.bytes;
        mimeType = fetched.mimeType;
        byteLength = fetched.bytes.byteLength;
      } else {
        audioInput = inlineBytes || inlineBase64;
        mimeType = inferMediaMime("", "", msg.mimeType || "audio/webm");
        byteLength = inlineBytes ? inlineBytes.byteLength : base64ByteLength(inlineBase64);
      }

      if (!audioInput || !byteLength) {
        return { ok: false, error: "EMPTY_MEDIA", cues: [] };
      }

      let rawResult = null;
      let lastErr = null;
      const promptHint = (msg.videoTitle || "").trim();

      if (s.whisperEnabled) {
        try {
          const wRes = await self.VieWhisper.transcribeSegments(s, audioInput, mimeType, promptHint);
          if (wRes && Array.isArray(wRes.segments)) {
            rawResult = { segments: wRes.segments };
          }
        } catch (err) {
          lastErr = err;
        }
      }

      if (!rawResult && tryGroqList.length) {
        const failedGroq = [];
        for (const gk of tryGroqList) {
          try {
            const gRes = await self.VieGroq.transcribeSegmentsWithGroqWhisper(audioInput, mimeType, gk, promptHint);
            if (failedGroq.length > 0) promoteWorkingKey(s, gk, "groq", failedGroq);
            if (gRes && Array.isArray(gRes.segments)) {
              rawResult = { segments: gRes.segments };
            }
            break;
          } catch (err) {
            lastErr = err;
            failedGroq.push(gk);
            if (isQuotaError(err) || isBillingError(err) || isAuthError(err)) markKeyCooldown(gk, err);
          }
        }
      }

      if (!rawResult && tryGeminiList.length) {
        if (byteLength <= MAX_GEMINI_INLINE_BYTES) {
          const b64 = typeof audioInput === "string" ? audioInput : uint8ToBase64(audioInput);
          const failedGem = [];
          for (const gemKey of tryGeminiList) {
            try {
              const gemRes = await self.VieGemini.transcribeSegmentsWithGeminiAudio({
                audioBase64: b64,
                mimeType,
                geminiKey: gemKey,
                targetLang
              });
              if (gemRes && Array.isArray(gemRes.segments)) {
                if (failedGem.length > 0) promoteWorkingKey(s, gemKey, "gemini", failedGem);
                rawResult = { segments: gemRes.segments };
                break;
              }
            } catch (err) {
              lastErr = err;
              failedGem.push(gemKey);
              if (isQuotaError(err) || isBillingError(err) || isAuthError(err)) markKeyCooldown(gemKey, err);
            }
          }
        } else if (!lastErr) {
          lastErr = new Error("MEDIA_TOO_LARGE");
        }
      }

      if (!rawResult) {
        return { ok: false, error: lastErr?.message || "TRANSCRIBE_FAILED", cues: [] };
      }

      const splitMulti = s.multiSpeakerSplit !== false;
      const normalizedCues = [];
      for (const seg of rawResult.segments) {
        if (!seg || typeof seg !== "object") continue;
        const rawText = String(seg.orig || seg.text || "").trim();
        const text = self.VieStorage?.formatMultiSpeakerDialogue
          ? self.VieStorage.formatMultiSpeakerDialogue(rawText, splitMulti)
          : rawText;
        if (!text || isWhisperNoise(text) || self.VieStorage?.isAiMetaOrPromptLeak?.(text)) continue;

        let vi = String(seg.vi || "").trim();
        if (vi && self.VieStorage?.isAiMetaOrPromptLeak?.(vi)) vi = "";

        const start = Math.max(0, (Number(seg.start) || 0) + timeOffsetSec);
        const rawEnd = (Number.isFinite(Number(seg.end)) ? Number(seg.end) : (Number(seg.start) || 0) + 3) + timeOffsetSec;
        const end = Math.max(start + 0.8, rawEnd);
        normalizedCues.push({ start, end, text, vi, sub2: "" });
      }

      const needsSub2 = Boolean(secondaryLang && secondaryLang !== "orig" && secondaryLang !== "none" && secondaryLang !== targetLang);
      const textsToTranslate = [];
      const seen = new Set();
      for (const cue of normalizedCues) {
        if ((!cue.vi || needsSub2) && !seen.has(cue.text)) {
          seen.add(cue.text);
          textsToTranslate.push(cue.text);
        }
      }

      if (textsToTranslate.length > 0) {
        const contextStr = (msg.videoTitle || "") + (msg.videoContext ? " | Mô tả: " + msg.videoContext : "");
        const viMap = {};
        const sub2Map = {};
        for (let i = 0; i < textsToTranslate.length; i += 12) {
          const chunk = textsToTranslate.slice(i, i + 12);
          try {
            const batchRes = await handleTranslateBatch(chunk, contextStr, tabId);
            if (batchRes?.results) Object.assign(viMap, batchRes.results);
            if (batchRes?.sub2Results) Object.assign(sub2Map, batchRes.sub2Results);
          } catch {}
        }
        for (const cue of normalizedCues) {
          if (!cue.vi && viMap[cue.text]) cue.vi = viMap[cue.text];
          if (needsSub2 && sub2Map[cue.text]) cue.sub2 = sub2Map[cue.text];
        }
      }

      const out = { ok: true, cues: normalizedCues };
      setCachedMediaSegments(cacheKey, out);
      return out;
    } finally {
      mediaInFlight.delete(cacheKey);
    }
  })();

  mediaInFlight.set(cacheKey, task);
  return task;
}

// Message Dispatcher
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;
  const tabId = sender.tab?.id ?? "global";

  if (msg.type === "TRANSLATE") {
    self.VieUpdater?.maybeAutoCheck?.();
    handleTranslate(
      msg.text,
      (msg.videoTitle || "") + (msg.videoContext ? " | Mô tả: " + msg.videoContext : ""),
      tabId,
      msg.fastPreviewOnly === true,
      msg.nextText || "",
      msg.targetLangOverride || ""
    )
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message || "Lỗi dịch phụ đề" }));
    return true;
  }

  if (msg.type === "RELAY_TAB_FRAMES") {
    if (sender?.tab?.id && msg.payload && chrome.tabs?.sendMessage) {
      try {
        chrome.tabs.sendMessage(sender.tab.id, msg.payload, () => void chrome.runtime?.lastError);
      } catch {}
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "TRANSLATE_BATCH") {
    handleTranslateBatch(msg.texts || [], (msg.videoTitle || "") + (msg.videoContext ? " | Mô tả: " + msg.videoContext : ""), tabId)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message || "Lỗi dịch hàng loạt" }));
    return true;
  }

  if (msg.type === "TRANSCRIBE_AUDIO") {
    (async () => {
      const s = await self.VieStorage.getSettings();
      if (s.whisperEnabled) {
        try {
          const text = (await self.VieWhisper.transcribe(s, msg.audioBase64, msg.mimeType, msg.videoTitle || "")).trim();
          if (isWhisperNoise(text)) return { orig: "", vi: "" };
          const trans = await handleTranslate(text, msg.videoTitle || "", tabId, false);
          return { orig: text, vi: trans.vi || "", sub2: trans.sub2 || "" };
        } catch {
          // Whisper local lỗi ➔ thử tiếp bằng key cloud (nếu có)
        }
      }
      const now = Date.now();
      const allPool = buildKeyPool(s, s.apiKey || s.groqApiKey || s.geminiApiKey || "");
      const groqKeys = allPool.filter((k) => getKeyProvider(k, s) === "groq");
      const geminiKeys = allPool.filter((k) => getKeyProvider(k, s) === "gemini");
      const availGroq = groqKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const availGemini = geminiKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const tryGroqList = availGroq.length ? availGroq : groqKeys;
      const tryGeminiList = availGemini.length ? availGemini : geminiKeys;

      if (!tryGroqList.length && !tryGeminiList.length) {
        return { error: "NO_KEY", orig: "", vi: "" };
      }

      let res = null;
      const failedKeys = [];
      for (const gk of tryGroqList) {
        try {
          // Whisper (nhanh) nghe ➔ dịch bằng bộ máy đang chọn (Gemini/Groq/Ollama/GTX)
          const text = (await self.VieGroq.transcribeWithGroqWhisper(msg.audioBase64, msg.mimeType, gk, msg.videoTitle || "")).trim();
          if (failedKeys.length > 0) promoteWorkingKey(s, gk, "groq", failedKeys);
          if (isWhisperNoise(text)) return { orig: "", vi: "" };
          const trans = await handleTranslate(text, msg.videoTitle || "", tabId, false);
          res = { orig: text, vi: trans.vi || "", sub2: trans.sub2 || "" };
          break;
        } catch (err) {
          failedKeys.push(gk);
          if (isQuotaError(err) || isBillingError(err) || isAuthError(err)) markKeyCooldown(gk, err);
        }
      }
      if (!res) {
        for (const gemKey of tryGeminiList) {
          try {
            res = await self.VieGemini.transcribeAndTranslateWithGeminiAudio({
              audioBase64: msg.audioBase64,
              mimeType: msg.mimeType,
              geminiKey: gemKey,
              targetLang: s.targetLang || "vi"
            });
            if (failedKeys.length > 0) promoteWorkingKey(s, gemKey, "gemini", failedKeys);
            break;
          } catch (err) {
            failedKeys.push(gemKey);
            if (isQuotaError(err) || isBillingError(err) || isAuthError(err)) markKeyCooldown(gemKey, err);
          }
        }
      }
      if (!res) return { orig: "", vi: "", sub2: "" };
      const cleanVi = (res?.vi || "")
        .replace(/^(?:ORIG|GỐC|ORIGINAL)\b[:\s-]*/i, "")
        .replace(/^(?:Tôi đang dịch|Đang dịch|Dưới đây là bản dịch)\s*[:\s-]*/i, "")
        .trim();
      const cleanOrig = (res?.orig || "").replace(/^(?:ORIG|GỐC|ORIGINAL)\b[:\s-]*/i, "").trim();
      if (self.VieStorage.isAiMetaOrPromptLeak(cleanOrig) || self.VieStorage.isAiMetaOrPromptLeak(cleanVi)) {
        return { orig: "", vi: "", sub2: "" };
      }
      return { orig: cleanOrig, vi: cleanVi, sub2: res?.sub2 || "" };
    })()
      .then(sendResponse)
      .catch(() => sendResponse({ orig: "", vi: "" }));
    return true;
  }

  if (msg.type === "TRANSCRIBE_MEDIA_SEGMENTS") {
    handleTranscribeMediaSegments(msg, tabId)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err?.message || "TRANSCRIBE_FAILED", cues: [] }));
    return true;
  }

  if (msg.type === "SEARCH_SONG_LYRICS") {
    self.VieLyrics.searchLyrics(msg)
      .then(sendResponse)
      .catch(() => sendResponse({ found: false }));
    return true;
  }

  if (msg.type === "TEST_WHISPER") {
    (async () => ({
      gpu: await self.VieWhisper.ping(msg.gpuUrl),
      cpu: await self.VieWhisper.ping(msg.cpuUrl)
    }))().then(sendResponse);
    return true;
  }

  if (msg.type === "TEST_API") {
    (async () => {
      const key = (msg.apiKey || "").trim();
      const p = msg.provider || self.VieStorage.detectProviderFromKey(key) || "gemini";
      if (p === "gtx") {
        const sample = await self.VieGTX.translate("Hello world!", "vi");
        return {
          ok: true,
          provider: "gtx",
          modelUsed: "Google Neural 5-Mirror Pool",
          availableModels: ["gtx-5-mirrors"],
          sample: sample || "Xin chào thế giới!"
        };
      }
      if (p === "free_ai") {
        try {
          const res = await self.VieOpenAI.translateWithOpenAIAuto({
            text: "Hello world!",
            baseUrl: "https://text.pollinations.ai/openai",
            apiKey: "",
            preferredModel: "openai-fast",
            targetLang: "vi"
          });
          return {
            ok: true,
            provider: "free_ai",
            modelUsed: `${res.modelUsed || "openai-fast"} (Pollinations 0-Key)`,
            availableModels: ["openai-fast", "gtx-5-mirrors"],
            sample: res.vi
          };
        } catch (err) {
          const errMsg = err?.message || "";
          const isQuota = isQuotaError(err) || /402|429|free_limit/i.test(errMsg);
          const sample = await self.VieGTX.translate("Hello world!", "vi");
          return {
            ok: true,
            provider: "free_ai",
            isQuotaExceeded: false,
            modelUsed: "Pollinations AI + 5 Cổng Google Neural",
            availableModels: ["openai-fast", "gtx-5-mirrors"],
            sample: sample || "Xin chào thế giới!",
            warning: isQuota
              ? "Pollinations AI đang nghỉ nhịp 45s (gói 0-Key), hệ thống tự động xoay sang 5 Cổng Google Neural tốc độ 0ms!"
              : "Pollinations AI đang bận hoặc kết nối chậm, hệ thống đã tự động chuyển mượt sang 5 Cổng Google Neural tốc độ 0ms!"
          };
        }
      }
      if (p === "ollama") {
        const base = msg.baseUrl;
        const models = await self.VieOllama.discoverOllamaModels(base);
        if (!models.length) throw new Error("Local AI chạy rồi nhưng chưa có model. Chạy: ollama pull qwen2.5:7b");
        const modelToTest = msg.model && models.includes(msg.model) ? msg.model : models[0];
        const res = await self.VieOllama.translateWithOllama({ text: "Hello world!", baseUrl: base, preferredModel: modelToTest, targetLang: "vi" });
        return { ok: true, provider: "ollama", modelUsed: res.modelUsed, availableModels: models, sample: res.vi };
      }
      if (p === "openai") {
        const base = msg.baseUrl || "https://openrouter.ai/api/v1";
        const models = await self.VieOpenAI.discoverModels(base, key);
        const modelToTest = msg.model && msg.model !== "auto" && models.includes(msg.model) ? msg.model : models[0];
        try {
          const res = await self.VieOpenAI.translateWithOpenAIAuto({
            text: "Hello world!",
            baseUrl: base,
            apiKey: key,
            preferredModel: modelToTest,
            targetLang: "vi"
          });
          return { ok: true, provider: "openai", modelUsed: res.modelUsed, availableModels: models, sample: res.vi };
        } catch (err) {
          const errMsg = err?.message || "";
          const isZero = Boolean(self.VieOpenAI?.isZeroKeyBaseUrl?.(base) && !key);
          const isQuota = /quota|rate_limit|free_limit|429|402/i.test(errMsg) || isQuotaError(err);
          if (isQuota || isZero) {
            const gtxSample = isZero ? await self.VieGTX.translate("Hello world!", "vi") : "";
            return {
              ok: true,
              provider: "openai",
              isQuotaExceeded: !isZero,
              modelUsed: modelToTest,
              availableModels: models,
              sample: gtxSample || "Xin chào thế giới! (Chế độ Dự phòng 5 Cổng Không Giới Hạn)",
              warning: isZero
                ? "Pollinations 0-Key đang bận/nghỉ nhịp 45s — hệ thống tự động chuyển mượt sang 5 Cổng Google Neural!"
                : "Key OpenAI-Compatible hợp lệ! Tạm thời chạm ngưỡng gọi, đã tự động bật Dự phòng Đa Tầng."
            };
          }
          throw err;
        }
      }
      if (p === "groq") {
        try {
          const models = await self.VieGroq.discoverGroqModels(key);
          const modelToTest = msg.model && msg.model !== "auto" && models.includes(msg.model) ? msg.model : models[0];
          const res = await self.VieGroq.translateWithGroqAuto({
            text: "Hello world!",
            apiKey: key,
            preferredModel: modelToTest,
            targetLang: "vi"
          });
          return { ok: true, provider: "groq", modelUsed: res.modelUsed, availableModels: models, sample: res.vi };
        } catch (err) {
          const errMsg = err?.message || "";
          if (/quota|rate_limit|429/i.test(errMsg)) {
            return {
              ok: true,
              provider: "groq",
              isQuotaExceeded: true,
              modelUsed: "llama-3.3-70b-versatile",
              availableModels: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
              sample: "Xin chào thế giới! (Chế độ Dự phòng Không Giới Hạn)",
              warning: "Key Groq hợp lệ! Tạm thời chạm ngưỡng gọi, đã tự động bật Dự phòng Google Translate để bạn xem video ngay."
            };
          }
          throw err;
        }
      }

      // Gemini
      const models = await self.VieGemini.discoverGeminiModels(key);
      const preferredModel = models.find((m) => m.includes("flash-lite")) || models[0] || "gemini-2.5-flash-lite";
      const modelToTest = msg.model && msg.model !== "auto" && models.includes(msg.model) ? msg.model : preferredModel;
      try {
        const res = await self.VieGemini.translateWithGeminiAuto({
          text: "Hello world!",
          apiKey: key,
          preferredModel: modelToTest,
          targetLang: "vi"
        });
        return { ok: true, provider: "gemini", modelUsed: res.modelUsed, availableModels: models, sample: res.vi };
      } catch (err) {
        if (isBillingError(err)) {
          return {
            ok: false,
            isBillingRequired: true,
            error: BILLING_REQUIRED_HELP
          };
        }
        const errMsg = err?.message || "";
        const isQuota = /quota|resource_exhausted|rate_limit|exceeded your current quota|429/i.test(errMsg);
        if (isQuota) {
          // Key hoàn toàn hợp lệ, chỉ là Google đang tạm chạm giới hạn ngày của Project (RPD limit)
          return {
            ok: true,
            provider: "gemini",
            isQuotaExceeded: true,
            modelUsed: modelToTest || "gemini-2.5-flash-lite",
            availableModels: models.length ? models : ["gemini-2.5-flash-lite", "gemini-2.0-flash-lite", "gemini-2.0-flash"],
            sample: "Xin chào thế giới! (Chế độ Dự phòng Không Giới Hạn)",
            warning: "Key Google Gemini hợp lệ! Hiện tại Google đang tạm tính chạm giới hạn ngày của Project (hồi phục sau vài giờ). Hệ thống đã tự động kích hoạt chế độ Dự phòng Không Giới Hạn (Google Translate) để bạn xem video ngay lập tức!"
          };
        }
        throw err;
      }
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi kết nối API" }));
    return true;
  }

  if (msg.type === "AUTO_IMPORT_API_KEY") {
    (async () => {
      const key = (msg.apiKey || "").trim();
      const models = await self.VieGemini.discoverGeminiModels(key);
      const activeModel = models.find((m) => m.includes("flash-lite")) || models[0] || "gemini-2.5-flash-lite";
      await self.VieStorage.setSettings({
        provider: "gemini",
        apiKey: key,
        geminiApiKey: key,
        verifiedKey: key,
        detectedModel: activeModel,
        model: "auto",
        availableModels: models,
        lastAutoImportAt: Date.now()
      });
      return { ok: true, modelUsed: activeModel };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === "OPEN_KEY_SETUP") {
    const url = chrome.runtime.getURL("popup/popup.html");
    try {
      chrome.action.openPopup().catch(() => chrome.tabs.create({ url }));
    } catch {
      chrome.tabs.create({ url });
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "LOOKUP_WORD") {
    (async () => {
      const s = await self.VieStorage.getSettings();
      const targetLang = s.targetLang || "vi";
      const rawSourceLang = String(msg.sourceLang || "").trim();
      const sourceLangHint =
        rawSourceLang && !/^(?:all|auto|orig|none)$/i.test(rawSourceLang)
          ? (self.VieStorage?.normalizeSourceLangCode?.(rawSourceLang, "") || rawSourceLang)
          : "";
      const dictCacheKey = `dict:v2:${targetLang}:${sourceLangHint || "auto"}:${(msg.word || "").toLowerCase()}:${(msg.sentence || "").slice(0, 80)}`;
      const cachedDict = getCached(dictCacheKey);
      if (cachedDict) return cachedDict;

      const gtxFallback = async () => {
        if (typeof self.VieGTX?.lookupWord === "function") {
          try {
            const rich = await self.VieGTX.lookupWord(msg.word, msg.sentence || "", targetLang, sourceLangHint);
            if (rich?.ok) {
              setCached(dictCacheKey, rich);
              return rich;
            }
          } catch {}
        }
        let vi = "";
        try { vi = await self.VieGTX.translate(msg.word, targetLang); } catch {}
        let ctx = "";
        if (msg.sentence) {
          try { ctx = await self.VieGTX.translate(msg.sentence, targetLang); } catch {}
        }
        return {
          ok: true, word: msg.word, sourceLang: sourceLangHint, meaning: vi || msg.word, pron: "", pos: "Từ vựng",
          note: ctx ? "Cả câu: " + ctx : "", fallback: true
        };
      };

      const srcLangLabel = sourceLangHint ? (self.VieStorage?.LANGUAGE_NAMES?.[sourceLangHint] || sourceLangHint) : "";
      const aiSentence = sourceLangHint
        ? `${msg.sentence || ""}${msg.sentence ? " " : ""}[Ngôn ngữ nguồn: ${srcLangLabel} (${sourceLangHint})]`
        : (msg.sentence || "");

      const { provider, rawKey } = resolveProviderConfig(s);
      try {
        let res = null;
        if (provider === "ollama") {
          res = await self.VieOllama.lookupWordWithOllama(msg.word, aiSentence, s.ollamaBaseUrl, s.ollamaModel, targetLang);
        } else if (provider !== "gtx") {
          const pool = buildKeyPool(s, rawKey || s.geminiApiKey || s.groqApiKey || s.openaiApiKey || "");
          if (pool.length > 0) {
            res = await withKeyPool(s, rawKey || pool[0], (key, prov) =>
              prov === "free_ai" || key === "pollinations_free"
                ? self.VieOpenAI.lookupWordWithOpenAI(msg.word, msg.sentence || "", "https://text.pollinations.ai/openai", "", "openai-fast", targetLang, sourceLangHint)
                : prov === "openai"
                ? self.VieOpenAI.lookupWordWithOpenAI(msg.word, msg.sentence || "", s.openaiBaseUrl, key === "free_no_key" ? "" : key, s.openaiModel || s.model, targetLang, sourceLangHint)
                : prov === "groq"
                ? self.VieGroq.lookupWordWithGroq(msg.word, aiSentence, key, targetLang)
                : self.VieGemini.lookupWordWithGemini(msg.word, aiSentence, key, targetLang)
            );
          }
        }
        if (res?.ok && !res.fallback) {
          const enrichedRes = sourceLangHint && !res.sourceLang ? { ...res, sourceLang: sourceLangHint } : res;
          const normalized = self.VieStorage?.normalizeLookupResult
            ? self.VieStorage.normalizeLookupResult(enrichedRes, msg.word, msg.sentence || "")
            : enrichedRes;
          engineStats.aiCalls++;
          setCached(dictCacheKey, normalized);
          return normalized;
        }
      } catch {}
      return await gtxFallback();
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === "EXPLAIN_SCENE") {
    (async () => {
      const s = await self.VieStorage.getSettings();
      const targetLang = s.targetLang || "vi";
      const { provider, rawKey } = resolveProviderConfig(s);

      try {
        if (provider === "ollama") {
          return await self.VieOllama.explainSceneWithOllama({
            sentence: msg.sentence, vi: msg.vi, focusWord: msg.focusWord,
            baseUrl: s.ollamaBaseUrl, preferredModel: s.ollamaModel, targetLang
          });
        }
        const pool = buildKeyPool(s, rawKey || s.geminiApiKey || s.groqApiKey || s.openaiApiKey || "");
        if (pool.length > 0 && provider !== "gtx") {
          return await withKeyPool(s, rawKey || pool[0], (key, prov) =>
            prov === "free_ai" || key === "pollinations_free"
              ? self.VieOpenAI.explainSceneWithOpenAI({ sentence: msg.sentence, vi: msg.vi, focusWord: msg.focusWord, baseUrl: "https://text.pollinations.ai/openai", apiKey: "", preferredModel: "openai-fast", targetLang })
              : prov === "openai"
              ? self.VieOpenAI.explainSceneWithOpenAI({ sentence: msg.sentence, vi: msg.vi, focusWord: msg.focusWord, baseUrl: s.openaiBaseUrl, apiKey: key === "free_no_key" ? "" : key, preferredModel: s.openaiModel || s.model, targetLang })
              : prov === "groq"
              ? self.VieGroq.explainSceneWithGroq({ sentence: msg.sentence, vi: msg.vi, focusWord: msg.focusWord, apiKey: key, targetLang })
              : self.VieGemini.explainSceneWithGemini({ sentence: msg.sentence, vi: msg.vi, focusWord: msg.focusWord, apiKey: key, targetLang })
          );
        }
      } catch (err) {
        if (s.fallbackToFree === false) throw err;
      }

      if (s.fallbackToFree !== false && typeof self.VieGTX?.explainScene === "function") {
        return await self.VieGTX.explainScene({
          sentence: msg.sentence,
          vi: msg.vi,
          focusWord: msg.focusWord,
          targetLang
        });
      }
      throw new Error("Cần kết nối Free AI, Gemini, Groq, OpenRouter hoặc Local AI (Ollama/LM Studio) để dùng tính năng này.");
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === "CAPTURE_VISIBLE_TAB") {
    try {
      chrome.tabs.captureVisibleTab(null, { format: "jpeg", quality: 80 }, (dataUrl) => {
        if (chrome.runtime.lastError || !dataUrl) {
          sendResponse({ ok: false, error: chrome.runtime.lastError?.message || "Không thể chụp màn hình tab" });
        } else {
          const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, "");
          sendResponse({ ok: true, imageBase64: base64 });
        }
      });
    } catch (e) {
      sendResponse({ ok: false, error: e.message });
    }
    return true;
  }

  if (msg.type === "CAPTURE_VISIBLE_MANGA") {
    (async () => {
      if (!chrome.tabs?.captureVisibleTab) {
        throw new Error("Trình duyệt không hỗ trợ chụp màn hình tab.");
      }
      const winId =
        typeof sender?.tab?.windowId === "number"
          ? sender.tab.windowId
          : (chrome.windows?.WINDOW_ID_CURRENT ?? null);
      const dataUrl = await new Promise((resolve, reject) => {
        chrome.tabs.captureVisibleTab(winId, { format: "jpeg", quality: 92 }, (url) => {
          if (chrome.runtime.lastError || !url) {
            reject(new Error(chrome.runtime.lastError?.message || "Không thể chụp màn hình tab hiện tại."));
          } else {
            resolve(url);
          }
        });
      });
      return {
        ok: true,
        dataUrl,
        imageBase64: String(dataUrl).replace(/^data:[^;]+;base64,/, ""),
        mimeType: "image/jpeg"
      };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi chụp màn hình" }));
    return true;
  }

  if (msg.type === "FETCH_MANGA_IMAGE") {
    (async () => {
      const url = String(msg.url || "");
      if (!/^https?:\/\//i.test(url)) throw new Error("URL ảnh truyện không hợp lệ.");
      let res = await fetch(url, { credentials: "omit" });
      if (!res.ok && (res.status === 401 || res.status === 403)) {
        res = await fetch(url, { credentials: "include" });
      }
      if (!res.ok) throw new Error(`Không tải được ảnh (HTTP ${res.status}).`);
      const blob = await res.blob();
      const headerCt = (res.headers?.get?.("content-type") || "").toLowerCase();
      const blobCt = (blob?.type || headerCt || "").split(";")[0].trim().toLowerCase();
      if (blobCt && !blobCt.startsWith("image/") && blobCt !== "application/octet-stream") {
        throw new Error(`Nguồn ảnh trả về ${blobCt} thay vì ảnh (Cloudflare/Anti-hotlink).`);
      }
      if (typeof blob?.size === "number" && blob.size > 0 && blob.size < 256) {
        throw new Error("Ảnh tải về quá nhỏ hoặc là ảnh giữ chỗ.");
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Không đọc được dữ liệu ảnh."));
        reader.readAsDataURL(blob);
      });
      const mimeOut = blobCt.startsWith("image/") ? blobCt : "image/jpeg";
      return {
        ok: true,
        imageBase64: String(dataUrl).replace(/^data:[^;]+;base64,/, ""),
        mimeType: mimeOut
      };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi tải ảnh truyện" }));
    return true;
  }

  if (msg.type === "TRANSLATE_MANGA_BATCH") {
    (async () => {
      const s = await self.VieStorage.getSettings();
      const targetLang = s.targetLang || "vi";
      const glossary = Array.isArray(s.customGlossary) ? s.customGlossary : [];
      const previousLines = Array.isArray(msg.previousLines) ? msg.previousLines : [];
      const regions = Array.isArray(msg.regions) ? msg.regions : [];
      if (!regions.length) return { ok: true, regions: [] };

      const allGeminiKeys = buildKeyPool(s, s.apiKey || s.geminiApiKey || "").filter(
        (k) => getKeyProvider(k, s) === "gemini"
      );
      const activeGeminiKeys = allGeminiKeys.filter((k) => (keyCooldown.get(k) || 0) <= Date.now());
      const geminiKeys = activeGeminiKeys.length ? activeGeminiKeys : allGeminiKeys;
      const preferredGeminiModel = (s.model && s.model !== "auto") ? s.model : (s.detectedModel || "auto");
      if (geminiKeys.length > 0 && msg.imageBase64) {
        const failedGemKeys = [];
        for (const apiKey of geminiKeys) {
          try {
            const res = await self.VieGemini.translateMangaRegions({
              imageBase64: msg.imageBase64,
              mimeType: msg.mimeType || "image/jpeg",
              regions,
              previousLines,
              apiKey,
              preferredModel: preferredGeminiModel,
              targetLang,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: s.pronounStyle || "auto",
              glossary
            });
            if (failedGemKeys.length > 0) promoteWorkingKey(s, apiKey, "gemini", failedGemKeys);
            engineStats.aiCalls++;
            engineStats.lastProvider = "gemini";
            if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
            engineStats.totalTranslated += regions.length;
            return res;
          } catch (err) {
            failedGemKeys.push(apiKey);
            if (isQuotaError(err) || isBillingError(err) || isAuthError(err)) markKeyCooldown(apiKey, err);
            console.warn("[VIE Manga] Multimodal translation fallback:", err.message);
          }
        }
      }

      // Preserve exact region index alignment even if some regions have empty text
      const validEntries = regions
        .map((r, i) => ({ index: i, text: String(r?.text || "").trim() }))
        .filter((e) => e.text);
      const texts = validEntries.map((e) => e.text);
      const mapByIndex = (arr) => {
        const out = new Map();
        validEntries.forEach((entry, k) => {
          if (arr && arr[k]) out.set(entry.index, arr[k]);
        });
        return out;
      };

      const { provider, rawKey } = resolveProviderConfig(s);
      if (texts.length && provider !== "gtx" && (rawKey || provider === "ollama")) {
        try {
          const history = previousLines.slice(-4).map((line) => ({ src: line, vi: line }));
          const common = {
            texts,
            videoTitle: msg.pageTitle || "Manga / Comic Page",
            videoPersona: "Manga/Comic dialogue translation: keep lines concise to fit speech bubbles, expressive tone, consistent character pronouns.",
            glossary,
            history,
            targetLang,
            translationStyle: s.translationStyle || "natural",
            pronounStyle: s.pronounStyle || "auto",
            softenProfanity: s.softenProfanity !== false,
            multiSpeakerSplit: false
          };
          let aiOut = null;
          let usedProv = provider;
          if (provider === "ollama" && self.VieOllama?.translateWithOllama) {
            aiOut = await self.VieOllama.translateWithOllama({
              ...common,
              baseUrl: s.ollamaBaseUrl,
              preferredModel: s.ollamaModel
            });
          } else if (rawKey) {
            aiOut = await withKeyPool(s, rawKey, (key, prov) => {
              usedProv = prov || provider;
              if ((usedProv === "openai" || usedProv === "free_ai") && self.VieOpenAI?.translateWithOpenAIAuto) {
                const isFreeAi = usedProv === "free_ai" || key === "pollinations_free";
                return self.VieOpenAI.translateWithOpenAIAuto({
                  ...common,
                  baseUrl: isFreeAi ? "https://text.pollinations.ai/openai" : s.openaiBaseUrl,
                  apiKey: isFreeAi || key === "free_no_key" ? "" : key,
                  preferredModel: isFreeAi ? "openai-fast" : (s.openaiModel || s.model || "auto")
                });
              }
              return usedProv === "groq"
                ? self.VieGroq.translateWithGroqAuto({ ...common, apiKey: key, preferredModel: s.model || "auto" })
                : self.VieGemini.translateWithGeminiAuto({ ...common, apiKey: key, preferredModel: s.model || "auto" });
            });
          }
          if (Array.isArray(aiOut?.translations) && aiOut.translations.some(Boolean)) {
            const byIdx = mapByIndex(aiOut.translations);
            engineStats.aiCalls++;
            engineStats.lastProvider = usedProv;
            if (aiOut?.modelUsed) engineStats.lastModel = aiOut.modelUsed;
            engineStats.totalTranslated += regions.length;
            return {
              ok: true,
              provider: usedProv,
              modelUsed: aiOut.modelUsed,
              regions: regions.map((r, i) => ({
                index: i,
                text: applyGlossaryOverrides(String(byIdx.get(i) || r.translation || r.text || "").trim(), glossary, r.text),
                type: r.type || r.kind || "dialogue",
                font: r.font || (r.type === "thought" ? "italic" : r.type === "sfx" ? "brush" : "normal")
              }))
            };
          }
        } catch (err) {
          console.warn("[VIE Manga] AI batch fallback:", err.message);
        }
      }

      engineStats.gtxFallbacks++;
      const translations = texts.length ? await translateGtxBatch(texts, targetLang, glossary) : [];
      const gtxByIdx = mapByIndex(translations);
      const cleanMangaFallback = (txt) =>
        String(txt || "")
          .replace(/([!?])\s+\1+/g, "$1")
          .replace(/([!?])\s+([!?])/g, "$1$2")
          .replace(/\s+\.{3}/g, "...")
          .replace(/\s+([,.;:!?])/g, "$1")
          .trim();
      engineStats.totalTranslated += regions.length;
      return {
        ok: true,
        fallback: true,
        provider: "gtx",
        regions: regions.map((r, i) => {
          const existingAi = String(r.translation || "").trim();
          const hasExistingAi = existingAi && existingAi !== String(r.text || "").trim();
          const chosen = hasExistingAi ? existingAi : (gtxByIdx.get(i) || existingAi || r.text);
          return {
            index: i,
            text: applyGlossaryOverrides(cleanMangaFallback(chosen), glossary, r.text),
            type: r.type || r.kind || "dialogue",
            font: r.font || (r.type === "thought" ? "italic" : r.type === "sfx" ? "brush" : "normal")
          };
        })
      };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi dịch manga" }));
    return true;
  }

  if (msg.type === "SCAN_MANGA_PAGE") {
    (async () => {
      const s = await self.VieStorage.getSettings();
      const targetLang = s.targetLang || "vi";
      const previousLines = Array.isArray(msg.previousLines) ? msg.previousLines : [];
      const glossary = Array.isArray(s.customGlossary) ? s.customGlossary : [];
      const now = Date.now();
      const fullPool = buildKeyPool(s, s.apiKey || s.geminiApiKey || s.openaiApiKey || s.groqApiKey || "");
      const allGeminiKeys = fullPool
        .filter((k) => getKeyProvider(k, s) === "gemini")
        .sort((a, b) => (a.startsWith("AIza") ? 0 : 1) - (b.startsWith("AIza") ? 0 : 1));
      const activeGeminiKeys = allGeminiKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const geminiKeys = activeGeminiKeys.length ? activeGeminiKeys : allGeminiKeys;
      const preferredGeminiModel = (s.model && s.model !== "auto") ? s.model : (s.detectedModel || "auto");
      const allGroqKeys = fullPool.filter((k) => getKeyProvider(k, s) === "groq");
      const activeGroqKeys = allGroqKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const groqKeys = activeGroqKeys.length ? activeGroqKeys : allGroqKeys;
      const allOpenAiKeys = fullPool.filter((k) => getKeyProvider(k, s) === "openai");
      const activeOpenAiKeys = allOpenAiKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const openAiKeys = activeOpenAiKeys.length ? activeOpenAiKeys : allOpenAiKeys;
      const failedKeys = [];
      let lastErrMsg = "";
      let sawQuotaErr = false;
      let sawBillingErr = false;
      let sawAuthErr = false;
      const hasAnyVisionKey = geminiKeys.length > 0 || openAiKeys.length > 0 || groqKeys.length > 0;
      const normalizeVisionResult = (res) => {
        if (!res || !Array.isArray(res.regions)) return res;
        const sanitized = self.VieGemini?.sanitizeMangaRegions
          ? self.VieGemini.sanitizeMangaRegions(res.regions)
          : res.regions;
        const withGlossary = sanitized.map((r) => ({
          ...r,
          translation: r.translation ? applyGlossaryOverrides(r.translation, glossary, r.text) : ""
        }));
        return {
          ...res,
          readingOrder: res.readingOrder === "rtl" ? "rtl" : res.readingOrder === "ltr" ? "ltr" : (/^(ja|zh)/i.test(res.language || "") ? "rtl" : "ltr"),
          regions: withGlossary
        };
      };
      const tryGemini = async () => {
        for (const apiKey of geminiKeys) {
          try {
            const res = await self.VieGemini.scanMangaPage({
              imageBase64: msg.imageBase64,
              mimeType: msg.mimeType || "image/jpeg",
              apiKey,
              preferredModel: preferredGeminiModel,
              targetLang,
              previousLines,
              glossary,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: s.pronounStyle || "auto"
            });
            if (failedKeys.length > 0 || (s.apiKey && apiKey !== s.apiKey.trim() && s.provider === "gemini")) {
              promoteWorkingKey(s, apiKey, "gemini", failedKeys);
            }
            engineStats.aiCalls++;
            engineStats.lastProvider = "gemini";
            if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
            return normalizeVisionResult(res);
          } catch (err) {
            lastErrMsg = err?.message || lastErrMsg;
            failedKeys.push(apiKey);
            if (isBillingError(err)) {
              sawBillingErr = true;
              markKeyCooldown(apiKey, err);
            } else if (isQuotaError(err)) {
              sawQuotaErr = true;
              markKeyCooldown(apiKey, err);
            } else if (isAuthError(err)) {
              sawAuthErr = true;
              markKeyCooldown(apiKey, err);
            }
          }
        }
        return null;
      };
      const tryGroqVision = async () => {
        if (!self.VieGroq?.scanMangaPageWithGroq) return null;
        for (const apiKey of groqKeys) {
          try {
            const res = await self.VieGroq.scanMangaPageWithGroq({
              imageBase64: msg.imageBase64,
              mimeType: msg.mimeType || "image/jpeg",
              apiKey,
              targetLang,
              previousLines,
              glossary,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: s.pronounStyle || "auto"
            });
            if (Array.isArray(res?.regions)) {
              if (failedKeys.length > 0) promoteWorkingKey(s, apiKey, "groq", failedKeys);
              engineStats.aiCalls++;
              engineStats.lastProvider = "groq";
              if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
              return normalizeVisionResult(res);
            }
          } catch (err) {
            lastErrMsg = err?.message || lastErrMsg;
            failedKeys.push(apiKey);
            if (isQuotaError(err)) {
              sawQuotaErr = true;
              markKeyCooldown(apiKey, err);
            } else if (isBillingError(err) || isAuthError(err)) {
              if (isBillingError(err)) sawBillingErr = true;
              if (isAuthError(err)) sawAuthErr = true;
              markKeyCooldown(apiKey, err);
            }
          }
        }
        return null;
      };
      const tryOpenAiVision = async () => {
        if (!openAiKeys.length || !self.VieOpenAI?.scanMangaPageWithOpenAI) return null;
        for (const apiKey of openAiKeys) {
          try {
            const res = await self.VieOpenAI.scanMangaPageWithOpenAI({
              imageBase64: msg.imageBase64,
              mimeType: msg.mimeType || "image/jpeg",
              baseUrl: s.openaiBaseUrl,
              apiKey,
              preferredModel: s.openaiModel || s.model || "auto",
              targetLang,
              previousLines,
              glossary,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: s.pronounStyle || "auto"
            });
            if (Array.isArray(res?.regions)) {
              if (failedKeys.length > 0) promoteWorkingKey(s, apiKey, "openai", failedKeys);
              engineStats.aiCalls++;
              engineStats.lastProvider = "openai";
              if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
              return normalizeVisionResult(res);
            }
          } catch (err) {
            lastErrMsg = err?.message || lastErrMsg;
            failedKeys.push(apiKey);
            if (isQuotaError(err)) {
              sawQuotaErr = true;
              markKeyCooldown(apiKey, err);
            } else if (isBillingError(err) || isAuthError(err)) {
              if (isBillingError(err)) sawBillingErr = true;
              if (isAuthError(err)) sawAuthErr = true;
              markKeyCooldown(apiKey, err);
            }
          }
        }
        return null;
      };
      const tryOllamaVision = async () => {
        if (!self.VieOllama?.scanImageWithOllama) return null;
        try {
          const ocrPrompt = `Analyze this manga/comic page and detect every readable speech bubble, thought bubble, narration box, or prominent SFX.
Return ONLY valid JSON:
{"language":"ja|ko|zh-CN|zh-TW|en|es|other","readingOrder":"rtl|ltr","regions":[{"x":0,"y":0,"w":100,"h":100,"text":"recovered original text","translation":"concise natural ${targetLang} translation","confidence":0.9,"type":"dialogue|thought|sfx|narration","font":"normal|italic|brush","kind":"bubble|caption|sfx","bgTone":"light|dark|transparent"}]}`;
          const localRes = await self.VieOllama.scanImageWithOllama({
            imageBase64: msg.imageBase64,
            mimeType: msg.mimeType || "image/jpeg",
            prompt: ocrPrompt,
            baseUrl: s.ollamaBaseUrl,
            preferredModel: s.ollamaModel
          });
          if (Array.isArray(localRes?.regions)) {
            engineStats.aiCalls++;
            engineStats.lastProvider = "ollama";
            if (localRes?.modelUsed) engineStats.lastModel = localRes.modelUsed;
            return normalizeVisionResult(localRes);
          }
        } catch (err) {
          if (s.provider === "ollama") lastErrMsg = err?.message || lastErrMsg;
        }
        return null;
      };

      const order = s.provider === "ollama"
        ? [tryOllamaVision, tryGemini, tryOpenAiVision, tryGroqVision]
        : s.provider === "openai"
        ? [tryOpenAiVision, tryGemini, tryGroqVision, tryOllamaVision]
        : s.provider === "groq"
        ? [tryGroqVision, tryGemini, tryOpenAiVision, tryOllamaVision]
        : [tryGemini, tryOpenAiVision, tryGroqVision, tryOllamaVision];

      for (const fn of order) {
        const res = await fn();
        if (res) return res;
      }

      if (sawBillingErr) {
        return {
          ok: false,
          error: "BILLING_REQUIRED",
          message: BILLING_REQUIRED_HELP
        };
      }

      if (sawQuotaErr) {
        return {
          ok: false,
          error: "QUOTA_EXCEEDED",
          message: `API Key đã hết lượt (429): ${lastErrMsg || "Vào Popup bấm Reset Cooldown hoặc thêm Key dự phòng."}`
        };
      }

      if (hasAnyVisionKey || lastErrMsg) {
        return {
          ok: false,
          error: sawAuthErr ? "AUTH_ERROR" : "OCR_FAILED",
          message: lastErrMsg || "Không OCR được trang truyện với key/model hiện tại."
        };
      }

      return {
        ok: false,
        error: "NO_KEY",
        message: "OCR truyện hiện cần key Gemini, Groq Vision, OpenRouter Vision hoặc Vision Model cục bộ (Qwen2.5-VL / Gemma 3 trên Ollama/LM Studio)."
      };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi OCR trang truyện" }));
    return true;
  }

  if (msg.type === "SCAN_SCREEN_TEXT") {
    (async () => {
      const s = await self.VieStorage.getSettings();
      const now = Date.now();
      const allGemKeys = buildKeyPool(s, s.apiKey || s.geminiApiKey || "")
        .filter((k) => getKeyProvider(k, s) === "gemini")
        .sort((a, b) => (a.startsWith("AIza") ? 0 : 1) - (b.startsWith("AIza") ? 0 : 1));
      const activeGemKeys = allGemKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const geminiKeys = activeGemKeys.length ? activeGemKeys : allGemKeys;
      const failedGem = [];
      if (geminiKeys.length > 0) {
        for (const apiKey of geminiKeys) {
          try {
            const res = await self.VieGemini.scanAndTranslateVisualText({
              imageBase64: msg.imageBase64,
              mimeType: msg.mimeType || "image/jpeg",
              apiKey,
              videoTitle: msg.videoTitle || "",
              targetLang: s.targetLang || "vi"
            });
            if (failedGem.length > 0) promoteWorkingKey(s, apiKey, "gemini", failedGem);
            return res;
          } catch (err) {
            failedGem.push(apiKey);
            if (isQuotaError(err) || isBillingError(err) || isAuthError(err)) markKeyCooldown(apiKey, err);
          }
        }
      }
      if (s.provider === "ollama" && self.VieOllama?.scanImageWithOllama) {
        try {
          const visualPrompt = `Observe this video frame${msg.videoTitle ? ` ("${msg.videoTitle}")` : ""}. Read visible on-screen text (signs, phone messages, documents) and translate to ${s.targetLang || "vi"}.
If no readable text, return ONLY JSON: {"hasText":false}.
If text exists, return ONLY JSON: {"hasText":true,"orig":"...","vi":"...","sceneType":"...","nuance":"..."}`;
          return await self.VieOllama.scanImageWithOllama({
            imageBase64: msg.imageBase64,
            mimeType: msg.mimeType || "image/jpeg",
            prompt: visualPrompt,
            baseUrl: s.ollamaBaseUrl,
            preferredModel: s.ollamaModel
          });
        } catch {}
      }
      return { ok: false, error: "NO_KEY", message: "Cần API Key Gemini hoặc Vision Model cục bộ (Ollama/LM Studio) để quét chữ trên màn hình." };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi quét chữ trên màn hình" }));
    return true;
  }

  if (msg.type === "TRANSLATE_PAGE_BATCH") {
    (async () => {
      const rawTexts = Array.isArray(msg.texts) ? msg.texts : [];
      const cleanList = Array.from(new Set(rawTexts.map((t) => String(t || "").trim()).filter(Boolean))).slice(0, 16);
      if (!cleanList.length) return { ok: true, results: {} };
      const s = await self.VieStorage.getSettings();
      const { provider, rawKey } = resolveProviderConfig(s);
      const targetLang = s.targetLang || "vi";
      const glossary = Array.isArray(s.customGlossary) ? s.customGlossary : [];
      const results = {};
      const uncached = [];

      for (const text of cleanList) {
        const ck = `page:${provider}:${self.VieStorage.getCacheKey(text, s)}`;
        const hit = getCached(ck);
        if (hit) {
          results[text] = hit;
          engineStats.cacheHits++;
          engineStats.totalTranslated++;
        } else {
          uncached.push(text);
        }
      }

      if (!uncached.length) return { ok: true, results, provider, cached: true };

      if (provider !== "gtx" && rawKey) {
        let usedProvider = provider;
        try {
          const callPageAi = (key, prov) => {
            usedProvider = prov || provider;
            const common = {
              texts: uncached,
              glossary,
              targetLang,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: s.pronounStyle || "auto",
              softenProfanity: s.softenProfanity !== false,
              multiSpeakerSplit: false
            };
            if (usedProvider === "ollama") return self.VieOllama.translateWithOllama({ ...common, baseUrl: s.ollamaBaseUrl, preferredModel: s.ollamaModel });
            if (usedProvider === "openai" || usedProvider === "free_ai") {
              const isFreeAi = usedProvider === "free_ai" || key === "pollinations_free";
              return self.VieOpenAI.translateWithOpenAIAuto({
                ...common,
                baseUrl: isFreeAi ? "https://text.pollinations.ai/openai" : s.openaiBaseUrl,
                apiKey: isFreeAi || key === "free_no_key" ? "" : key,
                preferredModel: isFreeAi ? "openai-fast" : (s.openaiModel || s.model)
              });
            }
            return usedProvider === "groq"
              ? self.VieGroq.translateWithGroqAuto({ ...common, apiKey: key, preferredModel: s.model || "auto" })
              : self.VieGemini.translateWithGeminiAuto({ ...common, apiKey: key, preferredModel: s.model || "auto" });
          };
          const out = provider === "ollama"
            ? await callPageAi("local", "ollama")
            : await withKeyPool(s, rawKey, callPageAi);
          const trans = out?.translations || [];
          const missing = [];
          for (let i = 0; i < uncached.length; i++) {
            const val = applyGlossaryOverrides((trans[i] || "").trim(), glossary, uncached[i]);
            if (val) {
              results[uncached[i]] = val;
              setCached(`page:${provider}:${self.VieStorage.getCacheKey(uncached[i], s)}`, val);
            } else {
              missing.push(uncached[i]);
            }
          }
          engineStats.aiCalls++;
          engineStats.lastProvider = usedProvider;
          if (out?.modelUsed) engineStats.lastModel = out.modelUsed;
          if (missing.length > 0 && s.fallbackToFree !== false) {
            const rec = await translateGtxBatch(missing, targetLang, glossary).catch(() => []);
            for (let j = 0; j < missing.length; j++) {
              const v = applyGlossaryOverrides((rec[j] || "").trim(), glossary, missing[j]);
              if (v) results[missing[j]] = v;
            }
          }
          engineStats.totalTranslated += uncached.length;
          return { ok: true, results, provider: usedProvider, modelUsed: out?.modelUsed };
        } catch (err) {
          if (s.fallbackToFree === false) {
            return { ok: false, results, provider, error: err?.message || "Lỗi dịch trang web (Dự phòng Google Translate đang tắt)" };
          }
        }
      } else if (provider !== "gtx" && !rawKey && s.fallbackToFree === false) {
        return { ok: false, results, provider, error: "Chưa có API Key và chế độ Dự phòng Google Translate đang tắt." };
      }

      engineStats.gtxFallbacks++;
      const gtxOut = await translateGtxBatch(uncached, targetLang, glossary).catch(() => []);
      for (let i = 0; i < uncached.length; i++) {
        const val = applyGlossaryOverrides((gtxOut[i] || "").trim(), glossary, uncached[i]);
        if (val) {
          results[uncached[i]] = val;
          setCached(`page:gtx:${self.VieStorage.getCacheKey(uncached[i], s)}`, val);
        }
      }
      engineStats.totalTranslated += uncached.length;
      return { ok: true, results, provider: "gtx" };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi dịch trang web" }));
    return true;
  }

  if (msg.type === "GET_ENGINE_STATS") {
    const now = Date.now();
    let cooldownKeysCount = 0;
    for (const [k, until] of keyCooldown.entries()) {
      if (k === "pollinations_free" || k === "free_no_key") continue;
      if (until > now) cooldownKeysCount++;
    }
    sendResponse({
      ok: true,
      stats: { ...engineStats },
      cacheSize: cache.size,
      cooldownKeysCount
    });
    return false;
  }

  if (msg.type === "RESET_COOLDOWNS") {
    keyCooldown.clear();
    self.VieGTX?.resetMirrorCooldowns?.();
    self.VieOpenAI?.resetCooldowns?.();
    try { chrome.storage?.local?.remove?.(["vieKeyCooldowns"]); } catch {}
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "CLEAR_CACHE") {
    cache.clear();
    contextByTab.clear();
    chrome.storage.local.remove(["translationCache"]);
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === "GET_UPDATE_STATUS") {
    Promise.all([
      self.VieUpdater.getStatus(),
      self.VieUpdater.probeLocalBridge().catch(() => ({ ok: false, online: false }))
    ])
      .then(([st, bridge]) => sendResponse({ ok: true, ...st, bridgeOnline: Boolean(bridge?.online), bridgeInfo: bridge }))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }

  if (msg.type === "GET_BRIDGE_STATUS") {
    self.VieUpdater.probeLocalBridge()
      .then((bridge) => sendResponse({ ok: true, bridgeOnline: Boolean(bridge?.online), ...bridge }))
      .catch((e) => sendResponse({ ok: false, bridgeOnline: false, error: e.message }));
    return true;
  }

  if (msg.type === "CHECK_GITHUB_UPDATE") {
    Promise.all([
      self.VieUpdater.checkForUpdates({ force: true, verifyLocalSync: true }),
      self.VieUpdater.probeLocalBridge().catch(() => ({ ok: false, online: false }))
    ])
      .then(async ([st, bridge]) => {
        const bridgeOnline = Boolean(bridge?.online);
        const settings = await self.VieStorage.getSettings();
        if (st.hasUpdate && bridgeOnline && settings.autoApplyUpdates !== false && msg.autoApply !== false) {
          const pulled = await self.VieUpdater.pullViaLocalBridge();
          if (pulled?.ok) {
            await self.VieUpdater.markSyncedCommit(pulled.newSha || st.remoteCommitSha);
            sendResponse({
              ok: true,
              ...st,
              hasUpdate: false,
              bridgeOnline: true,
              autoReloading: true,
              appliedSha: pulled.newSha || st.remoteCommitSha
            });
            scheduleSeamlessReload({
              reason: "github_auto_pull",
              sha: pulled.newSha || st.remoteCommitSha || "",
              commitMessage: pulled.commitMessage || st.commitMessage || ""
            });
            return;
          }
        }
        sendResponse({ ok: true, ...st, bridgeOnline });
      })
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }

  if (msg.type === "APPLY_GITHUB_UPDATE_NOW") {
    (async () => {
      try {
        // 1. Kiểm tra xem file trên ổ cứng đã được git pull / cập nhật sẵn chưa
        const diskChanged = await self.VieUpdater.hasLocalDiskChangedSinceBoot();
        if (diskChanged) {
          const curSt = await self.VieUpdater.getStatus();
          sendResponse({ ok: true, reloading: true, mode: "disk-changed" });
          scheduleSeamlessReload({
            reason: "manual_disk_changed",
            sha: curSt?.remoteCommitSha || "",
            commitMessage: curSt?.commitMessage || "",
            preferActiveTab: true
          });
          return;
        }

        // 2. Gọi cầu nối Local Auto-Updater (127.0.0.1:18765) để tự kéo code mới từ GitHub
        const pulled = await self.VieUpdater.pullViaLocalBridge();
        if (pulled?.ok) {
          await self.VieUpdater.markSyncedCommit(pulled.newSha || "");
          sendResponse({
            ok: true,
            reloading: true,
            mode: "bridge-pulled",
            sha: pulled.newSha || ""
          });
          scheduleSeamlessReload({
            reason: "bridge_manual_pull",
            sha: pulled.newSha || "",
            commitMessage: pulled.commitMessage || "",
            preferActiveTab: true
          });
          return;
        }

        // 3. Kiểm tra lại trạng thái đồng bộ thực tế trên ổ cứng so với GitHub
        const st = await self.VieUpdater.checkForUpdates({ force: true, verifyLocalSync: true });
        if (!st.hasUpdate || msg.forceReloadAnyway) {
          sendResponse({ ok: true, reloading: true, mode: st.hasUpdate ? "forced-reload" : "already-synced" });
          scheduleSeamlessReload({
            reason: "manual_reload",
            sha: st.remoteCommitSha || "",
            commitMessage: st.commitMessage || "",
            preferActiveTab: true
          });
          return;
        }

        // 4. Ổ cứng vẫn đang giữ file cũ và chưa bật cầu nối tự động kéo GitHub
        sendResponse({
          ok: false,
          needsBridgeSetup: true,
          bridgeOnline: Boolean(pulled?.online),
          bridgeError: pulled?.error || "",
          ...st
        });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || "Lỗi cập nhật." });
      }
    })();
    return true;
  }

  if (msg.type === "DISMISS_UPDATE") {
    self.VieUpdater.dismissUpdate(msg.updateId || "")
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === "MARK_UPDATE_TOAST_SHOWN") {
    self.VieUpdater.markToastShown(msg.updateId || "")
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === "RELOAD_EXTENSION") {
    sendResponse({ ok: true });
    scheduleSeamlessReload({ reason: "direct_reload", preferActiveTab: true });
    return true;
  }
});

const HOT_REINJECT_CONTENT_FILES = [
  "utils/storage.js",
  "content/dom.js",
  "content/player-toolbar.js",
  "content/selection.js",
  "content/captions.js",
  "content/manga.js",
  "content/webpage.js",
  "content/chat-translate.js",
  "content/content.js"
];

let reloadScheduled = false;
function scheduleSeamlessReload(meta = {}) {
  if (reloadScheduled) return;
  reloadScheduled = true;
  const payload = {
    at: Date.now(),
    reason: meta.reason || "update",
    sha: meta.sha || "",
    commitMessage: meta.commitMessage || "",
    preferActiveTab: Boolean(meta.preferActiveTab)
  };
  try {
    chrome.storage.local.set({ viePendingHotReinject: payload }, () => {
      setTimeout(() => {
        try { chrome.runtime.reload(); } catch { reloadScheduled = false; }
      }, 90);
    });
  } catch {
    setTimeout(() => {
      try { chrome.runtime.reload(); } catch { reloadScheduled = false; }
    }, 90);
  }
}

async function hotReinjectOpenTabs(noticeMeta = null) {
  if (typeof chrome === "undefined" || !chrome.scripting || !chrome.tabs?.query) return;
  try {
    const tabs = await new Promise((resolve) => {
      chrome.tabs.query({}, (list) => resolve(Array.isArray(list) ? list : []));
    });
    const eligibleTabs = tabs.filter((t) => {
      const u = String(t?.url || "");
      return t?.id && (u.startsWith("http://") || u.startsWith("https://"));
    });
    // Ưu tiên nạp nóng cho tab đang mở trước, sau đó đến các tab nền
    eligibleTabs.sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)));

    const shortSha = noticeMeta?.sha ? `#${String(noticeMeta.sha).slice(0, 7)}` : "";
    const toastMsg = shortSha
      ? `🐸 VIE-Translate đã tự cập nhật bản mới (${shortSha}) — Áp dụng ngay!`
      : "🐸 VIE-Translate đã tự nạp lại bản mới — Áp dụng ngay!";

    for (const tab of eligibleTabs.slice(0, 18)) {
      const showBanner = Boolean(tab.active && noticeMeta);
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          func: (bannerText, shouldShowToast) => {
            try {
              window.__vieGen = (window.__vieGen || 0) + 1;
              if (document.documentElement?.getAttribute && document.documentElement?.setAttribute) {
                ["data-vie-gen", "data-vie-toolbar-gen", "data-vie-captions-gen"].forEach((attr) => {
                  const next = (Number(document.documentElement.getAttribute(attr)) || 0) + 1;
                  document.documentElement.setAttribute(attr, String(next));
                });
              }
              document
                .querySelectorAll(
                  ".vie-overlay, .vie-player-panel, .vie-player-ctrl-btn, .vie-ctrl-yt, .vie-ctrl-native, .vie-ctrl-dock, .vie-player-ctrl-dock, .vie-toad-audio-btn, .vie-quick-sub-toggle, #vie-mobile-dock, #vie-selection-bubble, .vie-reload-hint, .vie-update-toast"
                )
                .forEach((el) => el.remove());
              document.querySelectorAll(".vie-player-active, .vie-compact-video").forEach((el) => {
                el.classList?.remove?.("vie-player-active", "vie-compact-video");
              });
              document.querySelectorAll("video").forEach((v) => {
                try {
                  delete v._vieOverlay;
                  delete v._viePausedStateBound;
                  delete v._vieLoopTimeUpdateBound;
                } catch {}
              });
              if (shouldShowToast && window === window.top && document.body) {
                const oldToast = document.getElementById("vie-hot-reload-toast");
                if (oldToast) oldToast.remove();
                const t = document.createElement("div");
                t.id = "vie-hot-reload-toast";
                t.textContent = bannerText;
                t.style.cssText =
                  "position:fixed;bottom:22px;right:22px;z-index:2147483647;padding:10px 16px;border-radius:999px;background:linear-gradient(135deg,rgba(15,23,42,0.96),rgba(6,78,59,0.95));border:1.5px solid rgba(52,211,153,0.8);color:#ecfdf5;font:600 13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,0.45);pointer-events:none;transition:opacity 0.3s ease;";
                document.body.appendChild(t);
                setTimeout(() => {
                  t.style.opacity = "0";
                  setTimeout(() => t.remove(), 350);
                }, 4200);
              }
            } catch {}
          },
          args: [toastMsg, showBanner]
        });
        try {
          const isYtTab = /(?:^|\.)youtube\.com$|(?:^|\.)youtu\.be$/i.test((() => { try { return new URL(tab.url).hostname; } catch { return ""; } })());
          if (isYtTab) {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              world: "MAIN",
              files: ["content/youtube-hook.js"]
            });
          } else {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id, allFrames: true },
              world: "MAIN",
              files: ["content/media-hook.js"]
            });
          }
        } catch {}
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id, allFrames: true },
          files: ["content/overlay.css"]
        });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: HOT_REINJECT_CONTENT_FILES
        });
      } catch {
        // Tab bảo mật của trình duyệt (Chrome Web Store, PDF...) bỏ qua an toàn
      }
    }
  } catch {}
}

let autoUpdateCycleRunning = false;
async function runAutoUpdateCycle({ forceGithub = false } = {}) {
  if (autoUpdateCycleRunning || reloadScheduled) return;
  autoUpdateCycleRunning = true;
  try {
    const settings = self.VieStorage?.getSettings
      ? await self.VieStorage.getSettings()
      : { autoCheckUpdates: true, autoApplyUpdates: true };

    // 1. Nếu file trên ổ cứng đã thay đổi (do auto_updater hoặc git pull thủ công), tự động nạp lại & tiêm nóng luôn!
    if (settings.autoApplyUpdates !== false) {
      const diskChanged = await self.VieUpdater?.hasLocalDiskChangedSinceBoot?.();
      if (diskChanged) {
        const st = await self.VieUpdater?.checkForUpdates?.({ force: false, verifyLocalSync: true }).catch(() => null);
        scheduleSeamlessReload({
          reason: "disk_watcher_auto",
          sha: st?.remoteCommitSha || "",
          commitMessage: st?.commitMessage || ""
        });
        return;
      }
    }

    if (settings.autoCheckUpdates === false && !forceGithub) return;

    // 2. Kiểm tra commit mới trên GitHub; nếu có và cầu nối Local Auto-Updater đang bật -> tự pull & tự nạp lại!
    const st = await self.VieUpdater?.checkForUpdates?.({ force: forceGithub, verifyLocalSync: forceGithub });
    if (st?.hasUpdate && settings.autoApplyUpdates !== false) {
      const pulled = await self.VieUpdater?.pullViaLocalBridge?.();
      if (pulled?.ok) {
        await self.VieUpdater?.markSyncedCommit?.(pulled.newSha || st.remoteCommitSha);
        scheduleSeamlessReload({
          reason: "github_push_auto",
          sha: pulled.newSha || st.remoteCommitSha || "",
          commitMessage: pulled.commitMessage || st.commitMessage || ""
        });
      }
    }
  } catch {} finally {
    autoUpdateCycleRunning = false;
  }
}

// Khởi tạo chữ ký ổ cứng, khôi phục nạp nóng tab sau khi reload, và đặt lịch kiểm tra GitHub 2 phút/lần
if (typeof chrome !== "undefined" && chrome.runtime?.id) {
  self.VieUpdater?.captureBootDiskSignature?.().catch(() => {});

  if (chrome.storage?.local) {
    chrome.storage.local.get({ viePendingHotReinject: null }, (res) => {
      const pending = res?.viePendingHotReinject;
      if (pending && Date.now() - (pending.at || 0) < 60000) {
        chrome.storage.local.remove(["viePendingHotReinject"]);
        hotReinjectOpenTabs(pending).catch(() => {});
        self.VieUpdater?.checkForUpdates?.({ force: true, verifyLocalSync: true })?.catch(() => {});
      }
    });
  }

  if (chrome.alarms?.create && chrome.alarms?.onAlarm) {
    try {
      chrome.alarms.create("vie_github_auto_update", { delayInMinutes: 1, periodInMinutes: 2 });
      chrome.alarms.create("vie_disk_sync_watch", { delayInMinutes: 0.5, periodInMinutes: 0.5 });
      chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm?.name === "vie_github_auto_update") {
          runAutoUpdateCycle({ forceGithub: false });
        } else if (alarm?.name === "vie_disk_sync_watch") {
          self.VieUpdater?.hasLocalDiskChangedSinceBoot?.()
            .then((changed) => {
              if (changed) runAutoUpdateCycle({ forceGithub: false });
            })
            .catch(() => {});
        }
      });
    } catch {}
  }

  setTimeout(() => runAutoUpdateCycle({ forceGithub: false }), 2500);
}

self.VieStorage?.onChanged?.((changes) => {
  if ("autoCheckUpdates" in changes || "autoApplyUpdates" in changes) {
    if (changes.autoCheckUpdates?.newValue === false) {
      self.VieUpdater?.getStatus?.()
        .then((st) => self.VieUpdater.syncActionBadge(st, false))
        .catch(() => {});
    } else {
      runAutoUpdateCycle({ forceGithub: false });
    }
  }
});

// Context Menu (Right click to translate selected text or whole webpage)
chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.create({
    id: "vie_translate_selection",
    title: "🐸 Dịch với VIE-Translate Toad",
    contexts: ["selection"]
  });
  chrome.contextMenus.create({
    id: "vie_translate_webpage",
    title: "🌐 Dịch song ngữ cả trang web (VIE-Translate)",
    contexts: ["page"]
  });
  chrome.contextMenus.create({
    id: "vie_translate_manga",
    title: "📚 Quét & dịch truyện tranh / Manga (VIE-Translate)",
    contexts: ["page", "image"]
  });
  chrome.contextMenus.create({
    id: "vie_translate_manga_snip",
    title: "✂️ Khoanh vùng dịch thoại truyện (Alt+X)",
    contexts: ["page", "image"]
  });
  self.VieUpdater?.checkForUpdates?.({ force: true, verifyLocalSync: true })?.catch(() => {});
  // Ngay cả khi người dùng bấm nút Reload (↻) trong chrome://extensions hoặc opera://extensions, tự động tiêm lại script mới vào các tab đang mở!
  if (details?.reason === "update" && chrome.storage?.local) {
    chrome.storage.local.get({ viePendingHotReinject: null }, (res) => {
      if (!res?.viePendingHotReinject) {
        hotReinjectOpenTabs({ reason: "browser_extensions_reload" }).catch(() => {});
      }
    });
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "vie_translate_selection" && info.selectionText && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      type: "TRIGGER_SELECTION_TRANSLATE",
      text: info.selectionText
    }, () => void chrome.runtime.lastError);
  } else if (info.menuItemId === "vie_translate_webpage" && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      type: "TOGGLE_WEBPAGE_TRANSLATE"
    }, () => void chrome.runtime.lastError);
  } else if (info.menuItemId === "vie_translate_manga" && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      type: "TOGGLE_MANGA_TRANSLATE"
    }, () => void chrome.runtime.lastError);
  } else if (info.menuItemId === "vie_translate_manga_snip" && tab?.id) {
    chrome.tabs.sendMessage(tab.id, {
      type: "START_MANGA_SNIP"
    }, () => void chrome.runtime.lastError);
  }
});

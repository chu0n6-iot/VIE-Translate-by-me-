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
const keyCooldownReason = new Map();
const modelPoolCooldown = new Map();
const cooldownTrackedKeys = new Set();
const cooldownTrackedModels = new Set();

const engineStats = {
  totalTranslated: 0,
  cacheHits: 0,
  aiCalls: 0,
  gtxFallbacks: 0,
  keyRotations: 0,
  modelSwitches: 0,
  lastModelSwitch: null,
  lastRotatedAt: 0,
  lastRotatedProvider: "",
  lastProvider: "",
  lastModel: "",
  startedAt: Date.now()
};

function persistEngineStats() {
  try {
    const sess = chrome?.storage?.session;
    if (!sess || typeof sess.set !== "function") return;
    const p = sess.set({ vieEngineStats: { ...engineStats } }, () => void chrome.runtime?.lastError);
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch {}
}

// Khôi phục cache, key cooldown, model pool cooldown & engineStats từ storage khi Service Worker khởi động lại
let saveCacheTimer = null;
const bootHydrationPromise = Promise.all([
  new Promise((resolve) => {
    try {
      if (!chrome?.storage?.local?.get) return resolve();
      chrome.storage.local.get(
        { translationCache: [], vieKeyCooldowns: {}, vieKeyCooldownReasons: {}, vieModelPoolCooldowns: {} },
        (stored) => {
          if (Array.isArray(stored?.translationCache)) {
            for (const [k, v] of stored.translationCache) {
              if (k && v && !cache.has(k)) cache.set(k, v);
            }
          }
          const now = Date.now();
          if (stored?.vieKeyCooldowns && typeof stored.vieKeyCooldowns === "object") {
            const reasons =
              stored?.vieKeyCooldownReasons && typeof stored.vieKeyCooldownReasons === "object"
                ? stored.vieKeyCooldownReasons
                : {};
            for (const [k, until] of Object.entries(stored.vieKeyCooldowns)) {
              if (k && typeof until === "number" && until > now && !keyCooldown.has(k)) {
                keyCooldown.set(k, until);
                cooldownTrackedKeys.add(k);
                if (typeof reasons[k] === "string" && reasons[k]) {
                  keyCooldownReason.set(k, reasons[k]);
                }
              }
            }
          }
          if (stored?.vieModelPoolCooldowns && typeof stored.vieModelPoolCooldowns === "object") {
            for (const [mk, until] of Object.entries(stored.vieModelPoolCooldowns)) {
              if (mk && typeof until === "number" && until > now && !modelPoolCooldown.has(mk)) {
                modelPoolCooldown.set(mk, until);
                cooldownTrackedModels.add(mk);
              }
            }
          }
          try {
            if (typeof scheduleNextCooldownRecoveryCheck === "function") {
              scheduleNextCooldownRecoveryCheck();
            }
          } catch {}
          resolve();
        }
      );
    } catch {
      resolve();
    }
  }),
  new Promise((resolve) => {
    try {
      if (!chrome?.storage?.session?.get) return resolve();
      chrome.storage.session.get({ vieEngineStats: null }, (sess) => {
        void chrome.runtime?.lastError;
        const saved = sess?.vieEngineStats;
        if (saved && typeof saved === "object") {
          engineStats.totalTranslated = Math.max(engineStats.totalTranslated, Number(saved.totalTranslated) || 0);
          engineStats.cacheHits = Math.max(engineStats.cacheHits, Number(saved.cacheHits) || 0);
          engineStats.aiCalls = Math.max(engineStats.aiCalls, Number(saved.aiCalls) || 0);
          engineStats.gtxFallbacks = Math.max(engineStats.gtxFallbacks, Number(saved.gtxFallbacks) || 0);
          engineStats.keyRotations = Math.max(engineStats.keyRotations, Number(saved.keyRotations) || 0);
          if (!engineStats.lastRotatedAt && saved.lastRotatedAt) engineStats.lastRotatedAt = saved.lastRotatedAt;
          if (!engineStats.lastRotatedProvider && saved.lastRotatedProvider) {
            engineStats.lastRotatedProvider = saved.lastRotatedProvider;
          }
          if (!engineStats.lastProvider && saved.lastProvider) engineStats.lastProvider = saved.lastProvider;
          if (!engineStats.lastModel && saved.lastModel) engineStats.lastModel = saved.lastModel;
          if (saved.startedAt) engineStats.startedAt = Math.min(engineStats.startedAt, saved.startedAt);
        }
        resolve();
      });
    } catch {
      resolve();
    }
  })
]);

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

function buildUnicodeTermPattern(term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (CJK_OR_THAI_TERM_RE.test(term)) {
    return escaped;
  }
  return `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`;
}

function applyGlossaryOverrides(viText, glossary, srcText) {
  if (!viText || !Array.isArray(glossary) || !glossary.length || !srcText) return viText;
  const lowerSrc = String(srcText).toLowerCase();
  const active = glossary
    .filter((item) => item && item.src && item.target && item.enabled !== false && item.src.trim() && item.target.trim())
    .map((item) => ({ src: item.src.trim(), target: item.target.trim() }))
    .filter((item) => lowerSrc.includes(item.src.toLowerCase()));
  if (!active.length) return viText;

  // Single-pass alternation:
  // 1) Protect already-applied targets that contain their own src (e.g. "C++" -> "Ngôn ngữ C++") so AI/GTX double-passes never recurse.
  // 2) Match longest needles first (e.g. "Machine Learning" before "Machine").
  const tokens = [];
  for (const item of active) {
    if (item.target.toLowerCase().includes(item.src.toLowerCase()) && item.target.length > item.src.length) {
      tokens.push({
        kind: "protect",
        needle: item.target,
        replacement: item.target,
        pattern: buildUnicodeTermPattern(item.target)
      });
    }
    tokens.push({
      kind: "replace",
      needle: item.src,
      replacement: item.target,
      pattern: buildUnicodeTermPattern(item.src)
    });
  }

  tokens.sort((a, b) => {
    const diff = b.needle.length - a.needle.length;
    if (diff !== 0) return diff;
    return a.kind === "protect" ? -1 : b.kind === "protect" ? 1 : 0;
  });

  const seenNeedles = new Set();
  const uniqueTokens = [];
  for (const tok of tokens) {
    const k = tok.needle.toLowerCase();
    if (seenNeedles.has(k)) continue;
    seenNeedles.add(k);
    uniqueTokens.push(tok);
  }

  let combinedRe;
  try {
    combinedRe = new RegExp(uniqueTokens.map((t) => t.pattern).join("|"), "giu");
  } catch {
    const fbPatterns = uniqueTokens.map((t) => {
      const esc = t.needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return /^[a-zA-Z0-9_]+$/.test(t.needle) ? `\\b${esc}\\b` : esc;
    });
    combinedRe = new RegExp(fbPatterns.join("|"), "gi");
  }

  const replaceMap = new Map();
  for (const tok of uniqueTokens) {
    replaceMap.set(tok.needle.toLowerCase(), tok.replacement);
  }

  return String(viText).replace(combinedRe, (matched) => {
    const mapped = replaceMap.get(matched.toLowerCase());
    return mapped !== undefined ? mapped : matched;
  });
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
const TRANSIENT_KEY_COOLDOWN_MS = 90 * 1000;
const FREE_AI_COOLDOWN_MS = 45 * 1000;
const MODEL_POOL_COOLDOWN_MS = 15 * 60 * 1000;
let saveCooldownTimer = null;

function cancelPendingCooldownPersist() {
  if (saveCooldownTimer) {
    clearTimeout(saveCooldownTimer);
    saveCooldownTimer = null;
  }
}

function schedulePersistKeyCooldowns() {
  if (saveCooldownTimer) return;
  saveCooldownTimer = setTimeout(() => {
    saveCooldownTimer = null;
    try {
      const now = Date.now();
      const obj = {};
      const reasonObj = {};
      const modelObj = {};
      for (const [k, until] of keyCooldown.entries()) {
        if (k && until > now) {
          obj[k] = until;
          const r = keyCooldownReason.get(k);
          if (r) reasonObj[k] = r;
        } else {
          keyCooldown.delete(k);
          keyCooldownReason.delete(k);
        }
      }
      for (const [mk, until] of modelPoolCooldown.entries()) {
        if (mk && until > now) {
          modelObj[mk] = until;
        } else {
          modelPoolCooldown.delete(mk);
        }
      }
      chrome.storage?.local?.set?.({
        vieKeyCooldowns: obj,
        vieKeyCooldownReasons: reasonObj,
        vieModelPoolCooldowns: modelObj
      });
    } catch {}
  }, 400);
}

function getExhaustedModelsForProvider(provider) {
  const prov = String(provider || "").trim();
  const out = new Set();
  if (!prov) return out;
  const prefix = `${prov}:`;
  const now = Date.now();
  for (const [mk, until] of modelPoolCooldown.entries()) {
    if (!until || until <= now) {
      modelPoolCooldown.delete(mk);
      continue;
    }
    if (mk.startsWith(prefix)) {
      out.add(mk.slice(prefix.length));
    }
  }
  return out;
}

function markModelPoolExhausted(provider, modelId, durationMs = MODEL_POOL_COOLDOWN_MS) {
  const prov = String(provider || "").trim();
  const mod = String(modelId || "").trim();
  if (!prov || !mod || mod === "auto") return;
  const mk = `${prov}:${mod}`;
  modelPoolCooldown.set(mk, Date.now() + durationMs);
  cooldownTrackedModels.add(mk);
  schedulePersistKeyCooldowns();
  scheduleNextCooldownRecoveryCheck();
}

function clearModelPoolCooldown(provider = "", modelId = "") {
  const prov = String(provider || "").trim();
  const mod = String(modelId || "").trim();
  if (!prov && !mod) {
    modelPoolCooldown.clear();
    cooldownTrackedModels.clear();
    return;
  }
  for (const mk of modelPoolCooldown.keys()) {
    if (prov && mod) {
      if (mk === `${prov}:${mod}`) {
        modelPoolCooldown.delete(mk);
        cooldownTrackedModels.delete(mk);
      }
    } else if (prov) {
      if (mk.startsWith(`${prov}:`)) {
        modelPoolCooldown.delete(mk);
        cooldownTrackedModels.delete(mk);
      }
    } else if (mod) {
      if (mk.endsWith(`:${mod}`)) {
        modelPoolCooldown.delete(mk);
        cooldownTrackedModels.delete(mk);
      }
    }
  }
}

let cooldownRecoveryTimer = null;

function getEarliestCooldownInfo() {
  const now = Date.now();
  let count = 0;
  let earliestExpiryAt = Infinity;
  for (const [k, until] of keyCooldown.entries()) {
    if (!until || until <= now) continue;
    count++;
    if (until < earliestExpiryAt) earliestExpiryAt = until;
  }
  for (const [mk, until] of modelPoolCooldown.entries()) {
    if (!until || until <= now) continue;
    count++;
    if (until < earliestExpiryAt) earliestExpiryAt = until;
  }
  const providerStatuses = [
    self.VieGemini?.getCooldownStatus?.(),
    self.VieGroq?.getCooldownStatus?.(),
    self.VieOpenAI?.getCooldownStatus?.()
  ];
  for (const st of providerStatuses) {
    for (const m of st?.models || []) {
      const sec = Number(m?.cooldownSec) || 0;
      if (sec > 0) {
        count++;
        const exp = now + sec * 1000;
        if (exp < earliestExpiryAt) earliestExpiryAt = exp;
      }
    }
  }
  if (!Number.isFinite(earliestExpiryAt)) {
    return { count, earliestExpiryAt: 0, earliestWaitSec: 0 };
  }
  return {
    count,
    earliestExpiryAt,
    earliestWaitSec: Math.max(1, Math.ceil((earliestExpiryAt - now) / 1000))
  };
}

function invalidateStaleGtxFallbackCache() {
  let removed = 0;
  for (const k of Array.from(cache.keys())) {
    if (k.startsWith("gtx:") || k.startsWith("page:gtx:")) {
      cache.delete(k);
      removed++;
    }
  }
  if (removed > 0) schedulePersistCache();
  return removed;
}

function healStaleFallbackProvider(settings = null, { forceProvider = "", modelHint = "" } = {}) {
  const forced = String(forceProvider || "").trim();
  if (forced) {
    const changed = engineStats.lastProvider !== forced;
    engineStats.lastProvider = forced;
    if (changed || forced === "gtx") {
      engineStats.lastModel = modelHint || "";
    }
    if (engineStats.lastModelSwitch && (engineStats.lastModelSwitch.provider === "gtx" || engineStats.lastModelSwitch.provider === "free_ai")) {
      engineStats.lastModelSwitch = null;
    }
    persistEngineStats();
    return true;
  }

  const curLast = String(engineStats.lastProvider || "").trim();
  if (curLast !== "gtx" && curLast !== "free_ai") return false;
  if (!settings) {
    engineStats.lastProvider = "";
    if (engineStats.lastModel === "Google Neural 5-Mirror") engineStats.lastModel = "";
    if (engineStats.lastModelSwitch && (engineStats.lastModelSwitch.provider === "gtx" || engineStats.lastModelSwitch.provider === "free_ai")) {
      engineStats.lastModelSwitch = null;
    }
    persistEngineStats();
    return true;
  }

  const cfgProv = String(settings.provider || "gemini").trim();
  if (!cfgProv || cfgProv === "gtx" || cfgProv === curLast) return false;
  const now = Date.now();
  let canHeal = false;
  if (cfgProv === "ollama") {
    canHeal = true;
  } else if (cfgProv === "free_ai") {
    canHeal = (keyCooldown.get("pollinations_free") || 0) <= now;
  } else {
    const cfgPool = buildKeyPool(
      settings,
      settings.apiKey || settings.geminiApiKey || settings.groqApiKey || settings.openaiApiKey || ""
    ).filter((k) => k && k !== "pollinations_free" && k !== "free_no_key");
    canHeal = cfgPool.some((k) => (keyCooldown.get(k) || 0) <= now);
  }
  if (!canHeal) return false;

  engineStats.lastProvider = cfgProv;
  if (cfgProv === "openai") {
    engineStats.lastModel = (settings.openaiModel && settings.openaiModel !== "auto") ? settings.openaiModel : "";
  } else if (cfgProv === "ollama") {
    engineStats.lastModel = settings.ollamaModel || "";
  } else {
    engineStats.lastModel =
      (settings.model && settings.model !== "auto" ? settings.model : settings.detectedModel) || "";
  }
  if (engineStats.lastModelSwitch && (engineStats.lastModelSwitch.provider === "gtx" || engineStats.lastModelSwitch.provider === "free_ai")) {
    engineStats.lastModelSwitch = null;
  }
  persistEngineStats();
  return true;
}

function broadcastCooldownRecovered({ recoveredKeys = 0, recoveredModels = 0, reason = "expired" } = {}) {
  invalidateStaleGtxFallbackCache();
  if (recoveredKeys > 0 || recoveredModels > 0 || reason === "manual_reset" || reason === "key_updated") {
    if (engineStats.lastProvider === "gtx" || engineStats.lastProvider === "free_ai") {
      healStaleFallbackProvider(null);
    }
  }
  const payload = {
    type: "VIE_COOLDOWN_RECOVERED",
    recoveredKeys,
    recoveredModels,
    reason,
    provider: engineStats.lastProvider || "",
    model: engineStats.lastModel || "",
    at: Date.now()
  };
  try {
    if (typeof chrome !== "undefined" && chrome.tabs?.query && chrome.tabs?.sendMessage) {
      chrome.tabs.query({}, (tabs) => {
        if (chrome.runtime?.lastError || !Array.isArray(tabs)) return;
        for (const tab of tabs) {
          if (!tab?.id) continue;
          const u = String(tab.url || "");
          if (u && !/^https?:\/\//i.test(u) && !/^file:\/\//i.test(u)) continue;
          try {
            chrome.tabs.sendMessage(tab.id, payload, () => void chrome.runtime?.lastError);
          } catch {}
        }
      });
    }
  } catch {}
  try {
    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage(payload, () => void chrome.runtime?.lastError);
    }
  } catch {}
  return payload;
}

function checkAndBroadcastCooldownRecovery(reason = "expired") {
  const now = Date.now();
  let recoveredKeys = 0;
  let recoveredModels = 0;

  for (const [k, until] of Array.from(keyCooldown.entries())) {
    if (!until || until <= now) {
      keyCooldown.delete(k);
      keyCooldownReason.delete(k);
      if (cooldownTrackedKeys.delete(k)) recoveredKeys++;
    }
  }
  for (const k of Array.from(cooldownTrackedKeys)) {
    if (!keyCooldown.has(k)) {
      cooldownTrackedKeys.delete(k);
      recoveredKeys++;
    }
  }

  for (const [mk, until] of Array.from(modelPoolCooldown.entries())) {
    if (!until || until <= now) {
      modelPoolCooldown.delete(mk);
      if (cooldownTrackedModels.delete(mk)) recoveredModels++;
    }
  }
  for (const mk of Array.from(cooldownTrackedModels)) {
    if (!modelPoolCooldown.has(mk)) {
      cooldownTrackedModels.delete(mk);
      recoveredModels++;
    }
  }

  // Trigger expiry pruning inside provider model cooldown maps as well
  try { self.VieGemini?.getCooldownStatus?.(); } catch {}
  try { self.VieGroq?.getCooldownStatus?.(); } catch {}
  try { self.VieOpenAI?.getCooldownStatus?.(); } catch {}
  try { self.VieGTX?.getCooldownCount?.(); } catch {}

  if (recoveredKeys > 0 || recoveredModels > 0) {
    schedulePersistKeyCooldowns();
    broadcastCooldownRecovered({ recoveredKeys, recoveredModels, reason });
  }
  scheduleNextCooldownRecoveryCheck();
  return { recoveredKeys, recoveredModels };
}

function scheduleNextCooldownRecoveryCheck() {
  if (cooldownRecoveryTimer) {
    clearTimeout(cooldownRecoveryTimer);
    cooldownRecoveryTimer = null;
  }
  const info = getEarliestCooldownInfo();
  if (!info.count || !info.earliestExpiryAt) {
    try { chrome?.alarms?.clear?.("vie_cooldown_recovery"); } catch {}
    return;
  }
  const delayMs = Math.max(500, info.earliestExpiryAt - Date.now() + 450);
  if (delayMs <= 65000) {
    cooldownRecoveryTimer = setTimeout(() => {
      cooldownRecoveryTimer = null;
      checkAndBroadcastCooldownRecovery("timer");
    }, delayMs);
  }
  try {
    if (typeof chrome !== "undefined" && chrome.alarms?.create) {
      chrome.alarms.create("vie_cooldown_recovery", { when: Math.max(Date.now() + 1000, info.earliestExpiryAt + 600) });
    }
  } catch {}
}

self.VieCheckCooldownRecovery = checkAndBroadcastCooldownRecovery;
self.VieGetEarliestCooldownInfo = getEarliestCooldownInfo;

function collectModelCooldownsForKey(key, baseProvider) {
  const clean = String(key || "").trim();
  if (!clean) return [];
  if (baseProvider === "gemini" && typeof self.VieGemini?.getCooldownStatus === "function") {
    return self.VieGemini.getCooldownStatus(clean).models || [];
  }
  if (baseProvider === "groq" && typeof self.VieGroq?.getCooldownStatus === "function") {
    return self.VieGroq.getCooldownStatus(clean).models || [];
  }
  if ((baseProvider === "openai" || baseProvider === "free_ai") && typeof self.VieOpenAI?.getCooldownStatus === "function") {
    return self.VieOpenAI.getCooldownStatus(clean).models || [];
  }
  return [];
}

function getTotalModelCooldownCount() {
  const now = Date.now();
  let poolModels = 0;
  for (const [mk, until] of modelPoolCooldown.entries()) {
    if (!until || until <= now) modelPoolCooldown.delete(mk);
    else poolModels++;
  }
  const gemCount = Number(self.VieGemini?.getCooldownStatus?.()?.count) || 0;
  const groqCount = Number(self.VieGroq?.getCooldownStatus?.()?.count) || 0;
  const oaiCount = Number(self.VieOpenAI?.getCooldownStatus?.()?.count) || 0;
  const gtxCount = Number(self.VieGTX?.getCooldownCount?.()) || 0;
  return gemCount + groqCount + oaiCount + gtxCount + poolModels;
}

function getExhaustedModelPoolsList() {
  const now = Date.now();
  const list = [];
  for (const [mk, until] of modelPoolCooldown.entries()) {
    if (!until || until <= now) {
      modelPoolCooldown.delete(mk);
      continue;
    }
    const idx = mk.indexOf(":");
    list.push({
      provider: idx > 0 ? mk.slice(0, idx) : "",
      model: idx > 0 ? mk.slice(idx + 1) : mk,
      cooldownSec: Math.max(1, Math.ceil((until - now) / 1000))
    });
  }
  return list;
}

// Kiểm tra xem một model đã hết pool trên TẤT CẢ các key thuộc provider đó hay chưa
function syncExhaustedModelsAcrossPool(settings, provider, exhaustedModels = []) {
  if (!Array.isArray(exhaustedModels) || !exhaustedModels.length || !provider) return [];
  const allProvKeys = buildKeyPool(
    settings,
    settings?.apiKey || settings?.geminiApiKey || settings?.groqApiKey || settings?.openaiApiKey || ""
  ).filter((k) => getKeyProvider(k, settings) === provider);
  const newlyExhausted = [];
  const now = Date.now();
  for (const mod of exhaustedModels) {
    if (!mod || mod === "auto") continue;
    if (allProvKeys.length <= 1) {
      markModelPoolExhausted(provider, mod);
      newlyExhausted.push(mod);
      continue;
    }
    // Check if EVERY non-cooling key for this provider now has `mod` in cooldown
    const everyKeyExhaustedForModel = allProvKeys.every((k) => {
      if ((keyCooldown.get(k) || 0) > now) return true;
      const cds = collectModelCooldownsForKey(k, provider);
      return cds.some((c) => c.model === mod);
    });
    if (everyKeyExhaustedForModel) {
      markModelPoolExhausted(provider, mod);
      newlyExhausted.push(mod);
    }
  }
  return newlyExhausted;
}

function syncActiveDetectedModel(settings, usedProvider, modelUsed) {
  const cleanModel = String(modelUsed || "").trim();
  const prov = String(usedProvider || "").trim();
  if (!cleanModel || !prov || prov === "gtx" || prov === "free_ai" || prov === "ollama") return;
  if ((prov === "gemini" || prov === "groq") && settings?.detectedModel !== cleanModel) {
    try {
      const p = self.VieStorage?.setSettings?.({ detectedModel: cleanModel });
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {}
  }
}

function commitAutoModelSwitch(settings, { fromModel = "", toModel = "", fromProvider = "", toProvider = "", reason = "pool_exhausted", exhaustedModels = [] } = {}) {
  const nextModel = String(toModel || "").trim();
  const prevModel = String(fromModel || "").trim();
  const nextProv = String(toProvider || settings?.provider || "").trim();
  const prevProv = String(fromProvider || settings?.provider || "").trim();
  const crossProvider = Boolean(prevProv && nextProv && prevProv !== nextProv);
  if (!nextModel && !crossProvider) return null;
  if (!crossProvider && (!prevModel || prevModel === nextModel)) return null;

  // Chống vòng lặp chuyển liên tục vào Google Neural 5-Mirror hoặc Free Cloud AI khi đang ở sẵn chế độ dự phòng đó
  const now = Date.now();
  if (nextProv === "gtx" && (engineStats.lastProvider === "gtx" || engineStats.lastModelSwitch?.provider === "gtx")) {
    return null;
  }
  if (nextProv === "free_ai" && (engineStats.lastProvider === "free_ai" || engineStats.lastModelSwitch?.provider === "free_ai")) {
    return null;
  }
  if (
    engineStats.lastModelSwitch &&
    engineStats.lastModelSwitch.provider === nextProv &&
    engineStats.lastModelSwitch.to === (nextModel || nextProv) &&
    now - (Number(engineStats.lastModelSwitch.at) || 0) < 30000
  ) {
    return null;
  }

  const switchInfo = {
    from: prevModel || prevProv,
    to: nextModel || nextProv,
    fromProvider: prevProv,
    provider: nextProv,
    crossProvider,
    reason,
    at: now
  };

  engineStats.modelSwitches = (Number(engineStats.modelSwitches) || 0) + 1;
  engineStats.lastModelSwitch = switchInfo;
  if (nextModel && nextProv !== "gtx") engineStats.lastModel = nextModel;
  persistEngineStats();

  // Tự động cập nhật model đang dùng trong storage nếu model cũ bị ghim và đã hết pool
  if (nextModel && nextProv !== "gtx" && nextProv !== "free_ai") {
    const patch = { detectedModel: nextModel };
    const exhaustedList = Array.isArray(exhaustedModels) ? exhaustedModels : [];
    const shouldReplaceOpenAiPin =
      nextProv === "openai" &&
      settings?.openaiModel &&
      settings.openaiModel !== "auto" &&
      settings.openaiModel !== nextModel &&
      (settings.openaiModel === prevModel ||
        exhaustedList.includes(settings.openaiModel) ||
        reason === "model_pool_exhausted");
    const shouldReplacePrimaryPin =
      (nextProv === "gemini" || nextProv === "groq") &&
      settings?.model &&
      settings.model !== "auto" &&
      settings.model !== nextModel &&
      (settings.model === prevModel ||
        exhaustedList.includes(settings.model) ||
        reason === "model_pool_exhausted");
    if (shouldReplaceOpenAiPin) {
      patch.openaiModel = nextModel;
    } else if (shouldReplacePrimaryPin) {
      patch.model = nextModel;
    }
    try {
      const p = self.VieStorage?.setSettings?.(patch);
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {}
  }

  return switchInfo;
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
    /quota|resource_exhausted|rate_limit|free_limit|exceeded your current quota|insufficient_quota|insufficient balance|payment required|credit limit|too many requests|429|402/i.test(err.message || "")));
}

function isSilentQuotaOrTransientError(err) {
  if (!err) return false;
  if (isQuotaError(err)) return true;
  if (err.status === 408 || err.status === 500 || err.status === 502 || err.status === 503 || err.status === 504) return true;
  if (err.isTimeout || err.isNetworkError || err.name === "AbortError") return true;
  return /overloaded|capacity|temporarily unavailable|empty or refused output|translation too long or empty|timeout/i.test(err.message || "");
}

function isAuthError(err) {
  return !!(err && (err.isInvalidKey || err.status === 401 || err.status === 403 ||
    /api_key_invalid|api key not valid|api_key_expired|invalid_api_key|invalid api key|unauthorized|revoked|suspended/i.test(err.message || "")));
}

function describeKeyErrorReason(err) {
  if (!err) return "Cooldown";
  if (isBillingError(err)) return "403 Billing Required";
  if (err.status === 401 || err.status === 403 || isAuthError(err)) {
    return `HTTP ${err.status || 401} Auth/Forbidden`;
  }
  if (err.status === 402) return "402 Credit/Quota Limit";
  if (isQuotaError(err)) return `HTTP ${err.status || 429} Rate Limit`;
  return String(err.message || "Cooldown").slice(0, 64);
}

function markKeyCooldown(key, err) {
  const clean = (key || "").trim();
  if (!clean) return;
  const isHardAuthOrBilling = isBillingError(err) || isAuthError(err) || err?.status === 402;
  const isHardQuotaOrAuth = isQuotaError(err) || isHardAuthOrBilling;
  const isTransientNet = Boolean(err?.isNetworkError || err?.isTransientNetwork);
  let duration = clean === "pollinations_free" || clean === "free_no_key"
    ? FREE_AI_COOLDOWN_MS
    : isHardAuthOrBilling
    ? KEY_LONG_COOLDOWN_MS
    : isHardQuotaOrAuth
    ? KEY_COOLDOWN_MS
    : isTransientNet
    ? 20000
    : TRANSIENT_KEY_COOLDOWN_MS;
  if (
    !isHardAuthOrBilling &&
    clean !== "pollinations_free" &&
    clean !== "free_no_key" &&
    err?.allModelsCoolingDown &&
    Number(err?.shortestCooldownMs) > 0
  ) {
    duration = Math.max(15000, Math.min(KEY_COOLDOWN_MS, Number(err.shortestCooldownMs)));
  }
  keyCooldown.set(clean, Date.now() + duration);
  keyCooldownReason.set(clean, describeKeyErrorReason(err));
  cooldownTrackedKeys.add(clean);
  schedulePersistKeyCooldowns();
  scheduleNextCooldownRecoveryCheck();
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

function tagGenericOpenAiKey(rawKey, baseUrl) {
  const k = sanitizeSingleKeyToken(rawKey);
  if (!k) return "";
  if (self.VieStorage?.detectProviderFromKey?.(k)) return k;
  const rawBase = String(baseUrl || "https://openrouter.ai/api/v1").trim();
  const cleanUrl = self.VieOpenAI?.cleanBase ? self.VieOpenAI.cleanBase(rawBase) : rawBase.replace(/\/+$/, "");
  const presets = self.VieOpenAI?.PRESETS || {};
  for (const [presetId, preset] of Object.entries(presets)) {
    const pBase = self.VieOpenAI?.cleanBase ? self.VieOpenAI.cleanBase(preset.baseUrl) : preset.baseUrl;
    if (pBase && cleanUrl && pBase.toLowerCase() === cleanUrl.toLowerCase()) {
      const alias = presetId === "openai_official" ? "openai" : presetId === "huggingface" ? "hf" : presetId;
      return `${alias}:${k}`;
    }
  }
  return cleanUrl ? `${cleanUrl}|${k}` : k;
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
  const oldOpenAiBase = settings?.openaiBaseUrl || "https://openrouter.ai/api/v1";
  const resolvedWin =
    winningProvider === "openai" && self.VieOpenAI?.resolveKeyAndBase
      ? self.VieOpenAI.resolveKeyAndBase(cleanWin, oldOpenAiBase)
      : null;

  const existingBackups = parseCleanBackupKeys(settings?.backupKeys).filter((k) =>
    Boolean(getKeyProvider(k, settings, { allowProviderFallback: false }))
  );
  const demoteCandidates = [...failedKeys, currentPrimary];
  if (winningProvider === "openai" && settings?.openaiApiKey) {
    demoteCandidates.push(settings.openaiApiKey);
  } else if (winningProvider === "gemini" && settings?.geminiApiKey) {
    demoteCandidates.push(settings.geminiApiKey);
  } else if (winningProvider === "groq" && settings?.groqApiKey) {
    demoteCandidates.push(settings.groqApiKey);
  }

  const rotatedToBack = [];
  for (const fk of demoteCandidates) {
    const c = sanitizeSingleKeyToken(fk);
    if (!c || c === cleanWin || c === "pollinations_free" || c === "free_no_key") continue;
    const provOfC = getKeyProvider(c, settings, { allowProviderFallback: c === currentPrimary });
    if (!provOfC) continue;
    let storedToken = c;
    if (provOfC === "openai" && !self.VieStorage?.detectProviderFromKey?.(c)) {
      storedToken = tagGenericOpenAiKey(c, oldOpenAiBase) || c;
      const until = keyCooldown.get(c);
      if (until && until > Date.now()) {
        keyCooldown.set(storedToken, until);
        const r = keyCooldownReason.get(c);
        if (r) keyCooldownReason.set(storedToken, r);
        schedulePersistKeyCooldowns();
      }
    }
    if (resolvedWin && provOfC === "openai" && self.VieOpenAI?.resolveKeyAndBase) {
      const resC = self.VieOpenAI.resolveKeyAndBase(storedToken, oldOpenAiBase);
      if (resC.apiKey === resolvedWin.apiKey && resC.baseUrl === resolvedWin.baseUrl) continue;
    }
    if (storedToken !== cleanWin && !rotatedToBack.includes(storedToken)) {
      rotatedToBack.push(storedToken);
    }
  }
  const nextBackups = [];
  for (const bk of [...existingBackups, ...rotatedToBack]) {
    if (bk && bk !== cleanWin && !nextBackups.includes(bk)) nextBackups.push(bk);
  }

  const patch = {
    provider: winningProvider,
    apiKey: cleanWin,
    verifiedKey: cleanWin,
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
    patch.availableModels = [];
    patch.model = "auto";
  }

  engineStats.keyRotations++;
  engineStats.lastRotatedAt = Date.now();
  engineStats.lastRotatedProvider = winningProvider;
  persistEngineStats();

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
    const canZeroKeyOpenAi =
      settings.openaiApiKey === "" &&
      self.VieOpenAI?.isZeroKeyBaseUrl?.(settings.openaiBaseUrl);
    const fallbackApiTrim =
      canZeroKeyOpenAi && (apiKeyProv === "gemini" || apiKeyProv === "groq") ? "" : apiKeyTrim;
    rawKey = (
      settings.openaiApiKey ||
      (apiKeyProv === "openai" ? apiKeyTrim : "") ||
      fallbackApiTrim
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

function shouldCooldownEntireKey(key, err) {
  if (!err) return false;
  const isZeroToken = key === "pollinations_free" || key === "free_no_key";
  if (isBillingError(err) || isAuthError(err) || err?.status === 402) return true;
  if (isZeroToken) {
    return Boolean(
      err?.allModelsCoolingDown ||
        isQuotaError(err) ||
        err?.status >= 500 ||
        err?.isTimeout ||
        err?.isNetworkError ||
        err?.name === "AbortError"
    );
  }
  if (err?.allModelsCoolingDown) return true;
  if (err?.hasHealthyModelsRemaining) return false;
  return isQuotaError(err) || isSilentQuotaOrTransientError(err);
}

async function withKeyPool(settings, rawKey, fn) {
  const pool = buildKeyPool(settings, rawKey);
  const now = Date.now();
  const avail = pool.filter((k) => (keyCooldown.get(k) || 0) <= now);
  const configuredPrimary = sanitizeSingleKeyToken(
    settings?.apiKey ||
      (settings?.provider === "openai"
        ? settings?.openaiApiKey
        : settings?.provider === "groq"
        ? settings?.groqApiKey
        : settings?.geminiApiKey) ||
      ""
  );
  const failedKeys = [];
  let lastErr = null;
  let quotaHits = 0;
  for (const key of avail) {
    const prov = getKeyProvider(key, settings);
    try {
      const res = await fn(key, prov);
      if (Array.isArray(res?.exhaustedModels) && res.exhaustedModels.length) {
        syncExhaustedModelsAcrossPool(settings, prov, res.exhaustedModels);
      }
      if (failedKeys.length > 0 || (key && key !== configuredPrimary)) {
        promoteWorkingKey(settings, key, prov, failedKeys);
      }
      return res;
    } catch (err) {
      lastErr = err;
      failedKeys.push(key);
      if (Array.isArray(err?.exhaustedModels) && err.exhaustedModels.length) {
        syncExhaustedModelsAcrossPool(settings, prov, err.exhaustedModels);
      }
      if (shouldCooldownEntireKey(key, err)) {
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

async function tryFreeCloudAiFallback(settings, params = {}) {
  if (!settings || settings.fallbackToFree === false) return null;
  if (settings.provider === "gtx" || settings.provider === "free_ai") return null;
  if (typeof self.VieOpenAI?.translateWithOpenAIAuto !== "function") return null;
  if ((keyCooldown.get("pollinations_free") || 0) > Date.now()) return null;
  try {
    const res = await self.VieOpenAI.translateWithOpenAIAuto({
      ...params,
      baseUrl: "https://text.pollinations.ai/openai",
      apiKey: "",
      preferredModel: "openai-fast"
    });
    if (Array.isArray(params.texts) && params.texts.length) {
      if (!Array.isArray(res?.translations) || !res.translations.some((t) => String(t || "").trim())) {
        throw new Error("Free Cloud AI returned empty batch");
      }
      return res;
    }
    const checkedVi = limitTranslationLength(res?.vi || "", params.text || "", settings.translationStyle);
    if (!checkedVi) throw new Error("Free Cloud AI returned empty translation");
    return { ...res, vi: checkedVi };
  } catch (err) {
    markKeyCooldown("pollinations_free", err);
    return null;
  }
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
  await bootHydrationPromise;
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
      persistEngineStats();
      const sub2 = await resolveSecondaryTranslation(cleanText, secondaryLang, targetLang);
      return { vi: aiCached, sub2, provider, cached: true, isFinalAi: true };
    }
  }

  const cached = getCached(cacheKey);
  if (cached) {
    engineStats.cacheHits++;
    engineStats.totalTranslated++;
    persistEngineStats();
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
            if (!fastPreviewOnly) {
              engineStats.totalTranslated++;
              if (settings.provider === "gtx" || !rawKey) {
                engineStats.lastProvider = "gtx";
              }
              persistEngineStats();
            }
          }
          return { vi, sub2, provider: "gtx" };
        } catch (err) {
          const msg = err?.message || "Lỗi dịch Google Translate";
          const sub2 = await sub2Promise.catch(() => "");
          return { vi: "", sub2, error: msg, provider: "gtx", rateLimited: /429/.test(msg) };
        }
      }

      const prevActiveModel =
        targetProvider === "openai"
          ? (settings.openaiModel && settings.openaiModel !== "auto" ? settings.openaiModel : engineStats.lastModel)
          : targetProvider === "ollama"
          ? (settings.ollamaModel || engineStats.lastModel)
          : ((settings.model && settings.model !== "auto" ? settings.model : settings.detectedModel) || engineStats.lastModel);

      try {
        let usedProvider = targetProvider;
        const callAI = async (key, prov) => {
          usedProvider = prov || targetProvider;
          const excludeModels = getExhaustedModelsForProvider(usedProvider);
          let res;
          if (usedProvider === "ollama") {
            res = await self.VieOllama.translateWithOllama({
              text: cleanText, nextText, videoTitle, videoPersona: persona, glossary: glossaryList,
              history: ctx.items, baseUrl: settings.ollamaBaseUrl, preferredModel: settings.ollamaModel,
              targetLang, translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
              lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
              multiSpeakerSplit: splitMulti
            });
          } else if (usedProvider === "openai" || usedProvider === "free_ai") {
            const isFreeAi = usedProvider === "free_ai" || key === "pollinations_free";
            res = await self.VieOpenAI.translateWithOpenAIAuto({
              text: cleanText, nextText, videoTitle, videoPersona: persona, glossary: glossaryList,
              history: ctx.items,
              baseUrl: isFreeAi ? "https://text.pollinations.ai/openai" : settings.openaiBaseUrl,
              apiKey: isFreeAi || key === "free_no_key" ? "" : key,
              preferredModel: isFreeAi ? "openai-fast" : (settings.openaiModel || "auto"),
              excludeModels,
              targetLang, translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
              lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
              multiSpeakerSplit: splitMulti
            });
          } else {
            const common = {
              text: cleanText, nextText, videoTitle, videoPersona: persona, glossary: glossaryList,
              history: ctx.items, apiKey: key,
              preferredModel: settings.model || "auto",
              excludeModels,
              targetLang,
              translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
              lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
              multiSpeakerSplit: splitMulti
            };
            res = usedProvider === "groq"
              ? await self.VieGroq.translateWithGroqAuto(common)
              : await self.VieGemini.translateWithGeminiAuto(common);
          }
          const checkedVi = limitTranslationLength(res?.vi || "", cleanText, settings.translationStyle);
          if (!checkedVi) throw new Error("translation too long or empty");
          return { ...res, vi: checkedVi };
        };
        const aiTask = targetProvider === "ollama"
          ? callAI("local", "ollama").catch((ollamaErr) => {
              const cloudPool = buildKeyPool(settings, "");
              if (cloudPool.length > 0) {
                return withKeyPool(settings, cloudPool[0], callAI);
              }
              throw ollamaErr;
            })
          : withKeyPool(settings, rawKey, callAI);
        const [result, sub2] = await Promise.all([aiTask, sub2Promise]);

        const finalVi = postProcessTranslation(result.vi || "", cleanText, settings, ctx, persona, targetLang, glossaryList, splitMulti);
        let modelSwitched = null;
        if (result?.switchedFromModel || usedProvider !== targetProvider) {
          modelSwitched = commitAutoModelSwitch(settings, {
            fromModel: result?.switchedFromModel || prevActiveModel || targetProvider,
            toModel: result?.modelUsed || usedProvider,
            fromProvider: targetProvider,
            toProvider: usedProvider,
            reason: usedProvider !== targetProvider ? "provider_pool_exhausted" : "model_pool_exhausted",
            exhaustedModels: result?.exhaustedModels || []
          });
        } else if (result?.modelUsed) {
          syncActiveDetectedModel(settings, usedProvider, result.modelUsed);
        }
        if (finalVi) {
          setCached(cacheKey, finalVi);
          if (usedProvider !== targetProvider) setCached(`${usedProvider}:${baseCacheKey}`, finalVi);
          pushTabContext(tabId, videoTitle, cleanText, finalVi);
          engineStats.aiCalls++;
          engineStats.totalTranslated++;
          engineStats.lastProvider = usedProvider;
          if (result.modelUsed) engineStats.lastModel = result.modelUsed;
          if (engineStats.lastModelSwitch && (engineStats.lastModelSwitch.provider === "gtx" || engineStats.lastModelSwitch.provider === "free_ai") && usedProvider !== "gtx" && usedProvider !== "free_ai") {
            engineStats.lastModelSwitch = null;
          }
          persistEngineStats();
        }
        return {
          vi: finalVi,
          sub2,
          provider: usedProvider,
          modelUsed: result.modelUsed,
          ...(modelSwitched ? { modelSwitched } : {})
        };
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
        // Tầng dự phòng AI 0-Key (Free Cloud AI) trước khi rơi về Google Neural 5-Mirror
        if (err?.allKeysExhausted || isQuotaError(err)) {
          const freeAiRes = await tryFreeCloudAiFallback(settings, {
            text: cleanText,
            nextText,
            videoTitle,
            videoPersona: persona,
            glossary: glossaryList,
            history: ctx.items,
            targetLang,
            translationStyle: settings.translationStyle,
            pronounStyle: settings.pronounStyle,
            lockedPronounPair: ctx.lockedPronounPair,
            softenProfanity: settings.softenProfanity !== false,
            multiSpeakerSplit: splitMulti
          });
          if (freeAiRes?.vi) {
            const sub2 = await sub2Promise.catch(() => "");
            const finalVi = postProcessTranslation(freeAiRes.vi, cleanText, settings, ctx, persona, targetLang, glossaryList, splitMulti);
            if (finalVi) {
              const freeSwitch = commitAutoModelSwitch(settings, {
                fromModel: prevActiveModel || targetProvider,
                toModel: freeAiRes.modelUsed || "Free Cloud AI (0-Key)",
                fromProvider: targetProvider,
                toProvider: "free_ai",
                reason: "all_ai_pools_exhausted"
              });
              setCached(`free_ai:${baseCacheKey}`, finalVi);
              pushTabContext(tabId, videoTitle, cleanText, finalVi);
              engineStats.aiCalls++;
              engineStats.totalTranslated++;
              engineStats.lastProvider = "free_ai";
              if (freeAiRes.modelUsed) engineStats.lastModel = freeAiRes.modelUsed;
              persistEngineStats();
              return {
                vi: finalVi,
                sub2,
                provider: "free_ai",
                modelUsed: freeAiRes.modelUsed || "openai-fast",
                ...(freeSwitch ? { modelSwitched: freeSwitch } : {})
              };
            }
          }
        }
        // Fallback to GTX on API error
        const isPoolExhaustedErr = Boolean(err?.allKeysExhausted || isQuotaError(err));
        const gtxSwitch = isPoolExhaustedErr
          ? commitAutoModelSwitch(settings, {
              fromModel: prevActiveModel || targetProvider,
              toModel: "Google Neural 5-Mirror",
              fromProvider: targetProvider,
              toProvider: "gtx",
              reason: "all_ai_pools_exhausted"
            })
          : null;
        engineStats.gtxFallbacks++;
        engineStats.totalTranslated++;
        if (isPoolExhaustedErr) {
          engineStats.lastProvider = "gtx";
        }
        persistEngineStats();
        try {
          const [rawVi, sub2] = await Promise.all([
            translateGtxMultiline(cleanText, targetLang, glossaryList),
            sub2Promise
          ]);
          const vi = postProcessTranslation(rawVi, cleanText, settings, ctx, persona, targetLang, glossaryList, splitMulti);
          if (vi) setCached(`gtx:${baseCacheKey}`, vi);
          return {
            vi,
            sub2,
            provider: "gtx",
            quotaExhausted: !!err.allKeysExhausted,
            ...(gtxSwitch ? { modelSwitched: gtxSwitch } : {})
          };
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
  await bootHydrationPromise;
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
  if (cleanList.length > uncached.length) {
    persistEngineStats();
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
      persistEngineStats();
    }
    const out = { results, sub2Results, provider: "gtx" };
    if (gtxError) {
      out.error = gtxError;
      out.rateLimited = /429/.test(gtxError);
    }
    return out;
  }

  const prevBatchModel =
    provider === "openai"
      ? (settings.openaiModel && settings.openaiModel !== "auto" ? settings.openaiModel : engineStats.lastModel)
      : provider === "ollama"
      ? (settings.ollamaModel || engineStats.lastModel)
      : ((settings.model && settings.model !== "auto" ? settings.model : settings.detectedModel) || engineStats.lastModel);

  let usedProvider = provider;
  const batchCall = (key, prov) => {
    usedProvider = prov || provider;
    const excludeModels = getExhaustedModelsForProvider(usedProvider);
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
        preferredModel: isFreeAi ? "openai-fast" : (settings.openaiModel || "auto"),
        excludeModels,
        targetLang, translationStyle: settings.translationStyle, pronounStyle: settings.pronounStyle,
        lockedPronounPair: ctx.lockedPronounPair, softenProfanity: settings.softenProfanity !== false,
        multiSpeakerSplit: splitMulti
      });
    }
    const common = {
      texts: uncached, videoTitle, videoPersona: persona, glossary: batchGlossary,
      history: ctx.items, apiKey: key,
      preferredModel: settings.model || "auto",
      excludeModels,
      targetLang,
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
        ? await batchCall("local", "ollama").catch((ollamaErr) => {
            const cloudPool = buildKeyPool(settings, "");
            if (cloudPool.length > 0) {
              return withKeyPool(settings, cloudPool[0], batchCall);
            }
            throw ollamaErr;
          })
        : await withKeyPool(settings, rawKey, batchCall);
      let modelSwitched = null;
      if (batchRes?.switchedFromModel || usedProvider !== provider) {
        modelSwitched = commitAutoModelSwitch(settings, {
          fromModel: batchRes?.switchedFromModel || prevBatchModel || provider,
          toModel: batchRes?.modelUsed || usedProvider,
          fromProvider: provider,
          toProvider: usedProvider,
          reason: usedProvider !== provider ? "provider_pool_exhausted" : "model_pool_exhausted",
          exhaustedModels: batchRes?.exhaustedModels || []
        });
      } else if (batchRes?.modelUsed) {
        syncActiveDetectedModel(settings, usedProvider, batchRes.modelUsed);
      }
      engineStats.aiCalls++;
      engineStats.lastProvider = usedProvider;
      if (batchRes.modelUsed) engineStats.lastModel = batchRes.modelUsed;
      if (engineStats.lastModelSwitch && (engineStats.lastModelSwitch.provider === "gtx" || engineStats.lastModelSwitch.provider === "free_ai") && usedProvider !== "gtx" && usedProvider !== "free_ai") {
        engineStats.lastModelSwitch = null;
      }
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
      persistEngineStats();

      return { results, provider: usedProvider, modelUsed: batchRes.modelUsed, itemProviders, modelSwitched };
    } catch (err) {
      if (settings.fallbackToFree === false) {
        persistEngineStats();
        return {
          results,
          provider,
          modelUsed: "",
          itemProviders,
          error: err?.message || "Lỗi dịch hàng loạt (Dự phòng Google Translate đang tắt)"
        };
      }
      const isPoolExhaustedErr = Boolean(err?.allKeysExhausted || isQuotaError(err));
      if (isPoolExhaustedErr) {
        const freeBatchRes = await tryFreeCloudAiFallback(settings, {
          texts: uncached,
          videoTitle,
          videoPersona: persona,
          history: ctx.items,
          glossary: batchGlossary,
          targetLang,
          translationStyle: settings.translationStyle,
          pronounStyle: settings.pronounStyle,
          lockedPronounPair: ctx.lockedPronounPair,
          softenProfanity: settings.softenProfanity !== false,
          multiSpeakerSplit: splitMulti
        });
        if (Array.isArray(freeBatchRes?.translations) && freeBatchRes.translations.some(Boolean)) {
          const freeSwitch = commitAutoModelSwitch(settings, {
            fromModel: prevBatchModel || provider,
            toModel: freeBatchRes.modelUsed || "Free Cloud AI (0-Key)",
            fromProvider: provider,
            toProvider: "free_ai",
            reason: "all_ai_pools_exhausted"
          });
          engineStats.aiCalls++;
          engineStats.lastProvider = "free_ai";
          if (freeBatchRes.modelUsed) engineStats.lastModel = freeBatchRes.modelUsed;
          const missingFree = [];
          for (let i = 0; i < uncached.length; i++) {
            const src = uncached[i];
            const rawVi = limitTranslationLength((freeBatchRes.translations[i] || "").trim(), src, settings.translationStyle);
            const vi = postProcessTranslation(rawVi, src, settings, ctx, persona, targetLang, batchGlossary, splitMulti);
            if (vi) {
              setCached(`free_ai:${self.VieStorage.getCacheKey(src, settings)}`, vi);
              pushTabContext(tabId, videoTitle, src, vi);
              results[src] = vi;
              itemProviders[src] = "free_ai";
              engineStats.totalTranslated++;
            } else {
              missingFree.push(src);
            }
          }
          if (missingFree.length > 0) {
            try {
              const recovered = await translateGtxBatch(missingFree, targetLang, batchGlossary);
              for (let j = 0; j < missingFree.length; j++) {
                const mSrc = missingFree[j];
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
          persistEngineStats();
          return {
            results,
            provider: "free_ai",
            modelUsed: freeBatchRes.modelUsed || "openai-fast",
            itemProviders,
            modelSwitched: freeSwitch
          };
        }
      }
      const gtxSwitch = isPoolExhaustedErr
        ? commitAutoModelSwitch(settings, {
            fromModel: prevBatchModel || provider,
            toModel: "Google Neural 5-Mirror",
            fromProvider: provider,
            toProvider: "gtx",
            reason: "all_ai_pools_exhausted"
          })
        : null;
      engineStats.gtxFallbacks++;
      if (isPoolExhaustedErr) {
        engineStats.lastProvider = "gtx";
      }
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
      persistEngineStats();
      return { results, provider: "gtx", modelUsed: "", itemProviders, modelSwitched: gtxSwitch };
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
          modelUsed: out.modelUsed,
          ...(out.modelSwitched ? { modelSwitched: out.modelSwitched } : {})
        }))
        .finally(() => {
          inFlight.delete(itemKey);
        });
      inFlight.set(itemKey, itemPromise);
    }
  }

  const [batchOut] = await Promise.all([batchExecutionPromise, sub2BatchPromise]);
  const out = { results: batchOut.results, sub2Results, provider: batchOut.provider, modelUsed: batchOut.modelUsed };
  if (batchOut.modelSwitched) out.modelSwitched = batchOut.modelSwitched;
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
            if (isQuotaError(err) || isBillingError(err) || isAuthError(err) || isSilentQuotaOrTransientError(err)) markKeyCooldown(gk, err);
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
              if (isQuotaError(err) || isBillingError(err) || isAuthError(err) || isSilentQuotaOrTransientError(err)) markKeyCooldown(gemKey, err);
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
      await bootHydrationPromise;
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
    bootHydrationPromise
      .then(() => handleTranscribeMediaSegments(msg, tabId))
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
      await bootHydrationPromise;
      const key = (msg.apiKey || "").trim();
      const p = msg.provider || self.VieStorage.detectProviderFromKey(key) || "gemini";
      const clearCooldownsOnTestSuccess = (modelUsed = "") => {
        if (key) {
          keyCooldown.delete(key);
          keyCooldownReason.delete(key);
        }
        if (p === "free_ai") {
          keyCooldown.delete("pollinations_free");
          keyCooldownReason.delete("pollinations_free");
        }
        self.VieGemini?.resetCooldowns?.();
        self.VieGroq?.resetCooldowns?.();
        self.VieOpenAI?.resetCooldowns?.();
        self.VieGTX?.resetCooldowns?.();
        healStaleFallbackProvider(null, { forceProvider: p, modelHint: modelUsed });
        schedulePersistKeyCooldowns();
      };

      if (p === "gtx") {
        self.VieGTX?.resetCooldowns?.();
        const sample = await self.VieGTX.translate("Hello world!", "vi");
        clearCooldownsOnTestSuccess();
        return {
          ok: true,
          provider: "gtx",
          modelUsed: "Google Neural 5-Mirror Pool",
          availableModels: ["gtx-5-mirrors"],
          sample: sample || "Xin chào thế giới!"
        };
      }
      if (p === "free_ai") {
        self.VieOpenAI?.resetCooldowns?.("");
        try {
          const res = await self.VieOpenAI.translateWithOpenAIAuto({
            text: "Hello world!",
            baseUrl: "https://text.pollinations.ai/openai",
            apiKey: "",
            preferredModel: "openai-fast",
            targetLang: "vi"
          });
          clearCooldownsOnTestSuccess();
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
        const models = await self.VieOllama.discoverOllamaModels(base, Boolean(msg.forceRefresh));
        if (!models.length) throw new Error("Local AI chạy rồi nhưng chưa có model. Chạy: ollama pull qwen2.5:7b");
        const modelToTest = msg.model && models.includes(msg.model) ? msg.model : models[0];
        const res = await self.VieOllama.translateWithOllama({ text: "Hello world!", baseUrl: base, preferredModel: modelToTest, targetLang: "vi" });
        clearCooldownsOnTestSuccess();
        return { ok: true, provider: "ollama", modelUsed: res.modelUsed, availableModels: models, sample: res.vi };
      }
      if (p === "openai") {
        const base = msg.baseUrl || "https://openrouter.ai/api/v1";
        self.VieOpenAI?.resetCooldowns?.(key);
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
          clearCooldownsOnTestSuccess();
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
          self.VieGroq?.resetCooldowns?.(key);
          const models = await self.VieGroq.discoverGroqModels(key);
          const modelToTest = msg.model && msg.model !== "auto" && models.includes(msg.model) ? msg.model : models[0];
          const res = await self.VieGroq.translateWithGroqAuto({
            text: "Hello world!",
            apiKey: key,
            preferredModel: modelToTest,
            targetLang: "vi"
          });
          clearCooldownsOnTestSuccess();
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
      self.VieGemini?.resetCooldowns?.(key);
      const models = await self.VieGemini.discoverGeminiModels(key);
      const preferredModel = models[0] || "gemini-2.5-flash-lite";
      const modelToTest = msg.model && msg.model !== "auto" && models.includes(msg.model) ? msg.model : preferredModel;
      try {
        const res = await self.VieGemini.translateWithGeminiAuto({
          text: "Hello world!",
          apiKey: key,
          preferredModel: modelToTest,
          targetLang: "vi"
        });
        clearCooldownsOnTestSuccess();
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
      await bootHydrationPromise;
      const key = (msg.apiKey || "").trim();
      if (!key) return { ok: false, error: "API Key trống." };
      const s = await self.VieStorage.getSettings();
      self.VieGemini?.resetCooldowns?.(key);
      const models = await self.VieGemini.discoverGeminiModels(key);
      const preferredModel = models[0] || "gemini-2.5-flash-lite";

      let activeModel = preferredModel;
      let verified = false;
      let quotaWarning = "";
      try {
        const testRes = await self.VieGemini.translateWithGeminiAuto({
          text: "Hello",
          apiKey: key,
          preferredModel,
          targetLang: "vi"
        });
        verified = true;
        activeModel = testRes?.modelUsed || preferredModel;
      } catch (err) {
        if (isBillingError(err)) {
          return { ok: false, isBillingRequired: true, error: BILLING_REQUIRED_HELP };
        }
        if (isQuotaError(err)) {
          verified = false;
          quotaWarning = "Key hợp lệ nhưng đang tạm chạm giới hạn (429). Đã lưu vào kho để tự xoay vòng!";
        } else {
          return { ok: false, error: err?.message || "API Key Gemini không hợp lệ hoặc chưa kích hoạt." };
        }
      }

      const prevBackups = parseCleanBackupKeys(s.backupKeys);
      const nextBackups = [...prevBackups];
      for (const oldK of [
        sanitizeSingleKeyToken(s.geminiApiKey),
        self.VieStorage?.detectProviderFromKey?.(s.apiKey) === "gemini" ? sanitizeSingleKeyToken(s.apiKey) : ""
      ]) {
        if (oldK && oldK !== key && !nextBackups.includes(oldK)) {
          nextBackups.push(oldK);
        }
      }

      if (verified) {
        keyCooldown.delete(key);
        keyCooldownReason.delete(key);
        schedulePersistKeyCooldowns();
      }

      await self.VieStorage.setSettings({
        provider: "gemini",
        apiKey: key,
        geminiApiKey: key,
        backupKeys: nextBackups.join("\n"),
        verifiedKey: verified ? key : "",
        detectedModel: activeModel,
        model: "auto",
        availableModels: models,
        lastAutoImportAt: Date.now()
      });
      return verified
        ? { ok: true, modelUsed: activeModel }
        : { ok: true, modelUsed: activeModel, isQuotaExceeded: true, warning: quotaWarning };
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
      await bootHydrationPromise;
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
                ? self.VieOpenAI.lookupWordWithOpenAI(msg.word, msg.sentence || "", s.openaiBaseUrl, key === "free_no_key" ? "" : key, s.openaiModel || "auto", targetLang, sourceLangHint)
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
          persistEngineStats();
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

  if (msg.type === "SAVE_VOCAB") {
    (async () => {
      await bootHydrationPromise;
      const raw = msg.entry && typeof msg.entry === "object" ? msg.entry : msg;
      const word = String(raw.word || "").trim();
      if (!word) return { ok: false, error: "EMPTY_WORD" };

      const hintLang = String(raw.sourceLang || raw.lang || "").trim();
      const sentence = String(raw.sentence || raw.context || "").trim();
      const meaning = String(raw.meaning || raw.vi || raw.definition || "").trim();
      const pron = String(raw.pron || raw.phonetic || "").trim();
      const pos = String(raw.pos || "Từ vựng").trim() || "Từ vựng";

      const speechTag = self.VieStorage?.detectLanguageForSpeech
        ? self.VieStorage.detectLanguageForSpeech(word, hintLang || sentence)
        : "";
      const detectedLang = self.VieStorage?.normalizeSourceLangCode
        ? (self.VieStorage.normalizeSourceLangCode(speechTag || hintLang, word) ||
            self.VieStorage.normalizeSourceLangCode("", word) ||
            "en")
        : (hintLang || "en");

      const stored = await new Promise((resolve) => {
        try {
          if (!chrome?.storage?.local?.get) return resolve({});
          chrome.storage.local.get(
            {
              savedVocab: [],
              toadStats: { xp: 0, streakDays: 0, lastStudyDate: "" }
            },
            (res) => resolve(res || {})
          );
        } catch {
          resolve({});
        }
      });

      const list = Array.isArray(stored.savedVocab) ? [...stored.savedVocab] : [];
      const normWord = word.toLowerCase();
      const existsIdx = list.findIndex((x) => {
        if (!x || typeof x !== "object") return false;
        const xWord = String(x.word || "").trim().toLowerCase();
        if (xWord !== normWord) return false;
        const xRawLang = String(x.sourceLang || x.lang || "").trim();
        const xSpeech = !xRawLang && self.VieStorage?.detectLanguageForSpeech
          ? self.VieStorage.detectLanguageForSpeech(x.word || "", x.sentence || "")
          : "";
        const xLang = self.VieStorage?.normalizeSourceLangCode
          ? (self.VieStorage.normalizeSourceLangCode(xRawLang || xSpeech, x.word || "") || "en")
          : (xRawLang || "en");
        return xLang === detectedLang;
      });

      const prev = existsIdx >= 0 ? list[existsIdx] : null;
      const isNewWord = existsIdx < 0;
      const srsCarry = {};
      if (prev) {
        for (const k of ["srsReps", "srsEase", "srsInterval", "srsNextAt", "srsLastAt", "mastered"]) {
          if (prev[k] !== undefined) srsCarry[k] = prev[k];
        }
      }
      const pickArr = (a, b) => (Array.isArray(a) && a.length > 0 ? a : Array.isArray(b) ? b : []);

      const entry = {
        ...srsCarry,
        word,
        baseForm: String(raw.baseForm || prev?.baseForm || "").trim(),
        lang: detectedLang,
        sourceLang: detectedLang,
        pron: pron || prev?.pron || "",
        pos: pos && pos !== "Từ vựng" ? pos : (prev?.pos || pos || "Từ vựng"),
        posCategory: String(raw.posCategory || prev?.posCategory || "").trim(),
        meaning: meaning || prev?.meaning || "",
        meanings: pickArr(raw.meanings, prev?.meanings),
        usage: String(raw.usage || prev?.usage || "").trim(),
        note: String(raw.note || prev?.note || "").trim(),
        sentence: sentence || prev?.sentence || "",
        cefr: String(raw.cefr || prev?.cefr || "").trim(),
        posVariants: pickArr(raw.posVariants, prev?.posVariants),
        examples: pickArr(raw.examples, prev?.examples),
        funFact: String(raw.funFact || prev?.funFact || "").trim(),
        collocations: pickArr(raw.collocations, prev?.collocations),
        savedAt: prev?.savedAt || Date.now(),
        ...(prev ? { updatedAt: Date.now() } : {})
      };

      if (!isNewWord) {
        list[existsIdx] = entry;
      } else {
        list.unshift(entry);
      }

      const storagePatch = { savedVocab: list.slice(0, 300) };
      if (isNewWord) {
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const prevStats =
          stored.toadStats && typeof stored.toadStats === "object"
            ? stored.toadStats
            : { xp: 0, streakDays: 0, lastStudyDate: "" };
        let streakDays = Math.max(0, Number(prevStats.streakDays) || 0);
        if (prevStats.lastStudyDate !== today) {
          const prevDate = prevStats.lastStudyDate ? new Date(`${prevStats.lastStudyDate}T00:00:00Z`) : null;
          const todayDate = new Date(`${today}T00:00:00Z`);
          const diffDays =
            prevDate && !Number.isNaN(prevDate.getTime())
              ? Math.round((todayDate.getTime() - prevDate.getTime()) / 86400000)
              : 99;
          streakDays = diffDays === 1 ? streakDays + 1 : 1;
        } else if (streakDays <= 0) {
          streakDays = 1;
        }
        storagePatch.toadStats = {
          xp: Math.max(0, (Number(prevStats.xp) || 0) + 5),
          streakDays,
          lastStudyDate: today
        };
      }

      await new Promise((resolve) => {
        try {
          if (!chrome?.storage?.local?.set) return resolve();
          chrome.storage.local.set(storagePatch, resolve);
        } catch {
          resolve();
        }
      });
      syncSrsDueBadge();
      return { ok: true, entry, isNewWord };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err?.message || "SAVE_VOCAB_FAILED" }));
    return true;
  }

  if (msg.type === "EXPLAIN_SCENE") {
    (async () => {
      await bootHydrationPromise;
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
              ? self.VieOpenAI.explainSceneWithOpenAI({ sentence: msg.sentence, vi: msg.vi, focusWord: msg.focusWord, baseUrl: s.openaiBaseUrl, apiKey: key === "free_no_key" ? "" : key, preferredModel: s.openaiModel || "auto", targetLang })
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
      const safeReferrer = /^https?:\/\//i.test(String(msg.referrer || "")) ? String(msg.referrer) : "";
      const strategies = [];
      if (safeReferrer) {
        strategies.push({ credentials: "include", cache: "force-cache", referrer: safeReferrer, referrerPolicy: "no-referrer-when-downgrade" });
      }
      strategies.push({ credentials: "include", cache: "no-store" });
      strategies.push({ credentials: "omit", cache: "no-store" });
      strategies.push({ credentials: "omit", cache: "force-cache" });

      let res = null;
      let lastStatus = 0;
      let sawNetworkDrop = false;
      const tryAllStrategies = async () => {
        for (const opts of strategies) {
          try {
            const candidate = await fetch(url, opts);
            if (candidate && candidate.ok) return candidate;
            if (candidate && candidate.status) lastStatus = candidate.status;
          } catch (fetchErr) {
            if (fetchErr instanceof TypeError || /failed to fetch|networkerror|load failed|fetch failed/i.test(String(fetchErr?.message || ""))) {
              sawNetworkDrop = true;
            }
          }
        }
        return null;
      };

      res = await tryAllStrategies();
      if (!res && sawNetworkDrop) {
        await new Promise((r) => setTimeout(r, 350));
        res = await tryAllStrategies();
      }
      if (!res) {
        const msgText = lastStatus
          ? `Nguồn ảnh chặn tải trực tiếp (HTTP ${lastStatus}) — tự chuyển chụp khung hình.`
          : "Nguồn ảnh chặn tải trực tiếp hoặc kết nối tạm gián đoạn — tự chuyển chụp khung hình.";
        return {
          ok: false,
          isImageBlocked: true,
          code: "IMAGE_FETCH_BLOCKED",
          error: msgText,
          message: msgText
        };
      }
      const blob = await res.blob();
      const headerCt = (res.headers?.get?.("content-type") || "").toLowerCase();
      const blobCt = (blob?.type || headerCt || "").split(";")[0].trim().toLowerCase();
      if (blobCt && !blobCt.startsWith("image/") && blobCt !== "application/octet-stream") {
        const msgText = `Nguồn ảnh trả về ${blobCt} thay vì ảnh (Cloudflare/Anti-hotlink).`;
        return {
          ok: false,
          isImageBlocked: true,
          code: "IMAGE_FETCH_BLOCKED",
          error: msgText,
          message: msgText
        };
      }
      if (typeof blob?.size === "number" && blob.size > 0 && blob.size < 256) {
        const msgText = "Ảnh tải về quá nhỏ hoặc là ảnh giữ chỗ.";
        return {
          ok: false,
          isImageBlocked: true,
          code: "IMAGE_FETCH_BLOCKED",
          error: msgText,
          message: msgText
        };
      }
      let base64 = "";
      if (typeof FileReader !== "undefined") {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Không đọc được dữ liệu ảnh."));
          reader.readAsDataURL(blob);
        });
        base64 = String(dataUrl).replace(/^data:[^;]+;base64,/, "");
      } else if (typeof blob.arrayBuffer === "function") {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let bin = "";
        const step = 0x8000;
        for (let i = 0; i < bytes.length; i += step) {
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
        }
        base64 = btoa(bin);
      }
      const mimeOut = blobCt.startsWith("image/") ? blobCt : "image/jpeg";
      return {
        ok: true,
        imageBase64: base64,
        mimeType: mimeOut
      };
    })()
      .then(sendResponse)
      .catch((err) => {
        const msgText = err?.message || "Lỗi tải ảnh truyện";
        sendResponse({
          ok: false,
          isImageBlocked: true,
          code: "IMAGE_FETCH_BLOCKED",
          error: msgText,
          message: msgText
        });
      });
    return true;
  }

  function normalizeSeriesGlossary(rawSeriesGlossary) {
    if (!rawSeriesGlossary) return [];
    const out = [];
    if (Array.isArray(rawSeriesGlossary)) {
      for (const item of rawSeriesGlossary) {
        if (!item || item.enabled === false) continue;
        const src = String(item.src || "").trim();
        const target = String(item.target || "").trim();
        if (src && target) out.push({ src, target, enabled: true });
      }
      return out;
    }
    if (typeof rawSeriesGlossary === "string") {
      for (const line of rawSeriesGlossary.split(/[\r\n]+/)) {
        const clean = line.trim();
        if (!clean || clean.startsWith("#") || clean.startsWith("//")) continue;
        const m = clean.match(/^(.+?)\s*(?:=>|->|=|:)\s*(.+)$/);
        if (m) {
          const src = m[1].trim();
          const target = m[2].trim();
          if (src && target) out.push({ src, target, enabled: true });
        }
      }
    }
    return out;
  }

  function mergeMangaGlossaries(baseGlossary, rawSeriesGlossary, seriesHint = "") {
    const seriesEntries = normalizeSeriesGlossary(rawSeriesGlossary);
    const baseEntries = Array.isArray(baseGlossary)
      ? baseGlossary
          .filter((g) => g && g.enabled !== false && g.src && g.target && String(g.src).trim() && String(g.target).trim())
          .map((g) => ({ src: String(g.src).trim(), target: String(g.target).trim(), enabled: true }))
      : [];
    const canonEntries =
      seriesHint && typeof self.VieStorage?.detectCanonicalMangaGlossary === "function"
        ? self.VieStorage.detectCanonicalMangaGlossary(seriesHint)
        : [];
    const merged = [];
    const seen = new Set();
    for (const item of [...seriesEntries, ...baseEntries, ...canonEntries]) {
      const k = String(item?.src || "").trim().toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      merged.push(item);
    }
    return merged;
  }

  function resolvePoolEntryProviderInfo(key, settings) {
    const baseProv = getKeyProvider(key, settings, { allowProviderFallback: true });
    if (baseProv === "openai") {
      const resolved = self.VieOpenAI?.resolveKeyAndBase?.(
        key,
        settings?.openaiBaseUrl || "https://openrouter.ai/api/v1"
      );
      const baseUrl = resolved?.baseUrl || settings?.openaiBaseUrl || "";
      const presets = self.VieOpenAI?.PRESETS || {};
      for (const [presetId, preset] of Object.entries(presets)) {
        const pBase = self.VieOpenAI?.cleanBase ? self.VieOpenAI.cleanBase(preset.baseUrl) : preset.baseUrl;
        if (pBase && baseUrl && pBase.toLowerCase() === baseUrl.toLowerCase()) {
          return { provider: presetId, baseProvider: "openai", label: preset.name };
        }
      }
      return { provider: "openai", baseProvider: "openai", label: "OpenAI-Compatible" };
    }
    if (baseProv === "groq") return { provider: "groq", baseProvider: "groq", label: "Groq Cloud" };
    if (baseProv === "gemini") return { provider: "gemini", baseProvider: "gemini", label: "Google Gemini" };
    return { provider: baseProv || "unknown", baseProvider: baseProv || "unknown", label: baseProv || "Unknown" };
  }

  function buildPoolHealth(settings) {
    const now = Date.now();
    const activeCfg = resolveProviderConfig(settings);
    const rawPool = buildKeyPool(
      settings,
      activeCfg.rawKey || settings?.apiKey || settings?.geminiApiKey || settings?.groqApiKey || settings?.openaiApiKey || ""
    );
    const realKeys = rawPool.filter((k) => k && k !== "pollinations_free" && k !== "free_no_key");
    return realKeys.map((k) => {
      const info = resolvePoolEntryProviderInfo(k, settings);
      const until = keyCooldown.get(k) || 0;
      const cooldownSec = until > now ? Math.max(1, Math.ceil((until - now) / 1000)) : 0;
      if (until && until <= now) {
        keyCooldown.delete(k);
        keyCooldownReason.delete(k);
      }
      const modelCooldowns = collectModelCooldownsForKey(k, info.baseProvider).map((m) => ({
        model: m.model,
        cooldownSec: m.cooldownSec
      }));
      const active = Boolean(activeCfg.rawKey && k === activeCfg.rawKey && cooldownSec === 0);
      const healthy = cooldownSec === 0;
      const status = cooldownSec > 0 ? "cooldown" : active ? "active" : "standby";
      const reason =
        cooldownSec > 0
          ? (keyCooldownReason.get(k) || "Cooldown")
          : modelCooldowns.length > 0
          ? `${active ? "Active" : "Standby"} (${modelCooldowns.length} model chờ)`
          : active
          ? "Active"
          : "Standby";
      return {
        masked: self.VieStorage?.maskKey ? self.VieStorage.maskKey(k) : k,
        provider: info.provider,
        baseProvider: info.baseProvider,
        label: info.label,
        active,
        healthy,
        status,
        cooldownSec,
        modelCooldowns,
        modelCooldownCount: modelCooldowns.length,
        reason
      };
    });
  }

  if (msg.type === "TRANSLATE_MANGA_BATCH") {
    (async () => {
      await bootHydrationPromise;
      const s = await self.VieStorage.getSettings();
      const targetLang = s.targetLang || "vi";
      const seriesTitle = String(msg.seriesTitle || "").trim();
      const chapterLabel = String(msg.chapterLabel || "").trim();
      const pageTitle = String(msg.pageTitle || "").trim();
      const seriesHint = [seriesTitle, chapterLabel, pageTitle].filter(Boolean).join(" ");
      const glossary = mergeMangaGlossaries(s.customGlossary, msg.seriesGlossary, seriesHint);
      const rawSeriesPronouns = typeof msg.seriesPronouns === "string" ? msg.seriesPronouns.trim() : "";
      const seriesPronouns = rawSeriesPronouns && rawSeriesPronouns.toLowerCase() !== "auto" ? rawSeriesPronouns : "";
      const effectivePronounStyle = seriesPronouns || s.pronounStyle || "auto";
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
              excludeModels: getExhaustedModelsForProvider("gemini"),
              targetLang,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: effectivePronounStyle,
              seriesPronouns,
              glossary,
              seriesTitle,
              chapterLabel,
              pageTitle
            });
            if (Array.isArray(res?.exhaustedModels) && res.exhaustedModels.length) {
              syncExhaustedModelsAcrossPool(s, "gemini", res.exhaustedModels);
            }
            if (res?.switchedFromModel) {
              commitAutoModelSwitch(s, {
                fromModel: res.switchedFromModel,
                toModel: res.modelUsed || "",
                fromProvider: "gemini",
                toProvider: "gemini",
                reason: "model_pool_exhausted",
                exhaustedModels: res.exhaustedModels || []
              });
            } else if (res?.modelUsed) {
              syncActiveDetectedModel(s, "gemini", res.modelUsed);
            }
            if (failedGemKeys.length > 0) promoteWorkingKey(s, apiKey, "gemini", failedGemKeys);
            engineStats.aiCalls++;
            engineStats.lastProvider = "gemini";
            if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
            engineStats.totalTranslated += regions.length;
            persistEngineStats();
            return res;
          } catch (err) {
            failedGemKeys.push(apiKey);
            if (Array.isArray(err?.exhaustedModels) && err.exhaustedModels.length) {
              syncExhaustedModelsAcrossPool(s, "gemini", err.exhaustedModels);
            }
            if (shouldCooldownEntireKey(apiKey, err)) markKeyCooldown(apiKey, err);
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
      const history = previousLines.slice(-8).map((line) => ({ src: line, vi: line }));
      const workContextTitle = [seriesTitle, chapterLabel].filter(Boolean).join(" — ") || pageTitle || "Manga / Comic Page";
      const commonMangaText = {
        texts,
        videoTitle: workContextTitle,
        videoPersona: "Manga/Comic dialogue translation: stay strictly faithful to the original canon script, character names, techniques, and voice; keep lines concise to fit speech bubbles with consistent character pronouns.",
        glossary,
        history,
        targetLang,
        translationStyle: s.translationStyle || "natural",
        pronounStyle: effectivePronounStyle,
        lockedPronounPair: seriesPronouns,
        softenProfanity: s.softenProfanity !== false,
        multiSpeakerSplit: false
      };
      if (texts.length && provider !== "gtx" && (rawKey || provider === "ollama")) {
        try {
          let aiOut = null;
          let usedProv = provider;
          if (provider === "ollama" && self.VieOllama?.translateWithOllama) {
            aiOut = await self.VieOllama.translateWithOllama({
              ...commonMangaText,
              baseUrl: s.ollamaBaseUrl,
              preferredModel: s.ollamaModel
            });
          } else if (rawKey) {
            aiOut = await withKeyPool(s, rawKey, (key, prov) => {
              usedProv = prov || provider;
              const excludeModels = getExhaustedModelsForProvider(usedProv);
              if ((usedProv === "openai" || usedProv === "free_ai") && self.VieOpenAI?.translateWithOpenAIAuto) {
                const isFreeAi = usedProv === "free_ai" || key === "pollinations_free";
                return self.VieOpenAI.translateWithOpenAIAuto({
                  ...commonMangaText,
                  baseUrl: isFreeAi ? "https://text.pollinations.ai/openai" : s.openaiBaseUrl,
                  apiKey: isFreeAi || key === "free_no_key" ? "" : key,
                  preferredModel: isFreeAi ? "openai-fast" : (s.openaiModel || "auto"),
                  excludeModels
                });
              }
              return usedProv === "groq"
                ? self.VieGroq.translateWithGroqAuto({ ...commonMangaText, apiKey: key, preferredModel: s.model || "auto", excludeModels })
                : self.VieGemini.translateWithGeminiAuto({ ...commonMangaText, apiKey: key, preferredModel: s.model || "auto", excludeModels });
            });
          }
          if (Array.isArray(aiOut?.translations) && aiOut.translations.some(Boolean)) {
            const byIdx = mapByIndex(aiOut.translations);
            if (aiOut?.switchedFromModel || usedProv !== provider) {
              commitAutoModelSwitch(s, {
                fromModel: aiOut?.switchedFromModel || provider,
                toModel: aiOut?.modelUsed || usedProv,
                fromProvider: provider,
                toProvider: usedProv,
                reason: usedProv !== provider ? "provider_pool_exhausted" : "model_pool_exhausted",
                exhaustedModels: aiOut?.exhaustedModels || []
              });
            } else if (aiOut?.modelUsed) {
              syncActiveDetectedModel(s, usedProv, aiOut.modelUsed);
            }
            engineStats.aiCalls++;
            engineStats.lastProvider = usedProv;
            if (aiOut?.modelUsed) engineStats.lastModel = aiOut.modelUsed;
            engineStats.totalTranslated += regions.length;
            persistEngineStats();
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

      if (texts.length) {
        const freeMangaOut = await tryFreeCloudAiFallback(s, commonMangaText);
        if (Array.isArray(freeMangaOut?.translations) && freeMangaOut.translations.some(Boolean)) {
          const byIdx = mapByIndex(freeMangaOut.translations);
          engineStats.aiCalls++;
          engineStats.lastProvider = "free_ai";
          if (freeMangaOut?.modelUsed) engineStats.lastModel = freeMangaOut.modelUsed;
          engineStats.totalTranslated += regions.length;
          persistEngineStats();
          return {
            ok: true,
            provider: "free_ai",
            modelUsed: freeMangaOut.modelUsed || "openai-fast",
            regions: regions.map((r, i) => ({
              index: i,
              text: applyGlossaryOverrides(String(byIdx.get(i) || r.translation || r.text || "").trim(), glossary, r.text),
              type: r.type || r.kind || "dialogue",
              font: r.font || (r.type === "thought" ? "italic" : r.type === "sfx" ? "brush" : "normal")
            }))
          };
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
      persistEngineStats();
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
      await bootHydrationPromise;
      const s = await self.VieStorage.getSettings();
      const targetLang = s.targetLang || "vi";
      const previousLines = Array.isArray(msg.previousLines) ? msg.previousLines : [];
      const seriesTitle = String(msg.seriesTitle || "").trim();
      const chapterLabel = String(msg.chapterLabel || "").trim();
      const pageTitle = String(msg.pageTitle || "").trim();
      const seriesHint = [seriesTitle, chapterLabel, pageTitle].filter(Boolean).join(" ");
      const glossary = mergeMangaGlossaries(s.customGlossary, msg.seriesGlossary, seriesHint);
      const rawSeriesPronouns = typeof msg.seriesPronouns === "string" ? msg.seriesPronouns.trim() : "";
      const seriesPronouns = rawSeriesPronouns && rawSeriesPronouns.toLowerCase() !== "auto" ? rawSeriesPronouns : "";
      const effectivePronounStyle = seriesPronouns || s.pronounStyle || "auto";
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
      let sawNetworkErr = false;
      const hasAnyVisionKey = geminiKeys.length > 0 || openAiKeys.length > 0 || groqKeys.length > 0;
      const isNetErr = (e) =>
        Boolean(
          e &&
            (e.isNetworkError ||
              e.isTransientNetwork ||
              e.isTimeout ||
              e.name === "AbortError" ||
              /failed to fetch|networkerror|load failed|fetch failed|mạng tạm gián đoạn|không thể kết nối/i.test(String(e.message || "")))
        );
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
              excludeModels: getExhaustedModelsForProvider("gemini"),
              targetLang,
              previousLines,
              glossary,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: effectivePronounStyle,
              seriesPronouns,
              seriesTitle,
              chapterLabel,
              pageTitle
            });
            if (Array.isArray(res?.exhaustedModels) && res.exhaustedModels.length) {
              syncExhaustedModelsAcrossPool(s, "gemini", res.exhaustedModels);
            }
            if (res?.switchedFromModel) {
              commitAutoModelSwitch(s, {
                fromModel: res.switchedFromModel,
                toModel: res.modelUsed || "",
                fromProvider: "gemini",
                toProvider: "gemini",
                reason: "model_pool_exhausted",
                exhaustedModels: res.exhaustedModels || []
              });
            } else if (res?.modelUsed) {
              syncActiveDetectedModel(s, "gemini", res.modelUsed);
            }
            if (failedKeys.length > 0 || (s.apiKey && apiKey !== s.apiKey.trim() && s.provider === "gemini")) {
              promoteWorkingKey(s, apiKey, "gemini", failedKeys);
            }
            engineStats.aiCalls++;
            engineStats.lastProvider = "gemini";
            if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
            persistEngineStats();
            return normalizeVisionResult(res);
          } catch (err) {
            lastErrMsg = err?.message || lastErrMsg;
            failedKeys.push(apiKey);
            if (Array.isArray(err?.exhaustedModels) && err.exhaustedModels.length) {
              syncExhaustedModelsAcrossPool(s, "gemini", err.exhaustedModels);
            }
            if (isNetErr(err)) sawNetworkErr = true;
            if (isBillingError(err)) {
              sawBillingErr = true;
              markKeyCooldown(apiKey, err);
            } else if (isQuotaError(err)) {
              sawQuotaErr = true;
              if (shouldCooldownEntireKey(apiKey, err)) markKeyCooldown(apiKey, err);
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
              excludeModels: getExhaustedModelsForProvider("groq"),
              targetLang,
              previousLines,
              glossary,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: effectivePronounStyle,
              seriesPronouns,
              seriesTitle,
              chapterLabel,
              pageTitle
            });
            if (Array.isArray(res?.regions)) {
              if (Array.isArray(res?.exhaustedModels) && res.exhaustedModels.length) {
                syncExhaustedModelsAcrossPool(s, "groq", res.exhaustedModels);
              }
              if (res?.switchedFromModel) {
                commitAutoModelSwitch(s, {
                  fromModel: res.switchedFromModel,
                  toModel: res.modelUsed || "",
                  fromProvider: "groq",
                  toProvider: "groq",
                  reason: "model_pool_exhausted",
                  exhaustedModels: res.exhaustedModels || []
                });
              }
              if (failedKeys.length > 0) promoteWorkingKey(s, apiKey, "groq", failedKeys);
              engineStats.aiCalls++;
              engineStats.lastProvider = "groq";
              if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
              persistEngineStats();
              return normalizeVisionResult(res);
            }
          } catch (err) {
            lastErrMsg = err?.message || lastErrMsg;
            failedKeys.push(apiKey);
            if (Array.isArray(err?.exhaustedModels) && err.exhaustedModels.length) {
              syncExhaustedModelsAcrossPool(s, "groq", err.exhaustedModels);
            }
            if (isNetErr(err)) sawNetworkErr = true;
            if (isQuotaError(err)) {
              sawQuotaErr = true;
              if (shouldCooldownEntireKey(apiKey, err)) markKeyCooldown(apiKey, err);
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
              preferredModel: s.openaiModel || "auto",
              excludeModels: getExhaustedModelsForProvider("openai"),
              targetLang,
              previousLines,
              glossary,
              translationStyle: s.translationStyle || "natural",
              pronounStyle: effectivePronounStyle,
              seriesPronouns,
              seriesTitle,
              chapterLabel,
              pageTitle
            });
            if (Array.isArray(res?.regions)) {
              if (Array.isArray(res?.exhaustedModels) && res.exhaustedModels.length) {
                syncExhaustedModelsAcrossPool(s, "openai", res.exhaustedModels);
              }
              if (res?.switchedFromModel) {
                commitAutoModelSwitch(s, {
                  fromModel: res.switchedFromModel,
                  toModel: res.modelUsed || "",
                  fromProvider: "openai",
                  toProvider: "openai",
                  reason: "model_pool_exhausted",
                  exhaustedModels: res.exhaustedModels || []
                });
              }
              if (failedKeys.length > 0) promoteWorkingKey(s, apiKey, "openai", failedKeys);
              engineStats.aiCalls++;
              engineStats.lastProvider = "openai";
              if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
              persistEngineStats();
              return normalizeVisionResult(res);
            }
          } catch (err) {
            lastErrMsg = err?.message || lastErrMsg;
            failedKeys.push(apiKey);
            if (Array.isArray(err?.exhaustedModels) && err.exhaustedModels.length) {
              syncExhaustedModelsAcrossPool(s, "openai", err.exhaustedModels);
            }
            if (isNetErr(err)) sawNetworkErr = true;
            if (isQuotaError(err)) {
              sawQuotaErr = true;
              if (shouldCooldownEntireKey(apiKey, err)) markKeyCooldown(apiKey, err);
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
          const ocrPrompt = self.VieStorage?.buildMangaOcrPrompt
            ? self.VieStorage.buildMangaOcrPrompt({
                targetLang,
                seriesTitle,
                chapterLabel,
                pageTitle,
                previousLines,
                glossary,
                translationStyle: s.translationStyle || "natural",
                pronounStyle: effectivePronounStyle,
                seriesPronouns,
                compact: true
              })
            : `Analyze this manga/comic page and detect every readable speech bubble, thought bubble, narration box, or prominent SFX. Return ONLY valid JSON: {"language":"ja|ko|zh-CN|zh-TW|en|es|other","readingOrder":"rtl|ltr","regions":[{"x":0,"y":0,"w":100,"h":100,"text":"recovered original text","translation":"concise natural ${targetLang} translation","confidence":0.9,"type":"dialogue|thought|sfx|narration","font":"normal|italic|brush","kind":"bubble|caption|sfx","bgTone":"light|dark|transparent"}]}`;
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
            persistEngineStats();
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
        const cdInfo = getEarliestCooldownInfo();
        const waitSec = cdInfo.earliestWaitSec || 60;
        return {
          ok: false,
          error: "QUOTA_EXCEEDED",
          retryAfterSec: waitSec,
          message: `API Key tạm chạm giới hạn (429) — hệ thống sẽ tự động dịch tiếp & báo ngay khi hồi phục (~${waitSec}s).`
        };
      }

      if (sawNetworkErr) {
        return {
          ok: false,
          error: "NETWORK_ERROR",
          retryAfterSec: 12,
          message: "Kết nối mạng tới AI tạm gián đoạn — sẽ tự động thử lại ngay."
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
      await bootHydrationPromise;
      const s = await self.VieStorage.getSettings();
      const targetLang = s.targetLang || "vi";
      const now = Date.now();
      const fullPool = buildKeyPool(s, s.apiKey || s.geminiApiKey || s.openaiApiKey || s.groqApiKey || "");
      const allGemKeys = fullPool
        .filter((k) => getKeyProvider(k, s) === "gemini")
        .sort((a, b) => (a.startsWith("AIza") ? 0 : 1) - (b.startsWith("AIza") ? 0 : 1));
      const activeGemKeys = allGemKeys.filter((k) => (keyCooldown.get(k) || 0) <= now);
      const geminiKeys = activeGemKeys.length ? activeGemKeys : allGemKeys;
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

      const regionsToVisualResult = (res) => {
        const regions = Array.isArray(res?.regions) ? res.regions : [];
        if (!regions.length) {
          return { ok: true, hasText: false, orig: "", vi: "", sceneType: "", nuance: "", modelUsed: res?.modelUsed || "" };
        }
        const orig = regions.map((r) => String(r?.text || "").trim()).filter(Boolean).join(" / ");
        const vi = regions.map((r) => String(r?.translation || r?.vi || "").trim()).filter(Boolean).join(" / ");
        return {
          ok: true,
          hasText: Boolean(orig || vi),
          orig,
          vi,
          sceneType: String(regions[0]?.type || regions[0]?.kind || "scene"),
          nuance: "",
          modelUsed: res?.modelUsed || ""
        };
      };

      const recordErr = (apiKey, err) => {
        lastErrMsg = err?.message || lastErrMsg;
        failedKeys.push(apiKey);
        if (isBillingError(err)) {
          sawBillingErr = true;
          markKeyCooldown(apiKey, err);
        } else if (isQuotaError(err)) {
          sawQuotaErr = true;
          if (shouldCooldownEntireKey(apiKey, err)) markKeyCooldown(apiKey, err);
        } else if (isAuthError(err)) {
          sawAuthErr = true;
          markKeyCooldown(apiKey, err);
        }
      };

      const tryGemini = async () => {
        if (!geminiKeys.length || !self.VieGemini?.scanAndTranslateVisualText) return null;
        for (const apiKey of geminiKeys) {
          try {
            const res = await self.VieGemini.scanAndTranslateVisualText({
              imageBase64: msg.imageBase64,
              mimeType: msg.mimeType || "image/jpeg",
              apiKey,
              videoTitle: msg.videoTitle || "",
              targetLang
            });
            if (failedKeys.length > 0 || (s.apiKey && apiKey !== s.apiKey.trim() && s.provider === "gemini")) {
              promoteWorkingKey(s, apiKey, "gemini", failedKeys);
            }
            engineStats.aiCalls++;
            engineStats.lastProvider = "gemini";
            if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
            persistEngineStats();
            return res;
          } catch (err) {
            recordErr(apiKey, err);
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
              preferredModel: s.openaiModel || "auto",
              targetLang,
              previousLines: [],
              glossary: [],
              translationStyle: s.translationStyle || "natural",
              pronounStyle: s.pronounStyle || "auto"
            });
            if (res && Array.isArray(res.regions)) {
              if (failedKeys.length > 0 || (s.apiKey && apiKey !== s.apiKey.trim() && s.provider === "openai")) {
                promoteWorkingKey(s, apiKey, "openai", failedKeys);
              }
              engineStats.aiCalls++;
              engineStats.lastProvider = "openai";
              if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
              persistEngineStats();
              return regionsToVisualResult(res);
            }
          } catch (err) {
            recordErr(apiKey, err);
          }
        }
        return null;
      };

      const tryGroqVision = async () => {
        if (!groqKeys.length || !self.VieGroq?.scanMangaPageWithGroq) return null;
        for (const apiKey of groqKeys) {
          try {
            const res = await self.VieGroq.scanMangaPageWithGroq({
              imageBase64: msg.imageBase64,
              mimeType: msg.mimeType || "image/jpeg",
              apiKey,
              targetLang,
              previousLines: [],
              glossary: [],
              translationStyle: s.translationStyle || "natural",
              pronounStyle: s.pronounStyle || "auto"
            });
            if (res && Array.isArray(res.regions)) {
              if (failedKeys.length > 0 || (s.apiKey && apiKey !== s.apiKey.trim() && s.provider === "groq")) {
                promoteWorkingKey(s, apiKey, "groq", failedKeys);
              }
              engineStats.aiCalls++;
              engineStats.lastProvider = "groq";
              if (res?.modelUsed) engineStats.lastModel = res.modelUsed;
              persistEngineStats();
              return regionsToVisualResult(res);
            }
          } catch (err) {
            recordErr(apiKey, err);
          }
        }
        return null;
      };

      const tryOllamaVision = async () => {
        if (!self.VieOllama?.scanImageWithOllama) return null;
        try {
          const visualPrompt = `Observe this video frame${msg.videoTitle ? ` ("${msg.videoTitle}")` : ""}. Read visible on-screen text (signs, phone messages, documents) and translate to ${targetLang}.
If no readable text, return ONLY JSON: {"hasText":false}.
If text exists, return ONLY JSON: {"hasText":true,"orig":"...","vi":"...","sceneType":"...","nuance":"..."}`;
          const localRes = await self.VieOllama.scanImageWithOllama({
            imageBase64: msg.imageBase64,
            mimeType: msg.mimeType || "image/jpeg",
            prompt: visualPrompt,
            baseUrl: s.ollamaBaseUrl,
            preferredModel: s.ollamaModel
          });
          if (localRes) {
            engineStats.aiCalls++;
            engineStats.lastProvider = "ollama";
            if (localRes?.modelUsed) engineStats.lastModel = localRes.modelUsed;
            persistEngineStats();
            return localRes;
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
        return { ok: false, error: "BILLING_REQUIRED", message: BILLING_REQUIRED_HELP };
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
          message: lastErrMsg || "Không quét được chữ trên màn hình với key/model hiện tại."
        };
      }
      return { ok: false, error: "NO_KEY", message: "Cần API Key Gemini/OpenRouter/Groq hoặc Vision Model cục bộ (Ollama/LM Studio) để quét chữ trên màn hình." };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi quét chữ trên màn hình" }));
    return true;
  }

  if (msg.type === "TRANSLATE_PAGE_BATCH") {
    (async () => {
      await bootHydrationPromise;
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
      if (cleanList.length > uncached.length) {
        persistEngineStats();
      }

      if (!uncached.length) return { ok: true, results, provider, cached: true };

      const pageCommon = {
        texts: uncached,
        glossary,
        targetLang,
        translationStyle: s.translationStyle || "natural",
        pronounStyle: s.pronounStyle || "auto",
        softenProfanity: s.softenProfanity !== false,
        multiSpeakerSplit: false
      };

      if (provider !== "gtx" && rawKey) {
        let usedProvider = provider;
        try {
          const callPageAi = (key, prov) => {
            usedProvider = prov || provider;
            const excludeModels = getExhaustedModelsForProvider(usedProvider);
            if (usedProvider === "ollama") return self.VieOllama.translateWithOllama({ ...pageCommon, baseUrl: s.ollamaBaseUrl, preferredModel: s.ollamaModel });
            if (usedProvider === "openai" || usedProvider === "free_ai") {
              const isFreeAi = usedProvider === "free_ai" || key === "pollinations_free";
              return self.VieOpenAI.translateWithOpenAIAuto({
                ...pageCommon,
                baseUrl: isFreeAi ? "https://text.pollinations.ai/openai" : s.openaiBaseUrl,
                apiKey: isFreeAi || key === "free_no_key" ? "" : key,
                preferredModel: isFreeAi ? "openai-fast" : (s.openaiModel || "auto"),
                excludeModels
              });
            }
            return usedProvider === "groq"
              ? self.VieGroq.translateWithGroqAuto({ ...pageCommon, apiKey: key, preferredModel: s.model || "auto", excludeModels })
              : self.VieGemini.translateWithGeminiAuto({ ...pageCommon, apiKey: key, preferredModel: s.model || "auto", excludeModels });
          };
          const out = provider === "ollama"
            ? await callPageAi("local", "ollama")
            : await withKeyPool(s, rawKey, callPageAi);
          if (out?.switchedFromModel || usedProvider !== provider) {
            commitAutoModelSwitch(s, {
              fromModel: out?.switchedFromModel || provider,
              toModel: out?.modelUsed || usedProvider,
              fromProvider: provider,
              toProvider: usedProvider,
              reason: usedProvider !== provider ? "provider_pool_exhausted" : "model_pool_exhausted",
              exhaustedModels: out?.exhaustedModels || []
            });
          } else if (out?.modelUsed) {
            syncActiveDetectedModel(s, usedProvider, out.modelUsed);
          }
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
          if (engineStats.lastModelSwitch && (engineStats.lastModelSwitch.provider === "gtx" || engineStats.lastModelSwitch.provider === "free_ai") && usedProvider !== "gtx" && usedProvider !== "free_ai") {
            engineStats.lastModelSwitch = null;
          }
          if (missing.length > 0 && s.fallbackToFree !== false) {
            const rec = await translateGtxBatch(missing, targetLang, glossary).catch(() => []);
            for (let j = 0; j < missing.length; j++) {
              const v = applyGlossaryOverrides((rec[j] || "").trim(), glossary, missing[j]);
              if (v) results[missing[j]] = v;
            }
          }
          engineStats.totalTranslated += uncached.length;
          persistEngineStats();
          return { ok: true, results, provider: usedProvider, modelUsed: out?.modelUsed };
        } catch (err) {
          if (s.fallbackToFree === false) {
            return { ok: false, results, provider, error: err?.message || "Lỗi dịch trang web (Dự phòng Google Translate đang tắt)" };
          }
        }
      } else if (provider !== "gtx" && !rawKey && s.fallbackToFree === false) {
        return { ok: false, results, provider, error: "Chưa có API Key và chế độ Dự phòng Google Translate đang tắt." };
      }

      if (provider !== "gtx") {
        const freePageOut = await tryFreeCloudAiFallback(s, pageCommon);
        if (Array.isArray(freePageOut?.translations) && freePageOut.translations.some(Boolean)) {
          for (let i = 0; i < uncached.length; i++) {
            const val = applyGlossaryOverrides((freePageOut.translations[i] || "").trim(), glossary, uncached[i]);
            if (val) {
              results[uncached[i]] = val;
              setCached(`page:free_ai:${self.VieStorage.getCacheKey(uncached[i], s)}`, val);
            }
          }
          engineStats.aiCalls++;
          engineStats.lastProvider = "free_ai";
          if (freePageOut?.modelUsed) engineStats.lastModel = freePageOut.modelUsed;
          engineStats.totalTranslated += uncached.length;
          persistEngineStats();
          return { ok: true, results, provider: "free_ai", modelUsed: freePageOut.modelUsed || "openai-fast" };
        }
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
      persistEngineStats();
      const cdInfo = getEarliestCooldownInfo();
      return {
        ok: true,
        results,
        provider: "gtx",
        fallback: provider !== "gtx",
        ...(cdInfo.earliestWaitSec ? { retryAfterSec: cdInfo.earliestWaitSec } : {})
      };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || "Lỗi dịch trang web" }));
    return true;
  }

  if (msg.type === "GET_ENGINE_STATS") {
    (async () => {
      await bootHydrationPromise;
      checkAndBroadcastCooldownRecovery("stats_poll");
      const s = await self.VieStorage.getSettings();
      const now = Date.now();
      let cooldownKeysCount = 0;
      for (const [k, until] of keyCooldown.entries()) {
        if (!until || until <= now) {
          keyCooldown.delete(k);
          keyCooldownReason.delete(k);
          continue;
        }
        if (k === "pollinations_free" || k === "free_no_key") continue;
        cooldownKeysCount++;
      }
      const cooldownModelsCount = getTotalModelCooldownCount();
      const exhaustedModelPools = getExhaustedModelPoolsList();
      const poolHealth = buildPoolHealth(s);
      healStaleFallbackProvider(s);
      const earliestCd = getEarliestCooldownInfo();
      return {
        ok: true,
        stats: { ...engineStats },
        cacheSize: cache.size,
        cooldownKeysCount,
        cooldownModelsCount,
        totalCooldownCount: cooldownKeysCount + cooldownModelsCount,
        earliestCooldownSec: earliestCd.earliestWaitSec || 0,
        exhaustedModelPools,
        poolHealth
      };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Stats error" }));
    return true;
  }

  if (msg.type === "TEST_ALL_POOL_KEYS") {
    (async () => {
      await bootHydrationPromise;
      const s = await self.VieStorage.getSettings();
      const activeCfg = resolveProviderConfig(s);
      const rawPool = buildKeyPool(
        s,
        activeCfg.rawKey || s?.apiKey || s?.geminiApiKey || s?.groqApiKey || s?.openaiApiKey || ""
      );
      const realKeys = rawPool.filter((k) => k && k !== "pollinations_free" && k !== "free_no_key");
      const results = await Promise.all(
        realKeys.map(async (k) => {
          const info = resolvePoolEntryProviderInfo(k, s);
          const masked = self.VieStorage?.maskKey ? self.VieStorage.maskKey(k) : k;
          try {
            if (info.baseProvider === "groq") {
              self.VieGroq?.resetCooldowns?.(k);
              clearModelPoolCooldown("groq");
              await self.VieGroq.translateWithGroqAuto({
                text: "Hello",
                apiKey: k,
                preferredModel: "auto",
                targetLang: "vi"
              });
            } else if (info.baseProvider === "openai") {
              self.VieOpenAI?.resetCooldowns?.(k);
              clearModelPoolCooldown("openai");
              await self.VieOpenAI.translateWithOpenAIAuto({
                text: "Hello",
                baseUrl: s.openaiBaseUrl,
                apiKey: k,
                preferredModel: s.openaiModel || "auto",
                targetLang: "vi"
              });
            } else {
              self.VieGemini?.resetCooldowns?.(k);
              clearModelPoolCooldown("gemini");
              await self.VieGemini.translateWithGeminiAuto({
                text: "Hello",
                apiKey: k,
                preferredModel: "auto",
                targetLang: "vi"
              });
            }
            keyCooldown.delete(k);
            keyCooldownReason.delete(k);
            return { masked, provider: info.provider, label: info.label, ok: true, status: 200, error: "" };
          } catch (err) {
            const status =
              Number(err?.status) ||
              (isBillingError(err) ? 403 : isQuotaError(err) ? 429 : isAuthError(err) ? 401 : 500);
            if (
              status === 429 ||
              status === 401 ||
              status === 402 ||
              status === 403 ||
              shouldCooldownEntireKey(k, err)
            ) {
              markKeyCooldown(k, err);
            }
            return {
              masked,
              provider: info.provider,
              label: info.label,
              ok: false,
              status,
              error: isBillingError(err) ? BILLING_REQUIRED_HELP : (err?.message || `HTTP ${status}`)
            };
          }
        })
      );
      if (results.some((r) => r.ok)) {
        healStaleFallbackProvider(s);
      }
      schedulePersistKeyCooldowns();
      return { ok: true, results };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Lỗi kiểm tra kho key", results: [] }));
    return true;
  }

  if (msg.type === "RESET_COOLDOWNS") {
    (async () => {
      await bootHydrationPromise;
      cancelPendingCooldownPersist();
      const s = await self.VieStorage.getSettings();
      const targetKey = String(msg.apiKey || "").trim();
      const targetProvider = String(msg.provider || "").trim();
      const clearedKeys = targetKey ? (keyCooldown.has(targetKey) ? 1 : 0) : keyCooldown.size;
      const clearedModels = getTotalModelCooldownCount();

      if (targetKey) {
        keyCooldown.delete(targetKey);
        keyCooldownReason.delete(targetKey);
        cooldownTrackedKeys.delete(targetKey);
        self.VieOpenAI?.resetCooldowns?.(targetKey);
        self.VieGemini?.resetCooldowns?.(targetKey);
        self.VieGroq?.resetCooldowns?.(targetKey);
        if (targetProvider) clearModelPoolCooldown(targetProvider);
      } else {
        keyCooldown.clear();
        keyCooldownReason.clear();
        modelPoolCooldown.clear();
        cooldownTrackedKeys.clear();
        cooldownTrackedModels.clear();
        self.VieGTX?.resetMirrorCooldowns?.();
        self.VieGTX?.resetCooldowns?.();
        self.VieOpenAI?.resetCooldowns?.();
        self.VieGemini?.resetCooldowns?.();
        self.VieGroq?.resetCooldowns?.();
      }

      // Ghi đè đồng bộ storage ngay lập tức để không bao giờ hồi lại cooldown cũ sau khi SW restart
      await new Promise((resolve) => {
        let settled = false;
        const done = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        const guard = setTimeout(done, 80);
        try {
          if (targetKey) {
            const now = Date.now();
            const obj = {};
            const reasonObj = {};
            const modelObj = {};
            for (const [k, until] of keyCooldown.entries()) {
              if (k && until > now) {
                obj[k] = until;
                const r = keyCooldownReason.get(k);
                if (r) reasonObj[k] = r;
              }
            }
            for (const [mk, until] of modelPoolCooldown.entries()) {
              if (mk && until > now) modelObj[mk] = until;
            }
            if (typeof chrome?.storage?.local?.set === "function") {
              chrome.storage.local.set(
                { vieKeyCooldowns: obj, vieKeyCooldownReasons: reasonObj, vieModelPoolCooldowns: modelObj },
                () => {
                  clearTimeout(guard);
                  done();
                }
              );
              return;
            }
          } else if (typeof chrome?.storage?.local?.remove === "function") {
            chrome.storage.local.remove(
              ["vieKeyCooldowns", "vieKeyCooldownReasons", "vieModelPoolCooldowns"],
              () => {
                clearTimeout(guard);
                done();
              }
            );
            return;
          }
        } catch {}
        clearTimeout(guard);
        done();
      });

      healStaleFallbackProvider(s);
      scheduleNextCooldownRecoveryCheck();
      broadcastCooldownRecovered({
        recoveredKeys: Math.max(clearedKeys, targetKey ? 1 : 0),
        recoveredModels: clearedModels,
        reason: "manual_reset"
      });

      return { ok: true, clearedKeys, clearedModels };
    })()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err?.message || "Lỗi reset cooldown" }));
    return true;
  }

  if (msg.type === "CLEAR_CACHE") {
    cache.clear();
    contextByTab.clear();
    chrome.storage.local.remove(["translationCache"]);
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === "CLEAR_TRANSLATE_CACHE") {
    let cleared = 0;
    for (const k of Array.from(cache.keys())) {
      if (!String(k).startsWith("dict:")) {
        cache.delete(k);
        cleared++;
      }
    }
    try {
      if (cache.size === 0) {
        chrome.storage?.local?.remove?.(["translationCache"]);
      } else if (cleared > 0) {
        const entries = Array.from(cache.entries()).slice(-MAX_CACHE_SIZE);
        chrome.storage?.local?.set?.({ translationCache: entries });
      }
    } catch {}
    sendResponse({ ok: true, cleared });
    return false;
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
      .then(() => {
        syncSrsDueBadge();
        sendResponse({ ok: true });
      })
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
                  ".vie-overlay, .vie-player-panel, .vie-player-ctrl-btn, .vie-ctrl-yt, .vie-ctrl-native, .vie-ctrl-dock, .vie-player-ctrl-dock, .vie-toad-audio-btn, .vie-quick-sub-toggle, #vie-mobile-dock, #vie-selection-bubble, #vie-aistudio-assistant, .vie-reload-hint, .vie-update-toast"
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
        const hostName = (() => { try { return new URL(tab.url).hostname; } catch { return ""; } })();
        try {
          const isYtTab = /(?:^|\.)youtube\.com$|(?:^|\.)youtu\.be$/i.test(hostName);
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
          if (/(?:^|\.)aistudio\.google\.com$/i.test(hostName)) {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              world: "MAIN",
              files: ["content/aistudio-page-hook.js"]
            });
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              files: ["content/aistudio-helper.js"]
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

function syncSrsDueBadge({ skipUpdateCheck = false } = {}) {
  try {
    if (
      typeof chrome === "undefined" ||
      !chrome.action ||
      typeof chrome.action.setBadgeText !== "function" ||
      !chrome.storage?.local?.get
    ) {
      return;
    }
    chrome.storage.local.get(
      { savedVocab: [], vieUpdateState: null, autoCheckUpdates: true },
      (res) => {
        try {
          if (!skipUpdateCheck) {
            const uv = res?.vieUpdateState;
            const updateId = uv?.remoteCommitSha || (uv?.remoteVersion ? `v${uv.remoteVersion}` : "");
            const updateBadgeActive = Boolean(
              res?.autoCheckUpdates !== false &&
              uv?.hasUpdate &&
              updateId &&
              uv.dismissedCommitSha !== updateId
            );
            if (updateBadgeActive) {
              if (typeof chrome.action.setBadgeBackgroundColor === "function") {
                Promise.resolve(chrome.action.setBadgeBackgroundColor({ color: "#f59e0b" })).catch(() => {});
              }
              Promise.resolve(chrome.action.setBadgeText({ text: "MỚI" })).catch(() => {});
              return;
            }
          }
          const list = Array.isArray(res?.savedVocab) ? res.savedVocab : [];
          const now = Date.now();
          const dueCount = list.filter(
            (item) => item && typeof item === "object" && (!item.srsNextAt || Number(item.srsNextAt) <= now)
          ).length;
          if (dueCount > 0) {
            if (typeof chrome.action.setBadgeBackgroundColor === "function") {
              Promise.resolve(chrome.action.setBadgeBackgroundColor({ color: "#0ea5e9" })).catch(() => {});
            }
            Promise.resolve(
              chrome.action.setBadgeText({ text: dueCount > 99 ? "99+" : String(dueCount) })
            ).catch(() => {});
          } else {
            Promise.resolve(chrome.action.setBadgeText({ text: "" })).catch(() => {});
          }
        } catch {}
      }
    );
  } catch {}
}
self.VieSyncDueBadge = syncSrsDueBadge;

// Khởi tạo chữ ký ổ cứng, khôi phục nạp nóng tab sau khi reload, và đặt lịch kiểm tra GitHub 2 phút/ần
if (typeof chrome !== "undefined" && chrome.runtime?.id) {
  self.VieUpdater?.captureBootDiskSignature?.().catch(() => {});
  syncSrsDueBadge();
  try {
    chrome.runtime?.onStartup?.addListener?.(() => syncSrsDueBadge());
  } catch {}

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
        } else if (alarm?.name === "vie_cooldown_recovery") {
          checkAndBroadcastCooldownRecovery("alarm");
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
  if ("provider" in changes) {
    const newProv = String(changes.provider?.newValue || "").trim();
    if (newProv) {
      healStaleFallbackProvider(null, { forceProvider: newProv });
      if (newProv === "free_ai") {
        keyCooldown.delete("pollinations_free");
        keyCooldownReason.delete("pollinations_free");
      }
      if (newProv !== "gtx") {
        invalidateStaleGtxFallbackCache();
      }
    }
  }
  if ("model" in changes || "openaiModel" in changes) {
    const newModel = String(changes.model?.newValue || changes.openaiModel?.newValue || "").trim();
    if (newModel && newModel !== "auto") {
      clearModelPoolCooldown("", newModel);
      if (engineStats.lastProvider === "gtx") {
        healStaleFallbackProvider(null);
      }
    } else if (newModel === "auto") {
      clearModelPoolCooldown();
      if (engineStats.lastProvider === "gtx") {
        healStaleFallbackProvider(null);
      }
    }
  }
  if ("apiKey" in changes || "geminiApiKey" in changes || "groqApiKey" in changes || "openaiApiKey" in changes || "backupKeys" in changes) {
    const changedKeys = [
      changes.apiKey?.newValue,
      changes.geminiApiKey?.newValue,
      changes.groqApiKey?.newValue,
      changes.openaiApiKey?.newValue
    ]
      .map((k) => String(k || "").trim())
      .filter(Boolean);
    let unlockedAny = Boolean("backupKeys" in changes && String(changes.backupKeys?.newValue || "").trim());
    for (const k of changedKeys) {
      if (keyCooldown.has(k)) {
        keyCooldown.delete(k);
        keyCooldownReason.delete(k);
        cooldownTrackedKeys.delete(k);
        self.VieGemini?.resetCooldowns?.(k);
        self.VieGroq?.resetCooldowns?.(k);
        self.VieOpenAI?.resetCooldowns?.(k);
        schedulePersistKeyCooldowns();
        unlockedAny = true;
      } else {
        unlockedAny = true;
      }
    }
    if (unlockedAny) {
      scheduleNextCooldownRecoveryCheck();
      broadcastCooldownRecovered({ recoveredKeys: Math.max(1, changedKeys.length), recoveredModels: 0, reason: "key_updated" });
    }
  }
  if ("savedVocab" in changes || "vieUpdateState" in changes) {
    syncSrsDueBadge();
  }
});

// Context Menu (Right click to translate selected text or whole webpage)
chrome.runtime.onInstalled.addListener((details) => {
  syncSrsDueBadge();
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

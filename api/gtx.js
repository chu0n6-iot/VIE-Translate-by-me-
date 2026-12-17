/**
 * VIE-Translate — Translate Toad AI
 * api/gtx.js — Instant zero-key translation fallback via Google Translate
 */

(function (root) {
  "use strict";

  const ZERO_KEY_MIRRORS = [
    {
      id: "gtx_googleapis",
      type: "gtx",
      buildUrl: (q, tl) =>
        `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=auto&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(q)}`
    },
    {
      id: "clients5_dict",
      type: "dict",
      buildUrl: (q, tl) =>
        `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(q)}`
    },
    {
      id: "google_com",
      type: "gtx",
      buildUrl: (q, tl) =>
        `https://translate.google.com/translate_a/single?client=gtx&dt=t&sl=auto&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(q)}`
    },
    {
      id: "clients2_dict",
      type: "dict",
      buildUrl: (q, tl) =>
        `https://clients2.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(q)}`
    },
    {
      id: "google_vn",
      type: "gtx",
      buildUrl: (q, tl) =>
        `https://translate.google.com.vn/translate_a/single?client=gtx&dt=t&sl=auto&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(q)}`
    }
  ];

  const mirrorCooldowns = new Map();
  const browserTranslatorCache = new Map();

  function resetMirrorCooldowns() {
    mirrorCooldowns.clear();
  }

  function getCooldownCount() {
    const now = Date.now();
    let count = 0;
    for (const [k, until] of mirrorCooldowns.entries()) {
      if (!until || until <= now) mirrorCooldowns.delete(k);
      else count++;
    }
    return count;
  }

  function joinDictSentences(parts) {
    let acc = "";
    for (const part of parts) {
      if (!part) continue;
      if (acc && !/\s$/.test(acc) && !/^\s/.test(part) && !/^[,.;:!?)\]}>"'”’。，！？、]/.test(part)) {
        const prevChar = acc[acc.length - 1];
        const nextChar = part[0];
        const isCjkPair =
          /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(prevChar) &&
          /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(nextChar);
        if (!isCjkPair && /[.!?…"”’]$/.test(prevChar)) {
          acc += " ";
        }
      }
      acc += part;
    }
    return acc.trim();
  }

  function parseMirrorPayload(data, type) {
    if (!data) return "";
    if (type === "dict") {
      if (typeof data === "string") return data.trim();
      if (Array.isArray(data)) {
        if (data.some((item) => Array.isArray(item))) {
          const parts = [];
          for (const item of data) {
            if (typeof item === "string") {
              parts.push(item);
            } else if (Array.isArray(item)) {
              if (typeof item[0] === "string") {
                parts.push(item[0]);
              } else if (Array.isArray(item[0])) {
                parts.push(
                  item.map((sub) => (Array.isArray(sub) && typeof sub[0] === "string" ? sub[0] : "")).join("")
                );
              }
            }
          }
          return joinDictSentences(parts);
        }
        return joinDictSentences(data.filter((item) => typeof item === "string"));
      }
      return "";
    }
    if (!Array.isArray(data[0])) return "";
    return data[0].map((item) => (Array.isArray(item) ? item[0] || "" : "")).join("").trim();
  }

  function inferQuickBuiltinSourceLang(text) {
    if (root.VieStorage?.normalizeSourceLangCode) {
      const norm = root.VieStorage.normalizeSourceLangCode("", text);
      if (norm) return norm;
    }
    const s = String(text || "").trim();
    if (!s) return "en";
    if (/[\u3040-\u30ff]/.test(s)) return "ja";
    if (/[\uac00-\ud7af\u1100-\u11ff]/.test(s)) return "ko";
    if (/[\u4e00-\u9fff\u3400-\u4dbf]/.test(s)) return "zh-CN";
    if (/[\u0e00-\u0e7f]/.test(s)) return "th";
    if (/[\u0400-\u04ff]/.test(s)) return /[іїєґ]/i.test(s) ? "uk" : "ru";
    if (/[\u0600-\u06ff]/.test(s)) return "ar";
    if (/[\u0980-\u09ff]/.test(s)) return "bn";
    if (/[\u0900-\u097f]/.test(s)) return "hi";
    if (/[\u0370-\u03ff]/.test(s)) return "el";
    if (/[\u0590-\u05ff]/.test(s)) return "he";
    return "en";
  }

  async function tryBrowserBuiltinTranslator(text, targetLang = "vi") {
    try {
      const TranslatorApi = root.Translator || root.ai?.translator;
      if (!TranslatorApi || typeof TranslatorApi.create !== "function") return "";
      const rawTl = String(targetLang || "vi").trim();
      const normTl = root.VieStorage?.normalizeSourceLangCode
        ? (root.VieStorage.normalizeSourceLangCode(rawTl, "") || rawTl)
        : rawTl;
      const tl = /^(?:zh-CN|zh-TW|pt-BR)$/i.test(normTl)
        ? (normTl.toLowerCase() === "zh-tw" ? "zh-TW" : normTl.toLowerCase() === "zh-cn" ? "zh-CN" : "pt-BR")
        : (normTl.split(/[-_]/)[0] || "vi");
      // Chỉ dùng mô hình On-Device đã có sẵn trong trình duyệt để không tải nền hàng trăm MB ngoài ý muốn
      let srcLang = "";
      const DetectorApi = root.LanguageDetector || root.ai?.languageDetector;
      if (DetectorApi && typeof DetectorApi.availability === "function") {
        const detAvail = await DetectorApi.availability();
        if (detAvail === "available" || detAvail === "readily") {
          const detector = await DetectorApi.create();
          const detected = await detector.detect(text);
          if (Array.isArray(detected) && detected[0]?.detectedLanguage) {
            srcLang = detected[0].detectedLanguage;
          }
        }
      }
      if (!srcLang) {
        srcLang = inferQuickBuiltinSourceLang(text);
      }
      if (srcLang === tl) return "";
      if (typeof TranslatorApi.availability === "function") {
        const avail = await TranslatorApi.availability({ sourceLanguage: srcLang, targetLanguage: tl });
        if (avail !== "available" && avail !== "readily") return "";
      }
      const pairKey = `${srcLang}->${tl}`;
      let inst = browserTranslatorCache.get(pairKey);
      if (!inst) {
        inst = await TranslatorApi.create({ sourceLanguage: srcLang, targetLanguage: tl });
        browserTranslatorCache.set(pairKey, inst);
      }
      const out = await inst.translate(text);
      return String(out || "").trim();
    } catch {
      return "";
    }
  }

  async function fetchFromSingleMirror(mirror, clean, targetLang, timeoutMs) {
    const url = mirror.buildUrl(clean, targetLang);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) {
        const err = new Error(`GTX HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      const data = await res.json();
      return parseMirrorPayload(data, mirror.type);
    } catch (err) {
      if (err && !err.status && (err instanceof TypeError || /failed to fetch|networkerror|load failed|fetch failed/i.test(String(err.message || "")))) {
        err.isNetworkError = true;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function translateWithGoogleFree(text, targetLang = "vi", timeoutMs = 3500) {
    if (!text || !text.trim()) return "";
    const clean = text.trim();
    const now = Date.now();

    const availMirrors = ZERO_KEY_MIRRORS.filter((m) => (mirrorCooldowns.get(m.id) || 0) <= now);
    const orderedMirrors = availMirrors.length > 0 ? availMirrors : ZERO_KEY_MIRRORS;

    const failedIds = [];
    let rateLimitErr = null;
    let firstErr = null;
    let sawNetErr = false;

    for (const mirror of orderedMirrors) {
      try {
        const out = await fetchFromSingleMirror(mirror, clean, targetLang, timeoutMs);
        if (out) {
          if (failedIds.length > 0) {
            const cdUntil = Date.now() + 60000;
            for (const fid of failedIds) mirrorCooldowns.set(fid, cdUntil);
          }
          return out;
        }
      } catch (err) {
        if (!firstErr) firstErr = err;
        if (err?.isNetworkError) sawNetErr = true;
        if (err?.status === 429 || /429/.test(err?.message || "")) {
          rateLimitErr = err;
        }
        failedIds.push(mirror.id);
      }
    }

    // Retry top 2 mirrors once after short delay if transient network blip dropped all mirrors
    if (sawNetErr && !rateLimitErr) {
      await new Promise((r) => setTimeout(r, 350));
      for (const mirror of orderedMirrors.slice(0, 2)) {
        try {
          const out = await fetchFromSingleMirror(mirror, clean, targetLang, timeoutMs);
          if (out) return out;
        } catch {}
      }
    }

    // Thử thêm On-Device Built-in Translator của trình duyệt (Chrome/Edge/Opera 138+) nếu cả 5 cổng mạng đều chạm limit
    const builtinOut = await tryBrowserBuiltinTranslator(clean, targetLang);
    if (builtinOut) return builtinOut;

    if (rateLimitErr || firstErr) {
      throw rateLimitErr || firstErr;
    }
    return "";
  }

  async function translateBatchWithGoogleFree(texts, targetLang = "vi", timeoutMs = 4500) {
    if (!Array.isArray(texts) || !texts.length) return [];
    if (texts.length === 1) {
      const single = await translateWithGoogleFree(texts[0], targetLang, timeoutMs);
      return [single];
    }

    const CHUNK_SIZE = 12;
    const allResults = [];
    const parseFn =
      root.VieStorage?.parseBatchTranslations ||
      ((raw, n) => {
        const matches = [...String(raw || "").matchAll(/(?:^|\n)\s*\[\[\s*(\d+)\s*\]\]\s*/g)];
        const out = new Array(n).fill("");
        for (let i = 0; i < matches.length; i++) {
          const num = parseInt(matches[i][1], 10);
          const start = matches[i].index + matches[i][0].length;
          const end = i + 1 < matches.length ? matches[i + 1].index : raw.length;
          if (num >= 1 && num <= n) out[num - 1] = raw.slice(start, end).trim();
        }
        return out;
      });

    for (let offset = 0; offset < texts.length; offset += CHUNK_SIZE) {
      const chunk = texts.slice(offset, offset + CHUNK_SIZE);
      const joined = chunk.map((t, i) => `[[${i + 1}]]\n${t}`).join("\n");
      let parsed = new Array(chunk.length).fill("");
      try {
        const combinedOut = await translateWithGoogleFree(joined, targetLang, timeoutMs);
        const candidate = parseFn(combinedOut, chunk.length);
        if (Array.isArray(candidate)) {
          for (let i = 0; i < chunk.length; i++) {
            parsed[i] = (candidate[i] || "").trim();
          }
        }
      } catch {
        // If batch URL exceeds limit or errors, recover each item individually
      }

      const missingIdxs = [];
      for (let i = 0; i < chunk.length; i++) {
        if (!parsed[i] && chunk[i] && chunk[i].trim()) {
          missingIdxs.push(i);
        }
      }
      if (missingIdxs.length > 0) {
        await Promise.all(
          missingIdxs.map(async (i) => {
            try {
              parsed[i] = await translateWithGoogleFree(chunk[i], targetLang, timeoutMs);
            } catch {
              parsed[i] = "";
            }
          })
        );
      }
      allResults.push(...parsed);
    }

    return allResults;
  }

  function normText(s) {
    if (!s) return "";
    if (root.VieStorage?.normalizeUnicodeText) {
      return root.VieStorage.normalizeUnicodeText(s);
    }
    const fixed = String(s).replace(/\u0340/g, "\u0300").replace(/\u0341/g, "\u0301");
    return typeof fixed.normalize === "function" ? fixed.normalize("NFC") : fixed;
  }

  function normPos(rawPos) {
    if (root.VieStorage?.normalizePosInfo) {
      return root.VieStorage.normalizePosInfo(rawPos);
    }
    const clean = normText(rawPos || "").trim();
    return { category: "other", label: clean || "Từ vựng", shortLabel: clean || "Vocab" };
  }

  function normLang(rawLang, sample = "") {
    if (root.VieStorage?.normalizeSourceLangCode) {
      return root.VieStorage.normalizeSourceLangCode(rawLang, sample);
    }
    return String(rawLang || "").trim();
  }

  const NON_LATIN_LOOKUP_LANGS = new Set([
    "ja", "ko", "zh-CN", "zh-TW", "th", "ru", "uk", "ar", "hi", "bn", "el", "he"
  ]);
  const GTX_TRAD_HANZI_RE =
    /[體臺灣國學語門開關點書車長馬鳥魚風雲電愛時間現見話說讀寫聽買賣東歡謝請問對習樣這裏裡個們會發後麼為無與實經還進動機頭師親萬億禮樂醫處號變讓識認議護譯證]/;
  const GTX_VI_DISTINCT_RE =
    /[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịĩọỏốồổỗộớờởỡợụủũứừửữựỳỵỷỹẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊĨỌỎỐỒỔỖỘỚỜỞỠỢỤỦŨỨỪỬỮỰỲỴỶỸ]/;

  const HAS_NON_LATIN_SCRIPT_RE =
    /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u1100-\u11ff\u0e00-\u0e7f\u0400-\u04ff\u0600-\u06ff\u0900-\u0dff\u0370-\u03ff\u0590-\u05ff]/;

  function inferLookupSourceLang(word, sentence = "", sourceLangHint = "") {
    const cleanWord = String(word || "").trim();
    const cleanSent = String(sentence || "").trim();
    const rawHint = String(sourceLangHint || "").trim();
    const hasNonLatinWord = HAS_NON_LATIN_SCRIPT_RE.test(cleanWord);
    const isPureLatinWord =
      Boolean(cleanWord) &&
      /[a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]/.test(cleanWord) &&
      !hasNonLatinWord;

    if (rawHint && !/^(?:auto|all|orig|none)$/i.test(rawHint)) {
      const normalizedHint = normLang(rawHint, "") || rawHint;
      const isLatinHint = Boolean(normalizedHint) && !NON_LATIN_LOOKUP_LANGS.has(normalizedHint);
      if (
        normalizedHint &&
        !(NON_LATIN_LOOKUP_LANGS.has(normalizedHint) && isPureLatinWord) &&
        !(isLatinHint && hasNonLatinWord)
      ) {
        return normalizedHint;
      }
    }

    const combined = `${cleanWord} ${cleanSent}`.trim();
    if (/[\u3040-\u30ff]/.test(combined) && /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(cleanWord)) {
      return "ja";
    }
    if (/[\uac00-\ud7af\u1100-\u11ff]/.test(cleanWord)) {
      return "ko";
    }
    if (/[\u4e00-\u9fff\u3400-\u4dbf]/.test(cleanWord) && !/[\u3040-\u30ff]/.test(combined)) {
      if (GTX_TRAD_HANZI_RE.test(combined)) return "zh-TW";
    }
    if (hasNonLatinWord) {
      const detectedNonLatin = normLang("", cleanWord) || inferQuickBuiltinSourceLang(cleanWord);
      if (detectedNonLatin) return detectedNonLatin;
    }

    if (isPureLatinWord && cleanSent && !GTX_VI_DISTINCT_RE.test(combined)) {
      if (
        /[ñ¿¡áíóú]/i.test(combined) ||
        /(?<![\p{L}\p{N}_])(hola|gracias|por\s+favor|usted|ustedes|nosotros|también|después|porque)(?![\p{L}\p{N}_])/iu.test(cleanSent)
      ) {
        return "es";
      }
      const hasStrongFrench =
        /[àâçèêëîïôûùœæ]/i.test(combined) ||
        /(?:^|[^\p{L}\p{N}_])(?:(?:j|l|d|qu)['’]\p{L}+|(?:c|n)['’](?:est|était|ai|as|a|ont|y)|s['’]il|aujourd['’]hui)(?![\p{L}\p{N}_])/iu.test(combined) ||
        /(?<![\p{L}\p{N}_])(du|des|dans|avec|très|être|boulangerie|bonjour|bonsoir|merci|monsieur|madame|mademoiselle|beaucoup|toujours|jamais|vous|nous|suis|chez)(?![\p{L}\p{N}_])/iu.test(combined);
      if (hasStrongFrench) {
        return "fr";
      }
      const softFrenchMatches = cleanSent.match(/(?<![\p{L}\p{N}_])(les|la|le|un|une|pour|mais|est|sont|pas|sur|aux)(?![\p{L}\p{N}_])/giu);
      if (softFrenchMatches && softFrenchMatches.length >= 2) {
        return "fr";
      }
      if (/[äöüß]/i.test(combined) && !/[ğışİ]/.test(combined)) {
        return "de";
      }
    }

    return "auto";
  }

  async function fetchRichGtxPayload(word, targetLang = "vi", timeoutMs = 4000, sourceLangHint = "") {
    const clean = String(word || "").trim();
    if (!clean) return null;
    const sl =
      sourceLangHint && !/^(?:auto|all|orig|none)$/i.test(String(sourceLangHint).trim())
        ? String(sourceLangHint).trim()
        : "auto";
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}` +
      `&tl=${encodeURIComponent(targetLang)}&hl=${encodeURIComponent(targetLang)}` +
      `&dt=t&dt=bd&dt=rm&dt=md&dt=ex&dt=ss&dt=at&dj=1&q=${encodeURIComponent(clean)}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`GTX HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        const legacyTrans = Array.isArray(data[0])
          ? data[0].map((item) => item?.[0] || "").join("").trim()
          : "";
        return {
          sentences: [{ trans: legacyTrans, orig: clean }],
          src: typeof data[2] === "string" ? data[2] : (sl !== "auto" ? sl : "")
        };
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  function buildSmartUsageGuide(word, posCategory, sentence = "", sourceLang = "", targetLang = "vi") {
    const isVi = (targetLang || "vi") === "vi";
    const s = String(sentence || "").trim();
    const tips = [];

    const posGuidesVi = {
      noun: "Danh từ: thường làm chủ ngữ, tân ngữ hoặc đi sau mạo từ/lượng từ/tính từ sở hữu.",
      verb: "Động từ: đóng vai trò vị ngữ chính; chú ý chia thì/thể hoặc tân ngữ/giới từ đi kèm.",
      adj: "Tính từ: đứng bổ nghĩa cho danh từ hoặc đi sau động từ nối (be/seem/trở nên...).",
      adv: "Trạng từ: bổ nghĩa cho động từ, tính từ hoặc cả câu; nếu đứng đầu câu thường ngăn cách bằng dấu phẩy (,).",
      pronoun: "Đại từ: dùng thay thế danh từ đã nhắc tới để tránh lặp từ trong câu.",
      prep: "Giới từ: đứng trước cụm danh từ/V-ing để chỉ quan hệ thời gian, vị trí, mục đích.",
      conj: "Liên từ: nối hai vế câu/mệnh đề; chú ý dấu phẩy (,) hoặc chấm phẩy (;) giữa các mệnh đề.",
      interj: "Thán từ: biểu thị cảm xúc trực tiếp, thường đứng đầu câu kèm dấu chấm than (!) hoặc dấu phẩy (,).",
      particle: "Trợ từ / Lượng từ: gắn sau từ/cuối câu để đánh dấu chức năng ngữ pháp hoặc sắc thái ngữ điệu.",
      idiom: "Cụm cố định / Thành ngữ: dùng nguyên cụm theo ngữ cảnh giao tiếp thay vì tách nghĩa từng từ rời."
    };

    const posGuidesEn = {
      noun: "Noun: functions as subject/object or follows determiners, possessives, and prepositions.",
      verb: "Verb: core predicate; pay attention to tense, aspect, conjugation, and following prepositions.",
      adj: "Adjective: modifies a noun or follows linking verbs.",
      adv: "Adverb: modifies verbs, adjectives, or whole clauses (often followed by a comma when sentence-initial).",
      conj: "Conjunction: links clauses/phrases; note comma or semicolon placement between clauses.",
      particle: "Particle / Classifier: marks grammatical role, counting unit, or sentence-final nuance."
    };

    const guideMap = isVi ? posGuidesVi : posGuidesEn;
    if (guideMap[posCategory]) {
      tips.push(guideMap[posCategory]);
    }

    if (s && s !== word) {
      if (/[?？]$/.test(s)) {
        tips.push(
          isVi
            ? "Ngữ điệu & dấu câu: Dùng trong câu hỏi ('?') — lên giọng cuối câu hoặc nhấn mạnh sắc thái nghi vấn/tu từ."
            : "Punctuation & tone: Used in an interrogative/rhetorical question ('?')."
        );
      } else if (/[!！]$/.test(s)) {
        tips.push(
          isVi
            ? "Ngữ điệu & dấu câu: Câu cảm thán/nhấn mạnh ('!') — thể hiện cảm xúc mạnh hoặc lời khẳng định dứt khoát."
            : "Punctuation & tone: Exclamatory sentence ('!') conveying strong emotion or emphasis."
        );
      } else if (/(\.{3}|…)/.test(s)) {
        tips.push(
          isVi
            ? "Dấu câu ('...'): Tạo nhịp ngập ngừng, bỏ lửng ý hoặc chuyển mạch cảm xúc tự nhiên trong hội thoại."
            : "Ellipsis ('...'): Indicates hesitation, trailing thought, or dramatic pause."
        );
      } else if (/[,，;；—–]/.test(s)) {
        tips.push(
          isVi
            ? "Cấu trúc ngắt câu: Có dấu ngắt mệnh đề (',' / ';') giúp tách ý nền và làm nổi bật mệnh đề chứa từ vựng."
            : "Clause punctuation: Uses comma/semicolon pauses to separate clauses clearly."
        );
      }
    }

    if (isVi && (sourceLang === "zh-CN" || sourceLang === "zh-TW" || sourceLang === "ja")) {
      tips.push("Lưu ý ngôn ngữ: Tiếng Trung/Nhật viết liền không dấu cách và dùng dấu chấm tròn '。', dấu phẩy '，'/'、' khi ngắt câu.");
    } else if (isVi && sourceLang === "ko") {
      tips.push("Lưu ý tiếng Hàn: Chú ý tiểu từ (은/는, 이/가, 을/를) gắn liền ngay sau danh từ và đuôi câu thể lịch sự (-요/-습니다).");
    } else if (isVi && sourceLang === "fr") {
      tips.push("Lưu ý tiếng Pháp: Chú ý giống đực/cái (le/la), hiện tượng lược âm với dấu nháy đơn (l', d', qu') và khoảng trắng trước dấu '!' / '?'.");
    }

    return tips.join(" ");
  }

  async function lookupWordWithGoogleFree(word, sentence = "", targetLang = "vi", sourceLangHint = "") {
    const cleanWord = String(word || "").trim();
    if (!cleanWord) throw new Error("Từ cần tra trống.");

    const resolvedSl = inferLookupSourceLang(cleanWord, sentence, sourceLangHint);
    const hasDistinctSentence = Boolean(sentence && String(sentence).trim() && String(sentence).trim() !== cleanWord);
    const [primaryData, ctxTrans] = await Promise.all([
      fetchRichGtxPayload(cleanWord, targetLang, 4200, resolvedSl),
      hasDistinctSentence ? translateWithGoogleFree(sentence, targetLang, 3500).catch(() => "") : Promise.resolve("")
    ]);

    const rawTrans = normText(
      (primaryData?.sentences || [])
        .map((s) => s?.trans || "")
        .join("")
        .trim()
    );
    const rawTranslit = normText(
      (primaryData?.sentences || []).map((s) => s?.src_translit || "").find(Boolean) || ""
    );
    const sourceLang = normLang(
      primaryData?.src || (resolvedSl !== "auto" ? resolvedSl : ""),
      cleanWord || sentence
    );

    const hasTargetDict = Array.isArray(primaryData?.dict) && primaryData.dict.length > 0;
    let enBridgeData = null;
    if (!hasTargetDict && targetLang !== "en" && sourceLang !== "en") {
      try {
        enBridgeData = await fetchRichGtxPayload(cleanWord, "en", 3200, resolvedSl);
      } catch {}
    }

    const activeDict = hasTargetDict
      ? primaryData.dict
      : Array.isArray(enBridgeData?.dict)
      ? enBridgeData.dict
      : [];
    const dictNeedsTargetTranslate = !hasTargetDict && activeDict.length > 0 && targetLang !== "en";

    const defsSource =
      Array.isArray(primaryData?.definitions) && primaryData.definitions.length
        ? primaryData.definitions
        : Array.isArray(enBridgeData?.definitions)
        ? enBridgeData.definitions
        : [];

    const primaryPosRaw =
      activeDict[0]?.pos ||
      defsSource[0]?.pos ||
      (cleanWord.trim().split(/\s+/).length >= 2 ? "Phrase (Cụm từ)" : "");
    const posInfo = normPos(primaryPosRaw);

    const baseFormCandidate = normText(
      activeDict[0]?.base_form || primaryData?.dict?.[0]?.base_form || ""
    ).trim();
    const baseForm =
      baseFormCandidate && baseFormCandidate.toLowerCase() !== cleanWord.toLowerCase()
        ? baseFormCandidate
        : "";

    const altList = (primaryData?.alternative_translations?.[0]?.alternative || [])
      .map((a) => normText(a?.word_postproc || "").trim())
      .filter((t) => t && t.toLowerCase() !== cleanWord.toLowerCase());
    const uniqueAlts = [...new Set(altList)];

    // Collect raw example sentences from dictionary definitions + examples corpus
    const rawExampleTexts = [];
    for (const defGroup of defsSource) {
      for (const entry of defGroup?.entry || []) {
        if (entry?.example) {
          const cleanEx = normText(String(entry.example).replace(/<\/?b>/gi, "")).trim();
          if (cleanEx && !rawExampleTexts.includes(cleanEx)) rawExampleTexts.push(cleanEx);
        }
        if (rawExampleTexts.length >= 2) break;
      }
      if (rawExampleTexts.length >= 2) break;
    }
    const exCorpus = primaryData?.examples?.example || enBridgeData?.examples?.example || [];
    for (const ex of exCorpus) {
      if (rawExampleTexts.length >= 2) break;
      const cleanEx = normText(String(ex?.text || "").replace(/<\/?b>/gi, "")).trim();
      if (cleanEx && !rawExampleTexts.includes(cleanEx)) rawExampleTexts.push(cleanEx);
    }

    // Batch translate English bridge sense clusters + example sentences in a single request
    const bridgeSenseGroups = dictNeedsTargetTranslate
      ? activeDict.slice(0, 4).map((d) => (d.terms || []).slice(0, 4).join(", "))
      : [];
    const batchInputs = [...bridgeSenseGroups, ...rawExampleTexts];
    let batchTranslated = [];
    if (batchInputs.length > 0) {
      try {
        batchTranslated = await translateBatchWithGoogleFree(batchInputs, targetLang, 4200);
      } catch {
        batchTranslated = [];
      }
    }

    const dedupCommaTerms = (str) => {
      const seen = new Set();
      return normText(str || "")
        .split(/,\s*/)
        .map((t) => t.trim())
        .filter((t) => {
          const k = t.toLowerCase();
          if (!k || seen.has(k)) return false;
          seen.add(k);
          return true;
        })
        .join(", ");
    };

    const translatedBridgeGroups = bridgeSenseGroups.map((_, i) =>
      dedupCommaTerms(batchTranslated[i] || bridgeSenseGroups[i] || "")
    );
    const translatedExamples = rawExampleTexts.map((orig, idx) => ({
      orig,
      pron: "",
      trans: normText(batchTranslated[bridgeSenseGroups.length + idx] || "").trim()
    }));

    if (hasDistinctSentence && translatedExamples.length < 3) {
      const cleanSent = normText(sentence).trim();
      if (!translatedExamples.some((e) => e.orig.toLowerCase() === cleanSent.toLowerCase())) {
        translatedExamples.unshift({
          orig: cleanSent,
          pron: "",
          trans: normText(ctxTrans || "").trim()
        });
      }
    }

    // Build structured multi-sense meanings + POS variants
    const meanings = [];
    const posVariants = [];
    const lowerCtxTrans = normText(ctxTrans || "").toLowerCase();

    if (activeDict.length > 0) {
      activeDict.slice(0, 4).forEach((d, dIdx) => {
        const dPos = normPos(d.pos).label;
        if (dictNeedsTargetTranslate) {
          const gloss = translatedBridgeGroups[dIdx] || dedupCommaTerms((d.terms || []).slice(0, 4).join(", "));
          const enClue = (d.terms || []).slice(0, 3).join(", ");
          if (gloss) {
            posVariants.push({ pos: dPos, desc: gloss });
            const matchedBridge = Boolean(
              lowerCtxTrans &&
                gloss
                  .split(/,\s*/)
                  .some((part) => part.length >= 2 && lowerCtxTrans.includes(part.toLowerCase()))
            );
            meanings.push({
              pos: dPos,
              gloss,
              sample: enClue && enClue.toLowerCase() !== gloss.toLowerCase() ? `(${enClue})` : "",
              inContext: matchedBridge
            });
          }
        } else {
          const cleanTerms = (d.terms || []).map((t) => normText(t).trim()).filter(Boolean);
          if (cleanTerms.length) {
            posVariants.push({ pos: dPos, desc: cleanTerms.slice(0, 6).join(", ") });
          }
          const fullEntries = Array.isArray(d.entry) && d.entry.length
            ? d.entry
            : cleanTerms.map((w) => ({ word: w, reverse_translation: [] }));
          // Prioritize entries whose Vietnamese gloss appears in the translated context sentence
          const sortedEntries = [...fullEntries].sort((a, b) => {
            const aw = normText(a?.word || "").trim().toLowerCase();
            const bw = normText(b?.word || "").trim().toLowerCase();
            const aHit = lowerCtxTrans && aw.length >= 2 && lowerCtxTrans.includes(aw) ? 1 : 0;
            const bHit = lowerCtxTrans && bw.length >= 2 && lowerCtxTrans.includes(bw) ? 1 : 0;
            return bHit - aHit;
          });
          for (const ent of sortedEntries.slice(0, dIdx === 0 ? 3 : 2)) {
            const wVi = normText(ent.word || "").trim();
            if (!wVi) continue;
            const rev = (ent.reverse_translation || [])
              .map((r) => normText(r).trim())
              .filter((r) => r && r.toLowerCase() !== cleanWord.toLowerCase())
              .slice(0, 3)
              .join(", ");
            const matchedCtx = Boolean(lowerCtxTrans && wVi.length >= 2 && lowerCtxTrans.includes(wVi.toLowerCase()));
            meanings.push({
              pos: dPos,
              gloss: wVi,
              sample: rev ? `≈ ${rev}` : "",
              inContext: matchedCtx
            });
          }
        }
      });
    }

    // Add direct translation & context-verified alternatives without pivot-noise
    const candidateAlts = activeDict.length > 0 ? uniqueAlts.slice(0, 2) : uniqueAlts.slice(0, 4);
    if (rawTrans && !candidateAlts.some((a) => a.toLowerCase() === rawTrans.toLowerCase())) {
      candidateAlts.unshift(rawTrans);
    }
    for (const alt of candidateAlts) {
      if (!alt) continue;
      if (!meanings.some((m) => m.gloss.toLowerCase() === alt.toLowerCase())) {
        const matchedCtx = Boolean(lowerCtxTrans && alt.length >= 2 && lowerCtxTrans.includes(alt.toLowerCase()));
        meanings.unshift({
          pos: posInfo.label,
          gloss: alt,
          sample: "",
          inContext: matchedCtx
        });
      }
    }

    // Pick best contextual meaning
    const exactCtxSense = meanings.find((m) => m.inContext);
    if (!exactCtxSense && meanings.length > 0) {
      meanings[0].inContext = true;
    }
    const primaryMeaning =
      exactCtxSense?.gloss ||
      rawTrans ||
      uniqueAlts[0] ||
      meanings[0]?.gloss ||
      cleanWord;

    // Sort meanings so contextual sense comes first, max 5
    meanings.sort((a, b) => Number(b.inContext) - Number(a.inContext));
    const finalMeanings = meanings.slice(0, 5);

    // Extract collocations / synonyms from synsets or reverse translations
    const collocations = [];
    const synsets = primaryData?.synsets || enBridgeData?.synsets || [];
    for (const sg of synsets) {
      for (const se of sg?.entry || []) {
        for (const syn of se?.synonym || []) {
          const cleanSyn = normText(syn).trim();
          if (
            cleanSyn &&
            cleanSyn.toLowerCase() !== cleanWord.toLowerCase() &&
            !collocations.includes(cleanSyn)
          ) {
            collocations.push(cleanSyn);
          }
          if (collocations.length >= 5) break;
        }
        if (collocations.length >= 5) break;
      }
      if (collocations.length >= 5) break;
    }

    const pron =
      rawTranslit && rawTranslit.toLowerCase() !== cleanWord.toLowerCase() ? rawTranslit : "";
    const usage = buildSmartUsageGuide(cleanWord, posInfo.category, sentence, sourceLang, targetLang);
    const note =
      hasDistinctSentence && ctxTrans
        ? `Cả câu: "${normText(ctxTrans)}"`
        : defsSource[0]?.entry?.[0]?.gloss
        ? `Định nghĩa gốc: ${normText(defsSource[0].entry[0].gloss)}`
        : "";

    const rawResult = {
      ok: true,
      word: cleanWord,
      baseForm,
      sourceLang,
      pron,
      pos: posInfo.label,
      posCategory: posInfo.category,
      meaning: primaryMeaning,
      meanings: finalMeanings,
      posVariants: posVariants.length > 1 ? posVariants : [],
      usage,
      examples: translatedExamples.slice(0, 3),
      collocations,
      note,
      provider: "gtx"
    };

    return root.VieStorage?.normalizeLookupResult
      ? root.VieStorage.normalizeLookupResult(rawResult, cleanWord, sentence)
      : rawResult;
  }

  async function explainSceneWithGoogleFree({ sentence = "", vi = "", focusWord = "", targetLang = "vi" } = {}) {
    const cleanSent = normText(sentence).trim();
    if (!cleanSent) throw new Error("Câu phân tích trống.");
    const finalVi = vi && vi.trim() ? normText(vi).trim() : await translateWithGoogleFree(cleanSent, targetLang, 3500).catch(() => "");

    const candidateFocus =
      (focusWord && focusWord.trim()) ||
      cleanSent
        .split(/[\s,.;:!?()"“”«»。，！？]+/)
        .filter((w) => w.length >= 4)[0] ||
      "";

    let wordInfo = null;
    if (candidateFocus) {
      try {
        wordInfo = await lookupWordWithGoogleFree(candidateFocus, cleanSent, targetLang);
      } catch {}
    }

    const srcLang = normLang(wordInfo?.sourceLang || "", cleanSent);
    const usageNote = buildSmartUsageGuide(
      candidateFocus || cleanSent,
      wordInfo?.posCategory || "other",
      cleanSent,
      srcLang,
      targetLang
    );

    const keyPoints = [];
    if (wordInfo?.word && wordInfo?.meaning) {
      const extraSenses = (wordInfo.meanings || [])
        .map((m) => m.gloss)
        .filter((g) => g && g !== wordInfo.meaning)
        .slice(0, 3);
      keyPoints.push(
        `Từ trọng tâm "${wordInfo.word}" [${wordInfo.pos || "Từ vựng"}]: nghĩa trong câu là "${wordInfo.meaning}"${
          extraSenses.length ? ` (các nghĩa khác: ${extraSenses.join(", ")})` : ""
        }.`
      );
    }
    if (usageNote) keyPoints.push(usageNote);
    keyPoints.push("💡 Mẹo: Kết nối thêm Gemini / Groq / OpenRouter miễn phí trong Popup để mở khóa phân tích chuyên sâu sắc thái nhân vật bằng AI!");

    return {
      ok: true,
      literal: finalVi || cleanSent,
      nuance: usageNote || "Câu hội thoại theo ngữ cảnh trực tiếp của cảnh phim.",
      realLife:
        wordInfo?.examples?.[0]?.orig && wordInfo.examples[0].orig !== cleanSent
          ? `Mẫu câu tương tự: "${wordInfo.examples[0].orig}"${
              wordInfo.examples[0].trans ? ` ➔ ${wordInfo.examples[0].trans}` : ""
            }`
          : `Có thể áp dụng trực tiếp cấu trúc "${cleanSent}" trong hội thoại tương đương.`,
      keyPoints,
      provider: "gtx",
      fallback: true
    };
  }

  root.VieGTX = {
    ZERO_KEY_MIRRORS,
    resetMirrorCooldowns,
    resetCooldowns: resetMirrorCooldowns,
    getCooldownCount,
    tryBrowserBuiltinTranslator,
    inferLookupSourceLang,
    fetchRichGtxPayload,
    translate: translateWithGoogleFree,
    translateWithGoogleFree,
    translateBatch: translateBatchWithGoogleFree,
    translateBatchWithGoogleFree,
    lookupWord: lookupWordWithGoogleFree,
    lookupWordWithGoogleFree,
    explainScene: explainSceneWithGoogleFree,
    explainSceneWithGoogleFree
  };
  root.VieGtx = root.VieGTX;
})(typeof self !== "undefined" ? self : this);


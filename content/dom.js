/**
 * VIE-Translate — Translate Toad AI
 * content/dom.js — UI & DOM manager (Subtitles, Popups, Dict cards, Audio button & Tooltips)
 */

(function (root) {
  "use strict";

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function copyTextSafely(text) {
    const str = String(text ?? "");
    let copied = false;
    try {
      const ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      (document.body || document.documentElement)?.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, str.length);
      copied = Boolean(document.execCommand && document.execCommand("copy"));
      ta.remove();
    } catch {}
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(str);
        copied = true;
      } catch {}
    }
    return copied;
  }

  function getPosClass(posText) {
    const p = (posText || "").toLowerCase().trim();
    if (/proverb|tục ngữ|quán ngữ|phrasal|cụm động từ|idiom|thành ngữ|slang|lóng|cụm từ|phrase/.test(p)) return "vie-pos-idiom";
    if (p.includes("adv") || p.includes("phó từ") || p.includes("trạng từ") || /부사|副詞|副词/.test(p)) return "vie-pos-adv";
    if (p.includes("adj") || p.includes("tính từ") || /형용사|形容詞|形容词/.test(p)) return "vie-pos-adj";
    if (p.includes("pron") || p.includes("đại từ")) return "vie-pos-pron";
    if (p.includes("prep") || p.includes("giới từ") || p.includes("conj") || p.includes("liên từ")) return "vie-pos-prep";
    if (p.includes("particle") || p.includes("trợ từ") || p.includes("lượng từ") || p.includes("classifier")) return "vie-pos-particle";
    if (/\bverb\b|^v\.?$|động từ|verbe|동사|動詞|动词/.test(p)) return "vie-pos-verb";
    if (p.includes("noun") || p.includes("danh từ") || p === "n." || p === "n" || /명사|名詞|名词/.test(p)) return "vie-pos-noun";
    return "vie-pos-other";
  }

  function formatPronDisplay(pron, sourceLang = "") {
    const clean = String(pron || "").replace(/^\/+|\/+$/g, "").replace(/^\[+|\]+$/g, "").trim();
    if (!clean) return "";
    if (sourceLang === "zh-CN" || sourceLang === "zh-TW" || sourceLang === "ja" || sourceLang === "ko") {
      return `[${clean}]`;
    }
    return `/${clean}/`;
  }

  function formatSubtitleDecorations(origText, viText, isLyricsTrack = false) {
    let finalOrig = root.VieStorage?.formatMultiSpeakerDialogue
      ? root.VieStorage.formatMultiSpeakerDialogue(origText)
      : (origText || "").trim();
    let finalVi = root.VieStorage?.formatMultiSpeakerDialogue
      ? root.VieStorage.formatMultiSpeakerDialogue(viText)
      : (viText || "").trim();

    finalOrig = (finalOrig || "")
      .replace(/^(?:\*{1,2})?(?:ORIG(?:INAL)?|GỐC|TRANS(?:LATION)?|DỊCH)\s*:\s*(?:\*{1,2})?/i, "")
      .replace(/^(?:ORIG|GỐC|ORIGINAL)\b[:\s-]*/i, "")
      .trim();
    finalVi = (finalVi || "")
      .replace(/^(?:\*{1,2})?(?:TRANS(?:LATION)?|DỊCH|VIETNAMESE|VI|ORIG(?:INAL)?|GỐC)\s*:\s*(?:\*{1,2})?/i, "")
      .replace(/^(?:ORIG|GỐC|ORIGINAL)\b[:\s-]*/i, "")
      .trim();
    if (!finalVi && !finalOrig) return { formattedOrig: finalOrig, formattedVi: finalVi };

    // Phát hiện xem có phải là lời thoại nói chuyện / đối thoại bình thường không
    const isSpokenDialogue =
      /^\[?(?:intro|outro|dialogue|spoken|speech|nói|thoại|phỏng vấn|mc|bình luận|narrat)/i.test(finalOrig) ||
      /^["“].+["”]$/.test(finalOrig) ||
      /^[A-Z][a-z]+:\s+/.test(finalOrig);

    // CHỈ THÊM NỐT NHẠC NẾU:
    // 1. Phụ đề gốc hoặc dịch có sẵn ký hiệu nốt nhạc (YouTube CC thường gắn ♪ khi nhân vật hát)
    // 2. HOẶC là bài hát có lời đồng bộ từ LRCLIB (isLyricsTrack = true) và KHÔNG PHẢI là đoạn nói chuyện
    // TUYỆT ĐỐI KHÔNG thêm nốt nhạc vào lời người đang nói chuyện bình thường!
    const hasExplicitMusicSymbol = /[♪♫♬♩♯]/.test(finalOrig) || /[♪♫♬♩♯]/.test(finalVi);
    const shouldAddMusicNote = hasExplicitMusicSymbol || (isLyricsTrack && !isSpokenDialogue);

    if (shouldAddMusicNote) {
      if (finalOrig && !finalOrig.startsWith("♪") && !finalOrig.startsWith("♫")) finalOrig = `♪ ${finalOrig}`;
      if (finalOrig && !finalOrig.endsWith("♪") && !finalOrig.endsWith("♫")) finalOrig = `${finalOrig} ♪`;
      if (finalVi && !finalVi.startsWith("♪") && !finalVi.startsWith("♫")) finalVi = `♪ ${finalVi}`;
      if (finalVi && !finalVi.endsWith("♪") && !finalVi.endsWith("♫")) finalVi = `${finalVi} ♪`;
    }

    const cleanOrig = finalOrig.replace(/^[♪♫♬\s]+|[♪♫♬\s]+$/g, "").trim();
    const cleanVi = finalVi.replace(/^[♪♫♬\s]+|[♪♫♬\s]+$/g, "").trim();
    if (finalVi && !finalVi.includes("\n")) {
      if (/\?$/.test(cleanOrig) && !/\?$/.test(cleanVi)) {
        finalVi = shouldAddMusicNote ? finalVi.replace(/\s*♪$/, "? ♪") : `${finalVi}?`;
      } else if (/!$/.test(cleanOrig) && !/[!?]$/.test(cleanVi)) {
        finalVi = shouldAddMusicNote ? finalVi.replace(/\s*♪$/, "! ♪") : `${finalVi}!`;
      } else if (/(\.{3}|…)$/.test(cleanOrig) && !/(\.{3}|…)$/.test(cleanVi)) {
        finalVi = shouldAddMusicNote ? finalVi.replace(/\s*♪$/, "... ♪") : `${finalVi}...`;
      }
    }
    return { formattedOrig: finalOrig, formattedVi: finalVi };
  }

  const TRAD_CHINESE_RE =
    /[體臺灣國學語門開關點書車長馬鳥魚風雲電愛時間現見話說讀寫聽買賣東歡迎謝謝請問對不起學習點樣這裏個們會說台灣]/;

  function cleanTextForSpeech(raw) {
    return String(raw || "")
      .replace(/[♪♫♬♩♯]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function detectLanguageForSpeech(text, langHint = "") {
    const s = cleanTextForSpeech(text);
    const rawHint = String(langHint || "").trim();
    let cleanHint = (!rawHint || /^(?:orig|none|all|auto)$/i.test(rawHint)) ? "" : rawHint;
    const hasNonLatin = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u0e00-\u0e7f\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0370-\u03ff\u0590-\u05ff]/.test(s);
    if (cleanHint && hasNonLatin && /^[a-z]{2,3}(?:[-_][a-z0-9]{2,4})?$/i.test(cleanHint)) {
      const baseCode = cleanHint.split(/[-_]/)[0].toLowerCase();
      if (!/^(?:ja|zh|ko|th|ru|uk|ar|hi|bn|el|he)$/.test(baseCode)) {
        cleanHint = "";
      }
    }
    if (typeof root.VieStorage?.detectLanguageForSpeech === "function") {
      return root.VieStorage.detectLanguageForSpeech(s, cleanHint);
    }
    if (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(s)) {
      if (/[\u3040-\u309f\u30a0-\u30ff]/.test(s)) return "ja-JP";
      return TRAD_CHINESE_RE.test(s) ? "zh-TW" : "zh-CN";
    }
    if (/[\uac00-\ud7af\u1100-\u11ff]/.test(s)) return "ko-KR";
    if (/[\u0e00-\u0e7f]/.test(s)) return "th-TH";
    if (/[\u0400-\u04ff]/.test(s)) return /[іїєґ]/i.test(s) ? "uk-UA" : "ru-RU";
    if (/[\u0600-\u06ff]/.test(s)) return "ar-SA";
    if (/[\u0900-\u097f]/.test(s)) return "hi-IN";
    if (/[\u0980-\u09ff]/.test(s)) return "bn-BD";
    if (/[\u0370-\u03ff]/.test(s)) return "el-GR";
    if (/[\u0590-\u05ff]/.test(s)) return "he-IL";
    if (
      /[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ]/.test(s) ||
      /\b(?:không|được|nhưng|của|những|người|trong|chúng|mình|tôi|bạn)\b/i.test(s)
    ) {
      return "vi-VN";
    }
    if (/[ñ¿¡]/i.test(s)) return "es-ES";
    if (/[ãõ]/i.test(s)) return "pt-PT";
    if (/[äöß]/i.test(s)) return "de-DE";
    if (
      /[àâçèêëîïôûùÿœæ]/i.test(s) ||
      /(?:^|[\s(])(?:l'|d'|j'|qu'|c'|n'|s'|m'|t')\w+/i.test(s) ||
      /\b(?:bonjour|merci|aujourd'hui|très|être|avec|pour|dans|mais|vous|nous|une|des|les|du|aux|oui|salut|monsieur|madame|boulangerie|école)\b/i.test(s) ||
      (/[é]/i.test(s) && !/[áíóú]/i.test(s))
    ) {
      return "fr-FR";
    }
    if (/[ü]/i.test(s)) return "de-DE";
    if (/[áéíóú]/i.test(s)) return "es-ES";
    return "en-US";
  }

  function bcp47ToSourceLang(bcp = "", sampleText = "") {
    if (!bcp) return "";
    if (bcp === "zh-TW" || /^zh-(?:tw|hk|mo|hant)/i.test(bcp)) return "zh-TW";
    if (bcp === "zh-CN" || /^zh/i.test(bcp)) return "zh-CN";
    if (bcp === "pt-BR" || /^pt-br/i.test(bcp)) return "pt-BR";
    if (root.VieStorage?.normalizeSourceLangCode) {
      const norm = root.VieStorage.normalizeSourceLangCode(bcp, sampleText);
      if (norm) return norm;
    }
    return String(bcp).split("-")[0].toLowerCase();
  }

  function inferSpeechAndSourceLang(word, sentence = "") {
    const cleanWord = cleanTextForSpeech(word);
    const cleanSentence = cleanTextForSpeech(sentence);
    const detectFn = root.VieStorage?.detectLanguageForSpeech || detectLanguageForSpeech;
    if (cleanSentence) {
      const sentenceBcp = detectFn(cleanSentence, "") || detectLanguageForSpeech(cleanSentence, "");
      const isPureAsciiWord = /^[a-zA-Z'-]+$/.test(cleanWord);
      const isNonLatinSentence = /^(?:ja|zh|ko|th|ru|uk|ar|hi|bn|el|he)\b/i.test(sentenceBcp);
      if (isPureAsciiWord && isNonLatinSentence) {
        return { speechHint: "en-US", sourceLang: "en" };
      }
      return {
        speechHint: sentenceBcp,
        sourceLang: bcp47ToSourceLang(sentenceBcp, cleanSentence)
      };
    }
    const wordBcp = detectFn(cleanWord, "") || detectLanguageForSpeech(cleanWord, "");
    return {
      speechHint: wordBcp,
      sourceLang: bcp47ToSourceLang(wordBcp, cleanWord)
    };
  }

  function getBestVoiceForLang(bcpLang) {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    const exact = voices.filter((v) => v.lang && v.lang.toLowerCase() === bcpLang.toLowerCase());
    const nat = exact.find((v) => v.name.includes("Natural") || v.name.includes("Online") || v.name.includes("Google"));
    if (nat) return nat;
    if (exact.length) return exact[0];
    const prefix = bcpLang.split("-")[0].toLowerCase();
    const prefixVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
    return prefixVoices[0] || null;
  }

  let uiAudioCtx = null;
  let uiMasterGain = null;
  let uiSfxEnabled = true;
  let uiLastSoundAt = 0;

  try {
    if (root.VieStorage?.getSettings) {
      root.VieStorage.getSettings().then((s) => {
        if (typeof s?.sfxEnabled === "boolean") uiSfxEnabled = s.sfxEnabled;
      }).catch(() => {});
    }
    root.VieStorage?.onChanged?.((changes) => {
      if ("sfxEnabled" in changes) {
        uiSfxEnabled = changes.sfxEnabled?.newValue !== false;
      }
    });
  } catch {}

  function synthUiCroak(ac, out, t0, {
    baseFreq = 132,
    peakFreq = 198,
    endFreq = 120,
    formantStart = 380,
    formantPeak = 900,
    formantEnd = 340,
    duration = 0.11,
    volume = 0.068,
    vibratoHz = 38
  } = {}) {
    const carrier = ac.createOscillator();
    const subOsc = ac.createOscillator();
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    const formant = ac.createBiquadFilter();
    const warmth = ac.createBiquadFilter();
    const env = ac.createGain();
    const subGain = ac.createGain();

    carrier.type = "sawtooth";
    carrier.frequency.setValueAtTime(baseFreq, t0);
    carrier.frequency.exponentialRampToValueAtTime(peakFreq, t0 + duration * 0.42);
    carrier.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);

    subOsc.type = "triangle";
    subOsc.frequency.setValueAtTime(baseFreq * 0.5, t0);
    subOsc.frequency.exponentialRampToValueAtTime(endFreq * 0.52, t0 + duration);

    lfo.type = "sine";
    lfo.frequency.setValueAtTime(vibratoHz, t0);
    lfoGain.gain.setValueAtTime(17, t0);
    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);

    formant.type = "bandpass";
    formant.Q.setValueAtTime(3.8, t0);
    formant.frequency.setValueAtTime(formantStart, t0);
    formant.frequency.exponentialRampToValueAtTime(formantPeak, t0 + duration * 0.45);
    formant.frequency.exponentialRampToValueAtTime(formantEnd, t0 + duration);

    warmth.type = "lowpass";
    warmth.frequency.setValueAtTime(1500, t0);

    subGain.gain.setValueAtTime(0.3, t0);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(volume, t0 + 0.016);
    env.gain.exponentialRampToValueAtTime(volume * 0.7, t0 + duration * 0.58);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    carrier.connect(formant);
    subOsc.connect(subGain).connect(formant);
    formant.connect(warmth).connect(env).connect(out);

    carrier.start(t0);
    subOsc.start(t0);
    lfo.start(t0);
    const stopAt = t0 + duration + 0.02;
    carrier.stop(stopAt);
    subOsc.stop(stopAt);
    lfo.stop(stopAt);
  }

  function playUiSound(type = "pop") {
    try {
      if (!uiSfxEnabled) return;
      const nowMs = Date.now();
      if (nowMs - uiLastSoundAt < 26) return;
      uiLastSoundAt = nowMs;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!uiAudioCtx) {
        uiAudioCtx = new AudioCtx();
        uiMasterGain = uiAudioCtx.createGain();
        uiMasterGain.gain.value = 0.82;
        uiMasterGain.connect(uiAudioCtx.destination);
      }
      if (uiAudioCtx.state === "suspended") uiAudioCtx.resume().catch(() => {});
      const ac = uiAudioCtx;
      const out = uiMasterGain || ac.destination;
      const now = ac.currentTime + 0.003;

      if (type === "frog") {
        synthUiCroak(ac, out, now, {
          baseFreq: 118, peakFreq: 162, endFreq: 106,
          formantStart: 320, formantPeak: 740, formantEnd: 290,
          duration: 0.11, volume: 0.072, vibratoHz: 34
        });
        synthUiCroak(ac, out, now + 0.13, {
          baseFreq: 138, peakFreq: 212, endFreq: 124,
          formantStart: 400, formantPeak: 960, formantEnd: 350,
          duration: 0.14, volume: 0.082, vibratoHz: 42
        });
        return;
      }

      if (type === "croak" || type === "ribbit") {
        const jitter = 0.96 + Math.random() * 0.08;
        synthUiCroak(ac, out, now, {
          baseFreq: 134 * jitter, peakFreq: 200 * jitter, endFreq: 122 * jitter,
          formantStart: 390, formantPeak: 910, formantEnd: 350,
          duration: 0.105, volume: 0.068, vibratoHz: 39
        });
        return;
      }

      if (type === "toggle_on") {
        synthUiCroak(ac, out, now, {
          baseFreq: 148, peakFreq: 222, endFreq: 162,
          formantStart: 450, formantPeak: 950, formantEnd: 510,
          duration: 0.088, volume: 0.056, vibratoHz: 44
        });
        return;
      }

      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const filt = ac.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.setValueAtTime(2200, now);
      osc.connect(filt).connect(gain).connect(out);

      if (type === "pop" || type === "word") {
        const pitch = (type === "word" ? 560 : 500) * (0.97 + Math.random() * 0.06);
        osc.type = "sine";
        osc.frequency.setValueAtTime(pitch * 0.82, now);
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.48, now + 0.044);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.046, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.056);
        osc.start(now);
        osc.stop(now + 0.062);
      } else if (type === "toggle_off") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(270, now + 0.068);
        filt.frequency.setValueAtTime(1100, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
        osc.start(now);
        osc.stop(now + 0.082);
      } else if (type === "tick") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(780, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.024);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.028, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        osc.start(now);
        osc.stop(now + 0.032);
      } else if (type === "chime" || type === "success") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.06);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      }
    } catch {}
  }

  function speakWord(word, langHint = "") {
    try {
      if (!("speechSynthesis" in window)) return;
      const clean = cleanTextForSpeech(word);
      if (!clean) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      const bcp = detectLanguageForSpeech(clean, langHint);
      utter.lang = bcp;
      const best = getBestVoiceForLang(bcp);
      if (best) utter.voice = best;
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    } catch {}
  }

  function getLocalCalendarDateStr(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  async function saveWordToVocab(item, saveBtnEl) {
    try {
      const stored = await chrome.storage.local.get({
        savedVocab: [],
        learningLang: "all",
        toadStats: { xp: 0, streakDays: 0, lastStudyDate: "" }
      });
      const list = Array.isArray(stored.savedVocab) ? stored.savedVocab : [];
      const wordKey = (item.word || "").toLowerCase();
      const allowedLearningLanguages = Array.isArray(root.VieStorage?.SUPPORTED_LANGUAGES)
        ? root.VieStorage.SUPPORTED_LANGUAGES.map((l) => l.code)
        : ["en", "zh-CN", "zh-TW", "ja", "ko", "fr", "de", "es", "ru", "th", "it", "pt", "vi"];
      const detectScriptLang = (txt) => {
        if (!txt) return "";
        if (/[\u3040-\u30ff]/.test(txt)) return "ja";
        if (/[\uac00-\ud7af\u1100-\u11ff]/.test(txt)) return "ko";
        if (/[\u4e00-\u9fff]/.test(txt)) {
          if (/[\u3040-\u30ff]/.test(item.sentence || "")) return "ja";
          return TRAD_CHINESE_RE.test(`${txt} ${item.sentence || ""}`) ? "zh-TW" : "zh-CN";
        }
        const bcp = detectLanguageForSpeech(txt, "");
        const mapped = bcp47ToSourceLang(bcp, txt);
        if (mapped && allowedLearningLanguages.includes(mapped)) return mapped;
        if (root.VieStorage?.normalizeSourceLangCode) {
          return root.VieStorage.normalizeSourceLangCode("", txt);
        }
        return /[a-zA-Z]/.test(txt) ? "en" : "";
      };
      const detectedFromLookup = root.VieStorage?.normalizeSourceLangCode
        ? root.VieStorage.normalizeSourceLangCode(item.sourceLang || item.lang || "", "")
        : (item.sourceLang || item.lang || "");
      const scriptLang = detectScriptLang(item.word || "") || detectScriptLang(item.sentence || "");
      const lang =
        (detectedFromLookup && allowedLearningLanguages.includes(detectedFromLookup) ? detectedFromLookup : "") ||
        (scriptLang && allowedLearningLanguages.includes(scriptLang) ? scriptLang : "") ||
        (allowedLearningLanguages.includes(stored.learningLang) ? stored.learningLang : "");

      const existsIdx = list.findIndex(
        (x) => (x.word || "").toLowerCase() === wordKey && (x.lang || "") === lang
      );
      const prev = existsIdx >= 0 ? list[existsIdx] : null;
      const srsCarry = {};
      if (prev) {
        for (const k of ["srsReps", "srsEase", "srsInterval", "srsNextAt", "srsLastAt", "mastered"]) {
          if (prev[k] !== undefined) srsCarry[k] = prev[k];
        }
      }

      const newMeanings = Array.isArray(item.meanings) && item.meanings.length > 0
        ? item.meanings
        : (Array.isArray(prev?.meanings) ? prev.meanings : []);
      const newPosVariants = Array.isArray(item.posVariants) && item.posVariants.length > 0
        ? item.posVariants
        : (Array.isArray(prev?.posVariants) ? prev.posVariants : []);
      const newExamples = Array.isArray(item.examples) && item.examples.length > 0
        ? item.examples
        : (Array.isArray(prev?.examples) ? prev.examples : []);
      const newCollocations = Array.isArray(item.collocations) && item.collocations.length > 0
        ? item.collocations
        : (Array.isArray(prev?.collocations) ? prev.collocations : []);

      const entry = {
        ...srsCarry,
        word: item.word,
        baseForm: item.baseForm || prev?.baseForm || "",
        lang,
        pron: item.pron || prev?.pron || "",
        pos: (item.pos && item.pos !== "Từ vựng") ? item.pos : (prev?.pos || item.pos || "Từ vựng"),
        posCategory: item.posCategory || prev?.posCategory || "",
        meaning: item.meaning || prev?.meaning || "",
        meanings: newMeanings,
        usage: item.usage || prev?.usage || "",
        note: item.note || prev?.note || "",
        sentence: item.sentence || prev?.sentence || "",
        cefr: item.cefr || prev?.cefr || "",
        posVariants: newPosVariants,
        examples: newExamples,
        funFact: item.funFact || prev?.funFact || "",
        collocations: newCollocations,
        savedAt: Date.now()
      };

      const isNewWord = existsIdx < 0;
      if (!isNewWord) list[existsIdx] = entry;
      else list.unshift(entry);

      const storagePatch = { savedVocab: list.slice(0, 300) };
      if (isNewWord) {
        const today = getLocalCalendarDateStr();
        const prevStats = (stored.toadStats && typeof stored.toadStats === "object")
          ? stored.toadStats
          : { xp: 0, streakDays: 0, lastStudyDate: "" };
        let streakDays = Number(prevStats.streakDays) || 0;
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

      await chrome.storage.local.set(storagePatch);
      if (saveBtnEl) {
        const isMiniHdr = Boolean(saveBtnEl.classList?.contains?.("vie-quick-save-hdr-btn"));
        const keepSaved = Boolean(saveBtnEl.dataset?.keepSaved === "1");
        saveBtnEl.textContent = keepSaved ? "⭐ Đã lưu" : (isMiniHdr ? "✓" : "✓ Đã lưu!");
        saveBtnEl.classList?.add?.("vie-dict-saved", "saved");
        if (saveBtnEl.dataset) saveBtnEl.dataset.saved = "1";
        if (!keepSaved) {
          const resetLabel = isMiniHdr ? "⭐" : "⭐ Lưu từ";
          setTimeout(() => {
            if (saveBtnEl.dataset?.keepSaved === "1") return;
            saveBtnEl.textContent = resetLabel;
            saveBtnEl.classList?.remove?.("vie-dict-saved", "saved");
            if (saveBtnEl.dataset) delete saveBtnEl.dataset.saved;
          }, 1600);
        }
      }
    } catch {}
  }

  const _wordSegmenters = new Map();
  function getWordSegmenter(locale) {
    if (typeof Intl === "undefined" || typeof Intl.Segmenter !== "function") return null;
    if (!_wordSegmenters.has(locale)) {
      try {
        _wordSegmenters.set(locale, new Intl.Segmenter(locale, { granularity: "word" }));
      } catch {
        _wordSegmenters.set(locale, null);
      }
    }
    return _wordSegmenters.get(locale);
  }

  const SPACELESS_SCRIPT_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u0e00-\u0e7f]/;
  const TRIM_PUNCT_RE =
    /^[.,!?;:"“”'‘’«»¿¡؟،؛()\[\]{}<>…\-–—\/。，！？、「」『』（）【】《》〈〉：；·♪♫♬♩♯]+|[.,!?;:"“”'‘’«»¿¡؟،؛()\[\]{}<>…\-–—\/。，！？、「」『』（）【】《》〈〉：；·♪♫♬♩♯]+$/g;
  const TRIM_OUTER_NO_APOS_RE =
    /^[.,!?;:"“”«»¿¡؟،؛()\[\]{}<>…\-–—\/。，！？、「」『』（）【】《》〈〉：；·♪♫♬♩♯]+|[.,!?;:"“”«»¿¡؟،؛()\[\]{}<>…\-–—\/。，！？、「」『』（）【】《》〈〉：；·♪♫♬♩♯]+$/g;
  const TRIM_NON_DOT_OUTER_RE =
    /^[,!?;:"“”«»¿¡؟،؛()\[\]{}<>…\-–—\/。，！？、「」『』（）【】《》〈〉：；·♪♫♬♩♯]+|[,!?;:"“”«»¿¡؟،؛()\[\]{}<>…\-–—\/。，！？、「」『』（）【】《》〈〉：；·♪♫♬♩♯]+$/g;
  const SPECIAL_TECH_TOKEN_RE = /^\.[A-Za-z][A-Za-z0-9+#_-]*$/;
  const MIXED_SPECIAL_SPLIT_RE = /(\.[A-Za-z][A-Za-z0-9+#_-]*|[A-Za-z][A-Za-z0-9]*\+\+|[A-Za-z]#|\$\d+(?:[.,]\d+)*)/g;
  const LEADING_APHETIC_APOS_RE =
    /^['‘’](?:cause|til|tis|twas|twere|twill|twould|em|bout|round|neath|gainst|scuse)\b/i;

  function cleanInteractiveTokenWord(tok) {
    const rawTrimmed = String(tok || "").replace(TRIM_NON_DOT_OUTER_RE, "").replace(/\.+$/, "");
    if (SPECIAL_TECH_TOKEN_RE.test(rawTrimmed)) {
      return rawTrimmed;
    }
    let w = String(tok || "").replace(TRIM_OUTER_NO_APOS_RE, "");
    if (!w) return "";
    if (/^['‘’].*['‘’]$/.test(w) && !LEADING_APHETIC_APOS_RE.test(w.replace(/['‘’]+$/, ""))) {
      w = w.replace(/^['‘’]+|['‘’]+$/g, "");
    } else if (LEADING_APHETIC_APOS_RE.test(w)) {
      w = "'" + w.replace(/^['‘’]+/, "").replace(/['‘’]+$/, "");
    } else {
      w = w.replace(/^['‘’]+|['‘’]+$/g, "");
    }
    return w.replace(TRIM_OUTER_NO_APOS_RE, "");
  }

  function appendInteractiveTokens(parentEl, textLine) {
    const str = String(textLine || "");
    if (!str) return;

    if (SPACELESS_SCRIPT_RE.test(str)) {
      const segLocale = /[\u3040-\u30ff]/.test(str) ? "ja" : /[\u0e00-\u0e7f]/.test(str) ? "th" : "zh";
      const segmenter = getWordSegmenter(segLocale);
      if (segmenter) {
        const chunks = str.split(MIXED_SPECIAL_SPLIT_RE).filter(Boolean);
        for (const chunk of chunks) {
          if (/^(?:\.[A-Za-z][A-Za-z0-9+#_-]*|[A-Za-z][A-Za-z0-9]*\+\+|[A-Za-z]#|\$\d+(?:[.,]\d+)*)$/.test(chunk)) {
            const span = document.createElement("span");
            span.className = "vie-word";
            span.dataset.word = chunk;
            span.textContent = chunk;
            parentEl.appendChild(span);
            continue;
          }
          for (const part of segmenter.segment(chunk)) {
            const seg = part.segment;
            const cleanWord = seg.replace(TRIM_PUNCT_RE, "").trim();
            if (part.isWordLike && cleanWord) {
              const span = document.createElement("span");
              span.className = "vie-word";
              span.dataset.word = cleanWord;
              span.textContent = seg;
              parentEl.appendChild(span);
            } else {
              parentEl.appendChild(document.createTextNode(seg));
            }
          }
        }
        return;
      }
    }

    const tokens = str.split(/(\s+|—|–|--+|\/)/).filter(Boolean);
    for (const tok of tokens) {
      if (/^(?:\s+|—|–|--+|\/)$/.test(tok)) {
        parentEl.appendChild(document.createTextNode(tok));
        continue;
      }
      const cleanWord = cleanInteractiveTokenWord(tok);
      if (!cleanWord) {
        parentEl.appendChild(document.createTextNode(tok));
        continue;
      }
      const span = document.createElement("span");
      span.className = "vie-word";
      span.dataset.word = cleanWord;
      span.textContent = tok;
      parentEl.appendChild(span);
    }
  }

  function renderInteractiveWords(origEl, text) {
    if (!origEl) return;
    origEl.setAttribute?.("dir", "auto");
    if (origEl.dataset.rawText === text && origEl.childNodes.length > 0) return;
    origEl.dataset.rawText = text;
    origEl.innerHTML = "";

    const raw = String(text || "").trim();
    if (!raw) return;

    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    const isMulti = lines.length >= 2 && lines.some((l) => l.startsWith("-") || l.startsWith("–") || l.startsWith("—"));

    if (isMulti) {
      lines.forEach((line, idx) => {
        const lineWrap = document.createElement("div");
        lineWrap.className = `vie-orig-dialogue-turn vie-speaker-${(idx % 2) + 1}`;
        const dashSpan = document.createElement("span");
        dashSpan.className = "vie-speaker-bullet";
        dashSpan.textContent = "- ";
        lineWrap.appendChild(dashSpan);

        const cleanLine = line.replace(/^[-–—]\s*/, "");
        appendInteractiveTokens(lineWrap, cleanLine);
        origEl.appendChild(lineWrap);
      });
    } else {
      appendInteractiveTokens(origEl, raw);
    }
  }

  function renderStableViText(viEl, text) {
    if (!viEl) return;
    viEl.setAttribute?.("dir", "auto");
    if (viEl.dataset?.rawText === text && (viEl.childNodes?.length > 0 || Boolean(viEl.textContent))) return;
    if (viEl.dataset) viEl.dataset.rawText = text;

    const raw = String(text || "").trim();
    if (!raw) {
      viEl.textContent = "";
      return;
    }

    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    const isMulti = lines.length >= 2 && lines.some((l) => l.startsWith("-") || l.startsWith("–") || l.startsWith("—"));

    if (isMulti) {
      viEl.innerHTML = "";
      lines.forEach((line, idx) => {
        const turnDiv = document.createElement("div");
        turnDiv.className = `vie-dialogue-turn vie-speaker-${(idx % 2) + 1}`;
        const cleanContent = line.replace(/^[-–—]\s*/, "").trim();
        turnDiv.innerHTML = `<span class="vie-speaker-bullet" title="Người nói ${idx + 1}">- </span><span class="vie-speaker-content">${escapeHtml(cleanContent)}</span>`;
        viEl.appendChild(turnDiv);
      });
    } else {
      viEl.textContent = raw;
    }
  }

  const PLAYER_WRAPPER_SELECTORS = [
    ".html5-video-player",
    ".video-js",
    ".jwplayer",
    ".plyr",
    ".shaka-video-container",
    ".vp-player",
    ".player:has(.vp-controls)",
    "[data-purpose='video-player']",
    ".rc-VideoMiniPlayer",
    ".bpx-player-video-area",
    ".watch-video",
    ".NFPlayer",
    ".art-video-player",
    ".dplayer",
    "shreddit-player",
    "[data-testid='shreddit-player-wrapper']",
    ".media-viewer-aspecter",
    ".ckin__player",
    // Facebook Video Containers (Feed, Watch, Reels)
    "div[data-video-id]",
    "div[data-pagelet*='Video']",
    "div[data-visualcompletion='video-renderer']",
    "div.x1y1aw1k",
    // Twitter / X
    "div[data-testid='videoPlayer']",
    "div[data-testid='videoComponent']",
    // TikTok & Instagram
    "div[data-e2e='feed-video']",
    "div[class*='DivVideoContainer']",
    "div[class*='video-player-container']",
    // Classic Cinema & Streaming Wrappers (Easter Egg Support: rổ phim & phim mới)
    "#box-player",
    ".watch-player"
  ].join(", ");

  const TRUSTED_CORE_PLAYER_SELECTORS = [
    ".html5-video-player",
    ".video-js",
    ".jwplayer",
    ".plyr",
    ".shaka-video-container",
    ".vp-player",
    ".bpx-player-video-area",
    ".watch-video",
    ".NFPlayer",
    ".art-video-player",
    ".dplayer"
  ].join(", ");

  function isUnlaidOutVideoInRealDom(video) {
    if (!video || typeof video.getBoundingClientRect !== "function") return false;
    try {
      const bodyRect = typeof document !== "undefined" ? document.body?.getBoundingClientRect?.() : null;
      if (!bodyRect || !(bodyRect.width > 0 && bodyRect.height > 0)) return false;
      const r = video.getBoundingClientRect();
      return !r || r.width <= 0 || r.height <= 0;
    } catch {
      return false;
    }
  }

  function isDecorativeOrTinyVideo(video) {
    if (!video || typeof video.getBoundingClientRect !== "function") return false;
    try {
      const r = video.getBoundingClientRect();
      if (!r || !(r.width > 0 && r.height > 0)) return false;
      if (r.width < 88 || r.height < 64) return true;
      if (
        video.loop &&
        video.muted &&
        r.width < 130 &&
        r.height < 130 &&
        Number.isFinite(video.duration) &&
        video.duration > 0 &&
        video.duration <= 4
      ) {
        return true;
      }
    } catch {}
    return false;
  }

  function isUnsafeChatOrMultiVideoAncestor(el) {
    if (!el) return false;
    const role = el.getAttribute?.("role");
    if (role === "dialog" || role === "log" || role === "feed" || role === "main") {
      return true;
    }
    if ((el.querySelectorAll?.("video")?.length || 0) > 1) {
      return true;
    }
    if (el.querySelector?.("[role='textbox'][contenteditable='true']")) {
      return true;
    }
    return false;
  }

  function safeResumeVideo(video) {
    if (!video) return;
    try {
      const p = video.play?.();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {}
  }

  function ensureRelativePosition(el) {
    if (!el || el === document.body) return;
    try {
      if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
        if (window.getComputedStyle(el)?.position === "static" && el.style) {
          el.style.position = "relative";
        }
      }
    } catch {}
  }

  function getContainer(video) {
    if (!video) return document.body;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl && fsEl !== video && (typeof fsEl.contains !== "function" || fsEl.contains(video))) {
      if (fsEl.matches?.(TRUSTED_CORE_PLAYER_SELECTORS)) {
        ensureRelativePosition(fsEl);
        return fsEl;
      }
      const closestCore = video.closest?.(TRUSTED_CORE_PLAYER_SELECTORS);
      if (closestCore && (typeof fsEl.contains !== "function" || fsEl.contains(closestCore))) {
        ensureRelativePosition(closestCore);
        return closestCore;
      }
      const innerPlayer = fsEl.querySelector?.(".html5-video-player, .video-js, .plyr, .jwplayer, .shaka-video-container, .bpx-player-video-area, .watch-video, .art-video-player, .dplayer");
      if (innerPlayer && (typeof innerPlayer.contains !== "function" || innerPlayer.contains(video))) {
        ensureRelativePosition(innerPlayer);
        return innerPlayer;
      }
      ensureRelativePosition(fsEl);
      return fsEl;
    }

    const vRect = typeof video.getBoundingClientRect === "function" ? video.getBoundingClientRect() : null;
    if (!(vRect && vRect.width > 0 && vRect.height > 0)) {
      return video.parentElement || document.body;
    }

    const knownPlayer = video.closest?.(PLAYER_WRAPPER_SELECTORS);
    if (knownPlayer && knownPlayer !== document.body) {
      let rejectKnownPlayer = false;
      if (!knownPlayer.matches?.(TRUSTED_CORE_PLAYER_SELECTORS)) {
        const pRect = typeof knownPlayer.getBoundingClientRect === "function" ? knownPlayer.getBoundingClientRect() : null;
        if (
          pRect &&
          vRect.width > 40 &&
          vRect.height > 40 &&
          pRect.width > 0 &&
          pRect.height > 0 &&
          (pRect.width > vRect.width * 1.25 + 32 ||
            pRect.height > vRect.height * 1.25 + 48 ||
            (knownPlayer.querySelectorAll?.("video")?.length || 0) > 1 ||
            Boolean(knownPlayer.querySelector?.("[role='textbox'][contenteditable='true']")))
        ) {
          rejectKnownPlayer = true;
        }
      }
      if (!rejectKnownPlayer) {
        ensureRelativePosition(knownPlayer);
        return knownPlayer;
      }
    }

    // Tự động leo ngược DOM tìm wrapper cha ngoài cùng ôm sát video (tránh dialog/log/feed/main/chat/flex-row)
    let parent = video.parentElement;
    let candidate = parent;
    let matchedTight = false;
    let depth = 0;
    while (parent && parent !== document.body && depth < 6) {
      if (isUnsafeChatOrMultiVideoAncestor(parent)) {
        break;
      }
      const pRect = typeof parent.getBoundingClientRect === "function" ? parent.getBoundingClientRect() : null;
      if (pRect && pRect.width > 0) {
        const disp =
          typeof window !== "undefined" && typeof window.getComputedStyle === "function"
            ? window.getComputedStyle(parent)?.display || ""
            : "";
        if (
          depth >= 1 &&
          /flex|grid|inline|contents/i.test(disp) &&
          (parent.children?.length || 0) > 1 &&
          pRect.width > vRect.width + 8
        ) {
          break;
        }
        if (
          Math.abs(pRect.width - vRect.width) <= 16 &&
          Math.abs(pRect.height - vRect.height) <= 24
        ) {
          candidate = parent;
          matchedTight = true;
          parent = parent.parentElement;
          depth++;
          continue;
        }
        if (matchedTight) {
          break;
        }
      }
      if (matchedTight || (pRect && pRect.width > 0)) {
        break;
      }
      parent = parent.parentElement;
      depth++;
    }

    const finalContainer = candidate || video.parentElement || document.body;
    ensureRelativePosition(finalContainer);
    return finalContainer;
  }

  const findBestVideoContainer = getContainer;

  function isVideoSubMuted(video) {
    if (!video) return false;
    return Boolean(root.VieCaptions?.getVideoState?.(video)?.subMuted || video._vieOverlay?._subMuted);
  }

  function applySettingsToDOM(settings) {
    const isEnabled = Boolean(settings?.enabled);

    document.querySelectorAll(".html5-video-player").forEach((player) => {
      const pVid = typeof player.querySelector === "function" ? player.querySelector("video") : null;
      const activeForPlayer = isEnabled && !isVideoSubMuted(pVid);
      player.classList.toggle("vie-player-active", activeForPlayer);
      player.classList.toggle("vie-yt-active", activeForPlayer);
    });

    document.querySelectorAll("video").forEach((video) => {
      const activeForVid = isEnabled && !isVideoSubMuted(video);
      if (!isUnlaidOutVideoInRealDom(video) && !isDecorativeOrTinyVideo(video)) {
        const container = getContainer(video);
        if (container) {
          container.classList.toggle("vie-player-active", activeForVid);
          if (container.classList?.contains?.("html5-video-player")) {
            container.classList.toggle("vie-yt-active", activeForVid);
          }
        }
        const ytPlayer = video.closest?.(".html5-video-player");
        if (ytPlayer) {
          ytPlayer.classList.toggle("vie-player-active", activeForVid);
          ytPlayer.classList.toggle("vie-yt-active", activeForVid);
        }
      }
      if (video.textTracks) {
        for (const track of video.textTracks) {
          if (track.kind !== "subtitles" && track.kind !== "captions") continue;
          if (!activeForVid && track._vieWasShowing && track.mode === "hidden") {
            track.mode = "showing";
          } else if (activeForVid && track.mode === "showing") {
            track._vieWasShowing = true;
            track.mode = "hidden";
          }
        }
      }
    });

    const showSecondary = Boolean(settings?.dualSub) && settings?.secondaryLang !== "none";
    document.querySelectorAll(".vie-overlay").forEach((overlay) => {
      if (!isEnabled || overlay._subMuted) {
        overlay.classList.add("vie-hidden");
      }
      const origEl = overlay.querySelector(".vie-orig");
      if (origEl) {
        origEl.style.display = showSecondary ? "block" : "none";
      }
      applyOverlayVisualStyle(overlay, settings);
    });
  }

  function getOrCreateOverlay(video, settings) {
    const container = getContainer(video);
    ensureRelativePosition(container);

    const activeForVid = Boolean(settings?.enabled) && !isVideoSubMuted(video);
    if (activeForVid) {
      container.classList.add("vie-player-active");
      if (container.classList?.contains?.("html5-video-player")) {
        container.classList.add("vie-yt-active");
      }
      const ytPlayer = video.closest?.(".html5-video-player");
      if (ytPlayer) ytPlayer.classList.add("vie-player-active", "vie-yt-active");
    } else {
      container.classList?.remove?.("vie-player-active", "vie-yt-active");
      const ytPlayer = video.closest?.(".html5-video-player");
      if (ytPlayer) ytPlayer.classList?.remove?.("vie-player-active", "vie-yt-active");
    }

    let overlay = video._vieOverlay;
    if (overlay && overlay.isConnected) {
      if (overlay.parentElement !== container) {
        container.appendChild(overlay);
      }
    } else {
      overlay =
        container.querySelector(":scope > .vie-overlay") ||
        (getContainer(video)?.querySelector(".vie-overlay") || null);

      if (overlay) {
        if (overlay.parentElement !== container) {
          container.appendChild(overlay);
        }
      } else {
        overlay = document.createElement("div");
        overlay.className = "vie-overlay vie-hidden";

        const layoutHud = document.createElement("div");
        layoutHud.className = "vie-layout-hud";
        overlay.appendChild(layoutHud);

        const moveGrip = document.createElement("div");
        moveGrip.className = "vie-move-grip";
        moveGrip.title = "Giữ & kéo để di chuyển vị trí phụ đề (Nháy đúp để đặt lại)";
        moveGrip.textContent = "✥";
        overlay.appendChild(moveGrip);

        const resizeW = document.createElement("div");
        resizeW.className = "vie-resize-handle vie-resize-w";
        resizeW.title = "Kéo cạnh trái để chỉnh độ rộng khung phụ đề (Nháy đúp để tự ôm chữ)";
        overlay.appendChild(resizeW);

        const resizeE = document.createElement("div");
        resizeE.className = "vie-resize-handle vie-resize-e";
        resizeE.title = "Kéo cạnh phải để chỉnh độ rộng khung phụ đề (Nháy đúp để tự ôm chữ)";
        overlay.appendChild(resizeE);

        const resizeSE = document.createElement("div");
        resizeSE.className = "vie-resize-handle vie-resize-se";
        resizeSE.title = "Kéo góc để chỉnh cỡ chữ & kích thước khung phụ đề (Nháy đúp để đặt lại)";
        resizeSE.textContent = "⤡";
        overlay.appendChild(resizeSE);

        const dictCard = document.createElement("div");
        dictCard.className = "vie-dict-card vie-dict-hidden";
        overlay.appendChild(dictCard);

        const origLine = document.createElement("div");
        origLine.className = "vie-orig";

        const viLine = document.createElement("div");
        viLine.className = "vie-vi";

        const learnBar = document.createElement("div");
        learnBar.className = "vie-learn-bar";
        learnBar.innerHTML = `
          <button type="button" class="vie-learn-btn vie-drag-handle" title="Giữ & kéo để đổi vị trí phụ đề (Double-click để đặt lại)">
            ⠿ Vị trí
          </button>
          <button type="button" class="vie-learn-btn vie-pos-preset-btn" title="Đổi nhanh vị trí đặt phụ đề (Sát đáy / Đáy chuẩn / Cao / Đỉnh trên)">
            📍 Đáy
          </button>
          <button type="button" class="vie-learn-btn vie-scale-down-btn" title="Thu nhỏ cỡ chữ & khung phụ đề (-10%)">
            A-
          </button>
          <button type="button" class="vie-learn-btn vie-scale-up-btn" title="Phóng to cỡ chữ & khung phụ đề (+10%)">
            A+
          </button>
          <button type="button" class="vie-learn-btn vie-boxfit-btn" title="Chuyển đổi Khung ôm gọn chữ / Khung rộng cố định">
            ▣ Ôm chữ
          </button>
          <button type="button" class="vie-learn-btn vie-learn-scene-btn" title="Xem giải thích ngữ cảnh, phân tích câu & cách dùng thực tế">
            🎓 Ngữ cảnh
          </button>
          <button type="button" class="vie-learn-btn vie-learn-ocr-btn" title="Quét chữ trên màn hình (Visual OCR) & dịch bối cảnh phim (biển hiệu, tin nhắn, tài liệu...)">
            🔍 OCR
          </button>
          <button type="button" class="vie-learn-btn vie-learn-speak-all-btn" title="Nghe phát âm cả câu">
            🔊 Nghe
          </button>
          <button type="button" class="vie-learn-btn vie-learn-loop-btn" title="Lặp đoạn A-B để luyện nghe & nhại lại (Shadowing)">
            🔁 Lặp A-B
          </button>
          <button type="button" class="vie-learn-btn vie-learn-autopause-btn" title="Tự động tạm dừng sau mỗi câu phụ đề (Auto-Pause)">
            ⏸️ Tự dừng
          </button>
          <button type="button" class="vie-learn-btn vie-learn-copy-btn" title="Sao chép phụ đề hiện tại">
            📋 Copy
          </button>
          <button type="button" class="vie-learn-btn vie-learn-srt-btn" title="Tải toàn bộ phụ đề song ngữ định dạng .SRT">
            📥 SRT
          </button>
          <div class="vie-sync-group" title="Tự động đối chiếu âm thanh hoặc tự chỉnh độ lệch phụ đề / lyrics">
            <span class="vie-sync-label">⏱️</span>
            <button type="button" class="vie-sync-btn vie-sync-minus" title="Chạy sớm hơn 0.5s (giảm độ trễ, Shift click để nhảy 1s)">⏪ -0.5s</button>
            <span class="vie-sync-val">0s</span>
            <button type="button" class="vie-sync-btn vie-sync-plus" title="Trễ lại 0.5s (nếu sub chạy trước tiếng nhạc, Shift click để nhảy 1s)">+0.5s ⏩</button>
            <button type="button" class="vie-sync-btn vie-sync-auto" title="Tự động đối chiếu âm thanh thực tế và lời bài hát để căn chuẩn nhịp">🎯 Tự căn</button>
            <button type="button" class="vie-sync-btn vie-sync-reset" title="Đặt lại độ lệch về 0s" style="display:none;">↺</button>
          </div>
          <span class="vie-learn-tip" title="Vietsub mượt như hồi còn cày phim mới đêm khuya, nhặt trọn vào rổ phim của bạn 🍿">💡 Bấm từ để tra • Kéo góc ⤡ để chỉnh khung</span>
        `;

        overlay.appendChild(origLine);
        overlay.appendChild(viLine);
        overlay.appendChild(learnBar);
        container.appendChild(overlay);

        overlay._vieSettings = settings;
        overlay._dictCard = dictCard;
        dictCard._ownerOverlay = overlay;
        bindOverlayEvents(video, overlay, origLine, viLine, dictCard, learnBar, settings);
      }
      if (!overlay._dictCard) {
        const foundCard = overlay.querySelector?.(".vie-dict-card");
        if (foundCard) {
          overlay._dictCard = foundCard;
          foundCard._ownerOverlay = overlay;
        }
      }
      video._vieOverlay = overlay;
    }

    // Chỉ dọn overlay duplicate trong cùng container (hỗ trợ trang nhiều video như Facebook Feed)
    container.querySelectorAll(":scope > .vie-overlay").forEach((el) => {
      if (el !== overlay) {
        el.remove();
      }
    });

    if (typeof ResizeObserver === "function" && container && !container._vieAspectObserver) {
      try {
        const ro = new ResizeObserver(() => {
          const ov = container.querySelector(":scope > .vie-overlay");
          if (ov && ov._vieSettings) {
            updateOverlayAspectDamping(ov);
            updateOverlayControlSafeZone(ov);
            applyOverlayVisualStyle(ov, ov._vieSettings);
          }
        });
        ro.observe(container);
        container._vieAspectObserver = ro;
      } catch {}
    }

    applyOverlayVisualStyle(overlay, settings);
    return overlay;
  }

  const BOX_PADDING_MAP = {
    minimal: { y: 3, x: 8 },
    compact: { y: 5, x: 13 },
    normal: { y: 8, x: 16 },
    spacious: { y: 11, x: 22 }
  };

  function normalizeOverlayBgStyle(val) {
    if (val === "solid") return "dark";
    if (val === "transparent") return "outline";
    return /^(?:toad|dark|glass|emerald|cinema|outline)$/.test(val) ? val : "toad";
  }

  function getDictCardForOverlay(overlay) {
    if (!overlay) return null;
    return overlay._dictCard || overlay.querySelector?.(".vie-dict-card") || null;
  }

  function restoreDictCardToOverlay(overlay, dictCard) {
    const card = dictCard || getDictCardForOverlay(overlay);
    const owner = overlay || card?._ownerOverlay || null;
    if (!card) return;
    card.classList?.remove?.("vie-dict-portaled", "vie-dict-mobile-sheet", "vie-dict-sheet");
    if (card.style) {
      card.style.position = "";
      card.style.left = "";
      card.style.right = "";
      card.style.top = "";
      card.style.bottom = "";
      card.style.width = "";
      card.style.maxWidth = "";
      card.style.maxHeight = "";
      card.style.transform = "";
    }
    if (owner && card.parentElement !== owner && typeof owner.appendChild === "function") {
      try { owner.appendChild(card); } catch {}
    }
  }

  function clampOverlayLeftPct(rawLeftPct, overlay, container = null) {
    const num = Number.isFinite(Number(rawLeftPct)) ? Number(rawLeftPct) : 50;
    let minPct = 12;
    let maxPct = 88;
    try {
      const host = container || overlay?.parentElement;
      const cRect = typeof host?.getBoundingClientRect === "function" ? host.getBoundingClientRect() : null;
      const ovRect = typeof overlay?.getBoundingClientRect === "function" ? overlay.getBoundingClientRect() : null;
      if (cRect && cRect.width > 0 && ovRect && ovRect.width > 0) {
        // Reserve 14px margin so 11px protruding .vie-move-grip (✥) & .vie-resize-se never clip off player edges
        const padPx = 14;
        const halfWidthPct = ((ovRect.width / 2 + padPx) / cRect.width) * 100;
        if (halfWidthPct >= 50) {
          return 50;
        }
        minPct = Math.max(8, Math.round(halfWidthPct * 10) / 10);
        maxPct = Math.min(92, Math.round((100 - halfWidthPct) * 10) / 10);
      }
    } catch {}
    if (minPct > maxPct) return 50;
    return Math.max(minPct, Math.min(maxPct, Math.round(num * 10) / 10));
  }

  function clampOpenOverlayHorizontal(overlay) {
    if (!overlay || !overlay.parentElement) return;
    try {
      const cRect = overlay.parentElement.getBoundingClientRect?.();
      const ovRect = overlay.getBoundingClientRect?.();
      if (!cRect || cRect.width <= 0 || !ovRect || ovRect.width <= 0) return;
      const vw = typeof window !== "undefined" ? window.innerWidth || cRect.width : cRect.width;
      const minLeft = Math.max(8, cRect.left + 8);
      const maxRight = Math.min(vw - 8, cRect.right - 8);
      if (ovRect.left < minLeft - 1 || ovRect.right > maxRight + 1) {
        const curPct = parseFloat(overlay.style?.getPropertyValue?.("--vie-left")) || 50;
        const clampedPct = clampOverlayLeftPct(curPct, overlay, overlay.parentElement);
        overlay.style?.setProperty?.("--vie-left", `${clampedPct}%`);
      }
    } catch {}
  }

  function getPortalHostForOverlay(overlay) {
    if (typeof document === "undefined") return null;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
    if (fsEl && fsEl !== document.body && fsEl !== document.documentElement) {
      if (overlay && typeof fsEl.contains === "function" && fsEl.contains(overlay)) {
        return fsEl;
      }
    }
    return document.body || document.documentElement || null;
  }

  function syncDictCardFlipDirection(overlay, dictCard = null, settingsOverride = null) {
    const card = dictCard || getDictCardForOverlay(overlay);
    if (!card) return;
    if (overlay && !overlay._dictCard) overlay._dictCard = card;
    if (overlay && !card._ownerOverlay) card._ownerOverlay = overlay;

    const curSettings = settingsOverride || overlay?._vieSettings || null;
    let bottomPct = Number(curSettings?.subBottomPos);
    if (!Number.isFinite(bottomPct)) {
      const cssBottom = parseFloat(overlay?.style?.getPropertyValue?.("--vie-bottom"));
      bottomPct = Number.isFinite(cssBottom) ? cssBottom : 6;
    }

    const vw = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 800;
    const ovRect = typeof overlay?.getBoundingClientRect === "function" ? overlay.getBoundingClientRect() : null;
    const playerEl = overlay?.parentElement || null;
    const playerRect = typeof playerEl?.getBoundingClientRect === "function" ? playerEl.getBoundingClientRect() : null;

    let hasOverflowHidden = false;
    try {
      if (playerEl && typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
        let cur = playerEl;
        for (let depth = 0; cur && depth < 4 && cur !== document.body && cur !== document.documentElement; depth++) {
          const cs = window.getComputedStyle(cur);
          const ovStr = `${cs?.overflow || ""} ${cs?.overflowX || ""} ${cs?.overflowY || ""}`;
          if (/hidden|clip/i.test(ovStr)) {
            hasOverflowHidden = true;
            break;
          }
          cur = cur.parentElement;
        }
      }
    } catch {}

    const isCoarseOrNoHover = Boolean(
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      (window.matchMedia("(hover: none)")?.matches || window.matchMedia("(pointer: coarse)")?.matches)
    );
    const isSmallViewport = vw <= 600 || vh <= 480 || (isCoarseOrNoHover && (vw <= 640 || vh <= 540));
    const isCompactClippedPlayer = Boolean(
      playerRect &&
      playerRect.height > 0 &&
      (hasOverflowHidden ? playerRect.height < 280 : playerRect.height < 230 || playerRect.width < 320)
    );
    const isExpanded = Boolean(card.classList?.contains?.("vie-scene-expanded"));
    const targetCardH = isExpanded ? 370 : 340;
    const desiredCardW = Math.min(isExpanded ? 560 : 470, Math.max(240, vw - 16));

    const playerTopHeadroom = ovRect && playerRect && playerRect.height > 0 ? (ovRect.top - playerRect.top) : Infinity;
    const playerBottomHeadroom = ovRect && playerRect && playerRect.height > 0 ? (playerRect.bottom - ovRect.bottom) : Infinity;
    const vpTopHeadroom = ovRect && ovRect.width > 0 ? (ovRect.top - 8) : Infinity;
    const vpBottomHeadroom = ovRect && ovRect.width > 0 ? (vh - ovRect.bottom - 8) : Infinity;

    const topHeadroom = hasOverflowHidden ? Math.min(playerTopHeadroom, vpTopHeadroom) : vpTopHeadroom;
    const bottomHeadroom = hasOverflowHidden ? Math.min(playerBottomHeadroom, vpBottomHeadroom) : vpBottomHeadroom;

    const wouldClipHorizontallyInPlayer = Boolean(
      hasOverflowHidden &&
      playerRect &&
      playerRect.width > 0 &&
      ovRect &&
      ovRect.width > 0 &&
      (ovRect.left + ovRect.width / 2 - desiredCardW / 2 < playerRect.left + 4 ||
       ovRect.left + ovRect.width / 2 + desiredCardW / 2 > playerRect.right - 4)
    );
    const wouldClipVerticallyInPlayer = Boolean(
      hasOverflowHidden &&
      playerRect &&
      playerRect.height > 0 &&
      ovRect &&
      ovRect.width > 0 &&
      Math.max(playerTopHeadroom, playerBottomHeadroom) < targetCardH
    );

    const isCardOpen = Boolean(overlay?.classList?.contains?.("vie-dict-open") && !card.classList?.contains?.("vie-dict-hidden"));
    const portalHost = getPortalHostForOverlay(overlay);
    const shouldPortal =
      isCardOpen &&
      Boolean(portalHost && typeof portalHost.appendChild === "function") &&
      (isSmallViewport || isCompactClippedPlayer || wouldClipVerticallyInPlayer || wouldClipHorizontallyInPlayer);

    if (shouldPortal) {
      if (card.parentElement !== portalHost) {
        try { portalHost.appendChild(card); } catch {}
      }
      card.classList?.add?.("vie-dict-portaled");

      const useMobileSheet = isSmallViewport || (isCompactClippedPlayer && vw <= 680);
      if (useMobileSheet) {
        card.classList?.add?.("vie-dict-mobile-sheet", "vie-dict-sheet");
        card.removeAttribute?.("data-flip-down");
        if (card.style) {
          card.style.position = "fixed";
          card.style.left = "8px";
          card.style.right = "8px";
          card.style.bottom = "max(10px, env(safe-area-inset-bottom))";
          card.style.top = "auto";
          card.style.width = "auto";
          card.style.maxWidth = "none";
          card.style.maxHeight = "55dvh";
          card.style.transform = "none";
        }
        return;
      }

      card.classList?.remove?.("vie-dict-mobile-sheet", "vie-dict-sheet");
      const flipDown = Boolean(ovRect && (vpTopHeadroom < 240 || bottomPct >= 55) && vpBottomHeadroom > vpTopHeadroom);
      const centerX = ovRect && ovRect.width > 0 ? ovRect.left + ovRect.width / 2 : vw / 2;
      const fixedLeft = Math.max(8, Math.min(vw - desiredCardW - 8, centerX - desiredCardW / 2));

      if (card.style) {
        card.style.position = "fixed";
        card.style.left = `${Math.round(fixedLeft)}px`;
        card.style.right = "auto";
        card.style.width = `${Math.round(desiredCardW)}px`;
        card.style.maxWidth = "calc(100vw - 16px)";
        card.style.transform = "none";
        if (flipDown && ovRect) {
          card.setAttribute?.("data-flip-down", "1");
          const topPx = Math.max(8, Math.round(ovRect.bottom + 10));
          const maxH = Math.max(180, Math.min(440, Math.round(vh - topPx - 10)));
          card.style.top = `${topPx}px`;
          card.style.bottom = "auto";
          card.style.maxHeight = `${maxH}px`;
        } else if (ovRect) {
          card.removeAttribute?.("data-flip-down");
          const bottomPx = Math.max(8, Math.round(vh - ovRect.top + 10));
          const maxH = Math.max(180, Math.min(440, Math.round(ovRect.top - 18)));
          card.style.bottom = `${bottomPx}px`;
          card.style.top = "auto";
          card.style.maxHeight = `${maxH}px`;
        }
      }
      return;
    }

    // Non-portaled card inside .vie-overlay
    if (card.classList?.contains?.("vie-dict-portaled")) {
      restoreDictCardToOverlay(overlay, card);
    }

    const shouldFlipDown =
      bottomPct >= 55 ||
      (Number.isFinite(topHeadroom) && topHeadroom < 240 && bottomHeadroom >= topHeadroom);

    if (shouldFlipDown) {
      card.setAttribute?.("data-flip-down", "1");
      if (card.style) {
        card.style.top = "calc(100% + 10px)";
        card.style.bottom = "auto";
        if (Number.isFinite(bottomHeadroom)) {
          card.style.maxHeight = `${Math.max(160, Math.min(440, Math.round(bottomHeadroom - 14)))}px`;
        }
      }
    } else {
      card.removeAttribute?.("data-flip-down");
      if (card.style) {
        card.style.top = "";
        card.style.bottom = "";
        if (Number.isFinite(topHeadroom)) {
          card.style.maxHeight = `${Math.max(160, Math.min(440, Math.round(topHeadroom - 14)))}px`;
        }
      }
    }

    if (ovRect && ovRect.width > 0 && card.style) {
      const centerX = ovRect.left + ovRect.width / 2;
      let shiftX = 0;
      const minX = 8;
      const maxX = vw - 8;
      if (centerX - desiredCardW / 2 < minX) {
        shiftX = minX - (centerX - desiredCardW / 2);
      } else if (centerX + desiredCardW / 2 > maxX) {
        shiftX = maxX - (centerX + desiredCardW / 2);
      }
      card.style.left = Math.abs(shiftX) >= 1 ? `calc(50% + ${Math.round(shiftX)}px)` : "";
    }
  }

  let _customFontsInjected = false;
  function ensureCustomFontsLoaded(fontKey) {
    if (_customFontsInjected) return;
    if (fontKey !== "comic" && fontKey !== "handwritten") return;
    if (typeof FontFace !== "function" || typeof document === "undefined" || !document.fonts?.add) return;
    if (typeof chrome === "undefined" || !chrome.runtime?.getURL) return;
    _customFontsInjected = true;
    try {
      const f1 = new FontFace("Anime Ace BB", `url("${chrome.runtime.getURL("assets/fonts/animeace2_reg.ttf")}")`, { weight: "400", style: "normal" });
      const f2 = new FontFace("Anime Ace BB", `url("${chrome.runtime.getURL("assets/fonts/animeace2_bld.ttf")}")`, { weight: "700", style: "normal" });
      const f3 = new FontFace("Patrick Hand", `url("${chrome.runtime.getURL("assets/fonts/PatrickHand-Regular.ttf")}")`, { weight: "400", style: "normal" });
      [f1, f2, f3].forEach((f) => {
        Promise.resolve(f.load())
          .then((loaded) => document.fonts.add(loaded))
          .catch(() => {});
      });
    } catch {}
  }

  function updateOverlayAspectDamping(overlay) {
    if (!overlay) return;
    const parent = overlay.parentElement;
    if (!parent || typeof parent.getBoundingClientRect !== "function") return;
    const rect = parent.getBoundingClientRect();
    if (!rect) return;
    if (rect.width > 0) {
      overlay.style?.setProperty?.("--vie-cqw", `${(rect.width / 100).toFixed(3)}px`);
      const effW = rect.height > 0 ? Math.min(rect.width, rect.height * 1.78) : rect.width;
      overlay.style?.setProperty?.("--vie-eff-cqw", `${(effW / 100).toFixed(3)}px`);
      overlay.style?.setProperty?.("--vie-vi-max", rect.height >= 800 ? "26px" : "23px");
    }
    if (rect.width > 0 && rect.height > 0) {
      const aspect = rect.width / rect.height;
      // Với định dạng điện ảnh siêu rộng (21:9 / 2.39:1), giảm tỷ lệ cqw tương ứng chiều cao để khung sub thanh thoát
      const damp = aspect > 1.92 ? Math.max(0.72, Math.min(1, 1.82 / aspect)) : 1;
      overlay.style?.setProperty?.("--vie-aspect-damp", damp.toFixed(3));
    }
    const isCompact =
      rect.width > 0 &&
      rect.height > 0 &&
      (rect.width < 320 || rect.height < 230 || (rect.width < 380 && rect.height <= rect.width * 1.15));
    if (isCompact) overlay.setAttribute?.("data-compact", "1");
    else overlay.removeAttribute?.("data-compact");
    parent.classList?.toggle?.("vie-compact-video", isCompact);
  }

  const BOTTOM_CONTROLS_SELECTORS = [
    ".ytp-progress-bar-container",
    ".ytp-chrome-bottom",
    ".ytp-chrome-controls",
    ".ytp-time-display",
    ".ytp-time-wrapper",
    ".vjs-control-bar",
    ".plyr__controls",
    ".jw-controlbar",
    ".shaka-bottom-controls",
    ".bpx-player-control-wrap",
    ".art-bottom",
    ".dplayer-controller"
  ].join(", ");

  function updateOverlayControlSafeZone(overlay) {
    if (!overlay || !overlay.style) return;
    const hostStr = typeof location !== "undefined" ? String(location.hostname || "") : "";
    const isYt = /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(hostStr);
    const fallbackPx = isYt ? 76 : 64;
    let finalSafePx = fallbackPx;

    try {
      const parentRect = overlay.parentElement?.getBoundingClientRect?.();
      const player =
        parentRect && parentRect.width > 0 && parentRect.height > 0
          ? overlay.parentElement
          : overlay.closest?.(PLAYER_WRAPPER_SELECTORS) || overlay.parentElement;
      const playerRect = player?.getBoundingClientRect?.();
      if (player && playerRect && playerRect.width > 0 && playerRect.height > 0) {
        const isCompact =
          playerRect.width < 320 ||
          playerRect.height < 230 ||
          (playerRect.width < 380 && playerRect.height <= playerRect.width * 1.15);
        let maxFromBottom = 0;
        const nodes = player.querySelectorAll?.(BOTTOM_CONTROLS_SELECTORS) || [];
        for (const node of nodes) {
          const r = node.getBoundingClientRect?.();
          if (!r || r.height <= 0 || r.width <= 0) continue;
          if (r.top < playerRect.top + playerRect.height * 0.45) continue;
          if (r.top >= playerRect.bottom) continue;
          const dist = playerRect.bottom - r.top;
          if (dist > maxFromBottom) maxFromBottom = dist;
        }
        if (maxFromBottom === 0 && isYt) {
          const chromeBottom = player.querySelector?.(".ytp-chrome-bottom");
          const chromeRect = chromeBottom?.getBoundingClientRect?.();
          if (chromeRect && chromeRect.height > 0) {
            maxFromBottom = Math.max(chromeRect.height + 16, playerRect.bottom - chromeRect.top);
          }
        }
        if (isCompact) {
          const compactFallback = Math.max(10, Math.min(30, Math.round(playerRect.height * 0.15)));
          const rawSafePx = maxFromBottom > 0 ? Math.round(maxFromBottom + 6) : compactFallback;
          const maxAllowedPx = Math.max(22, Math.round(playerRect.height * 0.26));
          const minSafePx = Math.max(10, Math.min(24, Math.round(playerRect.height * 0.12)));
          finalSafePx = Math.max(minSafePx, Math.min(maxAllowedPx, rawSafePx));
        } else {
          const rawSafePx = maxFromBottom > 0 ? Math.round(maxFromBottom + 10) : fallbackPx;
          const maxAllowedPx = Math.max(74, Math.round(playerRect.height * 0.34));
          finalSafePx = Math.max(isYt ? 72 : 56, Math.min(maxAllowedPx, rawSafePx));
        }
      }
    } catch {}

    overlay.style.setProperty("--vie-yt-controls-px", `${finalSafePx}px`);
  }

  function applyOverlayVisualStyle(overlay, settings) {
    if (!overlay || !settings) return;
    overlay._vieSettings = settings;
    ensureCustomFontsLoaded(settings.subFont);
    const fontStack = root.VieStorage?.FONT_FAMILY_MAP[settings.subFont] || root.VieStorage?.FONT_FAMILY_MAP.default;
    const scale = Math.max(0.5, Math.min(2.0, (Number(settings.subSize) || 100) / 100));
    const parsedBottom = settings.subBottomPos != null && settings.subBottomPos !== "" ? Number(settings.subBottomPos) : 6;
    let safeBottom = Math.max(1, Math.min(86, Number.isFinite(parsedBottom) ? parsedBottom : 6));
    if (!settings.customSubPos && overlay.dataset?.customDragged !== "1" && safeBottom <= 8) {
      try {
        const pRect = overlay.parentElement?.getBoundingClientRect?.();
        const hostName = typeof location !== "undefined" ? String(location.hostname || "") : "";
        const pathName = typeof location !== "undefined" ? String(location.pathname || "") : "";
        const isSocialShortHost = /(?:^|\.)(?:tiktok\.com|instagram\.com)$/i.test(hostName) ||
          (/facebook\.com$/i.test(hostName) && /\/reel/i.test(pathName));
        if (pRect && pRect.width > 0 && pRect.height >= 360 && pRect.height > pRect.width * 1.25 && (isSocialShortHost || pRect.height >= 420)) {
          safeBottom = Math.max(safeBottom, 19);
        }
      } catch {}
    }
    const parsedLeft = settings.subLeftPos != null && settings.subLeftPos !== "" ? Number(settings.subLeftPos) : 50;
    const leftPos = clampOverlayLeftPct(Number.isFinite(parsedLeft) ? parsedLeft : 50, overlay, overlay.parentElement);
    const widthPct = Math.max(22, Math.min(98, Number(settings.overlayWidth) || 72));
    const boxFit = settings.subBoxFit === "fixed" ? "fixed" : "auto";
    const padCfg = BOX_PADDING_MAP[settings.subBoxPadding] || BOX_PADDING_MAP.compact;
    const rawBgOpacity = settings.subBgOpacity != null && settings.subBgOpacity !== "" ? Number(settings.subBgOpacity) : 86;
    const bgAlpha = Math.max(0.2, Math.min(1, (Number.isFinite(rawBgOpacity) ? rawBgOpacity : 86) / 100));
    const rawRadius = settings.subBorderRadius != null && settings.subBorderRadius !== "" ? Number(settings.subBorderRadius) : 10;
    const borderRadiusPx = Math.max(0, Math.min(24, Number.isFinite(rawRadius) ? rawRadius : 10));
    const rawLineGap = settings.subLineGap != null && settings.subLineGap !== "" ? Number(settings.subLineGap) : 2;
    const lineGapPx = Math.max(0, Math.min(18, Number.isFinite(rawLineGap) ? rawLineGap : 2));
    const textAlign = /^(?:left|center|right)$/.test(settings.subTextAlign || "") ? settings.subTextAlign : "center";
    const textStroke = /^(?:none|soft|normal|bold|heavy)$/.test(settings.subTextStroke || "") ? settings.subTextStroke : "normal";
    const lineOrder = settings.subLineOrder === "vi_top" ? "vi_top" : "orig_top";

    overlay.style?.setProperty?.("--vie-font-family", fontStack);
    overlay.style?.setProperty?.("--vie-scale", String(scale));
    overlay.style?.setProperty?.("--vie-w", `${widthPct}%`);
    overlay.style?.setProperty?.("--vie-bottom", `${safeBottom}%`);
    overlay.style?.setProperty?.("--vie-left", `${leftPos}%`);
    overlay.style?.setProperty?.("--vie-pad-y", `${padCfg.y}px`);
    overlay.style?.setProperty?.("--vie-pad-x", `${padCfg.x}px`);
    overlay.style?.setProperty?.("--vie-bg-alpha", bgAlpha.toFixed(2));
    overlay.style?.setProperty?.("--vie-radius", `${borderRadiusPx}px`);
    overlay.style?.setProperty?.("--vie-line-gap", `${lineGapPx}px`);
    overlay.style?.setProperty?.("--vie-text-align", textAlign);
    if (overlay.style) overlay.style.left = "";
    overlay.setAttribute?.("data-box-fit", boxFit);
    overlay.setAttribute?.("data-text-stroke", textStroke);
    overlay.setAttribute?.("data-line-order", lineOrder);

    if (settings.customSubPos || overlay.dataset?.customDragged === "1") {
      overlay.setAttribute?.("data-custom-pos", "1");
    } else {
      overlay.removeAttribute?.("data-custom-pos");
    }

    const fitBtn = overlay.querySelector?.(".vie-boxfit-btn");
    if (fitBtn) {
      fitBtn.textContent = boxFit === "fixed" ? "↔ Cố định" : "▣ Ôm chữ";
      fitBtn.classList?.toggle?.("active", boxFit === "fixed");
    }

    updateOverlayAspectDamping(overlay);
    updateOverlayControlSafeZone(overlay);
    overlay.style?.setProperty?.("--vie-primary-color", settings.subColor || "#fef08a");
    overlay.style?.setProperty?.("--vie-second-color", settings.subSecondColor || "#e2e8f0");
    overlay.setAttribute?.("data-bg-style", normalizeOverlayBgStyle(settings.subBgStyle));
    syncDictCardFlipDirection(overlay, null, settings);
  }

  function hideOverlay(video) {
    const container = getContainer(video);
    const overlay = video._vieOverlay || container?.querySelector(".vie-overlay") || video.parentElement?.querySelector(".vie-overlay");
    if (overlay && !overlay.classList.contains("vie-dict-open") && !overlay._isDictPinned) {
      overlay.classList.add("vie-hidden");
    }
  }

  function bindOverlayEvents(video, overlay, origEl, viEl, dictCard, learnBar, settings) {
    const syncPausedClass = () => {
      const container = getContainer(video);
      if (container) {
        container.classList.toggle("vie-player-paused", Boolean(video.paused || video.ended));
      }
      updateOverlayControlSafeZone(overlay);
    };
    syncPausedClass();
    if (!video._viePausedStateBound) {
      video._viePausedStateBound = true;
      video.addEventListener("pause", syncPausedClass);
      video.addEventListener("play", syncPausedClass);
      video.addEventListener("playing", syncPausedClass);
      video.addEventListener("ended", syncPausedClass);
    }

    const hostContainer = getContainer(video);
    if (hostContainer && !hostContainer._vieControlsHoverBound) {
      hostContainer._vieControlsHoverBound = true;
      let lastMeasureAt = 0;
      let controlsIdleTimer = null;
      const isYtPlayer = hostContainer.classList?.contains("html5-video-player");
      const onPlayerPointerActivity = () => {
        const now = Date.now();
        if (now - lastMeasureAt > 500) {
          lastMeasureAt = now;
          const ov = video._vieOverlay || hostContainer.querySelector?.(":scope > .vie-overlay");
          if (ov) updateOverlayControlSafeZone(ov);
        }
        if (!isYtPlayer) {
          hostContainer.classList.add("vie-controls-visible");
          if (controlsIdleTimer) clearTimeout(controlsIdleTimer);
          controlsIdleTimer = setTimeout(() => {
            if (!video.paused && !video.ended) {
              hostContainer.classList.remove("vie-controls-visible");
            }
          }, 2400);
        }
      };
      hostContainer.addEventListener("pointerenter", onPlayerPointerActivity, { passive: true });
      hostContainer.addEventListener("pointermove", onPlayerPointerActivity, { passive: true });
      if (!isYtPlayer) {
        hostContainer.addEventListener("pointerleave", () => {
          if (controlsIdleTimer) clearTimeout(controlsIdleTimer);
          if (!video.paused && !video.ended) {
            hostContainer.classList.remove("vie-controls-visible");
          }
        });
      }
    }

    let swipeState = null;
    let lastViTouchTapAt = 0;
    let lastDoubleTapLoopAt = 0;
    const SWIPE_EXCLUDED_SEL = ".vie-move-grip, .vie-drag-handle, .vie-resize-w, .vie-resize-e, .vie-resize-se, .vie-dict-card, .vie-learn-bar, button";

    overlay.addEventListener("pointerdown", (e) => {
      if (e?.pointerType === "touch") {
        overlay._lastTouchAt = Date.now();
        if (!swipeState && !overlay.classList?.contains?.("vie-is-manipulating") && !e.target?.closest?.(SWIPE_EXCLUDED_SEL)) {
          swipeState = { x: e.clientX, y: e.clientY, at: Date.now(), source: "pointer", pointerId: e.pointerId };
        }
      }
    }, { passive: true });
    overlay.addEventListener("pointerup", (e) => {
      if (e?.pointerType !== "touch" || !swipeState || swipeState.source !== "pointer" || swipeState.pointerId !== e.pointerId) return;
      const s = swipeState;
      swipeState = null;
      if (overlay.classList?.contains?.("vie-is-manipulating")) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      const dt = Date.now() - s.at;
      if (Math.abs(dx) >= 45 && Math.abs(dy) < 25 && dt < 900) {
        overlay._lastSwipeAt = Date.now();
        playUiSound("tick");
        root.VieCaptions?.stepCue?.(video, dx < 0 ? 1 : -1);
      }
    }, { passive: true });
    overlay.addEventListener("pointercancel", () => {
      if (swipeState?.source === "pointer") swipeState = null;
    }, { passive: true });

    overlay.addEventListener("touchstart", (e) => {
      overlay._lastTouchAt = Date.now();
      if (e.touches && e.touches.length !== 1) {
        swipeState = null;
        return;
      }
      if (overlay.classList?.contains?.("vie-is-manipulating") || e.target?.closest?.(SWIPE_EXCLUDED_SEL)) {
        swipeState = null;
        return;
      }
      const t = e.touches?.[0];
      if (t) {
        swipeState = { x: t.clientX, y: t.clientY, at: Date.now(), source: "touch" };
      }
    }, { passive: true });
    overlay.addEventListener("touchend", (e) => {
      if (!swipeState || swipeState.source !== "touch") return;
      const s = swipeState;
      swipeState = null;
      if (overlay.classList?.contains?.("vie-is-manipulating")) return;
      const t = e.changedTouches?.[0];
      if (!t) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      const dt = Date.now() - s.at;
      if (Math.abs(dx) >= 45 && Math.abs(dy) < 25 && dt < 900) {
        overlay._lastSwipeAt = Date.now();
        playUiSound("tick");
        root.VieCaptions?.stepCue?.(video, dx < 0 ? 1 : -1);
      }
    }, { passive: true });
    overlay.addEventListener("touchcancel", () => {
      if (swipeState?.source === "touch") swipeState = null;
    }, { passive: true });

    viEl?.addEventListener("click", (e) => {
      const sel = window.getSelection?.()?.toString().trim();
      if (sel) return;
      e.stopPropagation();
      const now = Date.now();
      if (now - (overlay._lastSwipeAt || 0) < 350) return;

      const isTouchContext = Boolean(
        now - (overlay._lastTouchAt || 0) < 900 ||
        (typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(hover: none)")?.matches)
      );
      if (isTouchContext) {
        if (now - lastViTouchTapAt < 380) {
          lastViTouchTapAt = 0;
          lastDoubleTapLoopAt = now;
          if (overlay.classList.contains("vie-dict-open")) {
            closeDictAndCoach(video, overlay, dictCard, false);
          }
          playUiSound("tick");
          root.VieCaptions?.loopCurrentCue?.(video);
          return;
        }
        lastViTouchTapAt = now;
      }

      const willOpen = !overlay.classList.contains("vie-dict-open");
      if (willOpen) {
        overlay.classList.add("vie-dict-open");
        overlay._isDictPinned = false;
        clampOpenOverlayHorizontal(overlay);
        const curSettings = overlay._vieSettings || settings;
        if (curSettings?.hoverPauseDict !== false && !video.paused && !video.ended) {
          overlay._pausedByHover = true;
          video.pause();
        }
      } else {
        closeDictAndCoach(video, overlay, dictCard, true);
      }
    });

    viEl?.addEventListener("dblclick", (e) => {
      const now = Date.now();
      const isTouchContext = Boolean(
        now - (overlay._lastTouchAt || 0) < 1200 ||
        (typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(hover: none)")?.matches)
      );
      if (!isTouchContext) return;
      e.stopPropagation();
      if (now - lastDoubleTapLoopAt < 450) return;
      lastViTouchTapAt = 0;
      lastDoubleTapLoopAt = now;
      if (overlay.classList.contains("vie-dict-open")) {
        closeDictAndCoach(video, overlay, dictCard, false);
      }
      playUiSound("tick");
      root.VieCaptions?.loopCurrentCue?.(video);
    });

    overlay.addEventListener("mouseenter", () => {
      if (Date.now() - (overlay._lastTouchAt || 0) < 900) return;
      const curSettings = overlay._vieSettings || settings;
      if (curSettings?.hoverPauseDict !== false && !video.paused && !video.ended) {
        overlay._pausedByHover = true;
        video.pause();
      }
    });

    overlay.addEventListener("mouseleave", () => {
      if (overlay._isDictPinned) return;
      if (Date.now() - (overlay._lastTouchAt || 0) < 900) return;
      restoreDictCardToOverlay(overlay, dictCard);
      dictCard.classList.add("vie-dict-hidden");
      overlay.classList.remove("vie-dict-open");
      overlay.querySelectorAll(".vie-word.vie-word-active").forEach((el) => el.classList.remove("vie-word-active"));
      if (overlay._pausedByHover) {
        overlay._pausedByHover = false;
        safeResumeVideo(video);
      }
    });

    origEl.addEventListener("click", (e) => {
      const wordSpan = e.target.closest(".vie-word");
      if (!wordSpan) return;
      e.stopPropagation();
      e.preventDefault();
      const word = wordSpan.dataset.word || wordSpan.textContent.trim();
      const sentence = origEl.dataset.rawText || origEl.textContent.trim();
      const viText = viEl.textContent.trim();
      if (!word) return;
      const { speechHint, sourceLang } = inferSpeechAndSourceLang(word, sentence);
      playUiSound("word");
      speakWord(word, speechHint);
      openWordLookup(video, overlay, dictCard, word, sentence, viText, wordSpan, sourceLang);
    });

    learnBar.querySelector(".vie-learn-scene-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      const sentence = origEl.dataset.rawText || origEl.textContent.trim();
      const viText = viEl.textContent.trim();
      playUiSound("pop");
      openSceneExplanation(video, overlay, dictCard, sentence, viText, "");
    });

    learnBar.querySelector(".vie-learn-speak-all-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      const sentence = origEl.dataset.rawText || origEl.textContent.trim();
      if (sentence) speakWord(sentence);
    });

    const loopBtn = learnBar.querySelector(".vie-learn-loop-btn");
    if (loopBtn) {
      const resetLoop = () => {
        video._vieLoopA = null;
        video._vieLoopB = null;
        loopBtn.classList.remove("active");
        loopBtn.textContent = "🔁 Lặp A-B";
        root.VieCaptions?.ensureVideoPlaybackTicker?.(video);
      };
      if (!video._vieLoopTimeUpdateBound) {
        video._vieLoopTimeUpdateBound = true;
        video.addEventListener("timeupdate", () => {
          const a = video._vieLoopA;
          const b = video._vieLoopB;
          if (typeof a === "number" && typeof b === "number" && b > a + 0.15) {
            if (video.currentTime >= b && video.currentTime < b + 2.5) {
              video.currentTime = a;
            }
          }
        });
      }
      loopBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        playUiSound("tick");
        const cur = Number(video.currentTime) || 0;
        if (typeof video._vieLoopA !== "number") {
          video._vieLoopA = cur;
          video._vieLoopB = null;
          loopBtn.classList.add("active");
          loopBtn.textContent = `🔁 A=${cur.toFixed(1)}s → B?`;
          root.VieCaptions?.showSyncToast?.(video, `🔁 Đã đặt điểm A (${cur.toFixed(1)}s) — Bấm lần nữa tại điểm B để lặp!`);
        } else if (typeof video._vieLoopB !== "number") {
          let a = video._vieLoopA;
          let b = cur;
          if (b <= a + 0.15) {
            a = Math.max(0, cur - 2.5);
            b = cur + 0.5;
          }
          video._vieLoopA = a;
          video._vieLoopB = b;
          video.currentTime = a;
          if (video.paused) safeResumeVideo(video);
          loopBtn.classList.add("active");
          loopBtn.textContent = `🔁 ${a.toFixed(0)}-${b.toFixed(0)}s`;
          root.VieCaptions?.ensureVideoPlaybackTicker?.(video);
          root.VieCaptions?.showSyncToast?.(video, `🔁 Đang lặp đoạn ${a.toFixed(1)}s – ${b.toFixed(1)}s (Bấm lại để tắt)`);
        } else {
          resetLoop();
          root.VieCaptions?.showSyncToast?.(video, "⏹️ Đã tắt Lặp A-B");
        }
      });
    }

    const autoPauseBtn = learnBar.querySelector(".vie-learn-autopause-btn");
    if (autoPauseBtn) {
      autoPauseBtn.classList.toggle("active", Boolean(video._vieAutoPause));
      autoPauseBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        playUiSound("tick");
        video._vieAutoPause = !video._vieAutoPause;
        video._vieLastAutoPauseOrig = (origEl.dataset.rawText || origEl.textContent || "").trim();
        autoPauseBtn.classList.toggle("active", Boolean(video._vieAutoPause));
        root.VieCaptions?.ensureVideoPlaybackTicker?.(video);
        root.ViePlayerToolbar?.syncVideoUI?.(video);
        root.VieCaptions?.showSyncToast?.(
          video,
          video._vieAutoPause
            ? "⏸️ Đã bật Tự dừng sau mỗi câu thoại (Shadowing)"
            : "▶️ Đã tắt Tự dừng sau mỗi câu thoại"
        );
      });
    }

    learnBar.querySelector(".vie-sync-minus")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("tick");
      root.VieCaptions?.adjustSubSyncOffset(video, -0.5, e.shiftKey);
    });

    learnBar.querySelector(".vie-sync-plus")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("tick");
      root.VieCaptions?.adjustSubSyncOffset(video, +0.5, e.shiftKey);
    });

    learnBar.querySelector(".vie-sync-auto")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("chime");
      root.VieCaptions?.autoAlignSubtitleWithAudio(video);
    });

    learnBar.querySelector(".vie-learn-ocr-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("pop");
      triggerVisualSceneOCR(video, overlay);
    });

    learnBar.querySelector(".vie-sync-reset")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("tick");
      root.VieCaptions?.resetSubSyncOffset(video);
    });

    const copyBtn = learnBar.querySelector(".vie-learn-copy-btn");
    copyBtn?.addEventListener("click", async (e) => {
      e.stopPropagation();
      e.preventDefault();
      const orig = (origEl.dataset.rawText || origEl.textContent || "").trim();
      const vi = (viEl.textContent || "").trim();
      const payload = [orig, vi].filter(Boolean).join("\n");
      if (!payload) return;
      if (await copyTextSafely(payload)) {
        playUiSound("pop");
        const prev = copyBtn.textContent;
        copyBtn.textContent = "✓ Đã copy";
        setTimeout(() => { copyBtn.textContent = prev; }, 1200);
      }
    });

    learnBar.querySelector(".vie-learn-srt-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      playUiSound("chime");
      root.VieContent?.exportBilingualSrt?.(video);
    });

    const hudEl = overlay.querySelector(".vie-layout-hud");
    let hudTimer = null;
    const showLayoutHud = (text, hold = false) => {
      if (!hudEl) return;
      hudEl.textContent = text;
      hudEl.classList.add("is-visible");
      if (hudTimer) clearTimeout(hudTimer);
      if (!hold) {
        hudTimer = setTimeout(() => hudEl.classList.remove("is-visible"), 1150);
      }
    };
    const hideLayoutHudSoon = () => {
      if (!hudEl) return;
      if (hudTimer) clearTimeout(hudTimer);
      hudTimer = setTimeout(() => hudEl.classList.remove("is-visible"), 750);
    };

    const bindMoveInteraction = (handleEl) => {
      if (!handleEl) return;
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origBottomPct = 6;
      let origLeftPct = 50;
      let lastBottomPct = 6;
      let lastLeftPct = 50;

      handleEl.addEventListener("pointerdown", (e) => {
        if (handleEl === overlay && !e.altKey) return;
        e.stopPropagation();
        e.preventDefault();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        const container = getContainer(video);
        const cRect = container.getBoundingClientRect();
        const ovRect = overlay.getBoundingClientRect();
        origBottomPct = cRect.height > 0 ? ((cRect.bottom - ovRect.bottom) / cRect.height) * 100 : 6;
        const curLeftVar = parseFloat(overlay.style.getPropertyValue("--vie-left"));
        origLeftPct = Number.isFinite(curLeftVar)
          ? curLeftVar
          : cRect.width > 0
          ? (((ovRect.left + ovRect.width / 2) - cRect.left) / cRect.width) * 100
          : 50;
        lastBottomPct = Math.max(1, Math.min(86, Math.round(origBottomPct * 10) / 10));
        lastLeftPct = clampOverlayLeftPct(origLeftPct, overlay, container);
        overlay.style.setProperty("--vie-bottom", `${lastBottomPct}%`);
        overlay.style.setProperty("--vie-left", `${lastLeftPct}%`);
        overlay.classList.add("vie-is-manipulating");
        syncDictCardFlipDirection(overlay, dictCard, { ...(overlay._vieSettings || {}), subBottomPos: String(lastBottomPct) });
        try { handleEl.setPointerCapture?.(e.pointerId); } catch {}
        showLayoutHud(`📍 Đáy: ${Math.round(lastBottomPct)}% • Ngang: ${Math.round(lastLeftPct)}%`, true);
      });

      handleEl.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const container = getContainer(video);
        const cRect = container.getBoundingClientRect();
        if (!cRect.width || !cRect.height) return;
        const dyPct = ((startY - e.clientY) / cRect.height) * 100;
        const dxPct = ((e.clientX - startX) / cRect.width) * 100;
        lastBottomPct = Math.max(1, Math.min(86, Math.round((origBottomPct + dyPct) * 10) / 10));
        lastLeftPct = clampOverlayLeftPct(origLeftPct + dxPct, overlay, container);
        overlay.dataset.customDragged = "1";
        overlay.setAttribute("data-custom-pos", "1");
        overlay.style.setProperty("--vie-bottom", `${lastBottomPct}%`);
        overlay.style.setProperty("--vie-left", `${lastLeftPct}%`);
        syncDictCardFlipDirection(overlay, dictCard, { ...(overlay._vieSettings || {}), subBottomPos: String(lastBottomPct) });
        showLayoutHud(`📍 Đáy: ${Math.round(lastBottomPct)}% • Ngang: ${Math.round(lastLeftPct)}%`, true);
      });

      const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        overlay.classList.remove("vie-is-manipulating");
        try { handleEl.releasePointerCapture?.(e.pointerId); } catch {}
        const b = Math.round(lastBottomPct);
        const l = Math.round(lastLeftPct);
        if (b <= 12) {
          showLayoutHud(`📍 Đã đặt đáy ${b}% (tự nhường timestamp khi hiện thanh tua)`);
        } else {
          hideLayoutHudSoon();
        }
        overlay._vieSettings = {
          ...(overlay._vieSettings || {}),
          subBottomPos: String(b),
          overlayBottom: b,
          subLeftPos: String(l),
          customSubPos: true
        };
        syncDictCardFlipDirection(overlay, dictCard, overlay._vieSettings);
        root.VieStorage?.setSettings?.({
          subBottomPos: String(b),
          overlayBottom: b,
          subLeftPos: String(l),
          customSubPos: true
        });
      };
      handleEl.addEventListener("pointerup", endDrag);
      handleEl.addEventListener("pointercancel", endDrag);

      if (handleEl !== overlay) {
        handleEl.addEventListener("dblclick", (e) => {
          e.stopPropagation();
          delete overlay.dataset.customDragged;
          overlay.removeAttribute("data-custom-pos");
          overlay.style.setProperty("--vie-bottom", "6%");
          overlay.style.setProperty("--vie-left", "50%");
          overlay._vieSettings = {
            ...(overlay._vieSettings || {}),
            subBottomPos: "6",
            overlayBottom: 6,
            subLeftPos: "50",
            customSubPos: false
          };
          root.VieStorage?.setSettings?.({
            subBottomPos: "6",
            overlayBottom: 6,
            subLeftPos: "50",
            customSubPos: false
          });
          showLayoutHud("↺ Đã đặt lại vị trí chuẩn (Đáy 6% • Giữa)");
          root.VieCaptions?.showSyncToast?.(video, "↺ Đã đặt lại vị trí phụ đề chuẩn sát đáy (6%)");
        });
      }
    };

    bindMoveInteraction(learnBar.querySelector(".vie-drag-handle"));
    bindMoveInteraction(overlay.querySelector(".vie-move-grip"));
    bindMoveInteraction(overlay);

    const bindEdgeWidthResize = (edgeEl, dir) => {
      if (!edgeEl) return;
      let resizing = false;
      let startX = 0;
      let startWidthPct = 72;
      let nextWidthPct = 72;

      edgeEl.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        resizing = true;
        overlay.classList.add("vie-is-manipulating");
        try { edgeEl.setPointerCapture?.(e.pointerId); } catch {}
        startX = e.clientX;
        const container = getContainer(video);
        const cRect = container.getBoundingClientRect();
        const ovRect = overlay.getBoundingClientRect();
        startWidthPct = cRect.width > 0 ? (ovRect.width / cRect.width) * 100 : (Number(overlay._vieSettings?.overlayWidth) || 72);
        nextWidthPct = Math.max(22, Math.min(98, Math.round(startWidthPct)));
        overlay.setAttribute("data-box-fit", "fixed");
        overlay.style.setProperty("--vie-w", `${nextWidthPct}%`);
        showLayoutHud(`📐 Độ rộng khung: ${nextWidthPct}%`, true);
      });

      edgeEl.addEventListener("pointermove", (e) => {
        if (!resizing) return;
        const container = getContainer(video);
        const cRect = container.getBoundingClientRect();
        if (!cRect.width) return;
        // Nhân 2 vì khung căn giữa theo translateX(-50%)
        const deltaPct = (((e.clientX - startX) * dir * 2) / cRect.width) * 100;
        nextWidthPct = Math.max(22, Math.min(98, Math.round(startWidthPct + deltaPct)));
        overlay.style.setProperty("--vie-w", `${nextWidthPct}%`);
        showLayoutHud(`📐 Độ rộng khung: ${nextWidthPct}%`, true);
      });

      const endResize = (e) => {
        if (!resizing) return;
        resizing = false;
        overlay.classList.remove("vie-is-manipulating");
        try { edgeEl.releasePointerCapture?.(e.pointerId); } catch {}
        hideLayoutHudSoon();
        overlay._vieSettings = {
          ...(overlay._vieSettings || {}),
          overlayWidth: nextWidthPct,
          subBoxFit: "fixed"
        };
        const fitBtn = learnBar.querySelector(".vie-boxfit-btn");
        if (fitBtn) {
          fitBtn.textContent = "↔ Cố định";
          fitBtn.classList.add("active");
        }
        root.VieStorage?.setSettings?.({ overlayWidth: nextWidthPct, subBoxFit: "fixed" });
      };
      edgeEl.addEventListener("pointerup", endResize);
      edgeEl.addEventListener("pointercancel", endResize);
      edgeEl.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        overlay.setAttribute("data-box-fit", "auto");
        overlay._vieSettings = { ...(overlay._vieSettings || {}), subBoxFit: "auto" };
        const fitBtn = learnBar.querySelector(".vie-boxfit-btn");
        if (fitBtn) {
          fitBtn.textContent = "▣ Ôm chữ";
          fitBtn.classList.remove("active");
        }
        root.VieStorage?.setSettings?.({ subBoxFit: "auto" });
        showLayoutHud("▣ Khung tự ôm gọn theo chữ");
      });
    };

    bindEdgeWidthResize(overlay.querySelector(".vie-resize-w"), -1);
    bindEdgeWidthResize(overlay.querySelector(".vie-resize-e"), +1);

    const cornerResizeEl = overlay.querySelector(".vie-resize-se");
    if (cornerResizeEl) {
      let resizing = false;
      let startX = 0;
      let startY = 0;
      let startWidthPct = 72;
      let startScalePct = 100;
      let nextWidthPct = 72;
      let nextScalePct = 100;
      let widthChanged = false;

      cornerResizeEl.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        resizing = true;
        widthChanged = false;
        overlay.classList.add("vie-is-manipulating");
        try { cornerResizeEl.setPointerCapture?.(e.pointerId); } catch {}
        startX = e.clientX;
        startY = e.clientY;
        const container = getContainer(video);
        const cRect = container.getBoundingClientRect();
        const ovRect = overlay.getBoundingClientRect();
        startWidthPct = cRect.width > 0 ? (ovRect.width / cRect.width) * 100 : (Number(overlay._vieSettings?.overlayWidth) || 72);
        startScalePct = Number(overlay._vieSettings?.subSize) || Math.round((parseFloat(overlay.style.getPropertyValue("--vie-scale")) || 1) * 100);
        nextWidthPct = Math.max(22, Math.min(98, Math.round(startWidthPct)));
        nextScalePct = Math.max(55, Math.min(180, Math.round(startScalePct)));
        showLayoutHud(`📐 Cỡ sub: ${nextScalePct}% • Rộng: ${nextWidthPct}%`, true);
      });

      cornerResizeEl.addEventListener("pointermove", (e) => {
        if (!resizing) return;
        const container = getContainer(video);
        const cRect = container.getBoundingClientRect();
        if (!cRect.width || !cRect.height) return;
        const dwPct = (((e.clientX - startX) * 2) / cRect.width) * 100;
        const dsPct = ((e.clientY - startY) / Math.max(180, cRect.height * 0.45)) * 100;
        nextWidthPct = Math.max(22, Math.min(98, Math.round(startWidthPct + dwPct)));
        nextScalePct = Math.max(55, Math.min(180, Math.round((startScalePct + dsPct) / 5) * 5));
        if (Math.abs(e.clientX - startX) >= 4 || Math.abs(nextWidthPct - startWidthPct) >= 2) {
          widthChanged = true;
          overlay.setAttribute("data-box-fit", "fixed");
        }
        overlay.style.setProperty("--vie-w", `${nextWidthPct}%`);
        overlay.style.setProperty("--vie-scale", String(nextScalePct / 100));
        showLayoutHud(`📐 Cỡ sub: ${nextScalePct}% • Rộng tối đa: ${nextWidthPct}%`, true);
      });

      const endCornerResize = (e) => {
        if (!resizing) return;
        resizing = false;
        overlay.classList.remove("vie-is-manipulating");
        try { cornerResizeEl.releasePointerCapture?.(e.pointerId); } catch {}
        hideLayoutHudSoon();
        const patch = {
          overlayWidth: nextWidthPct,
          subSize: String(nextScalePct),
          overlayScale: nextScalePct
        };
        if (widthChanged) {
          patch.subBoxFit = "fixed";
          overlay.setAttribute("data-box-fit", "fixed");
          const fitBtn = learnBar.querySelector(".vie-boxfit-btn");
          if (fitBtn) {
            fitBtn.textContent = "↔ Cố định";
            fitBtn.classList.add("active");
          }
        }
        overlay._vieSettings = {
          ...(overlay._vieSettings || {}),
          ...patch
        };
        root.VieStorage?.setSettings?.(patch);
      };
      cornerResizeEl.addEventListener("pointerup", endCornerResize);
      cornerResizeEl.addEventListener("pointercancel", endCornerResize);
      cornerResizeEl.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        overlay.setAttribute("data-box-fit", "auto");
        overlay.style.setProperty("--vie-w", "72%");
        overlay.style.setProperty("--vie-scale", "1");
        overlay._vieSettings = {
          ...(overlay._vieSettings || {}),
          overlayWidth: 72,
          subSize: "100",
          overlayScale: 100,
          subBoxFit: "auto"
        };
        root.VieStorage?.setSettings?.({
          overlayWidth: 72,
          subSize: "100",
          overlayScale: 100,
          subBoxFit: "auto"
        });
        showLayoutHud("↺ Đã đặt lại cỡ chữ 100% & Khung ôm gọn");
      });
    }

    const stepOverlayScale = (delta) => {
      const cur = Number(overlay._vieSettings?.subSize) || Math.round((parseFloat(overlay.style.getPropertyValue("--vie-scale")) || 1) * 100);
      const next = Math.max(55, Math.min(180, cur + delta));
      overlay.style.setProperty("--vie-scale", String(next / 100));
      overlay._vieSettings = { ...(overlay._vieSettings || {}), subSize: String(next), overlayScale: next };
      root.VieStorage?.setSettings?.({ subSize: String(next), overlayScale: next });
      playUiSound("tick");
      showLayoutHud(`🔤 Cỡ phụ đề & khung: ${next}%`);
    };

    learnBar.querySelector(".vie-scale-down-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      stepOverlayScale(-10);
    });

    learnBar.querySelector(".vie-scale-up-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      stepOverlayScale(+10);
    });

    const posPresetBtn = learnBar.querySelector(".vie-pos-preset-btn");
    posPresetBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      const presets = [
        { b: 2, btn: "📍 Sát đáy", toast: "📍 Đã hạ phụ đề sát đáy video (2%)" },
        { b: 6, btn: "📍 Đáy", toast: "📍 Vị trí đáy chuẩn điện ảnh (6%)" },
        { b: 14, btn: "📍 Cao vừa", toast: "📍 Vị trí cao trên thanh tua (14%)" },
        { b: 82, btn: "📍 Đỉnh trên", toast: "📍 Đã chuyển phụ đề lên đỉnh video (82%)" }
      ];
      const curB = Number(overlay._vieSettings?.subBottomPos) || 6;
      const curIdx = presets.findIndex((p) => Math.abs(p.b - curB) <= 2);
      const nextPreset = presets[(curIdx + 1) % presets.length];
      overlay.dataset.customDragged = "1";
      overlay.setAttribute("data-custom-pos", "1");
      overlay.style.setProperty("--vie-bottom", `${nextPreset.b}%`);
      overlay.style.setProperty("--vie-left", "50%");
      posPresetBtn.textContent = nextPreset.btn;
      overlay._vieSettings = {
        ...(overlay._vieSettings || {}),
        subBottomPos: String(nextPreset.b),
        overlayBottom: nextPreset.b,
        subLeftPos: "50",
        customSubPos: true
      };
      syncDictCardFlipDirection(overlay, dictCard, overlay._vieSettings);
      root.VieStorage?.setSettings?.({
        subBottomPos: String(nextPreset.b),
        overlayBottom: nextPreset.b,
        subLeftPos: "50",
        customSubPos: true
      });
      playUiSound("tick");
      showLayoutHud(nextPreset.toast);
    });

    const boxFitBtn = learnBar.querySelector(".vie-boxfit-btn");
    boxFitBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      const curFit = overlay.getAttribute("data-box-fit") === "fixed" ? "fixed" : "auto";
      const nextFit = curFit === "auto" ? "fixed" : "auto";
      overlay.setAttribute("data-box-fit", nextFit);
      boxFitBtn.textContent = nextFit === "fixed" ? "↔ Cố định" : "▣ Ôm chữ";
      boxFitBtn.classList.toggle("active", nextFit === "fixed");
      overlay._vieSettings = { ...(overlay._vieSettings || {}), subBoxFit: nextFit };
      root.VieStorage?.setSettings?.({ subBoxFit: nextFit });
      playUiSound("tick");
      showLayoutHud(nextFit === "auto" ? "▣ Khung tự ôm gọn sát câu thoại" : `↔ Khung rộng cố định (${overlay._vieSettings?.overlayWidth || 72}%)`);
    });
  }

  async function triggerVisualSceneOCR(video, overlay) {
    if (!overlay && video) {
      const curSettings = root.VieContent?.getCurrentSettings?.() || root.VieStorage?.DEFAULT_SETTINGS || { enabled: true };
      overlay = video._vieOverlay || getOrCreateOverlay(video, curSettings);
    }
    if (!overlay) return;
    const dictCard = getDictCardForOverlay(overlay);
    if (!dictCard) return;

    let imageBase64 = "";
    // 1. Vẽ canvas trực tiếp từ video element theo đúng tỷ lệ khung hình
    try {
      const rawW = Number(video?.videoWidth) || 0;
      const rawH = Number(video?.videoHeight) || 0;
      if (rawW > 0 && rawH > 0) {
        const ratio = Math.min(1, 960 / Math.max(rawW, rawH));
        const w = Math.max(1, Math.round(rawW * ratio));
        const h = Math.max(1, Math.round(rawH * ratio));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(video, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        imageBase64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
      }
    } catch {
      // CORS tainted canvas
    }

    // 2. Dự phòng chụp tab nếu canvas bị CORS: ẩn sạch overlay & card trước khi chụp
    if (!imageBase64) {
      try {
        overlay.classList.add("vie-hidden");
        dictCard.classList.add("vie-dict-hidden");
        await new Promise((r) => setTimeout(r, 40));
        const tabRes = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ type: "CAPTURE_VISIBLE_TAB" }, resolve);
        });
        if (tabRes?.ok && tabRes.imageBase64) {
          imageBase64 = tabRes.imageBase64;
        }
      } catch {}
    }

    overlay._isDictPinned = true;
    overlay.classList.remove("vie-hidden");
    overlay.classList.add("vie-dict-open");
    dictCard.classList.remove("vie-dict-hidden");
    dictCard.classList.add("vie-scene-expanded");
    clampOpenOverlayHorizontal(overlay);
    syncDictCardFlipDirection(overlay, dictCard);

    dictCard.innerHTML = `
      <div class="vie-dict-header">
        <div class="vie-dict-title">
          <span class="vie-dict-word">🔍 Đang quét chữ trên màn hình (Visual OCR)...</span>
          <span class="vie-dict-loading">🤖 AI đang phân tích bối cảnh &amp; dịch đa hướng...</span>
        </div>
        <button type="button" class="vie-dict-close" title="Đóng">✕</button>
      </div>
    `;

    dictCard.querySelector(".vie-dict-close")?.addEventListener("click", () => {
      closeDictAndCoach(video, overlay, dictCard, true);
    });

    if (!imageBase64) {
      dictCard.innerHTML = `
        <div class="vie-dict-header">
          <span class="vie-dict-word">⚠️ Không thể chụp ảnh màn hình</span>
          <button type="button" class="vie-dict-close">✕</button>
        </div>
        <div class="vie-dict-meaning">Vui lòng đảm bảo video đang mở trên tab và thử lại nhé!</div>
      `;
      dictCard.querySelector(".vie-dict-close")?.addEventListener("click", () => closeDictAndCoach(video, overlay, dictCard, true));
      return;
    }

    const videoTitle = root.VieCaptions?.getVideoTitle?.() || "";
    chrome.runtime.sendMessage({
      type: "SCAN_SCREEN_TEXT",
      imageBase64,
      videoTitle
    }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        const errText = res?.message || res?.error || "Không thể phân tích chữ trên khung hình lúc này.";
        const showKeyActions =
          res?.error === "NO_KEY" ||
          res?.error === "BILLING_REQUIRED" ||
          res?.error === "QUOTA_EXCEEDED" ||
          res?.error === "AUTH_ERROR";
        dictCard.innerHTML = `
          <div class="vie-dict-header">
            <span class="vie-dict-word">⚠️ Quét chữ màn hình</span>
            <button type="button" class="vie-dict-close">✕</button>
          </div>
          <div class="vie-dict-meaning">${escapeHtml(errText)}</div>
          ${showKeyActions ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
              <button type="button" class="vie-learn-btn vie-ocr-open-settings">⚙️ Mở Cài đặt Key</button>
              <button type="button" class="vie-learn-btn vie-ocr-use-free">🆓 Chuyển Free AI 0-Key</button>
            </div>
          ` : ""}
        `;
        dictCard.querySelector(".vie-ocr-open-settings")?.addEventListener("click", () => {
          try {
            chrome?.runtime?.sendMessage?.({ type: "OPEN_KEY_SETUP" }, () => void chrome.runtime?.lastError);
          } catch {}
        });
        dictCard.querySelector(".vie-ocr-use-free")?.addEventListener("click", () => {
          try {
            root.VieStorage?.setSettings?.({ provider: "free_ai", openaiBaseUrl: "https://text.pollinations.ai/openai" });
          } catch {}
          closeDictAndCoach(video, overlay, dictCard, true);
          root.VieCaptions?.showSyncToast?.(video, "🆓 Đã chuyển sang Free AI 0-Key!");
        });
        dictCard.querySelector(".vie-dict-close")?.addEventListener("click", () => closeDictAndCoach(video, overlay, dictCard, true));
        syncDictCardFlipDirection(overlay, dictCard);
        return;
      }

      if (!res.hasText) {
        dictCard.innerHTML = `
          <div class="vie-dict-header">
            <span class="vie-dict-word">🔍 Kết quả quét thị giác</span>
            <button type="button" class="vie-dict-close">✕</button>
          </div>
          <div class="vie-dict-meaning" style="color: #cbd5e1; font-style: italic;">
            Không phát hiện thấy chữ, biển hiệu hay văn bản nào đáng kể trên khung hình hiện tại. Hãy thử lại ở cảnh có biển báo, tin nhắn điện thoại hoặc chữ chạy nhé!
          </div>
        `;
        dictCard.querySelector(".vie-dict-close")?.addEventListener("click", () => closeDictAndCoach(video, overlay, dictCard, true));
        syncDictCardFlipDirection(overlay, dictCard);
        return;
      }

      dictCard.innerHTML = `
        <div class="vie-dict-header">
          <div class="vie-dict-title">
            <span class="vie-dict-word">🖼️ ${escapeHtml(res.sceneType || "Chữ trên màn hình")}</span>
            <button type="button" class="vie-dict-speak" title="Nghe phát âm chữ gốc">🔊</button>
          </div>
          <button type="button" class="vie-dict-close" title="Đóng">✕</button>
        </div>
        <div class="vie-dict-meaning" style="font-size: 15px; margin-bottom: 8px;">
          <strong style="color: #93c5fd;">Gốc:</strong> "${escapeHtml(res.orig || "")}"
        </div>
        <div class="vie-dict-meaning" style="font-size: 16px; color: #fef08a; font-weight: 600; margin-bottom: 8px;">
          <strong style="color: #86efac;">Dịch:</strong> ${escapeHtml(res.vi || "")}
        </div>
        ${res.nuance ? `
          <div class="vie-coach-box" style="margin-top: 10px; border-left: 3px solid #38bdf8; background: rgba(56, 189, 248, 0.1);">
            <div class="vie-coach-label" style="color: #38bdf8;">🎬 Bối Cảnh Phim &amp; Ý Nghĩa:</div>
            <div class="vie-coach-val">${escapeHtml(res.nuance)}</div>
          </div>
        ` : ""}
      `;

      syncDictCardFlipDirection(overlay, dictCard);
      dictCard.querySelector(".vie-dict-speak")?.addEventListener("click", () => {
        if (res.orig) speakWord(res.orig);
      });
      dictCard.querySelector(".vie-dict-close")?.addEventListener("click", () => {
        closeDictAndCoach(video, overlay, dictCard, true);
      });
    });
  }

  function closeDictAndCoach(video, overlayOrResume, maybeDictCard, maybeResume) {
    let overlay = null;
    let dictCard = null;
    let shouldResume = undefined;

    if (typeof overlayOrResume === "boolean") {
      shouldResume = overlayOrResume;
    } else if (overlayOrResume && (overlayOrResume.nodeType || overlayOrResume.classList)) {
      overlay = overlayOrResume;
    }

    if (maybeDictCard && (maybeDictCard.nodeType || maybeDictCard.classList)) {
      dictCard = maybeDictCard;
    } else if (typeof maybeDictCard === "boolean" && shouldResume === undefined) {
      shouldResume = maybeDictCard;
    }
    if (typeof maybeResume === "boolean") {
      shouldResume = maybeResume;
    }

    if (!overlay && video) overlay = video._vieOverlay;
    if (!dictCard && overlay) dictCard = getDictCardForOverlay(overlay);

    const wasPausedByHover = Boolean(overlay?._pausedByHover || video?._vieOverlay?._pausedByHover);

    if (dictCard) {
      restoreDictCardToOverlay(overlay || dictCard._ownerOverlay, dictCard);
      dictCard.classList?.add?.("vie-dict-hidden");
      dictCard.classList?.remove?.("vie-scene-expanded");
    }
    if (overlay) {
      overlay._isDictPinned = false;
      overlay.classList?.remove?.("vie-dict-open");
      overlay.querySelectorAll?.(".vie-word.vie-word-active")?.forEach((el) => el.classList.remove("vie-word-active"));
      const hasOrig = Boolean(overlay.querySelector?.(".vie-orig")?.textContent?.trim());
      const hasVi = Boolean(overlay.querySelector?.(".vie-vi")?.textContent?.trim());
      if (!hasOrig && !hasVi) {
        overlay.classList?.add?.("vie-hidden");
      }
    }

    // Quét dọn toàn bộ card hoặc duplicate còn sót trên DOM
    document.querySelectorAll(".vie-dict-card").forEach((card) => {
      restoreDictCardToOverlay(card._ownerOverlay, card);
      card.classList.add("vie-dict-hidden");
      card.classList.remove("vie-scene-expanded");
    });
    document.querySelectorAll(".vie-overlay").forEach((ov) => {
      if (overlay && ov !== overlay && ov.parentElement === overlay.parentElement) {
        ov.remove();
      } else {
        ov._isDictPinned = false;
        ov.classList.remove("vie-dict-open");
        ov.querySelectorAll(".vie-word.vie-word-active").forEach((el) => el.classList.remove("vie-word-active"));
        const hasO = Boolean(ov.querySelector?.(".vie-orig")?.textContent?.trim());
        const hasV = Boolean(ov.querySelector?.(".vie-vi")?.textContent?.trim());
        if (!hasO && !hasV) {
          ov.classList.add("vie-hidden");
        }
      }
    });

    if (video && (wasPausedByHover || shouldResume !== false)) {
      if (overlay) overlay._pausedByHover = false;
      if (video._vieOverlay) video._vieOverlay._pausedByHover = false;
      if (wasPausedByHover && video.paused && !video.ended) {
        safeResumeVideo(video);
      }
    }
  }

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (
        e.target &&
        (e.target.closest?.(".vie-overlay") ||
          e.target.closest?.(".vie-dict-card") ||
          e.target.closest?.(".vie-toad-audio-btn") ||
          e.target.closest?.(".vie-player-panel") ||
          e.target.closest?.(".vie-player-ctrl-btn"))
      ) {
        return;
      }
      document.querySelectorAll("video").forEach((vid) => {
        if (vid._vieOverlay?._isDictPinned || vid._vieOverlay?.classList?.contains?.("vie-dict-open")) {
          closeDictAndCoach(vid, true);
        }
      });
    },
    { passive: true }
  );

  const handleDomFullscreenChange = () => {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
    document.querySelectorAll("video").forEach((video) => {
      if (isUnlaidOutVideoInRealDom(video) || isDecorativeOrTinyVideo(video)) return;
      const container = getContainer(video);
      const ov = video._vieOverlay || container?.querySelector?.(":scope > .vie-overlay");
      if (!container || !ov) return;
      if (ov.parentElement !== container && typeof container.appendChild === "function") {
        try { container.appendChild(ov); } catch {}
      }
      if (typeof ResizeObserver === "function" && !container._vieAspectObserver) {
        try {
          const ro = new ResizeObserver(() => {
            const curOv = container.querySelector(":scope > .vie-overlay");
            if (curOv && curOv._vieSettings) {
              updateOverlayAspectDamping(curOv);
              updateOverlayControlSafeZone(curOv);
              applyOverlayVisualStyle(curOv, curOv._vieSettings);
            }
          });
          ro.observe(container);
          container._vieAspectObserver = ro;
        } catch {}
      }
      const curSettings = ov._vieSettings || root.VieContent?.getCurrentSettings?.() || {};
      applyOverlayVisualStyle(ov, curSettings);
      if (ov.classList?.contains?.("vie-dict-open")) {
        syncDictCardFlipDirection(ov, getDictCardForOverlay(ov), curSettings);
      }
    });
  };
  document.addEventListener("fullscreenchange", handleDomFullscreenChange);
  document.addEventListener("webkitfullscreenchange", handleDomFullscreenChange);

  function openWordLookup(video, overlay, dictCard, word, sentence, viText, wordSpan, sourceLangHint = "") {
    if (overlay) {
      overlay._isDictPinned = true;
      overlay.classList.add("vie-dict-open");
      overlay.querySelectorAll(".vie-word.vie-word-active").forEach((el) => el.classList.remove("vie-word-active"));
      clampOpenOverlayHorizontal(overlay);
    }
    if (wordSpan) wordSpan.classList.add("vie-word-active");

    const inferred = inferSpeechAndSourceLang(word, sentence);
    const sourceLang = sourceLangHint || inferred.sourceLang || "";
    dictCard._lastWordLookupState = { word, sentence, viText, wordSpan, sourceLang };

    dictCard.classList.remove("vie-dict-hidden", "vie-scene-expanded");
    syncDictCardFlipDirection(overlay, dictCard);
    dictCard.innerHTML = `
      <div class="vie-dict-header">
        <div class="vie-dict-title">
          <span class="vie-dict-word">${escapeHtml(word)}</span>
          <span class="vie-dict-loading">⏳ Cóc đang tra từ điển theo ngữ cảnh...</span>
        </div>
        <button type="button" class="vie-dict-close" title="Đóng">✕</button>
      </div>
    `;

    dictCard.querySelector(".vie-dict-close")?.addEventListener("click", (e) => {
      e.stopPropagation();
      closeDictAndCoach(video, overlay, dictCard, true);
    });

    chrome.runtime.sendMessage({ type: "LOOKUP_WORD", word, sentence, sourceLang }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        dictCard.innerHTML = `
          <div class="vie-dict-header">
            <span class="vie-dict-word">${escapeHtml(word)}</span>
            <button type="button" class="vie-dict-close">✕</button>
          </div>
          <div class="vie-dict-meaning">Không thể tra từ lúc này.</div>
        `;
        dictCard.querySelector(".vie-dict-close")?.addEventListener("click", () => closeDictAndCoach(video, overlay, dictCard, true));
        syncDictCardFlipDirection(overlay, dictCard);
        return;
      }

      const srcLang = res.sourceLang || res.lang || sourceLang || "";
      dictCard._lastWordLookupState = {
        word: res.word || word,
        sentence,
        viText,
        wordSpan,
        sourceLang: srcLang
      };
      const langBadge = srcLang
        ? (root.VieStorage?.LANGUAGE_SHORT_BADGES?.[srcLang] || srcLang.toUpperCase())
        : "";
      const pronDisplay = formatPronDisplay(res.pron, srcLang);
      const posClass = getPosClass(res.pos);
      const meaningsList = Array.isArray(res.meanings)
        ? res.meanings.filter((m) => m && (m.gloss || typeof m === "string"))
        : [];
      const posVariants = Array.isArray(res.posVariants) ? res.posVariants : [];
      const examplesList = Array.isArray(res.examples)
        ? res.examples.map((ex) => (typeof ex === "string" ? { orig: ex, pron: "", trans: "" } : ex))
        : [];
      const collocationsList = Array.isArray(res.collocations)
        ? res.collocations.filter(Boolean)
        : typeof res.collocations === "string"
        ? res.collocations.split(",").map((s) => s.trim()).filter(Boolean)
        : Array.isArray(res.synonyms)
        ? res.synonyms.filter(Boolean)
        : [];

      dictCard.innerHTML = `
        <div class="vie-dict-header">
          <div class="vie-dict-title">
            <span class="vie-dict-word">${escapeHtml(res.word || word)}</span>
            ${res.baseForm ? `<span class="vie-dict-baseform" title="Dạng nguyên mẫu / từ điển">gốc: ${escapeHtml(res.baseForm)}</span>` : ""}
            ${langBadge ? `<span class="vie-dict-lang-badge">${escapeHtml(langBadge)}</span>` : ""}
            ${pronDisplay ? `<span class="vie-dict-pron">${escapeHtml(pronDisplay)}</span>` : ""}
            ${res.pos ? `<span class="vie-dict-pos ${posClass}">${escapeHtml(res.pos)}</span>` : ""}
            ${res.cefr ? `<span class="vie-dict-cefr">${escapeHtml(res.cefr)}</span>` : ""}
            <button type="button" class="vie-dict-speak" title="Nghe phát âm bản xứ">🔊</button>
          </div>
          <div class="vie-dict-actions">
            <button type="button" class="vie-dict-save" title="Lưu vào Sổ từ vựng">⭐ Lưu từ</button>
            <button type="button" class="vie-dict-close" title="Đóng">✕</button>
          </div>
        </div>
        <div class="vie-dict-meaning">🎯 ${escapeHtml(res.meaning || "")}</div>
        ${
          meaningsList.length > 1
            ? `
        <div class="vie-dict-meanings-box">
          <div class="vie-dict-meanings-title">📚 Các nghĩa của từ (Đa nghĩa &amp; Từ loại):</div>
          <div class="vie-dict-meanings-list">
            ${meaningsList
              .map((m, idx) => {
                const gloss = typeof m === "string" ? m : m.gloss || "";
                const mPos = typeof m === "object" && m.pos ? m.pos : "";
                const sample = typeof m === "object" && m.sample ? m.sample : "";
                const inCtx = typeof m === "object" && m.inContext;
                return `
              <div class="vie-dict-meaning-row ${inCtx ? "is-context" : ""}">
                <span class="vie-dict-sense-num">${idx + 1}.</span>
                ${mPos ? `<span class="vie-dict-pos-mini vie-dict-pos ${getPosClass(mPos)}">${escapeHtml(mPos)}</span>` : ""}
                <span class="vie-dict-sense-gloss">${escapeHtml(gloss)}</span>
                ${sample ? `<span class="vie-dict-sense-sample">${escapeHtml(sample)}</span>` : ""}
                ${inCtx ? `<span class="vie-dict-ctx-pill">Ngữ cảnh này</span>` : ""}
              </div>`;
              })
              .join("")}
          </div>
        </div>`
            : ""
        }
        ${
          posVariants.length > 0
            ? `
        <div class="vie-dict-multipos-box">
          <div class="vie-dict-multipos-title">🔄 Phân biệt khi dùng ở các Từ Loại khác nhau:</div>
          <div class="vie-dict-multipos-list">
            ${posVariants
              .map(
                (v) => `
              <div class="vie-dict-multipos-item">
                <span class="vie-dict-pos-mini vie-dict-pos ${getPosClass(v.pos)}">${escapeHtml(v.pos)}</span>
                <span class="vie-dict-multipos-desc">${escapeHtml(v.desc)}</span>
              </div>`
              )
              .join("")}
          </div>
        </div>`
            : ""
        }
        ${
          res.usage
            ? `
        <div class="vie-dict-usage-box">
          <div class="vie-dict-usage-title">✍️ Cách dùng, Mẫu câu &amp; Dấu câu:</div>
          <div class="vie-dict-usage-text">${escapeHtml(res.usage)}</div>
        </div>`
            : ""
        }
        ${
          examplesList.length > 0
            ? `
        <div class="vie-dict-section">
          <div class="vie-dict-section-title">🗣️ Ví dụ đặt câu &amp; Ngữ cảnh thực tế:</div>
          <div class="vie-dict-examples-list">
            ${examplesList
              .map(
                (ex) => `
              <div class="vie-dict-example-item">
                <div class="vie-dict-example-orig">
                  <button type="button" class="vie-dict-mini-speak" data-text="${escapeHtml(ex.orig || "")}" title="Nghe câu ví dụ">🔊</button>
                  <span>${escapeHtml(ex.orig || "")}</span>
                </div>
                ${ex.pron ? `<div class="vie-dict-example-pron">${escapeHtml(ex.pron)}</div>` : ""}
                ${ex.trans ? `<div class="vie-dict-example-trans">➔ ${escapeHtml(ex.trans)}</div>` : ""}
              </div>`
              )
              .join("")}
          </div>
        </div>`
            : ""
        }
        ${
          collocationsList.length > 0
            ? `
        <div class="vie-dict-synonyms-box">
          <span class="vie-dict-syn-label">🧩 Cụm đi kèm / Đồng nghĩa:</span>
          <span class="vie-dict-syn-tags">
            ${collocationsList
              .map(
                (c) =>
                  `<span class="vie-dict-syn-tag" data-colloc="${escapeHtml(String(c).replace(/\s*\(.*?\)\s*$/, ""))}" title="Bấm để nghe phát âm cụm này">${escapeHtml(c)}</span>`
              )
              .join("")}
          </span>
        </div>`
            : ""
        }
        ${res.note ? `<div class="vie-dict-note">💡 ${escapeHtml(res.note)}</div>` : ""}
        ${
          res.funFact
            ? `<div class="vie-dict-fact-box"><div class="vie-dict-fact-title">✨ Mẹo nhớ &amp; Thú vị:</div><div class="vie-dict-fact-body">${escapeHtml(res.funFact)}</div></div>`
            : ""
        }
        <button type="button" class="vie-dict-more-btn">
          🎓 Xem thêm: Tại sao cả câu dịch như vậy &amp; Cách dùng thực tế ➔
        </button>
      `;

      syncDictCardFlipDirection(overlay, dictCard);

      dictCard.querySelectorAll(".vie-dict-mini-speak").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const t = btn.dataset.text;
          if (t) speakWord(t, srcLang);
        });
      });

      dictCard.querySelectorAll(".vie-dict-syn-tag").forEach((tag) => {
        tag.addEventListener("click", (e) => {
          e.stopPropagation();
          const phrase = tag.dataset.colloc;
          if (phrase) speakWord(phrase, srcLang);
        });
      });

      dictCard.querySelector(".vie-dict-speak")?.addEventListener("click", (e) => {
        e.stopPropagation();
        speakWord(res.word || word, srcLang || inferred.speechHint);
      });

      const saveBtn = dictCard.querySelector(".vie-dict-save");
      saveBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        saveWordToVocab({ ...res, sourceLang: srcLang, word: res.word || word, sentence }, saveBtn);
      });

      dictCard.querySelector(".vie-dict-more-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        openSceneExplanation(video, overlay, dictCard, sentence, viText, res.word || word);
      });

      dictCard.querySelector(".vie-dict-close")?.addEventListener("click", (e) => {
        e.stopPropagation();
        closeDictAndCoach(video, overlay, dictCard, true);
      });
    });
  }

  function openSceneExplanation(video, overlay, dictCard, sentence, viText, focusWord = "") {
    if (overlay) {
      overlay._isDictPinned = true;
      overlay.classList.add("vie-dict-open");
      clampOpenOverlayHorizontal(overlay);
    }
    dictCard.classList.remove("vie-dict-hidden");
    dictCard.classList.add("vie-scene-expanded");
    syncDictCardFlipDirection(overlay, dictCard);

    const prevLookup = dictCard._lastWordLookupState;
    const backWord = focusWord || (prevLookup && prevLookup.sentence === sentence ? prevLookup.word : "");
    const backBtnHtml = backWord
      ? `<button type="button" class="vie-dict-back-btn" title="Quay lại thẻ từ điển: ${escapeHtml(backWord)}" style="background:rgba(251,191,36,0.16);color:#fef08a;border:1px solid rgba(251,191,36,0.45);border-radius:6px;padding:2px 8px;font-size:11.5px;font-weight:600;cursor:pointer;line-height:1.3;">← Từ điển</button>`
      : "";

    const bindBackAndClose = () => {
      dictCard.querySelector(".vie-dict-back-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        playUiSound("pop");
        openWordLookup(
          video,
          overlay,
          dictCard,
          backWord,
          sentence,
          viText,
          prevLookup?.wordSpan || null,
          prevLookup?.sourceLang || ""
        );
      });
      dictCard.querySelector(".vie-dict-close")?.addEventListener("click", (e) => {
        e.stopPropagation();
        closeDictAndCoach(video, overlay, dictCard, true);
      });
    };

    dictCard.innerHTML = `
      <div class="vie-dict-header">
        <div class="vie-dict-title">
          ${backBtnHtml}
          <span class="vie-dict-word">🎓 Phân tích ngữ cảnh thực tế</span>
        </div>
        <button type="button" class="vie-dict-close" title="Đóng">✕</button>
      </div>
      <div class="vie-scene-sentence-box">
        <div class="vie-scene-orig">"${escapeHtml(sentence)}"</div>
        <div class="vie-scene-vi">➔ ${escapeHtml(viText)}</div>
      </div>
      <div class="vie-dict-loading">⏳ Cóc đang phân tích ngữ cảnh, sắc thái & cách dùng thực tế...</div>
    `;
    bindBackAndClose();

    chrome.runtime.sendMessage({ type: "EXPLAIN_SCENE", sentence, vi: viText, focusWord }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        const errMsg = res?.error || chrome.runtime.lastError?.message || "Không thể phân tích ngữ cảnh lúc này.";
        dictCard.innerHTML = `
          <div class="vie-dict-header">
            <div class="vie-dict-title">
              ${backBtnHtml}
              <span class="vie-dict-word">🎓 Phân tích ngữ cảnh</span>
            </div>
            <button type="button" class="vie-dict-close">✕</button>
          </div>
          <div class="vie-dict-meaning">⚠️ ${escapeHtml(errMsg)}</div>
        `;
        bindBackAndClose();
        syncDictCardFlipDirection(overlay, dictCard);
        return;
      }

      const keyPoints = Array.isArray(res.keyPoints) ? res.keyPoints.filter(Boolean) : [];
      dictCard.innerHTML = `
        <div class="vie-dict-header">
          <div class="vie-dict-title">
            ${backBtnHtml}
            <span class="vie-dict-word">🎓 Phân tích ngữ cảnh &amp; Cách dùng</span>
          </div>
          <button type="button" class="vie-dict-close" title="Đóng">✕</button>
        </div>
        <div class="vie-scene-sentence-box">
          <div class="vie-scene-orig">"${escapeHtml(sentence)}"</div>
          <div class="vie-scene-vi">➔ ${escapeHtml(viText)}</div>
          ${res.literal ? `<div class="vie-scene-literal">📖 Sát cấu trúc gốc: "${escapeHtml(res.literal)}"</div>` : ""}
        </div>
        ${res.nuance ? `<div class="vie-scene-block"><div class="vie-scene-label">🎭 Sắc thái &amp; Cảm xúc:</div><div class="vie-scene-text">${escapeHtml(res.nuance)}</div></div>` : ""}
        ${res.realLife ? `<div class="vie-scene-block"><div class="vie-scene-label">🗣️ Người bản xứ dùng thực tế thế nào:</div><div class="vie-scene-text">${escapeHtml(res.realLife)}</div></div>` : ""}
        ${keyPoints.length > 0 ? `<div class="vie-scene-block"><div class="vie-scene-label">🔑 Điểm đáng nhớ:</div><ul class="vie-scene-keypoints">${keyPoints.map((kp) => `<li>${escapeHtml(kp)}</li>`).join("")}</ul></div>` : ""}
      `;
      bindBackAndClose();
      syncDictCardFlipDirection(overlay, dictCard);
    });
  }

  // Floating Quick-Translate Tooltip / Selection Bubble for highlighted text
  let selectionBubbleEl = null;

  function getSelectionBubbleHost() {
    if (typeof document === "undefined") return null;
    if (document.documentElement && typeof document.documentElement.appendChild === "function") {
      return document.documentElement;
    }
    return document.body || null;
  }

  function ensureSelectionBubble() {
    const host = getSelectionBubbleHost();
    const isAttached = selectionBubbleEl && host && (
      typeof host.contains === "function" ? host.contains(selectionBubbleEl) : selectionBubbleEl.parentElement === host
    );
    if (isAttached) return selectionBubbleEl;
    selectionBubbleEl = document.createElement("div");
    selectionBubbleEl.id = "vie-selection-bubble";
    selectionBubbleEl.className = "vie-selection-bubble vie-bubble-hidden";
    host?.appendChild?.(selectionBubbleEl);
    return selectionBubbleEl;
  }

  function positionSelectionBubble(el, coords, fallbackW, fallbackH) {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const scrollX = typeof window !== "undefined" ? window.scrollX : 0;
    const scrollY = typeof window !== "undefined" ? window.scrollY : 0;
    const pad = 12;
    const boxW = el.offsetWidth || fallbackW || 280;
    const boxH = el.offsetHeight || fallbackH || 160;

    // CSS .vie-selection-bubble uses transform: translate(-50%, -100%),
    // so visual left = left - boxW/2, visual top = top - boxH, visual bottom = top.
    const minLeft = scrollX + boxW / 2 + pad;
    const maxLeft = Math.max(minLeft, scrollX + vw - boxW / 2 - pad);
    const safeLeft = Math.max(minLeft, Math.min(maxLeft, coords.x));

    let anchorTop = coords.y - 14;
    if (anchorTop - boxH < scrollY + pad) {
      anchorTop = Math.min(scrollY + vh - pad, coords.y + 24 + boxH);
    }
    const minTop = scrollY + boxH + pad;
    const maxTop = Math.max(minTop, scrollY + vh - pad);
    const safeTop = Math.max(minTop, Math.min(maxTop, anchorTop));

    let finalLeft = safeLeft;
    let finalTop = safeTop;
    try {
      const op = el.offsetParent;
      if (op && op !== document.documentElement && typeof op.getBoundingClientRect === "function") {
        const opRect = op.getBoundingClientRect();
        finalLeft -= (opRect.left + scrollX);
        finalTop -= (opRect.top + scrollY);
      }
    } catch {}

    el.style.left = `${finalLeft}px`;
    el.style.top = `${finalTop}px`;
  }

  function showSelectionBubble(text, coords, onAction) {
    const el = ensureSelectionBubble();
    el.innerHTML = `
      <button type="button" class="vie-bubble-btn" title="Dịch nhanh văn bản">
        <img src="${chrome.runtime.getURL("assets/icon48.png")}" alt="Toad">
        <span>Dịch nhanh</span>
      </button>
    `;

    el.classList.remove("vie-bubble-hidden");
    positionSelectionBubble(el, coords, 120, 36);

    el.querySelector(".vie-bubble-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      onAction(text, coords);
    });
  }

  function hideSelectionBubble() {
    if (selectionBubbleEl) {
      selectionBubbleEl.classList.add("vie-bubble-hidden");
    }
  }

  function getDocLangFallback(sampleText) {
    const docLang = (typeof document !== "undefined" && document.documentElement?.lang)
      ? String(document.documentElement.lang).trim()
      : "";
    if (!docLang) return "";
    const clean = cleanTextForSpeech(sampleText);
    const hasNonLatin = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u0e00-\u0e7f\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0370-\u03ff\u0590-\u05ff]/.test(clean);
    if (hasNonLatin) {
      const base = docLang.split(/[-_]/)[0].toLowerCase();
      if (!/^(?:ja|zh|ko|th|ru|uk|ar|hi|bn|el|he)$/.test(base)) return "";
    }
    return docLang;
  }

  function showQuickTranslatePopup(text, coords, result) {
    const el = ensureSelectionBubble();
    const transText = result?.vi || result?.meaning || "Đang dịch...";
    const provMap = {
      gemini: "Gemini",
      groq: "Groq",
      ollama: "Local AI",
      openai: "OpenAI",
      gtx: "Google Free"
    };
    const provLabel = result?.provider ? (provMap[result.provider] || result.provider) : "";
    const cleanSel = String(text || "").trim();
    const wordCount = cleanSel.split(/\s+/).length;
    const isShortLookupable = SPACELESS_SCRIPT_RE.test(cleanSel)
      ? cleanSel.length <= 12
      : wordCount <= 4;
    const isPendingTrans = transText.startsWith("⏳") || transText === "Đang dịch...";
    const showDictBtn = Boolean(result?.isSingleWord || isShortLookupable) && !transText.startsWith("⏳");

    const prevSavedState = el._savedState && typeof el._savedState === "object" ? el._savedState : null;
    const isSameSelection = Boolean(
      cleanSel &&
      ((prevSavedState && prevSavedState.word === cleanSel) || el.dataset?.savedWord === cleanSel)
    );
    if (!isSameSelection) {
      el._savedState = { word: cleanSel, saved: false };
      if (el.dataset) {
        el.dataset.savedWord = cleanSel;
        delete el.dataset.savedLocked;
      }
    }
    const isSavedLocked = Boolean(
      isSameSelection &&
      (el._savedState?.saved || el.dataset?.savedLocked === "1")
    );

    el.innerHTML = `
      <div class="vie-quick-popup">
        <div class="vie-quick-header">
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="vie-quick-title">🐸 VIE-Translate</span>
            ${provLabel ? `<span class="vie-quick-provider">${escapeHtml(provLabel)}</span>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="vie-quick-mini-btn vie-quick-save-hdr-btn ${isSavedLocked ? "vie-dict-saved saved" : ""}" data-keep-saved="1" data-saved="${isSavedLocked ? "1" : "0"}" title="Lưu nhanh vào Sổ từ vựng">${isSavedLocked ? "⭐ Đã lưu" : "⭐"}</button>
            <button type="button" class="vie-quick-mini-btn vie-quick-speak" title="Nghe phát âm">🔊</button>
            <button type="button" class="vie-quick-mini-btn vie-quick-copy" title="Sao chép bản dịch">📋</button>
            <button type="button" class="vie-quick-close" title="Đóng">✕</button>
          </div>
        </div>
        <div class="vie-quick-src" dir="auto">${escapeHtml(text)}</div>
        <div class="vie-quick-trans" dir="auto">${escapeHtml(transText)}</div>
        ${showDictBtn ? `
          <div class="vie-quick-actions">
            <button type="button" class="vie-quick-dict-btn">📖 Tra từ điển chi tiết (Từ loại • Đa nghĩa • Mẫu câu)</button>
          </div>
          <div class="vie-quick-dict-box" style="display:none;"></div>
        ` : ""}
      </div>
    `;

    el.classList.remove("vie-bubble-hidden");
    positionSelectionBubble(el, coords, 310, 175);

    el.querySelector(".vie-quick-close")?.addEventListener("click", () => {
      hideSelectionBubble();
    });

    el.querySelector(".vie-quick-save-hdr-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!cleanSel) return;
      const hdrBtn = e.currentTarget;
      el._savedState = { word: cleanSel, saved: true };
      if (el.dataset) {
        el.dataset.savedWord = cleanSel;
        el.dataset.savedLocked = "1";
      }
      if (hdrBtn.dataset) {
        hdrBtn.dataset.keepSaved = "1";
        hdrBtn.dataset.saved = "1";
      }
      hdrBtn.textContent = "⭐ Đã lưu";
      hdrBtn.classList?.add?.("vie-dict-saved", "saved");
      const docLang = getDocLangFallback(cleanSel);
      const { sourceLang } = inferSpeechAndSourceLang(cleanSel, cleanSel);
      const effectiveLang = sourceLang || (docLang ? bcp47ToSourceLang(docLang, cleanSel) : "");
      saveWordToVocab(
        {
          word: cleanSel,
          meaning: isPendingTrans ? "" : transText,
          sourceLang: effectiveLang,
          sentence: cleanSel
        },
        hdrBtn
      );
    });

    el.querySelector(".vie-quick-speak")?.addEventListener("click", (e) => {
      e.stopPropagation();
      speakWord(text, getDocLangFallback(text));
    });

    const copyBtn = el.querySelector(".vie-quick-copy");
    copyBtn?.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (await copyTextSafely(transText)) {
        copyBtn.textContent = "✓";
        setTimeout(() => { copyBtn.textContent = "📋"; }, 1100);
      }
    });

    const dictBtn = el.querySelector(".vie-quick-dict-btn");
    const dictBox = el.querySelector(".vie-quick-dict-box");
    dictBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!dictBox) return;
      dictBtn.disabled = true;
      dictBtn.textContent = "⏳ Đang phân tích từ loại & đa nghĩa...";
      const docLang = getDocLangFallback(cleanSel);
      const { sourceLang } = inferSpeechAndSourceLang(cleanSel, cleanSel);
      const effectiveSource = sourceLang || (docLang ? bcp47ToSourceLang(docLang, cleanSel) : "");
      chrome.runtime.sendMessage({ type: "LOOKUP_WORD", word: cleanSel, sentence: cleanSel, sourceLang: effectiveSource }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          dictBtn.textContent = "📖 Thử lại";
          dictBtn.disabled = false;
          return;
        }
        dictBtn.style.display = "none";
        dictBox.style.display = "block";
        const srcLang = res.sourceLang || res.lang || effectiveSource || "";
        const langBadge = srcLang
          ? (root.VieStorage?.LANGUAGE_SHORT_BADGES?.[srcLang] || srcLang.toUpperCase())
          : "";
        const pronDisp = formatPronDisplay(res.pron, srcLang);
        const exList = Array.isArray(res.examples) ? res.examples.slice(0, 2) : [];
        const extraMeanings = (Array.isArray(res.meanings) ? res.meanings : []).slice(0, 4);
        dictBox.innerHTML = `
          <div class="vie-quick-dict-meta">
            ${langBadge ? `<span class="vie-dict-lang-badge">${escapeHtml(langBadge)}</span>` : ""}
            ${pronDisp ? `<span class="vie-dict-pron">${escapeHtml(pronDisp)}</span>` : ""}
            ${res.pos ? `<span class="vie-dict-pos ${getPosClass(res.pos)}">${escapeHtml(res.pos)}</span>` : ""}
            ${res.cefr ? `<span class="vie-dict-cefr">${escapeHtml(res.cefr)}</span>` : ""}
          </div>
          <div style="margin-top:5px;font-weight:700;color:#fef08a;">🎯 ${escapeHtml(res.meaning || transText)}</div>
          ${
            extraMeanings.length > 1
              ? `<div style="margin-top:5px;padding:5px 7px;background:rgba(15,23,42,0.55);border-radius:6px;font-size:11.3px;line-height:1.4;">
                  <div style="font-weight:700;color:#7dd3fc;margin-bottom:2px;">📚 Các nghĩa phổ biến:</div>
                  ${extraMeanings
                    .map(
                      (m, idx) =>
                        `<div>${idx + 1}. ${m.pos ? `<b style="color:#a5f3fc;">[${escapeHtml(m.pos)}]</b> ` : ""}${escapeHtml(m.gloss || "")}</div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
          ${res.usage ? `<div style="margin-top:5px;font-size:11.3px;color:#fde68a;line-height:1.38;">✍️ <b>Cách dùng &amp; Dấu câu:</b> ${escapeHtml(res.usage)}</div>` : ""}
          ${res.note ? `<div style="margin-top:4px;font-size:11.3px;color:#cbd5e1;">💡 ${escapeHtml(res.note)}</div>` : ""}
          ${
            exList.length
              ? `<div style="margin-top:5px;font-size:11.4px;color:#93c5fd;line-height:1.4;">
                  ${exList
                    .map((ex) => {
                      const o = typeof ex === "string" ? ex : ex.orig || "";
                      const tr = typeof ex === "object" && ex.trans ? ` <span style="color:#cbd5e1;">➔ ${escapeHtml(ex.trans)}</span>` : "";
                      return `<div>• ${escapeHtml(o)}${tr}</div>`;
                    })
                    .join("")}
                </div>`
              : ""
          }
          <button type="button" class="vie-dict-save" style="margin-top:6px;">⭐ Lưu từ</button>
        `;
        positionSelectionBubble(el, coords, 320, 260);
        const saveBtn = dictBox.querySelector(".vie-dict-save");
        saveBtn?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          el._savedState = { word: cleanSel, saved: true };
          if (el.dataset) {
            el.dataset.savedWord = cleanSel;
            el.dataset.savedLocked = "1";
          }
          const hdrBtn = el.querySelector(".vie-quick-save-hdr-btn");
          if (hdrBtn) {
            hdrBtn.textContent = "⭐ Đã lưu";
            hdrBtn.classList?.add?.("vie-dict-saved", "saved");
            if (hdrBtn.dataset) {
              hdrBtn.dataset.keepSaved = "1";
              hdrBtn.dataset.saved = "1";
            }
          }
          saveWordToVocab({ ...res, sourceLang: srcLang, word: res.word || cleanSel, sentence: cleanSel }, saveBtn);
        });
      });
    });
  }

  root.VieDOM = {
    playUiSound,
    findBestVideoContainer,
    escapeHtml,
    getPosClass,
    formatPronDisplay,
    formatSubtitleDecorations,
    detectLanguageForSpeech,
    inferSpeechAndSourceLang,
    cleanInteractiveTokenWord,
    getBestVoiceForLang,
    speakWord,
    saveWordToVocab,
    saveVocabWord: saveWordToVocab,
    renderInteractiveWords,
    renderStableViText,
    getOrCreateOverlay,
    applyOverlayVisualStyle,
    clampOverlayLeftPct,
    syncDictCardFlipDirection,
    updateOverlayControlSafeZone,
    hideOverlay,
    openWordLookup,
    openSceneExplanation,
    triggerVisualSceneOCR,
    closeDictAndCoach,
    showSelectionBubble,
    hideSelectionBubble,
    showQuickTranslatePopup,
    PLAYER_WRAPPER_SELECTORS,
    isUnlaidOutVideoInRealDom,
    isDecorativeOrTinyVideo,
    getContainer,
    applySettingsToDOM
  };
})(typeof self !== "undefined" ? self : this);

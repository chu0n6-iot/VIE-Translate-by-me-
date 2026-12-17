/**
 * VIE-Translate — Translate Toad AI
 * utils/storage.js — Centralized chrome.storage and configuration manager
 */

(function (root) {
  "use strict";

  const FONT_FAMILY_MAP = {
    default: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    mono: '"JetBrains Mono", Consolas, "Courier New", monospace',
    rounded: '"Trebuchet MS", "Segoe UI", Verdana, sans-serif',
    impact: '"Arial Black", Impact, "Segoe UI", sans-serif',
    cinematic: '"Cinzel", "Palatino Linotype", "Book Antiqua", Georgia, serif',
    comic: '"Anime Ace BB", "Patrick Hand", "Comic Sans MS", "Segoe UI", cursive, sans-serif',
    handwritten: '"Patrick Hand", "Segoe Script", "Segoe UI", cursive, sans-serif'
  };

  const SUPPORTED_LANGUAGES = [
    { code: "vi", label: "🇻🇳 Tiếng Việt", name: "Tiếng Việt", sample: "Chào mừng các bạn quay lại! Hôm nay mình sẽ cho các bạn xem điều tuyệt vời." },
    { code: "en", label: "🇬🇧 Tiếng Anh (English)", name: "Tiếng Anh (English)", sample: "Welcome back! Today I will show you something amazing." },
    { code: "fr", label: "🇫🇷 Tiếng Pháp (Français)", name: "Tiếng Pháp (Français)", sample: "Bon retour ! Aujourd'hui, je vais vous montrer quelque chose d'incroyable." },
    { code: "ja", label: "🇯🇵 Tiếng Nhật (日本語)", name: "Tiếng Nhật (日本語)", sample: "ようこそ！今日は素晴らしいものをご紹介します。" },
    { code: "ko", label: "🇰🇷 Tiếng Hàn (한국어)", name: "Tiếng Hàn (한국어)", sample: "다시 오신 것을 환영합니다! 오늘은 놀라운 것을 보여드릴게요." },
    { code: "zh-CN", label: "🇨🇳 Tiếng Trung Giản thể (简体中文)", name: "Tiếng Trung Giản thể (简体中文)", sample: "欢迎回来！今天我将向你们展示一些很棒的东西。" },
    { code: "zh-TW", label: "🇹🇼 Tiếng Trung Phồn thể (繁體中文)", name: "Tiếng Trung Phồn thể (繁體中文)", sample: "歡迎回來！今天我將向大家展示一些很棒的東西。" },
    { code: "de", label: "🇩🇪 Tiếng Đức (Deutsch)", name: "Tiếng Đức (Deutsch)", sample: "Willkommen zurück! Heute zeige ich euch etwas Erstaunliches." },
    { code: "es", label: "🇪🇸 Tiếng Tây Ban Nha (Español)", name: "Tiếng Tây Ban Nha (Español)", sample: "¡Bienvenidos de nuevo! Hoy les mostraré algo increíble." },
    { code: "ru", label: "🇷🇺 Tiếng Nga (Русский)", name: "Tiếng Nga (Русский)", sample: "С возвращением! Сегодня я покажу вам кое-что удивительное." },
    { code: "th", label: "🇹🇭 Tiếng Thái (ไทย)", name: "Tiếng Thái (ไทย)", sample: "ยินดีต้อนรับกลับมา! วันนี้ฉันจะแสดงสิ่งที่น่าทึ่งให้คุณดู" },
    { code: "it", label: "🇮🇹 Tiếng Ý (Italiano)", name: "Tiếng Ý (Italiano)", sample: "Benvenuti! Oggi vi mostrerò qualcosa di straordinario." },
    { code: "pt", label: "🇵🇹 Tiếng Bồ Đào Nha (Português)", name: "Tiếng Bồ Đào Nha (Português)", sample: "Bem-vindos! Hoje vou mostrar algo incrível." },
    { code: "pt-BR", label: "🇧🇷 Tiếng Bồ Đào Nha Brazil", name: "Tiếng Bồ Đào Nha Brazil", sample: "Sejam bem-vindos! Hoje vou mostrar algo incrível." },
    { code: "nl", label: "🇳🇱 Tiếng Hà Lan (Nederlands)", name: "Tiếng Hà Lan (Nederlands)", sample: "Welkom terug! Vandaag laat ik jullie iets geweldigs zien." },
    { code: "ar", label: "🇸🇦 Tiếng Ả Rập (العربية)", name: "Tiếng Ả Rập (العربية)", sample: "مرحبًا بعودتكم! سأريكم اليوم شيئًا مذهلًا." },
    { code: "hi", label: "🇮🇳 Tiếng Hindi (हिन्दी)", name: "Tiếng Hindi (हिन्दी)", sample: "वापस स्वागत है! आज मैं आपको कुछ अद्भुत दिखाऊँगा।" },
    { code: "id", label: "🇮🇩 Tiếng Indonesia (Bahasa Indonesia)", name: "Tiếng Indonesia (Bahasa Indonesia)", sample: "Selamat datang kembali! Hari ini saya akan menunjukkan sesuatu yang menakjubkan." },
    { code: "tr", label: "🇹🇷 Tiếng Thổ Nhĩ Kỳ (Türkçe)", name: "Tiếng Thổ Nhĩ Kỳ (Türkçe)", sample: "Tekrar hoş geldiniz! Bugün size harika bir şey göstereceğim." },
    { code: "pl", label: "🇵🇱 Tiếng Ba Lan (Polski)", name: "Tiếng Ba Lan (Polski)", sample: "Witamy ponownie! Dziś pokażę wam coś niesamowitego." },
    { code: "uk", label: "🇺🇦 Tiếng Ukraina (Українська)", name: "Tiếng Ukraina (Українська)", sample: "З поверненням! Сьогодні я покажу вам дещо дивовижне." },
    { code: "sv", label: "🇸🇪 Tiếng Thụy Điển (Svenska)", name: "Tiếng Thụy Điển (Svenska)", sample: "Välkomna tillbaka! I dag ska jag visa er något fantastiskt." },
    { code: "da", label: "🇩🇰 Tiếng Đan Mạch (Dansk)", name: "Tiếng Đan Mạch (Dansk)", sample: "Velkommen tilbage! I dag vil jeg vise jer noget fantastisk." },
    { code: "no", label: "🇳🇴 Tiếng Na Uy (Norsk)", name: "Tiếng Na Uy (Norsk)", sample: "Velkommen tilbake! I dag skal jeg vise dere noe fantastisk." },
    { code: "el", label: "🇬🇷 Tiếng Hy Lạp (Ελληνικά)", name: "Tiếng Hy Lạp (Ελληνικά)", sample: "Καλώς ήρθατε ξανά! Σήμερα θα σας δείξω κάτι καταπληκτικό." },
    { code: "he", label: "🇮🇱 Tiếng Hebrew (עברית)", name: "Tiếng Hebrew (עברית)", sample: "ברוכים השבים! היום אראה לכם משהו מדהים." },
    { code: "ms", label: "🇲🇾 Tiếng Mã Lai (Bahasa Melayu)", name: "Tiếng Mã Lai (Bahasa Melayu)", sample: "Selamat kembali! Hari ini saya akan menunjukkan sesuatu yang menakjubkan." },
    { code: "fil", label: "🇵🇭 Tiếng Filipino", name: "Tiếng Filipino", sample: "Maligayang pagbabalik! May ipapakita ako sa inyo na kamangha-mangha." },
    { code: "bn", label: "🇧🇩 Tiếng Bengali (বাংলা)", name: "Tiếng Bengali (বাংলা)", sample: "স্বাগতম! আজ আমি আপনাদের অসাধারণ কিছু দেখাব।" }
  ];

  const LANGUAGE_NAMES = Object.fromEntries(SUPPORTED_LANGUAGES.map((l) => [l.code, l.name]));
  const LANGUAGE_SAMPLES = Object.fromEntries(SUPPORTED_LANGUAGES.map((l) => [l.code, l.sample]));

  const STYLE_INSTRUCTIONS = {
    natural: "Phong cách tự nhiên, đời thường, trôi chảy, đúng ngữ cảnh hội thoại. BẮT BUỘC liên kết mạch lạc câu trước với câu sau, dùng diễn đạt thuần Việt uyển chuyển, tuyệt đối không dịch ngang 1:1 từ-nối-từ máy móc.",
    cinema: "Phong cách phụ đề điện ảnh / Netflix chuyên nghiệp: câu từ cô đọng, súc tích, giàu cảm xúc và nhịp điệu, chuyển tải trọn vẹn mạch tư duy và thần thái nhân vật. Tuyệt đối không dịch thô ngữ pháp ngoại lai.",
    academic: "Phong cách học thuật & chuyên ngành: dịch chuẩn xác thuật ngữ khoa học, kỹ thuật, lập trình, y sinh, kinh tế; diễn đạt mạch lạc, liên kết lập luận chặt chẽ giữa các câu.",
    genz: "Phong cách trẻ trung, hài hước, năng động (GenZ / Vlog / Gaming): dùng từ ngữ tự nhiên, bắt trend hợp ngữ cảnh nhưng diễn đạt thuần Việt liền mạch, giữ chuẩn ý câu gốc.",
    literal: "Phong cách dịch đối chiếu song ngữ nhưng vẫn giữ câu cú tiếng Việt tự nhiên, không cụt lủn hay tối nghĩa.",
    unhinged: "PHONG CÁCH UNHINGED, LÁO XƯƠNG & CHÂM BIẾM FAMILY GUY (Brainrot Meme Edition 💀): Ngôn từ siêu láo xược, châm biếm đen tối (dark humor), bựa bẩn không kiêng nể, cà khịa cực gắt đúng phong cách Peter Griffin / Stewie trong Family Guy. Sử dụng triệt để từ lóng brainrot đỉnh nóc kịch trần (skibidi, rizz chúa, mewing, ohio, sigma, fanum tax, cook luôn, ảo tưởng, sủi luôn, gà mờ). Lồng ghép khéo léo các meme nổi tiếng (IShowSpeed sủa gâu gâu/quậy tanh bành, Khá Bảnh múa quạt/đạo lý giang hồ mạng, Charlie Kirk tranh luận/mặt giọt nước, Lapeace, Gigachad, Homelander). Phá vỡ bức tường thứ 4, châm chọc nhân vật chính, đối đáp đanh đá cay độc nhưng VẪN PHẢI bám sát tình tiết cốt truyện để người xem hiểu phim. Giữ độ láo xược và unhinged tối đa 100%!"
  };

  const PRONOUN_INSTRUCTIONS = {
    auto: "THỐNG NHẤT NHÂN XƯNG XUYÊN SUỐT: Chọn 1 cặp ngôi xưng phù hợp nhất với ngữ cảnh và GIỮ CỐ ĐỊNH XUYÊN SUỐT. Tuyệt đối KHÔNG nhảy ngôi xưng giữa các câu.",
    minh_ban: "NGÔI XƯNG CỐ ĐỊNH (Mình – Bạn / Các bạn): BẮT BUỘC dịch ngôi thứ nhất (I/me/my) là 'mình', số nhiều là 'chúng mình' / 'tụi mình', ngôi thứ hai (you) là 'bạn' / 'các bạn'.",
    toi_ban: "NGÔI XƯNG CỐ ĐỊNH (Tôi – Bạn / Các bạn): BẮT BUỘC dịch ngôi thứ nhất (I/me/my) là 'tôi', số nhiều là 'chúng tôi' / 'chúng ta', ngôi thứ hai (you) là 'bạn' / 'các bạn'.",
    anh_em: "NGÔI XƯNG CỐ ĐỊNH (Phim / Hội thoại Anh – Em / Cậu – Tớ): Dựa vào ngữ cảnh để xưng hô tự nhiên ('anh - em', 'chị - em', 'tớ - cậu') và KHÓA CỐ ĐỊNH cặp xưng hô đó."
  };

  const PERSONA_INSTRUCTIONS = {
    gaming_vlog: "VIBE: Gaming / Streamer / Vlog vui nhộn. Dịch tếu táo, dí dỏm, dùng tiếng lóng tự nhiên của giới trẻ Việt (ví dụ: 'ông bạn', 'toang', 'gank', 'out trình', 'bá đạo'), xưng hô thân mật, gần gũi, tràn đầy năng lượng.",
    science_tech: "VIBE: Khoa học / Công nghệ / Giáo dục (như TED, Veritasium, Kurzgesagt). Dịch chuẩn xác, gãy gọn, học thuật, dùng đúng thuật ngữ chuyên ngành (kỹ thuật, vật lý, toán, y sinh, AI), lập luận logic và câu văn mạch lạc.",
    drama_movie: "VIBE: Điện ảnh / Phim ảnh kịch tính. Dịch giàu cảm xúc, chuyển tải trọn vẹn thần thái và tâm lý nhân vật, lời đối đáp tự nhiên, cuốn hút như phụ đề rạp chiếu phim.",
    music_lyrics: "VIBE: Âm nhạc / Lời bài hát. Dịch giàu vần điệu, hình ảnh thơ ca, bay bổng, gieo vần hài hòa và giữ trọn hồn bài hát.",
    podcast_interview: "VIBE: Podcast / Phỏng vấn / Đàm thoại sâu. Dịch tự nhiên, ấm áp, nhã nhặn, đối đáp trôi chảy và xưng hô tôn trọng, chân thành."
  };

  const NEUTRAL_STYLE_INSTRUCTIONS = {
    natural: "Style: Natural, conversational, idiomatic, and context-accurate. Connect sentences smoothly and never translate word-for-word.",
    cinema: "Style: Professional cinema / Netflix subtitle style: concise, emotionally resonant, rhythmic, faithful to character voice and pacing.",
    academic: "Style: Academic & technical: accurate domain terminology in science, engineering, medicine, and economics with logical cohesion.",
    genz: "Style: Youthful, witty, energetic casual slang appropriate to the target language while preserving exact core meaning.",
    literal: "Style: Close bilingual reference style that remains grammatically natural and clear in the target language.",
    unhinged: "Style: Unhinged dark-humor, edgy satirical parody with sharp internet meme energy while staying true to the underlying plot."
  };

  const NEUTRAL_PERSONA_INSTRUCTIONS = {
    gaming_vlog: "VIBE: Gaming / Streamer / Vlog. Playful, energetic, colloquial banter with natural gamer slang.",
    science_tech: "VIBE: Science / Tech / Educational (TED, Veritasium, Kurzgesagt). Clear, concise, accurate technical terminology and logical flow.",
    drama_movie: "VIBE: Cinema / Drama. Expressive, emotionally nuanced dialogue matching character tone and tension.",
    music_lyrics: "VIBE: Music / Lyrics. Poetic imagery, lyrical rhythm, and emotional fidelity to the song.",
    podcast_interview: "VIBE: Podcast / Interview. Warm, conversational, thoughtful back-and-forth dialogue."
  };

  const DEFAULT_SETTINGS = {
    enabled: true,
    dualSub: true,
    provider: "gemini",
    ollamaBaseUrl: "http://localhost:11434",
    ollamaModel: "",
    openaiBaseUrl: "https://openrouter.ai/api/v1",
    openaiApiKey: "",
    openaiModel: "",
    whisperEnabled: false,
    whisperMode: "auto",
    whisperGpuUrl: "http://localhost:8000",
    whisperCpuUrl: "http://localhost:8001",
    whisperModel: "",
    whisperLang: "",
    apiKey: "",
    geminiApiKey: "",
    groqApiKey: "",
    backupKeys: "",
    model: "auto",
    detectedModel: "",
    availableModels: [],
    verifiedKey: "",
    fallbackToFree: true,
    targetLang: "vi",
    secondaryLang: "orig",
    translationStyle: "natural",
    pronounStyle: "auto",
    autoPersona: true,
    smartMergeCaptions: true,
    multiSpeakerSplit: true,
    filterNonSpeechSubtitles: true,
    customGlossary: [],
    subFont: "default",
    subSize: "100",
    subColor: "#fef08a",
    subSecondColor: "#e2e8f0",
    subBgStyle: "toad",
    subBgOpacity: "86",
    subTextStroke: "normal",
    subLineOrder: "orig_top",
    subTextAlign: "center",
    subBorderRadius: "10",
    subLineGap: "2",
    subBottomPos: "6",
    subLeftPos: "50",
    subBoxFit: "auto",
    subBoxPadding: "compact",
    customSubPos: false,
    overlayWidth: 72,
    overlayScale: 100,
    overlayBottom: 6,
    autoAudioNoCC: true,
    softenProfanity: true,
    hoverPauseDict: true,
    selectionTranslate: true,
    hotkeysEnabled: true,
    webpageBilingualMode: true,
    chatReplyLang: "en",
    mobileFloatingDock: true,
    sfxEnabled: true,
    autoCheckUpdates: true,
    autoApplyUpdates: true,
    savedVocab: [],
    learningLang: "all",
    toadStats: { xp: 0, streakDays: 0, lastStudyDate: "" }
  };

  const NON_SPEECH_DESC_BODY = [
    "(?:[a-z\\s-]{0,24}\\b)?music(?:\\s+(?:playing|continues|fades|starts|stops|ends|plays|swells))?",
    "instrumental(?:\\s+music)?",
    "bgm",
    "applause",
    "cheering",
    "cheers",
    "clapping",
    "ovation",
    "laughter",
    "laughing",
    "laughs",
    "chuckles?",
    "giggles?",
    "snickers?",
    "sighs?",
    "sighing",
    "gasps?",
    "gasping",
    "coughs?",
    "coughing",
    "clears\\s+throat",
    "groans?",
    "groaning",
    "grunts?",
    "panting",
    "heavy\\s+breathing",
    "breathing",
    "sniffs?",
    "sniffing",
    "snoring",
    "sobbing",
    "crying",
    "weeping",
    "screaming",
    "screams?",
    "shouting",
    "yelling",
    "whistles?",
    "whistling",
    "humming",
    "buzzing",
    "beeping",
    "beep",
    "bleep",
    "static",
    "silence",
    "inaudible",
    "indistinct(?:\\s+chatter)?",
    "unintelligible",
    "crosstalk",
    "speaking\\s+(?:in\\s+)?(?:a\\s+)?foreign\\s+language",
    "foreign\\s+language",
    "non-english",
    "background\\s+(?:noise|chatter|music|audio)",
    "sound\\s+effects?",
    "sfx",
    "crowd\\s+[a-z\\s]{2,24}",
    "audience\\s+[a-z\\s]{2,24}",
    "(?:bell|phone|alarm|doorbell)\\s+rings?(?:ing)?",
    "phone\\s+vibrating",
    "door\\s+(?:opens?|closes?|slams?|creaks?)",
    "footsteps?",
    "gunshots?",
    "explosion",
    "thunder",
    "wind\\s+blowing",
    "rain\\s+falling",
    "nhạc(?:\\s+nền|\\s+dạo|\\s+kết)?",
    "âm\\s+nhạc",
    "tiếng\\s+(?:nhạc|vỗ\\s+tay|cười|thở\\s+dài|ho|ồn|động|chuông|nước\\s+ngoài)",
    "vỗ\\s+tay",
    "im\\s+lặng",
    "không\\s+nghe\\s+rõ",
    "音楽|拍手|笑い(?:声)?|歓声|無音|ため息|咳|せき|効果音",
    "음악|배경음악|박수|웃음|환호|침묵|한숨|기침",
    "音乐|背景音乐|伴奏|掌声|笑声|欢呼|静音|叹气|咳嗽",
    "música|aplausos|risas|silencio",
    "musique|applaudissements|rires|silence",
    "musik|applaus|gelächter|stille",
    "музыка|аплодисменты|смех|тишина"
  ].join("|");

  const NON_SPEECH_BRACKET_RE = new RegExp(
    `(?:\\[|\\(|【|（)\\s*[♪♫♬♩♯*\\s]*(?:${NON_SPEECH_DESC_BODY})(?:\\s*[-–—:,;./&+]\\s*(?:${NON_SPEECH_DESC_BODY}))*[♪♫♬♩♯*\\s.,!…]*\\s*(?:\\]|\\)|】|）)`,
    "giu"
  );
  const NON_SPEECH_SYMBOL_BRACKET_RE = /[\[(【（]\s*[♪♫♬♩♯\s.,…!\-–—~*>|]+\s*[\])】）]/gu;
  const NON_SPEECH_ASTERISK_RE = new RegExp(`\\*\\s*(?:${NON_SPEECH_DESC_BODY})\\s*\\*`, "giu");

  function stripNonSpeechCaptionTags(rawText, enableFilter = true) {
    if (!rawText) return "";
    let s = String(rawText)
      .replace(/<[^>]+>/g, " ")
      .replace(/\{[^}]+\}/g, " ");
    if (enableFilter !== false) {
      s = s
        .replace(NON_SPEECH_SYMBOL_BRACKET_RE, " ")
        .replace(NON_SPEECH_BRACKET_RE, " ")
        .replace(NON_SPEECH_ASTERISK_RE, " ")
        .replace(/^\s*>>+\s*$/g, " ");
    }
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return "";
    // Chỉ giữ dòng phụ đề thực sự có chữ hoặc số (bỏ qua "...", "…", "---", "♪♪♪", ">>", "?!")
    if (enableFilter !== false && !/[\p{L}\p{N}]/u.test(s)) {
      return "";
    }
    return s;
  }

  function isNonSpeechCaptionNoise(rawText) {
    if (!rawText || !String(rawText).trim()) return true;
    return stripNonSpeechCaptionTags(rawText, true) === "";
  }

  function formatMultiSpeakerDialogue(rawText, enableSplit = true, filterNonSpeech = true) {
    if (!rawText) return "";
    const text = stripNonSpeechCaptionTags(rawText, filterNonSpeech);
    if (!text) return "";

    if (enableSplit === false) {
      return text.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
    }

    // 1. YouTube / Broadcast CC chevrons: ">>" or ">>>"
    if (/>>+/.test(text)) {
      const parts = text
        .split(/>>+/)
        .map((p) => stripNonSpeechCaptionTags(p, filterNonSpeech).replace(/^[-–—]\s*/, "").trim())
        .filter(Boolean);
      if (parts.length >= 2) {
        return parts.map((p) => `- ${p}`).join("\n");
      }
      if (parts.length === 1 && /^>>+/.test(text)) {
        return parts[0];
      }
      if (!parts.length) return "";
    }

    // 2. Already has linebreaks:
    if (text.includes("\n")) {
      const lines = text
        .split("\n")
        .map((l) => l.replace(/[^\S\r\n]+/g, " ").trim())
        .filter(Boolean);
      if (lines.length >= 2) {
        const hasDash = lines.some((l) => l.startsWith("-") || l.startsWith("–") || l.startsWith("—"));
        // Chỉ coi là 2 người nói khi có gạch đầu dòng; CC YouTube thường tự ngắt 1 câu thành 2 dòng
        if (hasDash) {
          return lines
            .map((l) => `- ${l.replace(/^[-–—]\s*/, "").trim()}`)
            .join("\n");
        }
      }
    }

    // 3. Multi-turn dialogue on single line separated after sentence punctuation by " - " / " – " / " — "
    const dashParts = text.split(/(?<=[.?!…”"'])\s+[-–—]\s+/)
      .map((p) => p.replace(/^[-–—]\s*/, "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (dashParts.length >= 2) {
      return dashParts.map((p) => `- ${p}`).join("\n");
    }

    // 4. Bracketed speakers like "[John] Hello! [Mary] Hi!" or "John: Hello! Mary: Hi!"
    const speakerTagMatch = text.match(
      /^(?:\[([^\]]+)\]|([A-Z][a-zA-Z0-9_\s]{1,12}):)\s*([^\[]+?)\s+(?:\[([^\]]+)\]|([A-Z][a-zA-Z0-9_\s]{1,12}):)\s*(.+)$/
    );
    if (speakerTagMatch) {
      const spk1 = speakerTagMatch[1] || speakerTagMatch[2] || "";
      const txt1 = (speakerTagMatch[3] || "").trim();
      const spk2 = speakerTagMatch[4] || speakerTagMatch[5] || "";
      const txt2 = (speakerTagMatch[6] || "").trim();
      if (txt1 && txt2) {
        return `- ${spk1 ? `${spk1}: ` : ""}${txt1}\n- ${spk2 ? `${spk2}: ` : ""}${txt2}`;
      }
    }

    return text.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
  }

  function isMultiSpeakerDialogue(text) {
    if (!text || typeof text !== "string") return false;
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    return lines.length >= 2 && lines.some((l) => l.startsWith("-") || l.startsWith("–") || l.startsWith("—"));
  }

  function stripAiThinkingAndFences(raw) {
    if (!raw) return "";
    return String(raw)
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/<think>[\s\S]*$/gi, "")
      .replace(/```[a-zA-Z0-9_-]*\s*\n?/g, "")
      .replace(/```/g, "")
      .trim();
  }

  function cleanTranslatedOutput(rawText) {
    if (!rawText) return "";
    let s = stripAiThinkingAndFences(rawText)
      .replace(/<\/?(?:translate_now|context_next|current_line)>/gi, "")
      .replace(/^\s*(?:\[\[|［［)\s*#?\d+\s*(?:\]\]|］］)\s*/, "")
      .replace(/\[(?:Upcoming next line|Next line for context|Context Only[^\]]*|Multi-speaker dialogue[^\]]*|Dòng tiếp theo[^\]]*)\]\s*/gi, "")
      .replace(/^(?:Current line|Translated line|Bản dịch|Dịch)\s*:\s*/i, "")
      .trim();

    // Bóc dấu ngoặc kép thừa ở 2 đầu nếu câu không phải lời trích dẫn nhiều dòng
    if (!s.includes("\n") && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("“") && s.endsWith("”")))) {
      s = s.slice(1, -1).trim();
    }
    return s;
  }

  function parseBatchTranslations(rawOutput, expectedCount = 0) {
    const clean = stripAiThinkingAndFences(rawOutput);
    if (!clean) return [];

    const extractByMatches = (regex) => {
      const rawMatches = [...clean.matchAll(regex)];
      const matches = expectedCount > 0
        ? rawMatches.filter((m) => {
            const n = parseInt(m[1] || m[2], 10);
            return n >= 1 && n <= expectedCount;
          })
        : rawMatches;
      if (!matches.length) return null;

      const indexed = new Array(expectedCount || matches.length).fill("");
      for (let i = 0; i < matches.length; i++) {
        const num = parseInt(matches[i][1] || matches[i][2], 10);
        const startPos = matches[i].index + matches[i][0].length;
        const endPos = i + 1 < matches.length ? matches[i + 1].index : clean.length;
        const body = cleanTranslatedOutput(clean.slice(startPos, endPos));
        if (num >= 1 && (!expectedCount || num <= expectedCount)) {
          indexed[num - 1] = body;
        } else if (i < indexed.length && !indexed[i]) {
          indexed[i] = body;
        }
      }
      return indexed.some(Boolean) ? indexed : null;
    };

    // Priority 1: [[1]] / ［［1］］ bracketed batch delimiters
    const bracketParsed = extractByMatches(/(?:^|\n)\s*(?:\[\[|［［)\s*#?(\d+)\s*(?:\]\]|］］)[\.\):-]?\s*/g);
    if (bracketParsed) return bracketParsed;

    // Priority 2: Classic numbered markers (1. / 1) / [1] / #1:); preserve 8:30 or 9-10 at line start
    const classicParsed = extractByMatches(/(?:^|\n)\s*(?:\[\s*#?(\d+)\s*\][\.\)\]:-]?\s*|#?(\d+)[\.\)\]:](?:\s+|$))/g);
    if (classicParsed) return classicParsed;

    return clean
      .split("\n")
      .map((l) => cleanTranslatedOutput(l.replace(/^\d+[\.\)\]:]\s+/, "")))
      .filter(Boolean);
  }

  function getGlossaryHash(glossary) {
    if (!Array.isArray(glossary) || !glossary.length) return "0";
    const normalized = glossary
      .filter((g) => g && g.src && g.target && g.enabled !== false && g.src.trim() && g.target.trim())
      .map((g) => `${g.src.trim().toLowerCase()}=>${g.target.trim()}`)
      .sort();
    if (!normalized.length) return "0";
    let hash = 0x811c9dc5;
    const str = normalized.join("|");
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
  }

  function filterRelevantGlossary(glossary, corpusText = "", maxFallback = 15) {
    if (!Array.isArray(glossary) || !glossary.length) return [];
    const active = glossary
      .filter((g) => g && g.src && g.target && g.enabled !== false && g.src.trim() && g.target.trim())
      .map((g) => ({ src: g.src.trim(), target: g.target.trim() }))
      .sort((a, b) => b.src.length - a.src.length);
    if (!active.length) return [];

    const lowerCorpus = String(corpusText || "").toLowerCase();
    const matched = [];
    const unmatched = [];
    for (const item of active) {
      if (lowerCorpus && lowerCorpus.includes(item.src.toLowerCase())) {
        matched.push(item);
      } else {
        unmatched.push(item);
      }
    }
    if (active.length <= maxFallback) {
      return [...matched, ...unmatched].slice(0, maxFallback);
    }
    return matched;
  }

  function buildTranslationPrompts({
    text = "",
    texts = null,
    nextText = "",
    videoTitle = "",
    videoPersona = "",
    glossary = [],
    targetLang = "vi",
    translationStyle = "natural",
    pronounStyle = "auto",
    lockedPronounPair = "",
    softenProfanity = true,
    multiSpeakerSplit = true,
    isLocal = false
  } = {}) {
    const isBatch = Array.isArray(texts) && texts.length > 0;
    const langCode = targetLang || "vi";
    const langName = LANGUAGE_NAMES[langCode] || langCode;
    const isVi = langCode === "vi";

    const corpus = isBatch ? texts.join("\n") : [text, nextText].filter(Boolean).join("\n");
    const relevantGlossary = filterRelevantGlossary(glossary, corpus, 15);

    // Optimized lean prompt for Local AI (Ollama / LM Studio) to minimize prefill latency
    if (isLocal) {
      const localSys = [
        `You are a fast, natural subtitle localizer. Target language: ${langName} (${langCode}).`,
        videoTitle ? `VIDEO: "${videoTitle}".` : "",
        "Translate by contextual meaning accurately, naturally and concisely. Avoid literal word-for-word translation.",
        multiSpeakerSplit !== false
          ? "MULTI-SPEAKER: If cue has 2+ speakers ('- ', '>>'), place EACH on a separate line starting with '- '."
          : "",
        isVi && pronounStyle === "minh_ban" ? "Ngôi xưng: thứ nhất là 'mình', thứ hai là 'bạn/các bạn'." : "",
        isVi && pronounStyle === "toi_ban" ? "Ngôi xưng: thứ nhất là 'tôi', thứ hai là 'bạn/các bạn'." : "",
        relevantGlossary.length > 0
          ? `GLOSSARY: ${relevantGlossary.map((g) => `"${g.src}"="${g.target}"`).join(", ")}.`
          : "",
        isBatch
          ? "Return lines tagged with exact markers [[1]], [[2]], ... up to [[" + texts.length + "]]. Output ONLY translated subtitles, no notes."
          : "Translate ONLY <translate_now> (use <context_next> only as lookahead context). Output ONLY the translated subtitle text without XML tags, notes, or explanations."
      ].filter(Boolean).join(" ");

      return {
        systemPrompt: localSys,
        userPrompt: isBatch
          ? texts.map((t, i) => `[[${i + 1}]] ${t}`).join("\n")
          : nextText ? `<context_next>${nextText.trim()}</context_next>\n<translate_now>${text}</translate_now>` : text,
        isBatch
      };
    }

    const sysParts = [
      `You are an elite bilingual subtitle localizer. Target language: ${langName} (${langCode}).`,
      videoTitle ? `VIDEO CONTEXT: "${videoTitle}".` : "",
      "SUBTITLE LOCALIZATION QUALITY:",
      "- Translate by contextual meaning, idioms, phrasal verbs, slang, and domain terms natively into the target language — NEVER translate word-for-word.",
      "- CANON & FACTUAL FIDELITY: Stay strictly faithful to the original script, character voice, names, techniques, and lore of the work (especially anime, manga, movies, games). NEVER invent extra jokes/lines not in the source, NEVER drop clauses, and NEVER mistranslate proper nouns or Katakana names literally.",
      "- Use prior conversation history and lookahead cues to keep flow cohesive, resolve ambiguous pronouns (it, that, they) and omitted subjects (Japanese/Korean/Chinese), and keep subtitle phrasing concise for comfortable reading speed.",
      "- SPLIT-CLAUSE ALIGNMENT: When one sentence spans consecutive cues, translate only the current segment seamlessly without duplicating or stealing content from adjacent cues."
    ];

    if (multiSpeakerSplit !== false) {
      sysParts.push(
        "MULTI-SPEAKER DIALOGUE: If a cue has 2+ speakers (indicated by '- ', '>>', character names, or back-and-forth exchanges), place EACH speaker on a separate line starting with '- ' and NEVER merge different speakers onto one line."
      );
    }

    if (isVi) {
      sysParts.push(
        "- Với hội thoại nối tiếp hoặc vế rút gọn, dùng liên từ tiếng Việt tự nhiên ('Nhưng rồi', 'Thế là', 'Hóa ra', 'Chẳng ngờ', 'Dẫu vậy...').",
        "- Với video ca nhạc/lyrics: dịch giàu vần điệu, hình ảnh thơ ca, giữ trọn hồn bài hát.",
        videoPersona && PERSONA_INSTRUCTIONS[videoPersona] ? PERSONA_INSTRUCTIONS[videoPersona] : "",
        STYLE_INSTRUCTIONS[translationStyle] || STYLE_INSTRUCTIONS.natural,
        PRONOUN_INSTRUCTIONS[pronounStyle] || PRONOUN_INSTRUCTIONS.auto,
        lockedPronounPair ? `LOCKED PRONOUN: ${lockedPronounPair}.` : ""
      );
    } else {
      sysParts.push(
        "- For music/lyrics, preserve poetic rhythm, imagery, and emotional tone.",
        videoPersona && NEUTRAL_PERSONA_INSTRUCTIONS[videoPersona] ? NEUTRAL_PERSONA_INSTRUCTIONS[videoPersona] : "",
        NEUTRAL_STYLE_INSTRUCTIONS[translationStyle] || NEUTRAL_STYLE_INSTRUCTIONS.natural,
        "REGISTER CONSISTENCY: Choose a natural, context-appropriate tone/formality for the target language and keep pronouns/register consistent across lines."
      );
    }

    if (relevantGlossary.length > 0) {
      sysParts.push(
        `STRICT GLOSSARY ENFORCEMENT: You MUST translate the following terms exactly as mapped without exception: ${relevantGlossary
          .map((g) => `"${g.src}" => "${g.target}"`)
          .join(", ")}.`
      );
    }

    sysParts.push(
      softenProfanity !== false
        ? "FAMILY-FRIENDLY: Soften severe profanities/vulgar insults into mild natural expressions in the target language. NEVER refuse or stop translating."
        : "UNCENSORED: Faithfully translate colloquial expressions and slang without censoring."
    );

    if (isBatch) {
      sysParts.push(
        "BATCH OUTPUT CONTRACT: Translate EVERY item in order and return ONLY lines tagged with exact markers [[1]], [[2]], ... up to [[" +
          texts.length +
          "]]. Preserve '- ' speaker lines inside multi-speaker items. Do NOT merge items, skip numbers, or output notes/thinking."
      );
    } else {
      sysParts.push(
        "OUTPUT CONTRACT: If <context_next> is provided, use it ONLY as lookahead context for grammar/pronouns — NEVER translate <context_next>. Translate ONLY <translate_now> and output ONLY the translated subtitle text without XML tags, notes, quotes, or thinking."
      );
    }

    const systemPrompt = sysParts.filter(Boolean).join(" ");

    let userPrompt = "";
    if (isBatch) {
      userPrompt =
        `Translate each [[N]] subtitle cue below in continuous context. Keep exact [[N]] markers:\n` +
        texts.map((t, i) => `[[${i + 1}]] ${t}`).join("\n");
    } else {
      const corePrompt =
        nextText && nextText.trim()
          ? `<context_next>${nextText.trim()}</context_next>\n<translate_now>${text}</translate_now>`
          : text;
      const isMulti = multiSpeakerSplit !== false && (isMultiSpeakerDialogue(text) || text.includes("\n-"));
      userPrompt = isMulti
        ? `[Multi-speaker dialogue. Keep each speaker on separate line with '- ']:\n${corePrompt}`
        : corePrompt;
    }

    return { systemPrompt, userPrompt, isBatch };
  }

  const CANON_SERIES_GLOSSARIES = [
    {
      id: "one_piece",
      match: /one[\s_-]*piece|ワンピース|vua\s*hải\s*tặc/i,
      terms: [
        ["ルフィ", "Luffy"], ["ゾロ", "Zoro"], ["ナミ", "Nami"], ["ウソップ", "Usopp"],
        ["サンジ", "Sanji"], ["チョッパー", "Chopper"], ["ロビン", "Robin"], ["フランキー", "Franky"],
        ["ブルック", "Brook"], ["ジンベエ", "Jinbe"], ["シャンクス", "Shanks"], ["ロキ", "Loki"],
        ["エルバフ", "Elbaf"], ["イム", "Imu"], ["ニカ", "Nika"], ["サボ", "Sabo"],
        ["黒ひげ", "Râu Đen"], ["白ひげ", "Râu Trắng"], ["麦わら", "Mũ Rơm"],
        ["海賊王", "Vua Hải Tặc"], ["四皇", "Tứ Hoàng"], ["七武海", "Thất Vũ Hải"],
        ["五老星", "Ngũ Lão Tinh"], ["天竜人", "Thiên Long Nhân"], ["神の騎士団", "Hiệp Sĩ Thánh Chiến"],
        ["海軍", "Hải Quân"], ["世界政府", "Chính Quyền Thế Giới"], ["革命軍", "Quân Cách Mạng"],
        ["悪魔の実", "Trái Ác Quỷ"], ["覇気", "Haki"], ["覇王色", "Haki Bá Vương"],
        ["見聞色", "Haki Quan Sát"], ["武装色", "Haki Vũ Trang"], ["巨人族", "Tộc Người Khổng Lồ"],
        ["ゴムゴム", "Gomu Gomu"], ["ギア5", "Gear 5"], ["ポーネグリフ", "Poneglyph"]
      ]
    },
    {
      id: "naruto",
      match: /naruto|boruto|ナルト|ボルト/i,
      terms: [
        ["ナルト", "Naruto"], ["サスケ", "Sasuke"], ["サクラ", "Sakura"], ["カカシ", "Kakashi"],
        ["ボルト", "Boruto"], ["カワキ", "Kawaki"], ["木ノ葉", "Làng Lá"], ["火影", "Hokage"],
        ["チャクラ", "Chakra"], ["写輪眼", "Sharingan"], ["輪廻眼", "Rinnegan"], ["螺旋丸", "Rasengan"],
        ["忍術", "Nhẫn Thuật"], ["暁", "Akatsuki"], ["尾獣", "Vĩ Thú"]
      ]
    },
    {
      id: "jujutsu_kaisen",
      match: /jujutsu[\s_-]*kaisen|呪術廻戦|chú\s*thuật\s*hồi\s*chiến/i,
      terms: [
        ["虎杖", "Itadori"], ["五条", "Gojo"], ["宿儺", "Sukuna"], ["伏黒", "Fushiguro"],
        ["釘崎", "Kugisaki"], ["乙骨", "Okkotsu"], ["領域展開", "Lãnh Địa Triển Khai"],
        ["呪力", "Chú Lực"], ["術式", "Thuật Thức"], ["特級", "Đặc Cấp"], ["反転術式", "Phản Chuyển Thuật Thức"]
      ]
    },
    {
      id: "kimetsu",
      match: /kimetsu|demon[\s_-]*slayer|鬼滅の刃|thanh\s*gươm\s*diệt\s*quỷ/i,
      terms: [
        ["炭治郎", "Tanjiro"], ["禰豆子", "Nezuko"], ["善逸", "Zenitsu"], ["伊之助", "Inosuke"],
        ["無惨", "Muzan"], ["鬼殺隊", "Sát Quỷ Đội"], ["柱", "Trụ Cột"], ["上弦", "Thượng Huyền"],
        ["呼吸", "Hơi Thở"], ["血鬼術", "Huyết Quỷ Thuật"]
      ]
    },
    {
      id: "dragon_ball",
      match: /dragon[\s_-]*ball|ドラゴンボール|ngọc\s*rồng/i,
      terms: [
        ["悟空", "Goku"], ["ベジータ", "Vegeta"], ["悟飯", "Gohan"], ["ピッコロ", "Piccolo"],
        ["フリーザ", "Frieza"], ["サイヤ人", "Người Saiyan"], ["超サイヤ人", "Siêu Saiyan"],
        ["身勝手の極意", "Bản Năng Vô Cực"], ["かめはめ波", "Kamehameha"]
      ]
    },
    {
      id: "bleach",
      match: /bleach|ブリーチ/i,
      terms: [
        ["一護", "Ichigo"], ["ルキア", "Rukia"], ["藍染", "Aizen"], ["死神", "Thần Chết"],
        ["卍解", "Bankai"], ["始解", "Shikai"], ["斬魄刀", "Trảm Phách Đao"], ["滅却師", "Quincy"], ["虚", "Hollow"]
      ]
    },
    {
      id: "chainsaw_man",
      match: /chainsaw[\s_-]*man|チェンソーマン/i,
      terms: [
        ["デンジ", "Denji"], ["マキマ", "Makima"], ["パワー", "Power"], ["アサ", "Asa"],
        ["ヨル", "Yoru"], ["ポチタ", "Pochita"], ["公安", "Cục An Ninh"], ["悪魔", "Quỷ"]
      ]
    },
    {
      id: "attack_on_titan",
      match: /attack[\s_-]*on[\s_-]*titan|shingeki|進撃の巨人/i,
      terms: [
        ["エレン", "Eren"], ["ミカサ", "Mikasa"], ["アルミン", "Armin"], ["リヴァイ", "Levi"],
        ["調査兵団", "Trinh Sát Đoàn"], ["巨人", "Titan"], ["地鳴らし", "Rung Chấn"]
      ]
    },
    {
      id: "hunter_x_hunter",
      match: /hunter[\s_-]*x[\s_-]*hunter|ハンター×ハンター|ハンターハンター/i,
      terms: [
        ["ゴン", "Gon"], ["キルア", "Killua"], ["クラピカ", "Kurapika"], ["レオリオ", "Leorio"],
        ["ヒソカ", "Hisoka"], ["クロロ", "Chrollo"], ["幻影旅団", "Băng Nhện"], ["念能力", "Niệm Lực"]
      ]
    },
    {
      id: "conan",
      match: /detective[\s_-]*conan|meitantei[\s_-]*conan|名探偵コナン|thám\s*tử\s*lừng\s*danh\s*conan/i,
      terms: [
        ["コナン", "Conan"], ["新一", "Shinichi"], ["蘭", "Ran"], ["灰原", "Haibara"],
        ["毛利", "Mori"], ["赤井", "Akai"], ["安室", "Amuro"], ["黒の組織", "Tổ Chức Áo Đen"]
      ]
    },
    {
      id: "solo_leveling",
      match: /solo[\s_-]*leveling|나\s*혼자만\s*레벨업|tôi\s*thăng\s*cấp\s*một\s*mình/i,
      terms: [
        ["성진우", "Sung Jin-Woo"], ["그림자 군주", "Hoàng Đế Bóng Tối"], ["헌터", "Thợ Săn"], ["게이트", "Cổng"], ["던전", "Hầm Ngục"]
      ]
    },
    {
      id: "frieren",
      match: /frieren|フリーレン/i,
      terms: [
        ["フリーレン", "Frieren"], ["フェルン", "Fern"], ["シュタルク", "Stark"], ["ヒンメル", "Himmel"], ["魔族", "Ma Tộc"]
      ]
    },
    {
      id: "dandadan",
      match: /dandadan|ダンダダン/i,
      terms: [
        ["モモ", "Momo"], ["オカルン", "Okarun"], ["ターボババア", "Bà Già Turbo"], ["星子", "Seiko"], ["アイラ", "Aira"], ["ジジ", "Jiji"]
      ]
    },
    {
      id: "sakamoto_days",
      match: /sakamoto[\s_-]*days|サカモトデイズ/i,
      terms: [
        ["坂本", "Sakamoto"], ["シン", "Shin"], ["南雲", "Nagumo"], ["殺連", "Sát Liên"], ["ORDER", "ORDER"]
      ]
    },
    {
      id: "blue_lock",
      match: /blue[\s_-]*lock|ブルーロック/i,
      terms: [
        ["潔", "Isagi"], ["蜂楽", "Bachira"], ["凛", "Rin"], ["凪", "Nagi"], ["絵心", "Ego"], ["ブルーロック", "Blue Lock"]
      ]
    }
  ];

  function detectCanonicalMangaGlossary(seriesHint = "") {
    const clean = String(seriesHint || "").trim();
    if (!clean) return [];
    for (const entry of CANON_SERIES_GLOSSARIES) {
      if (entry.match.test(clean)) {
        return entry.terms.map(([src, target]) => ({ src, target, enabled: true, canon: true }));
      }
    }
    return [];
  }

  function buildMangaOcrPrompt({
    targetLang = "vi",
    seriesTitle = "",
    chapterLabel = "",
    pageTitle = "",
    previousLines = [],
    glossary = [],
    translationStyle = "natural",
    pronounStyle = "auto",
    seriesPronouns = "",
    compact = false
  } = {}) {
    const langCode = targetLang || "vi";
    const langName = LANGUAGE_NAMES[langCode] || langCode;
    const isVi = langCode === "vi";
    const workLabel = [String(seriesTitle || "").trim(), String(chapterLabel || "").trim()]
      .filter(Boolean)
      .join(" — ") || String(pageTitle || "").trim();

    const activeGlossary = Array.isArray(glossary)
      ? glossary.filter((g) => g && g.enabled !== false && g.src && g.target).slice(0, compact ? 22 : 36)
      : [];
    const glossaryHint = activeGlossary.length
      ? `\nMANDATORY CANON GLOSSARY (MUST apply exact names/terms):\n${activeGlossary.map((g) => `"${g.src}" => "${g.target}"`).join(", ")}`
      : "";
    const prevList = Array.isArray(previousLines)
      ? previousLines.map((x) => String(x || "").trim()).filter(Boolean).slice(-(compact ? 6 : 10))
      : [];
    const prevHint = prevList.length
      ? `\nRECENT DIALOGUE CONTINUITY (keep pronouns, character voice & plot consistent):\n${prevList.map((line, idx) => `${idx + 1}. ${line}`).join("\n")}`
      : "";
    const effectivePronoun = String(seriesPronouns || "").trim() || pronounStyle || "auto";
    const seriesPronounHint = String(seriesPronouns || "").trim()
      ? `\nSERIES PRONOUN LOCK (enforce strictly): ${String(seriesPronouns).trim()}`
      : "";
    const workHint = workLabel
      ? `\nWORK / SERIES CONTEXT: "${workLabel}" — Use official/canonical lore, character names, attack/technique names, places, factions, and character speech patterns of this exact series!`
      : "";

    const viCanonRule = isVi
      ? "Use accurate official Vietnamese manga terminology (chuẩn nguyên tác / Kim Đồng / NXB Trẻ / bản dịch chuẩn của bộ truyện). Match each character's canon personality, age, rank, and pronouns (VD: tao-mày, tôi-cậu, ta-ngươi, huynh-đệ, anh-em). Translate Japanese/Korean SFX into punchy Vietnamese onomatopoeia (VD: RẦM!, ĐÙNG!, XOẸT!, VÙ!, GẦM..., THÌNH THỊCH) — NEVER leave raw untranslated kana SFX."
      : `Use accurate official ${langName} terminology, character voice, and punchy localized SFX.`;

    return `You are a master Manga / Manhwa / Webtoon / Comic OCR & Canon Localization Editor (${langName}).${workHint}
Inspect this comic page carefully and detect EVERY readable speech bubble, thought bubble, narration caption box, and prominent SFX.
Return ONLY valid JSON (no markdown fences, no commentary):
{"language":"ja|ko|zh-CN|zh-TW|en|es|other","readingOrder":"rtl|ltr","regions":[{"x":0,"y":0,"w":100,"h":100,"text":"exact recovered original text","translation":"faithful natural concise ${langName} translation","confidence":0.95,"type":"dialogue|thought|sfx|narration","font":"normal|italic|bold|brush","kind":"bubble|caption|sfx","bgTone":"light|dark|transparent","shape":"oval|rect|cloud|spiky|open"}]}

STRICT OCR & CANON FAITHFULNESS RULES:
1. EXACT BOXES: (x, y, w, h) MUST be exact percentages (0-100) tightly covering the interior text area of each bubble/box without overlapping black panel borders. Merge multi-column/multi-line text inside ONE bubble into ONE single region.
2. VERTICAL & FURIGANA PRECISION: Read Japanese/Chinese vertical columns (tategaki) strictly right-to-left, top-to-bottom. Use tiny furigana (ruby kana) ONLY to disambiguate kanji/ateji readings (especially technique names & proper nouns) — NEVER duplicate furigana into "text" or "translation". Ignore tiny page numbers, watermarks, and scanlation credits.
3. READING ORDER: Sort "regions" in true panel/comic reading order ("rtl" right-to-left top-to-bottom for Japanese/Chinese manga; "ltr" left-to-right top-to-bottom for Manhwa/Webtoon/Western comics).
4. FAITHFUL TO ORIGINAL (ĐÚNG NGUYÊN TÁC): Translate EVERY bubble completely and accurately according to the original script and visual scene. NEVER invent jokes, slang, or plot details not in the raw text; NEVER omit clauses or soften dramatic/canon statements. NEVER translate proper names or Katakana names literally — always use official Romanized/canon spelling (e.g., ルフィ -> Luffy, エルバフ -> Elbaf, ロキ -> Loki).
5. CANON VOICE & FIT: ${viCanonRule} Keep dialogue crisp, expressive, and short enough to fit neatly inside each bubble (style=${translationStyle}, pronoun=${effectivePronoun}).
6. BACKGROUND TONE: "dark" for white-on-black/inverted bubbles, "light" for black-on-white bubbles, "transparent" for floating SFX over art.${seriesPronounHint}${prevHint}${glossaryHint}`;
  }

  function buildMangaRefinePrompt({
    targetLang = "vi",
    seriesTitle = "",
    chapterLabel = "",
    pageTitle = "",
    regions = [],
    previousLines = [],
    glossary = [],
    translationStyle = "natural",
    pronounStyle = "auto",
    seriesPronouns = ""
  } = {}) {
    const langCode = targetLang || "vi";
    const langName = LANGUAGE_NAMES[langCode] || langCode;
    const workLabel = [String(seriesTitle || "").trim(), String(chapterLabel || "").trim()]
      .filter(Boolean)
      .join(" — ") || String(pageTitle || "").trim();
    const regionInput = (regions || []).map((r, i) => ({
      index: i,
      type: r.type || r.kind || "dialogue",
      text: r.text || "",
      draftTranslation: r.translation || ""
    }));
    const glossaryText = (glossary || [])
      .filter((g) => g && g.enabled !== false && g.src && g.target)
      .slice(0, 36)
      .map((g) => `"${g.src}" => "${g.target}"`)
      .join("\n");
    const effectivePronoun = String(seriesPronouns || "").trim() || pronounStyle || "auto";
    const seriesPronounRule = String(seriesPronouns || "").trim()
      ? `\n- BẮT BUỘC giữ cố định xưng hô của bộ truyện này: "${String(seriesPronouns).trim()}"`
      : "";
    const prevList = Array.isArray(previousLines)
      ? previousLines.map((x) => String(x || "").trim()).filter(Boolean).slice(-10)
      : [];

    return `Bạn là biên tập viên truyện tranh (Manga/Manhwa/Comic) chuyên nghiệp, am hiểu sâu nguyên tác.
${workLabel ? `Tác phẩm hiện tại: "${workLabel}".` : ""}
Nhiệm vụ: kiểm tra trực tiếp trên ảnh trang truyện, phục hồi chữ gốc chính xác và dịch/hiệu đính toàn bộ lời thoại sang ${langName} (${langCode}) thật SÁT NGUYÊN TÁC và TỰ NHIÊN.

QUY TẮC CHẤT LƯỢNG & ĐÚNG NGUYÊN TÁC:
- Quan sát trực tiếp nét mặt, hành động, giới tính, cấp bậc và bối cảnh nhân vật trong từng khung tranh.
- Đọc chính xác chữ dọc (tategaki) từ phải sang trái; dùng furigana để phân biệt cách đọc/tên chiêu thức (ateji), KHÔNG lặp furigana thành chữ thừa.
- SÁT NGUYÊN TÁC 100%: TUYỆT ĐỐI không bịa thêm câu đùa/chi tiết ngoài bản gốc, không bỏ sót vế câu, không dịch nghĩa đen tên riêng/Katakana (giữ đúng tên nhân vật, địa danh, tổ chức, chiêu thức chuẩn canon của bộ truyện).
- Xưng hô chuẩn tính cách nhân vật & nhất quán xuyên suốt trang (tao-mày, tôi-cậu, ta-ngươi, anh-em, huynh-đệ...); giữ sắc thái mạnh/nghiêm túc/hài hước đúng như gốc.${seriesPronounRule}
- Lời thoại NGẮN GỌN, SÚC TÍCH để vừa khít trong bong bóng thoại.
- SFX (hiệu ứng âm thanh): dịch thành từ tượng thanh tiếng Việt ngắn gọn giàu lực (VD: RẦM!, ĐÙNG!, XOẸT!, VÙ!, GẦM..., THÌNH THỊCH).
- Ngữ cảnh thoại liền trước (nối mạch & giữ xưng hô):
${prevList.length ? prevList.map((x, i) => `${i + 1}. ${x}`).join("\n") : "(Chưa có)"}
- Từ điển & Thuật ngữ nguyên tác bắt buộc (Glossary):
${glossaryText || "(Không có)"}
- Phong cách dịch: ${translationStyle} | Kiểu xưng hô: ${effectivePronoun}

OCR/regions đầu vào:
${JSON.stringify(regionInput)}

Trả về DUY NHẤT JSON hợp lệ (không markdown):
{"regions":[{"index":0,"text":"bản dịch sát nguyên tác, tự nhiên, ngắn gọn","type":"dialogue|thought|sfx|narration","font":"normal|italic|bold|brush"}]}`;
  }

  let _cachedSettings = null;
  let _settingsPromise = null;
  let _cacheListenerAttached = false;

  function ensureCacheListener() {
    if (_cacheListenerAttached) return;
    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
      _cacheListenerAttached = true;
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && _cachedSettings) {
          for (const [k, c] of Object.entries(changes)) {
            _cachedSettings[k] = c.newValue;
          }
        }
      });
    }
  }
  ensureCacheListener();

  const LANG_BCP47_MAP = {
    vi: "vi-VN",
    en: "en-US",
    fr: "fr-FR",
    ja: "ja-JP",
    ko: "ko-KR",
    "zh-CN": "zh-CN",
    "zh-TW": "zh-TW",
    de: "de-DE",
    es: "es-ES",
    ru: "ru-RU",
    th: "th-TH",
    it: "it-IT",
    pt: "pt-PT",
    "pt-BR": "pt-BR",
    nl: "nl-NL",
    ar: "ar-SA",
    hi: "hi-IN",
    id: "id-ID",
    tr: "tr-TR",
    pl: "pl-PL",
    uk: "uk-UA",
    sv: "sv-SE",
    da: "da-DK",
    no: "nb-NO",
    el: "el-GR",
    he: "he-IL",
    ms: "ms-MY",
    fil: "fil-PH",
    bn: "bn-BD"
  };

  const LANGUAGE_SHORT_BADGES = Object.fromEntries(
    SUPPORTED_LANGUAGES.map((l) => {
      const flagMatch = String(l.label || "").match(/^(\S+)\s+/);
      const flag = flagMatch ? flagMatch[1] : "🌐";
      return [l.code, `${flag} ${l.code.toUpperCase()}`];
    })
  );

  function normalizeUnicodeText(str) {
    if (!str) return "";
    const fixed = String(str)
      .replace(/\u0340/g, "\u0300")
      .replace(/\u0341/g, "\u0301");
    return typeof fixed.normalize === "function" ? fixed.normalize("NFC") : fixed;
  }

  const TRAD_CHINESE_DISTINCT_RE =
    /[體臺灣國學語門開關點書車長馬鳥魚風雲電愛時間現見話說讀寫聽買賣東歡謝請問對習樣這裏裡個們會發後麼為無與實經還進動機頭師親萬億禮樂醫處號變讓識認議護譯證]/;
  const VIETNAMESE_DISTINCT_CHAR_RE =
    /[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịĩọỏốồổỗộớờởỡợụủũứừửữựỳỵỷỹẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊĨỌỎỐỒỔỖỘỚỜỞỠỢỤỦŨỨỪỬỮỰỲỴỶỸ]/;
  const VIETNAMESE_FUNC_WORD_RE =
    /(?<![\p{L}\p{N}_])(không|được|nhưng|của|những|người|trong|chúng|mình|tôi|bạn|xin\s+chào|cảm\s+ơn|cám\s+ơn|tạm\s+biệt)(?![\p{L}\p{N}_])/iu;
  const SPANISH_DISTINCT_RE =
    /[ñ¿¡áíóú]/i;
  const SPANISH_WORD_RE =
    /(?<![\p{L}\p{N}_])(hola|gracias|por\s+favor|buenos|buenas|usted|ustedes|nosotros|también|después|porque|qué\s+tal)(?![\p{L}\p{N}_])/iu;
  const FRENCH_CHAR_OR_CONTRACTION_RE =
    /[àâçéèêëîïôûùœæ]|(?:^|[^\p{L}\p{N}_])(?:(?:l|d|j|qu)['’]\p{L}+|(?:c|n)['’](?:est|était|ai|as|a|ont|y)|s['’]il|aujourd['’]hui)(?![\p{L}\p{N}_])/iu;
  const FRENCH_WORD_RE =
    /(?<![\p{L}\p{N}_])(bonjour|bonsoir|merci|monsieur|madame|mademoiselle|boulangerie|beaucoup|pourquoi|toujours|jamais|avec|vous|nous)(?![\p{L}\p{N}_])/iu;
  const NON_LATIN_LANG_CODES = new Set([
    "ja", "ko", "zh-CN", "zh-TW", "th", "ru", "uk", "ar", "hi", "bn", "el", "he"
  ]);

  function normalizeSourceLangCode(rawLang = "", sampleText = "") {
    const raw = String(rawLang || "").trim().replace(/_/g, "-");
    const lower = raw.toLowerCase();
    if (lower && lower !== "auto" && lower !== "all" && lower !== "orig" && lower !== "none") {
      if (lower === "zh" || lower === "zh-cn" || lower === "zh-sg" || lower.includes("hans") || lower === "cmn") {
        return "zh-CN";
      }
      if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-mo" || lower.includes("hant")) {
        return "zh-TW";
      }
      if (lower === "pt-br") return "pt-BR";
      const aliasMap = { iw: "he", tl: "fil", in: "id", jw: "id", nb: "no", nn: "no" };
      if (aliasMap[lower]) return aliasMap[lower];
      const exact = SUPPORTED_LANGUAGES.find((l) => l.code.toLowerCase() === lower);
      if (exact) return exact.code;
      if (/^[a-z]{2,3}(?:-[a-z0-9]{2,4})?$/i.test(lower)) {
        const primary = lower.split("-")[0];
        if (aliasMap[primary]) return aliasMap[primary];
        const byPrimary = SUPPORTED_LANGUAGES.find((l) => l.code.toLowerCase() === primary);
        if (byPrimary) return byPrimary.code;
      }
    }

    const s = String(sampleText || "").trim();
    if (!s) return "";
    if (/[\u3040-\u30ff]/.test(s)) return "ja";
    if (/[\uac00-\ud7af\u1100-\u11ff]/.test(s)) return "ko";
    if (/[\u4e00-\u9fff\u3400-\u4dbf]/.test(s)) {
      return TRAD_CHINESE_DISTINCT_RE.test(s) ? "zh-TW" : "zh-CN";
    }
    if (/[\u0e00-\u0e7f]/.test(s)) return "th";
    if (/[\u0400-\u04ff]/.test(s)) return /[іїєґ]/i.test(s) ? "uk" : "ru";
    if (/[\u0600-\u06ff]/.test(s)) return "ar";
    // Check specific Indic blocks (Bengali, etc.) BEFORE Devanagari/danda (U+0964/U+0965)
    if (/[\u0980-\u09ff]/.test(s)) return "bn";
    if (/[\u0900-\u0963\u0966-\u097f]/.test(s)) return "hi";
    if (/[\u0964\u0965]/.test(s) && !/[\u0a00-\u0dff]/.test(s)) return "hi";
    if (/[\u0370-\u03ff]/.test(s)) return "el";
    if (/[\u0590-\u05ff]/.test(s)) return "he";
    if (VIETNAMESE_DISTINCT_CHAR_RE.test(s) || VIETNAMESE_FUNC_WORD_RE.test(s)) {
      return "vi";
    }
    if (/[ąćęłńśźż]/i.test(s)) return "pl";
    if (/[ğışİ]/.test(s)) return "tr";
    if (/[äöüß]/i.test(s)) return "de";
    if (/[ãõ]/i.test(s)) return "pt";
    if (SPANISH_DISTINCT_RE.test(s) || SPANISH_WORD_RE.test(s)) return "es";
    if (FRENCH_CHAR_OR_CONTRACTION_RE.test(s) || FRENCH_WORD_RE.test(s)) return "fr";
    if (/[a-zA-Z]/.test(s)) return "en";
    return "";
  }

  function detectLanguageForSpeech(text, hintLang = "") {
    const cleanText = String(text || "").replace(/[♪♫♬♩♯]+/g, " ").trim();
    const rawHint = String(hintLang || "").trim();
    const hasCjkInText = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(cleanText);
    const isPureLatinText =
      Boolean(cleanText) &&
      /[a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]/.test(cleanText) &&
      !/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u0e00-\u0e7f\u0400-\u04ff\u0600-\u06ff\u0900-\u0dff\u0370-\u03ff\u0590-\u05ff]/.test(cleanText);

    if (rawHint && !/^(?:all|auto|orig|none)$/i.test(rawHint)) {
      // If caller passed a Japanese context sentence containing Kana while text is pure Kanji
      if (/[\u3040-\u30ff]/.test(rawHint) && hasCjkInText) {
        return "ja-JP";
      }
      // Check if rawHint is a language code or BCP-47 tag (e.g. "ja", "fr", "zh-TW", "ja-JP", "fr-FR")
      if (/^[a-z]{2,3}(?:[-_][a-z0-9]{2,4})?$/i.test(rawHint)) {
        const directBcp = LANG_BCP47_MAP[rawHint];
        const normCode = normalizeSourceLangCode(rawHint, "");
        const resolvedCode = directBcp ? rawHint : normCode;
        const resolvedBcp =
          directBcp ||
          (normCode && LANG_BCP47_MAP[normCode]) ||
          Object.values(LANG_BCP47_MAP).find((v) => v.toLowerCase() === rawHint.replace(/_/g, "-").toLowerCase()) ||
          "";
        if (resolvedBcp) {
          // Guard against stale non-Latin hint (e.g. "ja") applied to a pure Latin word (e.g. "hello"),
          // stale Latin hint (e.g. "fr") applied to clearly non-Latin script (e.g. "こんにちは"),
          // or generic "en" hint applied to clearly non-English script/diacritics
          const canonicalCode =
            resolvedCode && LANG_BCP47_MAP[resolvedCode]
              ? resolvedCode
              : Object.keys(LANG_BCP47_MAP).find((k) => LANG_BCP47_MAP[k] === resolvedBcp) || "";
          if (canonicalCode && NON_LATIN_LANG_CODES.has(canonicalCode) && isPureLatinText) {
            const textDetected = normalizeSourceLangCode("", cleanText);
            return (textDetected && LANG_BCP47_MAP[textDetected]) || "en-US";
          }
          if (canonicalCode && !NON_LATIN_LANG_CODES.has(canonicalCode) && cleanText) {
            const textDetected = normalizeSourceLangCode("", cleanText);
            if (textDetected && NON_LATIN_LANG_CODES.has(textDetected) && LANG_BCP47_MAP[textDetected]) {
              return LANG_BCP47_MAP[textDetected];
            }
          }
          if (canonicalCode === "en" && cleanText) {
            const textDetected = normalizeSourceLangCode("", cleanText);
            if (textDetected && textDetected !== "en" && LANG_BCP47_MAP[textDetected]) {
              return LANG_BCP47_MAP[textDetected];
            }
          }
          return resolvedBcp;
        }
      } else {
        // Caller passed a full context sentence as hintLang
        const inferredFromSentence = normalizeSourceLangCode("", rawHint);
        if (inferredFromSentence && LANG_BCP47_MAP[inferredFromSentence]) {
          if (!NON_LATIN_LANG_CODES.has(inferredFromSentence) || !isPureLatinText) {
            if (inferredFromSentence !== "en") {
              return LANG_BCP47_MAP[inferredFromSentence];
            }
          }
        }
      }
    }

    if (!cleanText) return "en-US";
    const detectedCode = normalizeSourceLangCode("", cleanText);
    return (detectedCode && LANG_BCP47_MAP[detectedCode]) || "en-US";
  }

  function normalizePosInfo(rawPos) {
    const clean = normalizeUnicodeText(rawPos || "").trim();
    const p = clean.toLowerCase();
    if (!p || p === "từ vựng" || p === "word" || p === "vocab") {
      return { category: "other", label: clean || "Từ vựng", shortLabel: "Vocab" };
    }
    if (/phrasal|cụm động từ/.test(p)) {
      return { category: "idiom", label: "Phrasal Verb (Cụm động từ)", shortLabel: "Phrasal Verb" };
    }
    if (/idiom|thành ngữ|tục ngữ|proverb|quán ngữ|성어|慣用句|成语/.test(p)) {
      return { category: "idiom", label: "Idiom (Thành ngữ)", shortLabel: "Idiom" };
    }
    if (/slang|lóng|khẩu ngữ|colloquial/.test(p)) {
      return { category: "idiom", label: "Slang (Từ lóng)", shortLabel: "Slang" };
    }
    if (/cụm từ|phrase|expression|locution/.test(p)) {
      return { category: "idiom", label: "Phrase (Cụm từ)", shortLabel: "Phrase" };
    }
    if (/\badverb\b|\badv\.?\b|trạng từ|phó từ|adverbe|부사|副詞|副词/.test(p)) {
      return { category: "adv", label: "Adverb (Trạng từ)", shortLabel: "Adverb" };
    }
    if (/\badjective\b|\badj\.?\b|tính từ|hình dung từ|adjectif|형용사|形容詞|形容词|形容動詞/.test(p)) {
      return { category: "adj", label: "Adjective (Tính từ)", shortLabel: "Adjective" };
    }
    if (/\bpronoun\b|\bpron\.?\b|đại từ|pronom|대명사|代名詞|代词/.test(p)) {
      return { category: "pronoun", label: "Pronoun (Đại từ)", shortLabel: "Pronoun" };
    }
    if (/\bverb\b|^v\.?$|động từ|verbe|동사|動詞|动词/.test(p)) {
      return { category: "verb", label: "Verb (Động từ)", shortLabel: "Verb" };
    }
    if (/\bnoun\b|^n\.?$|danh từ|\bnom\b|substantif|명사|名詞|名词/.test(p)) {
      return { category: "noun", label: "Noun (Danh từ)", shortLabel: "Noun" };
    }
    if (/\bpreposition\b|\bprep\.?\b|giới từ|préposition|전치사|前置詞|介词/.test(p)) {
      return { category: "prep", label: "Preposition (Giới từ)", shortLabel: "Preposition" };
    }
    if (/\bconjunction\b|\bconj\.?\b|liên từ|conjonction|접속사|接続詞|连词/.test(p)) {
      return { category: "conj", label: "Conjunction (Liên từ)", shortLabel: "Conjunction" };
    }
    if (/\binterjection\b|\binterj\.?\b|thán từ|감탄사|感動詞|叹词/.test(p)) {
      return { category: "interj", label: "Interjection (Thán từ)", shortLabel: "Interjection" };
    }
    if (/particle|classifier|measure|trợ từ|lượng từ|조사|助詞|助词|量詞|量词|partikel/.test(p)) {
      return { category: "particle", label: "Particle / Classifier (Trợ / Lượng từ)", shortLabel: "Particle" };
    }
    return { category: "other", label: clean, shortLabel: clean };
  }

  function normalizeLookupResult(raw, fallbackWord = "", sentence = "") {
    if (!raw || typeof raw !== "object") return null;
    const word = normalizeUnicodeText(raw.word || fallbackWord || "").trim();
    const baseForm = normalizeUnicodeText(raw.baseForm || raw.lemma || "").trim();
    const sourceLang = normalizeSourceLangCode(raw.sourceLang || raw.lang || raw.src || "", word || sentence);
    const posInfo = normalizePosInfo(raw.pos || "");
    const posLabel =
      raw.pos && /[()]/.test(String(raw.pos))
        ? normalizeUnicodeText(raw.pos).trim()
        : posInfo.label;

    const rawMeanings = Array.isArray(raw.meanings) ? raw.meanings : [];
    const meanings = rawMeanings
      .map((m) => {
        if (!m) return null;
        if (typeof m === "string") {
          return { pos: posInfo.shortLabel, gloss: normalizeUnicodeText(m).trim(), sample: "", inContext: false };
        }
        const gloss = normalizeUnicodeText(m.gloss || m.meaning || m.desc || "").trim();
        if (!gloss) return null;
        const mPos = m.pos ? normalizePosInfo(m.pos).label : "";
        return {
          pos: mPos,
          gloss,
          sample: normalizeUnicodeText(m.sample || m.example || "").trim(),
          inContext: Boolean(m.inContext || m.isContextMatch)
        };
      })
      .filter(Boolean)
      .slice(0, 6);

    const posVariants = (Array.isArray(raw.posVariants) ? raw.posVariants : [])
      .map((pv) => {
        if (!pv || typeof pv !== "object") return null;
        const desc = normalizeUnicodeText(pv.desc || pv.meaning || "").trim();
        if (!desc) return null;
        const pvPos = pv.pos ? normalizePosInfo(pv.pos).label : "Khác";
        return { pos: pvPos, desc };
      })
      .filter(Boolean)
      .slice(0, 5);

    const examples = (Array.isArray(raw.examples) ? raw.examples : [])
      .map((ex) => {
        if (!ex) return null;
        if (typeof ex === "string") {
          const cleanOrig = normalizeUnicodeText(ex.replace(/<\/?b>/gi, "")).trim();
          return cleanOrig ? { orig: cleanOrig, pron: "", trans: "" } : null;
        }
        const orig = normalizeUnicodeText(String(ex.orig || ex.text || "").replace(/<\/?b>/gi, "")).trim();
        if (!orig) return null;
        return {
          orig,
          pron: normalizeUnicodeText(ex.pron || ex.reading || ex.romaji || ex.pinyin || "").trim(),
          trans: normalizeUnicodeText(ex.trans || ex.vi || "").trim()
        };
      })
      .filter(Boolean)
      .slice(0, 4);

    const rawCollocations = Array.isArray(raw.collocations)
      ? raw.collocations
      : typeof raw.collocations === "string"
      ? raw.collocations.split(/[,;•|]/).map((s) => s.trim())
      : Array.isArray(raw.synonyms)
      ? raw.synonyms
      : [];
    const collocations = rawCollocations
      .map((c) => normalizeUnicodeText(c).trim())
      .filter(Boolean)
      .slice(0, 6);

    return {
      ...raw,
      ok: raw.ok !== false,
      word,
      baseForm: baseForm && baseForm.toLowerCase() !== word.toLowerCase() ? baseForm : "",
      sourceLang,
      pron: normalizeUnicodeText(raw.pron || "").trim(),
      pos: posLabel,
      posCategory: posInfo.category,
      cefr: normalizeUnicodeText(raw.cefr || raw.level || "").trim(),
      meaning: normalizeUnicodeText(raw.meaning || meanings[0]?.gloss || "").trim(),
      meanings,
      posVariants,
      usage: normalizeUnicodeText(raw.usage || raw.grammar || raw.punctuationNote || "").trim(),
      examples,
      collocations,
      note: normalizeUnicodeText(raw.note || "").trim(),
      funFact: normalizeUnicodeText(raw.funFact || raw.fact || "").trim()
    };
  }

  const VieStorage = {
    FONT_FAMILY_MAP,
    SUPPORTED_LANGUAGES,
    LANGUAGE_NAMES,
    LANGUAGE_SAMPLES,
    LANG_BCP47_MAP,
    LANGUAGE_SHORT_BADGES,
    STYLE_INSTRUCTIONS,
    PRONOUN_INSTRUCTIONS,
    PERSONA_INSTRUCTIONS,
    NEUTRAL_STYLE_INSTRUCTIONS,
    NEUTRAL_PERSONA_INSTRUCTIONS,
    DEFAULT_SETTINGS,
    stripNonSpeechCaptionTags,
    isNonSpeechCaptionNoise,
    formatMultiSpeakerDialogue,
    isMultiSpeakerDialogue,
    stripAiThinkingAndFences,
    cleanTranslatedOutput,
    parseBatchTranslations,
    getGlossaryHash,
    filterRelevantGlossary,
    buildTranslationPrompts,
    CANON_SERIES_GLOSSARIES,
    detectCanonicalMangaGlossary,
    buildMangaOcrPrompt,
    buildMangaRefinePrompt,
    normalizeUnicodeText,
    normalizeSourceLangCode,
    detectLanguageForSpeech,
    normalizePosInfo,
    normalizeLookupResult,
    parseJsonSafe(rawText) {
      if (!rawText) return null;
      const cleaned = stripAiThinkingAndFences(rawText).trim();
      if (!cleaned) return null;
      try {
        return JSON.parse(cleaned);
      } catch {
        const firstBrace = cleaned.indexOf("{");
        const lastBrace = cleaned.lastIndexOf("}");
        if (firstBrace >= 0 && lastBrace > firstBrace) {
          try {
            return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
          } catch {}
        }
        return null;
      }
    },
    buildLookupPrompt(word, sentence, targetLang = "vi", sourceLangHint = "") {
      const langName = LANGUAGE_NAMES[targetLang] || targetLang || "Tiếng Việt";
      const normSrc = sourceLangHint ? (normalizeSourceLangCode(sourceLangHint, "") || sourceLangHint) : "";
      const srcHintLine = normSrc
        ? `\nNgôn ngữ nguồn gợi ý ưu tiên: ${LANGUAGE_NAMES[normSrc] || normSrc} (${normSrc}).`
        : "";
      return `Phân tích từ vựng chuyên sâu '${word}'${sentence && sentence !== word ? ` trong ngữ cảnh câu: "${sentence}"` : ""}.${srcHintLine}
Hỗ trợ mọi ngôn ngữ nguồn (Anh, Trung, Nhật, Hàn, Pháp, Đức, Tây Ban Nha, Nga, Thái...). Giải thích sang ngôn ngữ đích: ${langName}.
YÊU CẦU QUAN TRỌNG:
1. Chỉ rõ TỪ LOẠI chuẩn xác (Noun/Danh từ, Verb/Động từ, Adjective/Tính từ, Adverb/Trạng từ, Preposition/Giới từ, Conjunction/Liên từ, Particle/Trợ từ, Classifier/Lượng từ, Phrasal Verb, Idiom...).
2. Nếu là từ ĐA NGHĨA, liệt kê đầy đủ các lớp nghĩa phổ biến trong "meanings" (đánh dấu "inContext": true cho nghĩa khớp câu hiện tại) và phân biệt khi đổi từ loại trong "posVariants".
3. Phiên âm "pron": dùng IPA cho Anh/Pháp/Đức/TBN, Pinyin có dấu thanh cho tiếng Trung, Hiragana + Romaji cho tiếng Nhật, Hangul gốc + Romanization cho tiếng Hàn. Nếu từ đang chia biến thể (quá khứ, giống/số Pháp, thể lịch sự Nhật/Hàn), ghi dạng nguyên mẫu vào "baseForm".
4. Mục "usage": giải thích rõ CÁCH DÙNG, CẤU TRÚC MẪU CÂU đi kèm (giới từ/trợ từ), văn phong (trang trọng/thân mật) VÀ quy tắc DẤU CÂU / vị trí ngắt câu / ngữ điệu khi đặt câu (VD: đứng đầu câu trước dấu phẩy, câu hỏi tu từ với '?', sau dấu chấm phẩy, trợ từ cuối câu...).
Trả về DUY NHẤT JSON hợp lệ (không markdown, không codeblock):
{
  "word": "${word}",
  "baseForm": "dạng nguyên mẫu/từ điển (để trống nếu trùng word)",
  "sourceLang": "mã ngôn ngữ nguồn của từ: en/zh-CN/zh-TW/ja/ko/fr/de/es/ru/th/...",
  "pron": "IPA / Pinyin / Hiragana • Romaji / Romanization",
  "pos": "Noun (Danh từ) / Verb (Động từ) / Adjective (Tính từ) / Adverb (Trạng từ)...",
  "cefr": "A1-C2 (kèm HSK 1-6 / JLPT N5-N1 / TOPIK 1-6 nếu là Trung/Nhật/Hàn)",
  "meaning": "nghĩa chuẩn xác & tự nhiên nhất trong ngữ cảnh câu này",
  "meanings": [
    {"pos": "Noun (Danh từ)", "gloss": "nghĩa 1 (khớp ngữ cảnh hiện tại)", "sample": "cụm/câu ngắn minh họa", "inContext": true},
    {"pos": "Noun (Danh từ)", "gloss": "nghĩa phổ biến thứ 2 (nếu từ đa nghĩa)", "sample": "cụm/câu ngắn minh họa", "inContext": false},
    {"pos": "Verb (Động từ)", "gloss": "nghĩa khi đóng vai trò động từ/từ loại khác", "sample": "cụm/câu ngắn minh họa", "inContext": false}
  ],
  "posVariants": [
    {"pos": "Noun (Danh từ)", "desc": "nghĩa & vị trí khi dùng làm danh từ"},
    {"pos": "Verb (Động từ)", "desc": "nghĩa & cấu trúc khi dùng làm động từ"}
  ],
  "usage": "Cấu trúc mẫu câu, cách kết hợp giới từ/trợ từ, sắc thái giao tiếp & lưu ý dấu câu / vị trí trong câu",
  "note": "giải thích ngắn vì sao trong câu gốc từ này mang nghĩa như vậy",
  "examples": [
    {"orig": "Câu ví dụ tự nhiên 1 bằng ngôn ngữ gốc", "pron": "Pinyin/Romaji nếu là chữ Trung/Nhật/Hàn, ngược lại để trống", "trans": "Bản dịch sang ${langName}"},
    {"orig": "Câu ví dụ tự nhiên 2 (khác sắc thái/dấu câu)", "pron": "", "trans": "Bản dịch sang ${langName}"}
  ],
  "collocations": ["cụm từ đi kèm 1 (nghĩa ngắn)", "cụm từ 2 (nghĩa ngắn)", "cụm từ 3 (nghĩa ngắn)"],
  "funFact": "Mẹo nhớ nhanh, chiết tự Hán tự/Kanji hoặc lưu ý lỗi hay nhầm"
}`;
    },
    buildExplainScenePrompt(sentence, vi, focusWord = "", targetLang = "vi") {
      const langName = LANGUAGE_NAMES[targetLang] || targetLang || "Tiếng Việt";
      return `Phân tích phụ đề đa ngôn ngữ và hướng dẫn học ngoại ngữ (giải thích bằng ${langName}):
Câu gốc: "${sentence}"
Dịch: "${vi}"
${focusWord ? `Từ trọng tâm: "${focusWord}"` : ""}

Trả về duy nhất JSON hợp lệ (không markdown, không codeblock):
{
  "literal": "Dịch sát từng thành phần & chỉ rõ cấu trúc ngữ pháp của câu gốc",
  "nuance": "Sắc thái cảm xúc, ngữ điệu dấu câu (?, !, ..., dấu phẩy/trợ từ cuối câu) & giọng điệu nhân vật",
  "realLife": "Cách người bản xứ áp dụng mẫu câu/từ này trong giao tiếp thực tế kèm 1-2 biến thể câu",
  "keyPoints": ["Từ loại & nghĩa ngữ cảnh của từ khóa chính", "Cấu trúc câu / dấu câu / ngữ pháp đáng nhớ"]
}`;
    },

    getSettings() {
      ensureCacheListener();
      if (_cachedSettings) {
        return Promise.resolve({ ..._cachedSettings });
      }
      if (typeof chrome === "undefined" || !chrome.storage?.local) {
        _cachedSettings = { ...DEFAULT_SETTINGS };
        return Promise.resolve({ ..._cachedSettings });
      }
      if (!_settingsPromise) {
        _settingsPromise = new Promise((resolve) => {
          chrome.storage.local.get(DEFAULT_SETTINGS, (res) => {
            _cachedSettings = { ...DEFAULT_SETTINGS, ...res };
            _settingsPromise = null;
            resolve({ ..._cachedSettings });
          });
        });
      }
      return _settingsPromise.then((s) => ({ ...s }));
    },

    setSettings(updates) {
      ensureCacheListener();
      if (_cachedSettings && updates && typeof updates === "object") {
        _cachedSettings = { ..._cachedSettings, ...updates };
      }
      if (typeof chrome === "undefined" || !chrome.storage?.local) {
        _cachedSettings = { ...DEFAULT_SETTINGS, ...(_cachedSettings || {}), ...(updates || {}) };
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        chrome.storage.local.set(updates, resolve);
      });
    },

    onChanged(callback) {
      if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === "local") callback(changes);
        });
      }
    },

    getCacheKey(text, settings) {
      const s = settings || DEFAULT_SETTINGS;
      const ms = s.multiSpeakerSplit !== false ? "ms1" : "ms0";
      const glHash = getGlossaryHash(s.customGlossary);
      const mode = `${s.softenProfanity !== false ? "soft" : "raw"}:${s.pronounStyle || "auto"}:${ms}:g${glHash}`;
      return `${s.targetLang || "vi"}:${s.secondaryLang || "orig"}:${s.translationStyle || "natural"}:${mode}:${text}`;
    },

    maskKey(k) {
      const trimmed = (k || "").trim();
      if (trimmed.length <= 12) return trimmed;
      return `${trimmed.slice(0, 7)}•••${trimmed.slice(-4)}`;
    },

    detectProviderFromKey(key) {
      const k = (key || "").trim();
      if (!k) return "";
      if (k.startsWith("gsk_")) return "groq";
      if (k.startsWith("AQ.") || k.startsWith("AIza")) return "gemini";
      if (k === "pollinations_free" || k === "free_no_key") return "free_ai";
      if (
        k.startsWith("sk-or-") ||
        k.startsWith("csk-") ||
        k.startsWith("nvapi-") ||
        k.startsWith("github_pat_") ||
        k.startsWith("ghp_") ||
        k.startsWith("hf_") ||
        k.startsWith("fw_") ||
        k.startsWith("tgp_v1_") ||
        k.startsWith("xai-") ||
        k.startsWith("sk-proj-") ||
        k.startsWith("pk_") ||
        /^https?:\/\/[^|\s]+\|.+$/i.test(k) ||
        /^(?:openrouter|pollinations|github|cloudflare|cf|cerebras|mistral|nvidia|sambanova|huggingface|hf|cohere|zai|zhipu|siliconflow|together|fireworks|deepseek|xai|openai|openai_official):.+$/i.test(k)
      ) {
        return "openai";
      }
      return "";
    },

    inferOpenAiBaseUrlFromKey(key, fallbackUrl = "https://openrouter.ai/api/v1") {
      const k = (key || "").trim();
      if (root.VieOpenAI?.resolveKeyAndBase) {
        return root.VieOpenAI.resolveKeyAndBase(k, fallbackUrl).baseUrl;
      }
      const pipeIdx = k.indexOf("|");
      if (pipeIdx > 6 && /^https?:\/\//i.test(k.slice(0, pipeIdx))) {
        return k.slice(0, pipeIdx).trim().replace(/\/+$/, "");
      }
      const cfMatch = k.match(/^(?:cf|cloudflare):([a-z0-9_-]{4,64})\|.+$/i);
      if (cfMatch) {
        return `https://api.cloudflare.com/client/v4/accounts/${cfMatch[1].trim()}/ai/v1`;
      }
      const prefixMap = {
        openrouter: "https://openrouter.ai/api/v1",
        pollinations: "https://text.pollinations.ai/openai",
        github: "https://models.inference.ai.azure.com",
        cloudflare: "https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/v1",
        cf: "https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/v1",
        cerebras: "https://api.cerebras.ai/v1",
        mistral: "https://api.mistral.ai/v1",
        nvidia: "https://integrate.api.nvidia.com/v1",
        sambanova: "https://api.sambanova.ai/v1",
        huggingface: "https://router.huggingface.co/v1",
        hf: "https://router.huggingface.co/v1",
        cohere: "https://api.cohere.com/compatibility/v1",
        zai: "https://api.z.ai/api/paas/v4",
        zhipu: "https://api.z.ai/api/paas/v4",
        siliconflow: "https://api.siliconflow.cn/v1",
        together: "https://api.together.xyz/v1",
        fireworks: "https://api.fireworks.ai/inference/v1",
        deepseek: "https://api.deepseek.com/v1",
        xai: "https://api.x.ai/v1",
        openai: "https://api.openai.com/v1",
        openai_official: "https://api.openai.com/v1"
      };
      const colon = k.match(/^([a-z_]{2,16}):/i);
      if (colon && prefixMap[colon[1].toLowerCase()]) {
        return prefixMap[colon[1].toLowerCase()];
      }
      if (k.startsWith("sk-or-")) return prefixMap.openrouter;
      if (k.startsWith("csk-")) return prefixMap.cerebras;
      if (k.startsWith("nvapi-")) return prefixMap.nvidia;
      if (k.startsWith("github_pat_") || k.startsWith("ghp_")) return prefixMap.github;
      if (k.startsWith("hf_")) return prefixMap.huggingface;
      if (k.startsWith("fw_")) return prefixMap.fireworks;
      if (k.startsWith("tgp_v1_")) return prefixMap.together;
      if (k.startsWith("xai-")) return prefixMap.xai;
      if (k.startsWith("sk-proj-")) return prefixMap.openai_official;
      if (k.startsWith("pk_") || k === "pollinations_free") return prefixMap.pollinations;
      return fallbackUrl || prefixMap.openrouter;
    },

    isAiMetaOrPromptLeak(text) {
      if (!text) return false;
      const s = String(text).trim();
      const lower = s.toLowerCase();
      if (
        lower.includes("listen to this audio") ||
        lower.includes("transcribe the spoken speech") ||
        lower.includes("format json only") ||
        lower.includes("exact spoken speech") ||
        lower.includes("translation in vi") ||
        lower.includes("lời nói chính xác bằng ngôn ngữ") ||
        lower.includes("bản dịch sang tiếng việt") ||
        lower.includes("đoạn âm thanh này và phiên âm") ||
        lower.includes("format json") ||
        lower.includes("upcoming next line:") ||
        lower.includes("do not translate this next line")
      ) {
        return true;
      }
      if (
        /^(?:tôi đang dịch|đang dịch\b|dưới đây là bản dịch|đây là bản dịch|bản dịch là:|bản dịch của tôi)/i.test(s) ||
        lower.includes("tôi đang dịch") ||
        lower.includes("tôi là mô hình ai") ||
        lower.includes("tôi là một ai") ||
        lower.includes("dưới đây là bản dịch")
      ) {
        return true;
      }
      return false;
    }
  };

  root.VieStorage = VieStorage;
})(typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : this);

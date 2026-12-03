(function () {
  "use strict";

  const LANGUAGES = [
    { code: "ja", label: "🇯🇵 Tiếng Nhật (日本語)", sample: "ようこそ！今日は素晴らしいものをご紹介します。" },
    { code: "ko", label: "🇰🇷 Tiếng Hàn (한국어)", sample: "다시 오신 것을 환영합니다! 오늘은 놀라운 것을 보여드릴게요." },
    { code: "zh-CN", label: "🇨🇳 Tiếng Trung Giản thể (简体中文)", sample: "欢迎回来！今天我将向你们展示一些很棒的东西。" },
    { code: "zh-TW", label: "🇹🇼 Tiếng Trung Phồn thể (繁體中文)", sample: "歡迎回來！今天我將向大家展示一些很棒的東西。" },
    { code: "it", label: "🇮🇹 Tiếng Ý (Italiano)", sample: "Benvenuti! Oggi vi mostrerò qualcosa di straordinario." },
    { code: "pt", label: "🇵🇹 Tiếng Bồ Đào Nha (Português)", sample: "Bem-vindos! Hoje vou mostrar algo incrível." },
    { code: "pt-BR", label: "🇧🇷 Tiếng Bồ Đào Nha Brazil", sample: "Sejam bem-vindos! Hoje vou mostrar algo incrível." },
    { code: "nl", label: "🇳🇱 Tiếng Hà Lan (Nederlands)", sample: "Welkom terug! Vandaag laat ik jullie iets geweldigs zien." },
    { code: "ar", label: "🇸🇦 Tiếng Ả Rập (العربية)", sample: "مرحبًا بعودتكم! سأريكم اليوم شيئًا مذهلًا." },
    { code: "hi", label: "🇮🇳 Tiếng Hindi (हिन्दी)", sample: "वापस स्वागत है! आज मैं आपको कुछ अद्भुत दिखाऊँगा।" },
    { code: "id", label: "🇮🇩 Tiếng Indonesia (Bahasa Indonesia)", sample: "Selamat datang kembali! Hari ini saya akan menunjukkan sesuatu yang menakjubkan." },
    { code: "tr", label: "🇹🇷 Tiếng Thổ Nhĩ Kỳ (Türkçe)", sample: "Tekrar hoş geldiniz! Bugün size harika bir şey göstereceğim." },
    { code: "pl", label: "🇵🇱 Tiếng Ba Lan (Polski)", sample: "Witamy ponownie! Dziś pokażę wam coś niesamowitego." },
    { code: "uk", label: "🇺🇦 Tiếng Ukraina (Українська)", sample: "З поверненням! Сьогодні я покажу вам дещо дивовижне." },
    { code: "sv", label: "🇸🇪 Tiếng Thụy Điển (Svenska)", sample: "Välkomna tillbaka! I dag ska jag visa er något fantastiskt." },
    { code: "da", label: "🇩🇰 Tiếng Đan Mạch (Dansk)", sample: "Velkommen tilbage! I dag vil jeg vise jer noget fantastisk." },
    { code: "no", label: "🇳🇴 Tiếng Na Uy (Norsk)", sample: "Velkommen tilbake! I dag skal jeg vise dere noe fantastisk." },
    { code: "el", label: "🇬🇷 Tiếng Hy Lạp (Ελληνικά)", sample: "Καλώς ήρθατε ξανά! Σήμερα θα σας δείξω κάτι καταπληκτικό." },
    { code: "he", label: "🇮🇱 Tiếng Hebrew (עברית)", sample: "ברוכים השבים! היום אראה לכם משהו מדהים." },
    { code: "ms", label: "🇲🇾 Tiếng Mã Lai (Bahasa Melayu)", sample: "Selamat kembali! Hari ini saya akan menunjukkan sesuatu yang menakjubkan." },
    { code: "fil", label: "🇵🇭 Tiếng Filipino", sample: "Maligayang pagbabalik! May ipapakita ako sa inyo na kamangha-mangha." },
    { code: "bn", label: "🇧🇩 Tiếng Bengali (বাংলা)", sample: "স্বাগতম! আজ আমি আপনাদের অসাধারণ কিছু দেখাব।" }
  ];

  const LANGUAGE_NAMES = {
    ja: "Tiếng Nhật (日本語)", ko: "Tiếng Hàn (한국어)",
    "zh-CN": "Tiếng Trung Giản thể (简体中文)", "zh-TW": "Tiếng Trung Phồn thể (繁體中文)",
    it: "Tiếng Ý (Italiano)", pt: "Tiếng Bồ Đào Nha (Português)", "pt-BR": "Tiếng Bồ Đào Nha Brazil",
    nl: "Tiếng Hà Lan (Nederlands)", ar: "Tiếng Ả Rập (العربية)", hi: "Tiếng Hindi (हिन्दी)",
    id: "Tiếng Indonesia (Bahasa Indonesia)", tr: "Tiếng Thổ Nhĩ Kỳ (Türkçe)", pl: "Tiếng Ba Lan (Polski)",
    uk: "Tiếng Ukraina (Українська)", sv: "Tiếng Thụy Điển (Svenska)", da: "Tiếng Đan Mạch (Dansk)",
    no: "Tiếng Na Uy (Norsk)", el: "Tiếng Hy Lạp (Ελληνικά)", he: "Tiếng Hebrew (עברית)",
    ms: "Tiếng Mã Lai (Bahasa Melayu)", fil: "Tiếng Filipino", bn: "Tiếng Bengali (বাংলা)"
  };

  const frame = document.getElementById("vie-settings");
  frame.addEventListener("load", () => {
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!doc) return;

    if (win.VieStorage?.LANGUAGE_NAMES) Object.assign(win.VieStorage.LANGUAGE_NAMES, LANGUAGE_NAMES);
    const target = doc.getElementById("targetLang");
    const secondary = doc.getElementById("secondaryLang");
    const addOptions = (select, prefix) => {
      if (!select) return;
      for (const language of LANGUAGES) {
        if (select.querySelector(`option[value="${language.code}"]`)) continue;
        const option = doc.createElement("option");
        option.value = language.code;
        option.textContent = prefix ? `${prefix} ${language.label}` : language.label;
        select.appendChild(option);
      }
    };
    addOptions(target, "");
    addOptions(secondary, "🔤 Song ngữ");

    win.chrome.storage.local.get({ targetLang: "vi", secondaryLang: "orig" }, (settings) => {
      if (target && [...target.options].some((option) => option.value === settings.targetLang)) {
        target.value = settings.targetLang;
        target.dispatchEvent(new win.Event("change", { bubbles: true }));
      }
      if (secondary && [...secondary.options].some((option) => option.value === settings.secondaryLang)) {
        secondary.value = settings.secondaryLang;
        secondary.dispatchEvent(new win.Event("change", { bubbles: true }));
      }
    });

    const preview = doc.getElementById("previewVi");
    target?.addEventListener("change", () => {
      const sample = LANGUAGES.find((item) => item.code === target.value)?.sample;
      if (sample && preview) preview.textContent = sample;
    });
  });
})();

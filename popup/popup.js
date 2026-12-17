const CLIPBOARD_KEY_REGEX = /\b(AIza[0-9A-Za-z_-]{35}|AQ\.[0-9A-Za-z._-]{24,}|gsk_[0-9A-Za-z]{20,}|sk-or-[0-9A-Za-z_-]{20,}|csk-[0-9A-Za-z_-]{20,}|nvapi-[0-9A-Za-z_-]{20,}|github_pat_[0-9A-Za-z_]{20,}|ghp_[0-9A-Za-z]{24,}|hf_[0-9A-Za-z]{20,}|fw_[0-9A-Za-z_-]{18,}|tgp_v1_[0-9A-Za-z_-]{20,}|xai-[0-9A-Za-z_-]{20,}|sk-proj-[0-9A-Za-z_-]{20,}|pk_[0-9A-Za-z_-]{16,})\b/;

const FONT_FAMILY_MAP = {
  default: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  cinematic: '"Trebuchet MS", "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: '"JetBrains Mono", Consolas, "Courier New", monospace',
  rounded: '"Nunito", "Quicksand", "Trebuchet MS", "Segoe UI", sans-serif',
  impact: '"Arial Black", Impact, "Segoe UI", sans-serif',
  comic: '"Anime Ace BB", "Comic Sans MS", "Trebuchet MS", sans-serif',
  handwritten: '"Patrick Hand", "Segoe Print", cursive, sans-serif'
};

const SAMPLE_SENTENCES = {
  orig: "Welcome back! Today I'll show you something amazing.",
  vi: "Chào mừng các bạn quay lại! Hôm nay mình sẽ cho các bạn xem điều tuyệt vời.",
  vi_minh: "Chào mừng các bạn quay lại! Hôm nay mình sẽ cho các bạn xem điều tuyệt vời.",
  vi_toi: "Chào mừng các bạn quay lại! Hôm nay tôi sẽ cho các bạn xem điều tuyệt vời.",
  vi_anh: "Chào mừng em quay lại! Hôm nay anh sẽ cho em xem điều tuyệt vời.",
  en: "Welcome back! Today I will show you something amazing.",
  fr: "Bon retour ! Aujourd'hui, je vais vous montrer quelque chose d'incroyable.",
  ja: "おかえりなさい！今日は素晴らしいものをお見せしましょう。",
  ko: "돌아오신 것을 환영합니다! 오늘 놀라운 것을 보여드리겠습니다.",
  "zh-CN": "欢迎回来！今天我将向大家展示一些令人惊叹的事物。",
  "zh-TW": "歡迎回來！今天我將向大家展示一些令人驚嘆的事物。",
  de: "Willkommen zurück! Heute zeige ich euch etwas Erstaunliches.",
  es: "¡Bienvenidos de nuevo! Hoy les mostraré algo increíble.",
  ru: "С возвращением! Сегодня я покажу вам кое-что удивительное.",
  th: "ยินดีต้อนรับกลับมา! วันนี้ฉันจะแสดงสิ่งที่น่าทึ่งให้คุณดู"
};

document.addEventListener("DOMContentLoaded", async () => {
  const microToast = document.getElementById("microToast");
  const toadAvatarWrap = document.getElementById("toadAvatarWrap");
  const toadSpeech = document.getElementById("toadSpeech");
  const enabledInput = document.getElementById("enabled");
  const dualSubInput = document.getElementById("dualSub");
  const providerSelect = document.getElementById("provider");
  const apiSection = document.getElementById("apiSection");
  const autoImportBtn = document.getElementById("autoImportBtn");
  const pasteKeyBtn = document.getElementById("pasteKeyBtn");
  const apiKeyLabel = document.getElementById("apiKeyLabel");
  const getKeyLink = document.getElementById("getKeyLink");
  const apiKeyInput = document.getElementById("apiKey");
  const toggleKeyBtn = document.getElementById("toggleKeyBtn");
  const modelField = document.getElementById("modelField");
  const modelSelect = document.getElementById("model");
  const modelCount = document.getElementById("modelCount");
  const detectedModelBadge = document.getElementById("detectedModelBadge");
  const fallbackInput = document.getElementById("fallbackToFree");
  const autoAudioNoCCInput = document.getElementById("autoAudioNoCC");
  const softenProfanityInput = document.getElementById("softenProfanity");
  const hoverPauseDictInput = document.getElementById("hoverPauseDict");
  const selectionTranslateInput = document.getElementById("selectionTranslate");
  const hotkeysEnabledInput = document.getElementById("hotkeysEnabled");
  const autoCheckUpdatesInput = document.getElementById("autoCheckUpdates");
  const autoApplyUpdatesInput = document.getElementById("autoApplyUpdates");
  const autoBridgeStatusPill = document.getElementById("autoBridgeStatusPill");
  const mobileFloatingDockInput = document.getElementById("mobileFloatingDock");
  const quickWebTranslateBtn = document.getElementById("quickWebTranslateBtn");
  const quickChatTranslateBtn = document.getElementById("quickChatTranslateBtn");
  const quickMangaTranslateBtn = document.getElementById("quickMangaTranslateBtn");
  const quickSnipMangaBtn = document.getElementById("quickSnipMangaBtn");
  const quickExportSrtBtn = document.getElementById("quickExportSrtBtn");
  const quickOcrBtn = document.getElementById("quickOcrBtn");
  const toadXpBar = document.getElementById("toadXpBar");
  const toadXpVal = document.getElementById("toadXpVal");
  const toadStreakVal = document.getElementById("toadStreakVal");
  const engineHealthText = document.getElementById("engineHealthText");
  const resetCooldownBtn = document.getElementById("resetCooldownBtn");
  const poolResetCooldownBtn = document.getElementById("poolResetCooldownBtn");
  const togglePoolHealthBtn = document.getElementById("togglePoolHealthBtn");
  const poolHealthPanel = document.getElementById("poolHealthPanel");
  const poolHealthList = document.getElementById("poolHealthList");
  const testAllPoolKeysBtn = document.getElementById("testAllPoolKeysBtn");
  const mobileTabTargetRow = document.getElementById("mobileTabTargetRow");
  const mobileTargetTabSelect = document.getElementById("mobileTargetTabSelect");
  const refreshTargetTabsBtn = document.getElementById("refreshTargetTabsBtn");
  const checkUpdateMiniBtn = document.getElementById("checkUpdateMiniBtn");
  const updateBanner = document.getElementById("updateBanner");
  const updateBannerTitle = document.getElementById("updateBannerTitle");
  const updateBannerMeta = document.getElementById("updateBannerMeta");
  const dismissUpdateBtn = document.getElementById("dismissUpdateBtn");
  const downloadZipUpdateLink = document.getElementById("downloadZipUpdateLink");
  const copyGitPullBtn = document.getElementById("copyGitPullBtn");
  const openGithubUpdateLink = document.getElementById("openGithubUpdateLink");
  const reloadExtBtn = document.getElementById("reloadExtBtn");
  const setupAutoBridgeBtn = document.getElementById("setupAutoBridgeBtn");
  const bridgeSetupGuideBox = document.getElementById("bridgeSetupGuideBox");
  const autoUpdateCmdInput = document.getElementById("autoUpdateCmdInput");
  const copyAutoUpdateCmdBtn = document.getElementById("copyAutoUpdateCmdBtn");
  const forceHotReloadBtn = document.getElementById("forceHotReloadBtn");
  const connectedKeyBar = document.getElementById("connectedKeyBar");
  const connectedKeyText = document.getElementById("connectedKeyText");
  const changeKeyBtn = document.getElementById("changeKeyBtn");
  const keyEditorBox = document.getElementById("keyEditorBox");
  const vocabListEl = document.getElementById("vocabList");
  const vocabCountBadge = document.getElementById("vocabCountBadge");
  const vocabSearchInput = document.getElementById("vocabSearchInput");
  const learningLangSelect = document.getElementById("learningLang");
  const exportVocabBtn = document.getElementById("exportVocabBtn");
  const exportAnkiBtn = document.getElementById("exportAnkiBtn");
  const clearVocabBtn = document.getElementById("clearVocabBtn");
  const subnavVocabBtn = document.getElementById("subnavVocabBtn");
  const subnavFlashcardBtn = document.getElementById("subnavFlashcardBtn");
  const subnavGlossaryBtn = document.getElementById("subnavGlossaryBtn");
  const paneVocabSub = document.getElementById("paneVocabSub");
  const paneFlashcardSub = document.getElementById("paneFlashcardSub");
  const flashcardStage = document.getElementById("flashcardStage");
  const paneGlossarySub = document.getElementById("paneGlossarySub");
  const exportBackupBtn = document.getElementById("exportBackupBtn");
  const importBackupBtn = document.getElementById("importBackupBtn");
  const importBackupFile = document.getElementById("importBackupFile");
  const glossarySrcInput = document.getElementById("glossarySrcInput");
  const glossaryTargetInput = document.getElementById("glossaryTargetInput");
  const addGlossaryBtn = document.getElementById("addGlossaryBtn");
  const glossaryListEl = document.getElementById("glossaryList");
  const glossaryCountBadge = document.getElementById("glossaryCountBadge");

  // Ngôn ngữ, Xưng hô & Phong cách
  const targetLangSelect = document.getElementById("targetLang");
  const secondaryLangSelect = document.getElementById("secondaryLang");
  const pronounStyleSelect = document.getElementById("pronounStyle");
  const translationStyleSelect = document.getElementById("translationStyle");
  const autoPersonaInput = document.getElementById("autoPersona");
  const smartMergeCaptionsInput = document.getElementById("smartMergeCaptions");
  const multiSpeakerSplitInput = document.getElementById("multiSpeakerSplit");
  const filterNonSpeechSubtitlesInput = document.getElementById("filterNonSpeechSubtitles");

  // Tùy chỉnh giao diện phụ đề
  const previewStage = document.getElementById("previewStage");
  const previewBox = document.getElementById("previewBox");
  const previewOrig = document.getElementById("previewOrig");
  const previewVi = document.getElementById("previewVi");
  const subBgStyleSelect = document.getElementById("subBgStyle");
  const subFontSelect = document.getElementById("subFont");
  const subBoxFitSelect = document.getElementById("subBoxFit");
  const subBoxPaddingSelect = document.getElementById("subBoxPadding");
  const subLineOrderSelect = document.getElementById("subLineOrder");
  const subTextAlignSelect = document.getElementById("subTextAlign");
  const subTextStrokeSelect = document.getElementById("subTextStroke");
  const overlayWidthInput = document.getElementById("overlayWidth");
  const overlayWidthVal = document.getElementById("overlayWidthVal");
  const subSizeInput = document.getElementById("subSize");
  const subSizeVal = document.getElementById("subSizeVal");
  const subBottomPosInput = document.getElementById("subBottomPos");
  const subBottomVal = document.getElementById("subBottomVal");
  const subLeftPosInput = document.getElementById("subLeftPos");
  const subLeftVal = document.getElementById("subLeftVal");
  const subBgOpacityInput = document.getElementById("subBgOpacity");
  const subBgOpacityVal = document.getElementById("subBgOpacityVal");
  const subBorderRadiusInput = document.getElementById("subBorderRadius");
  const subBorderRadiusVal = document.getElementById("subBorderRadiusVal");
  const subLineGapInput = document.getElementById("subLineGap");
  const subLineGapVal = document.getElementById("subLineGapVal");
  const posQuickChips = document.querySelectorAll(".pos-quick-chip");
  const subColorInput = document.getElementById("subColor");
  const subSecondColorInput = document.getElementById("subSecondColor");
  const resetStyleBtn = document.getElementById("resetStyleBtn");
  const swatches = document.querySelectorAll(".swatch");

  const saveBtn = document.getElementById("saveBtn");
  const testBtn = document.getElementById("testBtn");
  const status = document.getElementById("status");

  let keysByProvider = { groq: "", gemini: "" };
  let verifiedKey = "";
  let verifyToken = 0;
  let toastTimer = null;

  function triggerMicroToast(msg = "✨ Đã áp dụng!") {
    if (!microToast) return;
    microToast.textContent = msg;
    microToast.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      microToast.classList.remove("show");
    }, 1350);
  }

  const SUBTLE_EASTER_EGGS = [
    "🎬 Vietsub mượt đến mức cứ ngỡ đang cày bộ phim mới lúc nửa đêm...",
    "🍿 Chất lượng phụ đề nét căng chuẩn rạp, hội mê rổ phim nhìn là ưng bụng liền!",
    "🐸 Đổi bao nhiêu tên miền đi nữa thì Cóc vẫn ở đây dịch phim mới cho bạn!",
    "✨ Góc nhỏ cho dân sành phim: Nhặt trọn từng câu thoại vào chiếc rổ kỷ niệm!"
  ];
  let easterEggIdx = 0;

  function triggerToadHop() {
    if (!toadAvatarWrap) return;
    toadAvatarWrap.classList.remove("toad-hop");
    void toadAvatarWrap.offsetWidth;
    toadAvatarWrap.classList.add("toad-hop");
  }

  if (toadAvatarWrap) {
    toadAvatarWrap.style.cursor = "pointer";
    toadAvatarWrap.title = "Bấm vào Cóc để nghe tâm sự điện ảnh 🐸🍿";
    const handleToadActivate = () => {
      triggerToadHop();
      const quote = SUBTLE_EASTER_EGGS[easterEggIdx % SUBTLE_EASTER_EGGS.length];
      easterEggIdx++;
      setToadSay(quote);
      triggerMicroToast("🍿 Easter Egg Điện Ảnh!");
    };
    toadAvatarWrap.addEventListener("click", handleToadActivate);
    toadAvatarWrap.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleToadActivate();
      }
    });
  }

  function flashPreviewStage() {
    if (!previewStage) return;
    previewStage.classList.remove("preview-flash");
    void previewStage.offsetWidth;
    previewStage.classList.add("preview-flash");
    setTimeout(() => previewStage.classList.remove("preview-flash"), 450);
  }

  function animateTickRow(inputEl, labelText = "") {
    const row = inputEl?.closest(".checkbox-row, .pill-toggle");
    if (row) {
      row.classList.remove("tick-anim");
      void row.offsetWidth;
      row.classList.add("tick-anim");
    }
    triggerToadHop();
    if (labelText) {
      triggerMicroToast(`${inputEl.checked ? "✓ Bật" : "○ Tắt"}: ${labelText}`);
    }
  }

  // Chuyển Tab
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      const pane = document.getElementById(btn.dataset.tab);
      if (pane) pane.classList.add("active");
      triggerToadHop();
      updateLivePreview();
    });
  });

  function setToadSay(msg) {
    if (toadSpeech && msg) toadSpeech.textContent = msg;
  }

  function showStatus(msg, type = "ok") {
    if (!msg) {
      status.style.display = "none";
      status.textContent = "";
      status.className = "";
      return;
    }
    status.textContent = msg;
    status.className =
      type === "err" ? "status-err" : type === "wait" ? "status-wait" : "status-ok";
    status.style.display = "block";
  }

  function getMergedLanguageSamples() {
    const sharedSamples =
      typeof VieStorage !== "undefined" && VieStorage?.LANGUAGE_SAMPLES
        ? VieStorage.LANGUAGE_SAMPLES
        : {};
    return { ...sharedSamples, ...SAMPLE_SENTENCES };
  }

  function populateLanguageSelectors() {
    const langs =
      typeof VieStorage !== "undefined" && Array.isArray(VieStorage?.SUPPORTED_LANGUAGES)
        ? VieStorage.SUPPORTED_LANGUAGES
        : [];
    if (!langs.length) return;

    if (targetLangSelect) {
      const prev = targetLangSelect.value || "vi";
      targetLangSelect.innerHTML = "";
      langs.forEach((lang) => {
        const opt = document.createElement("option");
        opt.value = lang.code;
        opt.textContent = lang.name;
        targetLangSelect.appendChild(opt);
      });
      if ([...targetLangSelect.options].some((o) => o.value === prev)) {
        targetLangSelect.value = prev;
      }
    }

    if (secondaryLangSelect) {
      const prev = secondaryLangSelect.value || "orig";
      secondaryLangSelect.innerHTML = "";
      [
        { value: "orig", label: "Ngôn ngữ gốc của video (Khuyên dùng)" },
        { value: "none", label: "Tắt dòng phụ (Chỉ hiện 1 dòng)" }
      ].forEach((fixed) => {
        const opt = document.createElement("option");
        opt.value = fixed.value;
        opt.textContent = fixed.label;
        secondaryLangSelect.appendChild(opt);
      });
      langs.forEach((lang) => {
        const opt = document.createElement("option");
        opt.value = lang.code;
        opt.textContent = lang.name;
        secondaryLangSelect.appendChild(opt);
      });
      if ([...secondaryLangSelect.options].some((o) => o.value === prev)) {
        secondaryLangSelect.value = prev;
      }
    }

    if (learningLangSelect) {
      const prev = learningLangSelect.value || "all";
      learningLangSelect.innerHTML = "";
      const allOpt = document.createElement("option");
      allOpt.value = "all";
      allOpt.textContent = "🌍 Tất cả ngôn ngữ đã lưu";
      learningLangSelect.appendChild(allOpt);

      // Đưa các ngôn ngữ học phổ biến lên đầu danh sách (Anh, Trung, Nhật, Hàn, Pháp, Đức, TBN, Nga, Thái...)
      const priorityCodes = ["en", "zh-CN", "zh-TW", "ja", "ko", "fr", "de", "es", "ru", "th", "it", "pt"];
      const orderedLangs = [
        ...priorityCodes.map((c) => langs.find((l) => l.code === c)).filter(Boolean),
        ...langs.filter((l) => !priorityCodes.includes(l.code))
      ];
      orderedLangs.forEach((lang) => {
        const opt = document.createElement("option");
        opt.value = lang.code;
        opt.textContent = lang.label || lang.name;
        learningLangSelect.appendChild(opt);
      });
      if ([...learningLangSelect.options].some((o) => o.value === prev)) {
        learningLangSelect.value = prev;
      }
    }
  }

  populateLanguageSelectors();

  function renderToadStats(stats) {
    const s = stats && typeof stats === "object" ? stats : {};
    const xp = Number(s.xp) || 0;
    const streak = Number(s.streakDays) || 0;
    if (toadXpVal) toadXpVal.textContent = `${xp} XP`;
    if (toadStreakVal) toadStreakVal.textContent = `${streak} ngày`;
    if (toadXpBar) toadXpBar.title = `Kinh nghiệm học từ vựng: ${xp} XP • Chuỗi ${streak} ngày`;
  }

  function getLocalDateString(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  async function awardToadXp(delta = 5) {
    if (!chrome.storage?.local) return;
    const today = getLocalDateString();
    const data = await chrome.storage.local.get({
      toadStats: { xp: 0, streakDays: 0, lastStudyDate: "" }
    });
    const prev = data.toadStats || { xp: 0, streakDays: 0, lastStudyDate: "" };
    let streakDays = Math.max(0, Number(prev.streakDays) || 0);
    if (prev.lastStudyDate !== today) {
      const prevDate = prev.lastStudyDate ? new Date(`${prev.lastStudyDate}T00:00:00`) : null;
      const todayDate = new Date(`${today}T00:00:00`);
      const diffDays =
        prevDate && !Number.isNaN(prevDate.getTime())
          ? Math.round((todayDate.getTime() - prevDate.getTime()) / 86400000)
          : 99;
      streakDays = diffDays === 1 ? streakDays + 1 : 1;
    } else if (streakDays <= 0) {
      streakDays = 1;
    }
    const nextStats = {
      xp: Math.max(0, (Number(prev.xp) || 0) + delta),
      streakDays,
      lastStudyDate: today
    };
    await chrome.storage.local.set({ toadStats: nextStats });
    renderToadStats(nextStats);
    return nextStats;
  }

  function updateLivePreview() {
    if (!previewBox) return;
    const samples = getMergedLanguageSamples();
    const tLang = targetLangSelect.value || "vi";
    const sLang = secondaryLangSelect.value || "orig";
    const pStyle = pronounStyleSelect ? pronounStyleSelect.value : "auto";
    const showDual = dualSubInput.checked && sLang !== "none";

    previewOrig.style.display = showDual ? "block" : "none";
    previewOrig.textContent = samples[sLang] || samples.orig;
    previewOrig.setAttribute("dir", "auto");

    const tStyle = translationStyleSelect ? translationStyleSelect.value : "natural";
    if (tStyle === "unhinged") {
      previewVi.textContent = "💀 Quả rizz này skibidi vãi chưởng, múa quạt như Khá Bảnh ở Ohio luôn lil bro! 🐶🔥";
    } else if (tLang === "vi") {
      if (pStyle === "toi_ban") previewVi.textContent = samples.vi_toi;
      else if (pStyle === "anh_em") previewVi.textContent = samples.vi_anh;
      else previewVi.textContent = samples.vi_minh;
    } else {
      previewVi.textContent = samples[tLang] || samples.vi;
    }
    previewVi.setAttribute("dir", "auto");

    const fontStack = FONT_FAMILY_MAP[subFontSelect.value] || FONT_FAMILY_MAP.default;
    const scale = (parseFloat(subSizeInput.value) || 100) / 100;
    const primaryColor = subColorInput.value || "#fef08a";
    const secondColor = subSecondColorInput.value || "#e2e8f0";
    const bgStyle = subBgStyleSelect.value || "toad";
    const boxFit = subBoxFitSelect?.value === "fixed" ? "fixed" : "auto";
    const padMode = subBoxPaddingSelect?.value || "compact";
    const padMap = {
      minimal: [2, 7],
      compact: [4, 11],
      normal: [6, 14],
      spacious: [8, 18]
    };
    const [py, px] = padMap[padMode] || padMap.compact;

    const widthPct = Math.max(22, Math.min(98, Number(overlayWidthInput?.value) || 72));
    const parsedB = subBottomPosInput?.value !== "" ? Number(subBottomPosInput?.value) : 6;
    const bottomPct = Math.max(1, Math.min(86, Number.isFinite(parsedB) ? parsedB : 6));
    const parsedL = subLeftPosInput?.value !== "" ? Number(subLeftPosInput?.value) : 50;
    const leftPct = Math.max(12, Math.min(88, Number.isFinite(parsedL) ? parsedL : 50));
    const opacityNum = Math.max(20, Math.min(100, Number(subBgOpacityInput?.value) || 86));
    const opacityDec = +(opacityNum / 100).toFixed(2);
    const radiusPx = Math.max(
      0,
      Math.min(24, subBorderRadiusInput?.value !== "" && subBorderRadiusInput?.value != null ? Number(subBorderRadiusInput.value) : 10)
    );
    const lineGapPx = Math.max(
      0,
      Math.min(16, subLineGapInput?.value !== "" && subLineGapInput?.value != null ? Number(subLineGapInput.value) : 2)
    );
    const textAlign = subTextAlignSelect?.value || "center";
    const lineOrder = subLineOrderSelect?.value === "vi_top" ? "vi_top" : "orig_top";
    const textStroke = subTextStrokeSelect?.value || "normal";

    if (overlayWidthVal) overlayWidthVal.textContent = `${widthPct}%`;
    subSizeVal.textContent = `${subSizeInput.value}%`;
    subBottomVal.textContent = `${bottomPct}%`;
    if (subLeftVal) subLeftVal.textContent = `${leftPct}%`;
    if (subBgOpacityVal) subBgOpacityVal.textContent = `${opacityNum}%`;
    if (subBorderRadiusVal) subBorderRadiusVal.textContent = `${radiusPx}px`;
    if (subLineGapVal) subLineGapVal.textContent = `${lineGapPx}px`;

    previewBox.style.width = boxFit === "fixed" ? `${widthPct}%` : "fit-content";
    previewBox.style.maxWidth = `${Math.min(96, widthPct)}%`;
    previewBox.style.padding = `${Math.round(py * scale)}px ${Math.round(px * scale)}px`;
    previewBox.style.position = "absolute";
    previewBox.style.left = `${leftPct}%`;
    previewBox.style.transform = "translateX(-50%)";
    previewBox.style.bottom = `${bottomPct}%`;
    previewBox.style.fontFamily = fontStack;
    previewBox.style.borderRadius = `${radiusPx}px`;
    previewBox.style.textAlign = textAlign;
    previewOrig.style.order = lineOrder === "vi_top" ? "2" : "1";
    previewVi.style.order = lineOrder === "vi_top" ? "1" : "2";
    previewOrig.style.marginBottom = lineOrder === "vi_top" ? "0px" : `${lineGapPx}px`;
    previewVi.style.marginBottom = lineOrder === "vi_top" ? `${lineGapPx}px` : "0px";
    previewOrig.style.color = secondColor;
    previewOrig.style.fontSize = `${Math.round(10.5 * scale)}px`;
    previewVi.style.color = primaryColor;
    previewVi.style.fontSize = `${Math.round(13.5 * scale)}px`;

    // Clamp previewBox strictly inside #previewStage bounds so extreme size/position never clips
    if (previewStage) {
      const stageW = previewStage.clientWidth || 0;
      const stageH = previewStage.clientHeight || 0;
      if (stageW > 0 && stageH > 0) {
        const padX = 6;
        const padTop = 6;
        const padBottom = 6;
        const maxAllowedW = Math.max(40, stageW - padX * 2);
        if (previewBox.offsetWidth > maxAllowedW) {
          previewBox.style.maxWidth = `${maxAllowedW}px`;
        }
        const boxW = Math.min(previewBox.offsetWidth || 0, maxAllowedW);
        let centerX = (leftPct / 100) * stageW;
        const minCenter = padX + boxW / 2;
        const maxCenter = stageW - padX - boxW / 2;
        centerX = minCenter <= maxCenter ? Math.max(minCenter, Math.min(maxCenter, centerX)) : stageW / 2;
        previewBox.style.left = `${Math.round(centerX)}px`;

        const boxH = previewBox.offsetHeight || 0;
        let bottomPx = (bottomPct / 100) * stageH;
        const maxBottomPx = Math.max(padBottom, stageH - boxH - padTop);
        bottomPx = Math.max(padBottom, Math.min(maxBottomPx, bottomPx));
        previewBox.style.bottom = `${Math.round(bottomPx)}px`;
      }
    }

    // Áp dụng kiểu khung nền & viền chữ cho Preview
    previewBox.style.backdropFilter = "none";
    previewOrig.style.webkitTextStroke = "0 transparent";
    previewVi.style.webkitTextStroke = "0 transparent";
    if (textStroke === "none") {
      previewOrig.style.textShadow = "none";
      previewVi.style.textShadow = "none";
    } else if (textStroke === "soft") {
      previewOrig.style.textShadow = "0 1px 2px rgba(0,0,0,0.88)";
      previewVi.style.textShadow = "0 1px 2px rgba(0,0,0,0.9)";
    } else if (textStroke === "bold") {
      previewOrig.style.webkitTextStroke = "1px rgba(0,0,0,0.95)";
      previewVi.style.webkitTextStroke = "1.2px rgba(0,0,0,0.95)";
      previewOrig.style.textShadow = "-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000";
      previewVi.style.textShadow = "-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000";
    } else if (textStroke === "heavy") {
      previewOrig.style.webkitTextStroke = "1.5px rgba(0,0,0,0.98)";
      previewVi.style.webkitTextStroke = "2px rgba(0,0,0,0.98)";
      previewOrig.style.textShadow = "-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000";
      previewVi.style.textShadow = "-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000";
    } else {
      previewOrig.style.textShadow = "0 1px 2px rgba(0,0,0,0.9)";
      previewVi.style.textShadow = "0 1px 3px rgba(0,0,0,0.95)";
    }

    if (bgStyle === "toad") {
      previewBox.style.background =
        `linear-gradient(135deg, rgba(12, 18, 34, ${opacityDec}) 0%, rgba(23, 37, 68, ${opacityDec}) 100%)`;
      previewBox.style.border = "1.5px solid rgba(251, 191, 36, 0.55)";
    } else if (bgStyle === "glass") {
      previewBox.style.background = `rgba(15, 23, 42, ${+(opacityDec * 0.78).toFixed(2)})`;
      previewBox.style.border = "1px solid rgba(255, 255, 255, 0.16)";
    } else if (bgStyle === "dark") {
      previewBox.style.background = `rgba(4, 6, 10, ${Math.min(0.98, +(opacityDec + 0.08).toFixed(2))})`;
      previewBox.style.border = "1px solid rgba(255, 255, 255, 0.08)";
    } else if (bgStyle === "emerald") {
      previewBox.style.background =
        `linear-gradient(135deg, rgba(6, 36, 30, ${opacityDec}) 0%, rgba(10, 56, 44, ${opacityDec}) 100%)`;
      previewBox.style.border = "1.5px solid rgba(52, 211, 153, 0.55)";
    } else if (bgStyle === "cinema") {
      previewBox.style.background =
        `linear-gradient(180deg, rgba(8, 10, 16, ${Math.min(0.98, +(opacityDec * 0.96).toFixed(2))}) 0%, rgba(20, 16, 12, ${+(opacityDec * 0.92).toFixed(2)}) 100%)`;
      previewBox.style.border = "1px solid rgba(251, 191, 36, 0.25)";
    } else if (bgStyle === "outline") {
      previewBox.style.background = "transparent";
      previewBox.style.border = "none";
      if (textStroke !== "none") {
        previewOrig.style.textShadow =
          "-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000";
        previewVi.style.textShadow =
          "-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000";
      }
    }

    swatches.forEach((sw) => {
      sw.classList.toggle(
        "active",
        sw.dataset.color.toLowerCase() === primaryColor.toLowerCase()
      );
    });
  }

  function maskKey(k) {
    const trimmed = (k || "").trim();
    if (trimmed.length <= 12) return trimmed;
    return `${trimmed.slice(0, 7)}•••${trimmed.slice(-4)}`;
  }

  function showCompactConnectedMode(key, providerName) {
    if (!connectedKeyBar || !keyEditorBox) return;
    const pLabel = providerName === "groq" ? "Groq Cloud" : "Google Gemini";
    if (connectedKeyText) {
      connectedKeyText.innerHTML = `Đã kết nối <b>${pLabel}</b> (${maskKey(key)})`;
    }
    connectedKeyBar.style.display = "flex";
    keyEditorBox.style.display = "none";
  }

  function showKeyEditorMode() {
    if (!connectedKeyBar || !keyEditorBox) return;
    connectedKeyBar.style.display = "none";
    keyEditorBox.style.display = "block";
  }

  if (changeKeyBtn) {
    changeKeyBtn.addEventListener("click", () => {
      showKeyEditorMode();
      apiKeyInput.focus();
      apiKeyInput.select();
    });
  }

  function hideModelList() {
    if (!modelField) return;
    modelField.style.display = "none";
    modelSelect.innerHTML = "";
    if (modelCount) modelCount.textContent = "";
    detectedModelBadge.style.display = "none";
    showKeyEditorMode();
  }

  function showModelList(models, activeModel, preferredSetting = "auto") {
    if (!modelField) return;
    const list = Array.isArray(models)
      ? models.filter((m) => m && !m.includes("gemini-1.5") && !m.includes("gemini-1.0"))
      : [];
    if (
      activeModel &&
      activeModel !== "auto" &&
      !activeModel.includes("gemini-1.5") &&
      !list.includes(activeModel)
    ) {
      list.unshift(activeModel);
    }

    modelSelect.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = "✨ Tự động xoay vòng Model (Âm thầm đổi khi hết Quota)";
    modelSelect.appendChild(autoOpt);

    for (const m of list) {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m === activeModel ? `✓ ${m} (Đang chạy)` : m;
      modelSelect.appendChild(opt);
    }

    if (preferredSetting && preferredSetting !== "auto" && list.includes(preferredSetting)) {
      modelSelect.value = preferredSetting;
    } else {
      modelSelect.value = "auto";
    }

    if (modelCount) modelCount.textContent = `${list.length} model`;
    modelField.style.display = list.length > 0 ? "block" : "none";

    if (activeModel) {
      detectedModelBadge.textContent = `✓ Đang chạy: ${activeModel} (Tự chuyển nếu hết Quota)`;
      detectedModelBadge.style.display = "inline-block";
    } else {
      detectedModelBadge.style.display = "none";
    }
    if (list.length > 0 && apiKeyInput.value.trim()) {
      showCompactConnectedMode(apiKeyInput.value.trim(), providerSelect.value);
    }
  }

  const freeAiSection = document.getElementById("freeAiSection");
  const gtxSection = document.getElementById("gtxSection");
  const freeAiTestBtn = document.getElementById("freeAiTestBtn");
  const freeAiStatus = document.getElementById("freeAiStatus");
  const useFreeAiInstantBtn = document.getElementById("useFreeAiInstantBtn");

  const FRIENDLY_PROVIDER_NAMES = {
    free_ai: "Free Cloud AI (0-Key)",
    gtx: "Google Neural 5-Mirror",
    gemini: "Google Gemini",
    groq: "Groq Cloud LPU",
    openai: "Cloud AI Đa Hãng",
    ollama: "Local AI (Ollama/LM)"
  };

  freeAiTestBtn?.addEventListener("click", () => {
    if (freeAiStatus) freeAiStatus.innerHTML = "⏳ Đang kiểm tra hệ thống Free AI Đa Tầng (0-Key)...";
    chrome.runtime.sendMessage({ type: "TEST_API", provider: "free_ai" }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        const errText = res?.error || chrome.runtime.lastError?.message || "Lỗi kết nối Free AI";
        if (freeAiStatus) freeAiStatus.innerHTML = `<span style="color:#f87171">✗ ${escapeHtml(errText)}</span>`;
        return;
      }
      const warn = res.warning ? `<br/><span style="color:#fef08a;font-size:11px;">⚡ ${escapeHtml(res.warning)}</span>` : "";
      if (freeAiStatus) {
        freeAiStatus.innerHTML = `<span style="color:#34d399;font-weight:600">✓ Sẵn sàng! [${escapeHtml(res.modelUsed || "Free AI Đa Tầng")}]</span><br/><span style="opacity:0.9">Bản dịch thử: "${escapeHtml(res.sample || "")}"</span>${warn}`;
      }
      chrome.storage.local.set({ provider: "free_ai" }, () => refreshEngineHealth());
    });
  });

  useFreeAiInstantBtn?.addEventListener("click", () => {
    providerSelect.value = "free_ai";
    updateProviderUI("free_ai");
    hideModelList();
    chrome.storage.local.set({ provider: "free_ai" }, () => refreshEngineHealth());
    triggerToadHop();
    triggerMicroToast("🌸 Đã bật Free Cloud AI (0-Key)!");
    setToadSay("Ộp! Đã bật Free Cloud AI Đa Tầng — mở video xem ngay không cần Key! 🐸🌸");
    showStatus("✓ Đã chuyển sang Free Cloud AI Đa Tầng (Không cần API Key) — Mở video là dịch ngay!", "ok");
  });

  function updateProviderUI(provider, keepCurrentKeyInput = false) {
    const hasOwnSection = provider === "gtx" || provider === "free_ai" || provider === "ollama" || provider === "openai";
    apiSection.style.display = hasOwnSection ? "none" : "block";
    testBtn.style.display = hasOwnSection ? "none" : "inline-block";
    if (freeAiSection) {
      freeAiSection.style.display = provider === "free_ai" ? "block" : "none";
    }
    if (gtxSection) {
      gtxSection.style.display = provider === "gtx" ? "block" : "none";
    }

    if (provider === "groq") {
      apiKeyLabel.textContent = "Groq API Key (gsk_...):";
      getKeyLink.textContent = "Lấy key Groq Free ↗";
      getKeyLink.href = "https://console.groq.com/keys";
      if (!keepCurrentKeyInput) apiKeyInput.value = keysByProvider.groq || "";
    } else if (provider === "gemini") {
      apiKeyLabel.textContent = "Gemini API Key (AIza... / AQ.):";
      getKeyLink.textContent = "Lấy key Gemini Free ↗";
      getKeyLink.href = "https://aistudio.google.com/apikey?vie_auto_import=1";
      if (!keepCurrentKeyInput) apiKeyInput.value = keysByProvider.gemini || "";
    }
  }

  function detectProviderFromKey(key) {
    if (typeof VieStorage !== "undefined" && VieStorage?.detectProviderFromKey) {
      return VieStorage.detectProviderFromKey(key);
    }
    if (key.startsWith("gsk_")) return "groq";
    if (key.startsWith("AQ.") || key.startsWith("AIza")) return "gemini";
    if (key.startsWith("sk-or-")) return "openai";
    return "";
  }

  function parseMultiKeysFromText(rawText) {
    const tokens = String(rawText || "")
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const out = [];
    const seen = new Set();
    for (const tok of tokens) {
      const m = tok.match(CLIPBOARD_KEY_REGEX);
      const cand = m ? m[1] : tok;
      if (cand && cand.length >= 12 && detectProviderFromKey(cand) && !seen.has(cand)) {
        seen.add(cand);
        out.push(cand);
      }
    }
    return out;
  }

  // Đọc dữ liệu đã lưu
  const stored = await chrome.storage.local.get({
    enabled: true,
    dualSub: true,
    provider: "gemini",
    apiKey: "",
    backupKeys: "",
    groqApiKey: "",
    geminiApiKey: "",
    model: "auto",
    detectedModel: "",
    availableModels: [],
    verifiedKey: "",
    fallbackToFree: true,
    autoAudioNoCC: true,
    softenProfanity: true,
    hoverPauseDict: true,
    selectionTranslate: true,
    hotkeysEnabled: true,
    autoCheckUpdates: true,
    autoApplyUpdates: true,
    mobileFloatingDock: true,
    savedVocab: [],
    toadStats: { xp: 0, streakDays: 0, lastStudyDate: "" },
    learningLang: "all",
    customGlossary: [],
    autoPersona: true,
    smartMergeCaptions: true,
    multiSpeakerSplit: true,
    filterNonSpeechSubtitles: true,
    targetLang: "vi",
    secondaryLang: "orig",
    pronounStyle: "auto",
    translationStyle: "natural",
    subFont: "default",
    subBoxFit: "auto",
    subBoxPadding: "compact",
    subLineOrder: "orig_top",
    subTextAlign: "center",
    subTextStroke: "normal",
    subBgOpacity: "86",
    subBorderRadius: "10",
    subLineGap: "2",
    customSubPos: false,
    overlayWidth: 72,
    subSize: "100",
    subColor: "#fef08a",
    subSecondColor: "#e2e8f0",
    subBgStyle: "toad",
    subBottomPos: "6",
    subLeftPos: "50"
  });

  const storedMainKey = String(stored.apiKey || "").trim();
  const detectedStoredKeyProv = detectProviderFromKey(storedMainKey);
  keysByProvider.groq =
    stored.groqApiKey ||
    (detectedStoredKeyProv === "groq" || (!detectedStoredKeyProv && stored.provider === "groq")
      ? storedMainKey
      : "");
  keysByProvider.gemini =
    stored.geminiApiKey ||
    (detectedStoredKeyProv === "gemini" || (!detectedStoredKeyProv && stored.provider === "gemini")
      ? storedMainKey
      : "");

  const backupKeysEl = document.getElementById("backupKeys");
  let backupSaveTimer = null;
  function commitBackupKeysChange(allowPromotePrimary = false) {
    if (!backupKeysEl) return;
    const rawVal = backupKeysEl.value.trim();
    const parsedKeys = parseMultiKeysFromText(rawVal);
    const hasMainKey =
      providerSelect.value === "openai"
        ? Boolean(document.getElementById("openaiApiKey")?.value?.trim())
        : Boolean(apiKeyInput.value.trim());

    if (allowPromotePrimary && !hasMainKey && parsedKeys.length > 0) {
      const [firstKey, ...restKeys] = parsedKeys;
      const detectedFirst = detectProviderFromKey(firstKey);
      const nextBackupStr = restKeys.join("\n");
      backupKeysEl.value = nextBackupStr;
      if (detectedFirst === "openai") {
        chrome.storage.local.set({ backupKeys: nextBackupStr }, () => refreshEngineHealth());
        applyDetectedOpenAiKey(firstKey, true);
        return;
      }
      if (detectedFirst === "gemini" || detectedFirst === "groq") {
        providerSelect.value = detectedFirst;
        keysByProvider[detectedFirst] = firstKey;
        updateProviderUI(detectedFirst, true);
        apiKeyInput.value = firstKey;
        chrome.storage.local.set(
          {
            provider: detectedFirst,
            apiKey: firstKey,
            backupKeys: nextBackupStr,
            [`${detectedFirst}ApiKey`]: firstKey
          },
          () => refreshEngineHealth()
        );
        verifyKey(firstKey);
        return;
      }
    }

    chrome.storage.local.set({ backupKeys: rawVal }, () => refreshEngineHealth());
  }
  if (backupKeysEl) {
    backupKeysEl.value = stored.backupKeys || "";
    backupKeysEl.addEventListener("input", () => {
      if (backupSaveTimer) clearTimeout(backupSaveTimer);
      backupSaveTimer = setTimeout(() => {
        backupSaveTimer = null;
        commitBackupKeysChange(true);
      }, 200);
    });
    backupKeysEl.addEventListener("paste", () => {
      if (backupSaveTimer) clearTimeout(backupSaveTimer);
      backupSaveTimer = setTimeout(() => {
        backupSaveTimer = null;
        commitBackupKeysChange(true);
      }, 60);
    });
    backupKeysEl.addEventListener("change", () => {
      if (backupSaveTimer) {
        clearTimeout(backupSaveTimer);
        backupSaveTimer = null;
      }
      commitBackupKeysChange(false);
    });
  }

  enabledInput.checked = Boolean(stored.enabled);
  dualSubInput.checked = Boolean(stored.dualSub);
  providerSelect.value = stored.provider || "gemini";
  fallbackInput.checked = Boolean(stored.fallbackToFree);
  autoAudioNoCCInput.checked = Boolean(stored.autoAudioNoCC);
  if (softenProfanityInput) softenProfanityInput.checked = stored.softenProfanity !== false;
  if (hoverPauseDictInput) hoverPauseDictInput.checked = stored.hoverPauseDict !== false;
  if (selectionTranslateInput) selectionTranslateInput.checked = stored.selectionTranslate !== false;
  if (hotkeysEnabledInput) hotkeysEnabledInput.checked = stored.hotkeysEnabled !== false;
  if (autoCheckUpdatesInput) autoCheckUpdatesInput.checked = stored.autoCheckUpdates !== false;
  if (autoApplyUpdatesInput) autoApplyUpdatesInput.checked = stored.autoApplyUpdates !== false;
  if (mobileFloatingDockInput) mobileFloatingDockInput.checked = stored.mobileFloatingDock !== false;
  renderToadStats(stored.toadStats);
  if (autoPersonaInput) autoPersonaInput.checked = stored.autoPersona !== false;
  if (smartMergeCaptionsInput) smartMergeCaptionsInput.checked = stored.smartMergeCaptions !== false;
  if (multiSpeakerSplitInput) multiSpeakerSplitInput.checked = stored.multiSpeakerSplit !== false;
  if (filterNonSpeechSubtitlesInput) filterNonSpeechSubtitlesInput.checked = stored.filterNonSpeechSubtitles !== false;

  targetLangSelect.value = stored.targetLang || "vi";
  secondaryLangSelect.value = stored.secondaryLang || "orig";
  if (learningLangSelect) learningLangSelect.value = stored.learningLang || "all";
  if (pronounStyleSelect) pronounStyleSelect.value = stored.pronounStyle || "auto";
  translationStyleSelect.value = stored.translationStyle || "natural";

  subBgStyleSelect.value = stored.subBgStyle || "toad";
  subFontSelect.value = stored.subFont || "default";
  if (subBoxFitSelect) subBoxFitSelect.value = stored.subBoxFit || "auto";
  if (subBoxPaddingSelect) subBoxPaddingSelect.value = stored.subBoxPadding || "compact";
  if (subLineOrderSelect) subLineOrderSelect.value = stored.subLineOrder || "orig_top";
  if (subTextAlignSelect) subTextAlignSelect.value = stored.subTextAlign || "center";
  if (subTextStrokeSelect) subTextStrokeSelect.value = stored.subTextStroke || "normal";
  if (overlayWidthInput) overlayWidthInput.value = stored.overlayWidth || 72;
  subSizeInput.value = stored.subSize || "100";
  subBottomPosInput.value = stored.subBottomPos ?? "6";
  if (subLeftPosInput) subLeftPosInput.value = stored.subLeftPos ?? "50";
  if (subBgOpacityInput) subBgOpacityInput.value = stored.subBgOpacity || "86";
  if (subBorderRadiusInput) subBorderRadiusInput.value = stored.subBorderRadius ?? "10";
  if (subLineGapInput) subLineGapInput.value = stored.subLineGap ?? "2";
  subColorInput.value = stored.subColor || "#fef08a";
  subSecondColorInput.value = stored.subSecondColor || "#e2e8f0";

  updateProviderUI(providerSelect.value);
  updateLivePreview();

  verifiedKey = stored.verifiedKey || "";
  const currentKey = apiKeyInput.value.trim();
  if (
    currentKey &&
    currentKey === verifiedKey &&
    providerSelect.value !== "gtx" &&
    providerSelect.value !== "free_ai" &&
    providerSelect.value !== "ollama" &&
    providerSelect.value !== "openai"
  ) {
    const fallbackModels =
      providerSelect.value === "groq"
        ? ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]
        : ["gemini-2.5-flash-lite", "gemini-2.0-flash-lite", "gemini-2.0-flash"];
    const modelsToShow = stored.availableModels.length > 0 ? stored.availableModels : fallbackModels;
    const activeModel =
      stored.detectedModel || (stored.availableModels.length > 0 ? stored.availableModels[0] : "");
    showModelList(modelsToShow, activeModel, stored.model || "auto");
    setToadSay(
      activeModel
        ? `Ộp! Đang kết nối mượt mà với [${activeModel}] 🐸🎧`
        : `Ộp! Đã kết nối mượt mà với ${FRIENDLY_PROVIDER_NAMES[providerSelect.value] || providerSelect.value} 🐸🎧`
    );
  } else {
    hideModelList();
  }

  const localManifestVersion = (chrome.runtime.getManifest && chrome.runtime.getManifest()?.version) || "1.0.0";
  if (checkUpdateMiniBtn) {
    checkUpdateMiniBtn.textContent = `v${localManifestVersion} ↻`;
  }

  function formatCooldownTimer(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, "0")}`;
  }

  function renderPoolHealthMatrix(poolHealth, testResults = null, exhaustedModelPools = []) {
    if (!poolHealthList) return;
    const items = Array.isArray(poolHealth) ? poolHealth : [];
    const testMap = new Map();
    if (Array.isArray(testResults)) {
      testResults.forEach((r) => {
        if (r && r.masked) testMap.set(r.masked, r);
      });
    }
    if (!items.length) {
      poolHealthList.innerHTML = `<div style="color:#94a3b8;font-size:10.5px;">Chưa có API Key nào trong Pool (đang chạy chế độ 0-Key hoặc chưa nhập Key).</div>`;
      return;
    }
    const rowsHtml = items
      .map((item) => {
        const tested = testMap.get(item.masked);
        const cdSec = Number(item.cooldownSec) || 0;
        const modelCds = Array.isArray(item.modelCooldowns) ? item.modelCooldowns : [];
        let badgeClass = "is-ok";
        let badgeText = "✓ Active";
        if (tested) {
          if (tested.ok) {
            badgeClass = "is-ok";
            badgeText = "✓ 200 OK";
          } else {
            badgeClass = "is-err";
            badgeText = `✗ ${tested.status || "ERR"}${tested.error ? ` (${String(tested.error).slice(0, 28)})` : ""}`;
          }
        } else if (cdSec > 0) {
          const isHardErr = /401|403|billing|invalid|permission/i.test(String(item.reason || ""));
          badgeClass = isHardErr ? "is-err" : "is-cool";
          badgeText = isHardErr
            ? `${item.reason || "403/Billing"}`
            : `Cooldown ${formatCooldownTimer(cdSec)}`;
        } else if (item.active) {
          badgeClass = modelCds.length > 0 ? "is-cool" : "is-ok";
          badgeText = modelCds.length > 0 ? `✓ Active (${modelCds.length} model chờ)` : "✓ Active";
        } else {
          badgeClass = modelCds.length > 0 ? "is-cool" : "is-standby";
          badgeText = modelCds.length > 0 ? `● Standby (${modelCds.length} model chờ)` : "● Standby";
        }
        const provLabel = escapeHtml(item.label || item.provider || "");
        const modelTitle = modelCds.length
          ? `Model đang cooldown: ${modelCds.map((m) => `${m.model} (${formatCooldownTimer(m.cooldownSec)})`).join(", ")}`
          : "";
        return `
          <div class="pool-health-item" ${modelTitle ? `title="${escapeHtml(modelTitle)}"` : ""}>
            <span class="pool-health-key" title="${escapeHtml(item.masked || "")}">${provLabel ? `<b>${provLabel}</b> ` : ""}${escapeHtml(item.masked || "")}</span>
            <span class="pool-health-badge ${badgeClass}">${escapeHtml(badgeText)}</span>
          </div>`;
      })
      .join("");
    const exhaustedNote = Array.isArray(exhaustedModelPools) && exhaustedModelPools.length
      ? `<div class="pool-health-models-note">⚡ Model đã tự chuyển do hết Pool: ${exhaustedModelPools
          .map((m) => `${escapeHtml(m.model)} (${formatCooldownTimer(m.cooldownSec)})`)
          .join(", ")}</div>`
      : "";
    poolHealthList.innerHTML = rowsHtml + exhaustedNote;
  }

  let engineHealthAutoTimer = null;
  function scheduleEngineHealthAutoRefresh(active) {
    if (engineHealthAutoTimer) {
      clearTimeout(engineHealthAutoTimer);
      engineHealthAutoTimer = null;
    }
    if (!active) return;
    engineHealthAutoTimer = setTimeout(() => {
      engineHealthAutoTimer = null;
      refreshEngineHealth();
    }, 5000);
  }
  window.addEventListener("unload", () => scheduleEngineHealthAutoRefresh(false));

  function refreshEngineHealth() {
    if (!engineHealthText) return;
    chrome.runtime.sendMessage({ type: "GET_ENGINE_STATS" }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) return;
      const st = res.stats || {};
      const selectedProv = providerSelect?.value || "gemini";
      const poolItems = Array.isArray(res.poolHealth) ? res.poolHealth : [];
      const hasHealthyKey = poolItems.some((x) => x && x.healthy);
      const allKeysCooling = poolItems.length > 0 && poolItems.every((x) => !x.healthy);
      const isStaleGtx =
        st.lastProvider === "gtx" &&
        selectedProv !== "gtx" &&
        (hasHealthyKey || selectedProv === "ollama" || (selectedProv === "free_ai" && !allKeysCooling));
      const rawProv =
        !isStaleGtx && st.totalTranslated > 0 && st.lastProvider ? st.lastProvider : selectedProv;
      const friendlyName = FRIENDLY_PROVIDER_NAMES[rawProv] || rawProv;
      const lastInfo =
        st.lastModel && rawProv === st.lastProvider && rawProv !== "gtx"
          ? `${friendlyName} (${st.lastModel})`
          : friendlyName;
      const earliestSec = Number(res.earliestCooldownSec) || 0;
      const recoveryHint =
        allKeysCooling && selectedProv !== "gtx" && earliestSec > 0
          ? ` (Tự hồi AI sau ${formatCooldownTimer(earliestSec)})`
          : "";
      engineHealthText.textContent = `⚡ ${lastInfo}${recoveryHint} • Đã dịch: ${st.totalTranslated || 0} • Cache: ${res.cacheSize || 0}`;
      const hasAnyCooldown = (Number(res.cooldownKeysCount) || 0) > 0 || (Number(res.cooldownModelsCount) || 0) > 0;
      if (resetCooldownBtn) {
        resetCooldownBtn.style.display = hasAnyCooldown ? "inline-flex" : "none";
      }
      if (togglePoolHealthBtn && Array.isArray(res.poolHealth)) {
        const total = res.poolHealth.length;
        const down = res.poolHealth.filter((x) => (Number(x.cooldownSec) || 0) > 0).length;
        togglePoolHealthBtn.textContent = total > 0 ? (down > 0 ? `🔑 Pool (${total - down}/${total})` : `🔑 Pool (${total})`) : "🔑 Pool";
      }
      renderPoolHealthMatrix(res.poolHealth || [], null, res.exhaustedModelPools || []);
      scheduleEngineHealthAutoRefresh(hasAnyCooldown);
    });
  }
  refreshEngineHealth();

  togglePoolHealthBtn?.addEventListener("click", () => {
    if (!poolHealthPanel) return;
    const isHidden = poolHealthPanel.style.display === "none";
    poolHealthPanel.style.display = isHidden ? "block" : "none";
    togglePoolHealthBtn.setAttribute("aria-expanded", isHidden ? "true" : "false");
    if (isHidden) refreshEngineHealth();
  });

  testAllPoolKeysBtn?.addEventListener("click", () => {
    testAllPoolKeysBtn.disabled = true;
    const prevLabel = testAllPoolKeysBtn.textContent;
    testAllPoolKeysBtn.textContent = "⏳ Đang test Pool...";
    chrome.runtime.sendMessage({ type: "TEST_ALL_POOL_KEYS" }, (res) => {
      testAllPoolKeysBtn.disabled = false;
      testAllPoolKeysBtn.textContent = prevLabel;
      if (chrome.runtime.lastError || !res?.ok) {
        showStatus(`⚠ Không thể test Pool: ${res?.error || chrome.runtime.lastError?.message || "Lỗi"}`, "err");
        return;
      }
      const results = Array.isArray(res.results) ? res.results : [];
      const okCount = results.filter((r) => r.ok).length;
      chrome.runtime.sendMessage({ type: "GET_ENGINE_STATS" }, (statsRes) => {
        if (!chrome.runtime.lastError && statsRes?.ok) {
          renderPoolHealthMatrix(statsRes.poolHealth || [], results, statsRes.exhaustedModelPools || []);
          const hasAnyCd = (Number(statsRes.cooldownKeysCount) || 0) > 0 || (Number(statsRes.cooldownModelsCount) || 0) > 0;
          if (resetCooldownBtn) {
            resetCooldownBtn.style.display = hasAnyCd ? "inline-flex" : "none";
          }
        }
      });
      triggerMicroToast(`🧪 Pool: ${okCount}/${results.length} Key OK`);
    });
  });

  function handleResetAllCooldowns(btnEl = null) {
    if (btnEl) btnEl.disabled = true;
    chrome.runtime.sendMessage({ type: "RESET_COOLDOWNS" }, (res) => {
      if (btnEl) btnEl.disabled = false;
      if (chrome.runtime.lastError || !res?.ok) {
        triggerMicroToast("⚠ Không thể reset cooldown lúc này");
        return;
      }
      window.VieSfx?.croak?.();
      triggerMicroToast("↺ Đã reset toàn bộ cooldown Key & Model API!");
      refreshEngineHealth();
    });
  }

  resetCooldownBtn?.addEventListener("click", () => handleResetAllCooldowns(resetCooldownBtn));
  poolResetCooldownBtn?.addEventListener("click", () => handleResetAllCooldowns(poolResetCooldownBtn));

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === "VIE_COOLDOWN_RECOVERED") {
        if (typeof refreshEngineHealth === "function") refreshEngineHealth();
        if (msg.reason !== "manual_reset") {
          triggerMicroToast("🔔 Key/Model đã hết cooldown — đang tự động dịch tiếp!");
        }
      }
    });
  }

  function isRestrictedTabUrl(url) {
    const tabUrl = String(url || "").trim();
    if (!tabUrl) return true;
    return (
      /^(chrome|edge|about|chrome-extension|moz-extension|devtools|view-source):/i.test(tabUrl) ||
      /^https?:\/\/chromewebstore\.google\.com/i.test(tabUrl) ||
      /^https?:\/\/microsoftedge\.microsoft\.com\/addons/i.test(tabUrl)
    );
  }

  let isFullTabMode = false;
  let currentPopupTabId = null;

  function populateMobileTargetTabs() {
    if (!isFullTabMode || !mobileTargetTabSelect || !chrome.tabs?.query) return;
    const prevVal = mobileTargetTabSelect.value;
    chrome.tabs.query({}, (allTabs) => {
      const usable = (allTabs || [])
        .filter((t) => t?.id && t.id !== currentPopupTabId && !isRestrictedTabUrl(t.url))
        .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
      mobileTargetTabSelect.innerHTML = "";
      if (!usable.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "(Chưa có tab web nào đang mở)";
        mobileTargetTabSelect.appendChild(opt);
        return;
      }
      usable.forEach((t) => {
        const opt = document.createElement("option");
        opt.value = String(t.id);
        const title = (t.title || t.url || `Tab #${t.id}`).slice(0, 48);
        opt.textContent = title;
        mobileTargetTabSelect.appendChild(opt);
      });
      if (prevVal && [...mobileTargetTabSelect.options].some((o) => o.value === prevVal)) {
        mobileTargetTabSelect.value = prevVal;
      }
    });
  }

  if (chrome.tabs?.getCurrent) {
    chrome.tabs.getCurrent((tab) => {
      if (tab?.id) {
        isFullTabMode = true;
        currentPopupTabId = tab.id;
        if (mobileTabTargetRow) mobileTabTargetRow.style.display = "flex";
        populateMobileTargetTabs();
      }
    });
  }

  refreshTargetTabsBtn?.addEventListener("click", () => {
    populateMobileTargetTabs();
    triggerMicroToast("↻ Đã cập nhật danh sách tab!");
  });

  function activateTargetTabIfFullMode(targetTab) {
    if (isFullTabMode && targetTab?.id && chrome.tabs?.update) {
      chrome.tabs.update(targetTab.id, { active: true });
    }
  }

  function sendToActiveTab(payload, onDone) {
    if (!chrome.tabs?.query) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (activeTabs) => {
      const activeTab = activeTabs?.[0];
      const dispatchToTab = (targetTab) => {
        if (!targetTab?.id) {
          showStatus("⚠ Không tìm thấy tab đang mở.", "err");
          return;
        }
        if (isRestrictedTabUrl(targetTab.url)) {
          showStatus(
            "⚠ Không thể chạy trên trang nội bộ trình duyệt (chrome://, edge://, New Tab...). Hãy mở một trang web thông thường!",
            "err"
          );
          return;
        }
        chrome.tabs.sendMessage(targetTab.id, payload, (res) => {
          if (chrome.runtime.lastError) {
            showStatus("⚠ Hãy tải lại trang web (Ctrl+R hoặc nút ↻) rồi thử lại nhé!", "err");
            return;
          }
          if (typeof onDone === "function") onDone(res, targetTab);
        });
      };

      const selectedTabId = isFullTabMode && mobileTargetTabSelect?.value ? Number(mobileTargetTabSelect.value) : 0;
      if (selectedTabId && chrome.tabs?.get) {
        chrome.tabs.get(selectedTabId, (pickedTab) => {
          if (!chrome.runtime.lastError && pickedTab?.id && !isRestrictedTabUrl(pickedTab.url)) {
            dispatchToTab(pickedTab);
            return;
          }
          if (activeTab?.id && !isRestrictedTabUrl(activeTab.url)) {
            dispatchToTab(activeTab);
            return;
          }
          chrome.tabs.query({ currentWindow: true }, (winTabs) => {
            const usableInWin = (winTabs || [])
              .filter((t) => t?.id && t.id !== activeTab?.id && !isRestrictedTabUrl(t.url))
              .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
            if (usableInWin.length > 0) {
              dispatchToTab(usableInWin[0]);
              return;
            }
            chrome.tabs.query({}, (allTabs) => {
              const usableGlobal = (allTabs || [])
                .filter((t) => t?.id && !isRestrictedTabUrl(t.url))
                .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
              dispatchToTab(usableGlobal.length > 0 ? usableGlobal[0] : activeTab);
            });
          });
        });
        return;
      }

      if (activeTab?.id && !isRestrictedTabUrl(activeTab.url)) {
        dispatchToTab(activeTab);
        return;
      }

      // Khi popup được mở dưới dạng tab riêng (Edge/Android mobile) hoặc tab hiện tại bị hạn chế,
      // tự động tìm tab web http(s) gần nhất đang mở để gửi lệnh thay vì báo lỗi oan.
      chrome.tabs.query({ currentWindow: true }, (winTabs) => {
        const usableInWin = (winTabs || [])
          .filter((t) => t?.id && t.id !== activeTab?.id && !isRestrictedTabUrl(t.url))
          .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
        if (usableInWin.length > 0) {
          dispatchToTab(usableInWin[0]);
          return;
        }
        chrome.tabs.query({}, (allTabs) => {
          const usableGlobal = (allTabs || [])
            .filter((t) => t?.id && !isRestrictedTabUrl(t.url))
            .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
          if (usableGlobal.length > 0) {
            dispatchToTab(usableGlobal[0]);
          } else {
            dispatchToTab(activeTab);
          }
        });
      });
    });
  }

  quickWebTranslateBtn?.addEventListener("click", () => {
    sendToActiveTab({ type: "TOGGLE_WEBPAGE_TRANSLATE" }, (res, targetTab) => {
      triggerToadHop();
      if (res?.active) {
        triggerMicroToast("🌐 Đang dịch song ngữ trang web!");
        showStatus(`✓ Đã bật dịch song ngữ trang (${res.totalBlocks || 0} đoạn văn).`, "ok");
        activateTargetTabIfFullMode(targetTab);
      } else {
        triggerMicroToast("🌐 Đã tắt dịch trang web");
      }
    });
  });

  quickChatTranslateBtn?.addEventListener("click", () => {
    sendToActiveTab({ type: "TOGGLE_CHAT_TRANSLATE" }, (res, targetTab) => {
      triggerToadHop();
      if (res?.active) {
        triggerMicroToast("💬 Đã bật dịch tin nhắn song ngữ!");
        showStatus("✓ Đã bật chế độ dịch song ngữ khung chat (kèm nút dịch ô nhập tin nhắn).", "ok");
        activateTargetTabIfFullMode(targetTab);
      } else {
        triggerMicroToast("💬 Đã tắt dịch tin nhắn");
        showStatus("○ Đã tắt chế độ dịch khung chat.", "ok");
      }
    });
  });

  quickMangaTranslateBtn?.addEventListener("click", () => {
    sendToActiveTab({ type: "TOGGLE_MANGA_TRANSLATE" }, (res, targetTab) => {
      triggerToadHop();
      if (res?.ok) {
        triggerMicroToast("📚 Đang quét & dịch truyện tranh!");
        const countMsg = (res.images || 0) > 0
          ? ` (${res.images} trang ảnh)`
          : " (tự động dò & chụp vùng đang xem)";
        showStatus(`✓ Đã kích hoạt dịch truyện tranh${countMsg}.`, "ok");
        if (isFullTabMode) activateTargetTabIfFullMode(targetTab);
        else window.close?.();
      } else {
        showStatus(`⚠ ${res?.error || "Không thể kích hoạt dịch truyện trên tab này."}`, "err");
      }
    });
  });

  quickSnipMangaBtn?.addEventListener("click", () => {
    sendToActiveTab({ type: "START_MANGA_SNIP" }, (res, targetTab) => {
      triggerToadHop();
      if (res?.ok) {
        triggerMicroToast("✂️ Hãy khoanh vùng bong bóng thoại trên trang!");
        if (isFullTabMode) activateTargetTabIfFullMode(targetTab);
        else window.close?.();
      } else {
        showStatus(`⚠ ${res?.error || "Không thể bật chế độ khoanh vùng trên tab này."}`, "err");
      }
    });
  });

  quickExportSrtBtn?.addEventListener("click", () => {
    sendToActiveTab({ type: "EXPORT_VIDEO_SRT" }, (res, targetTab) => {
      triggerToadHop();
      if (res?.ok) {
        triggerMicroToast(`📥 Đã xuất ${res.count} dòng .SRT!`);
        showStatus(`✓ Đã tải xuống file phụ đề song ngữ (.SRT) gồm ${res.count} dòng!`, "ok");
        activateTargetTabIfFullMode(targetTab);
      } else {
        showStatus(`⚠ ${res?.error || "Trang hiện tại chưa có phụ đề video để xuất."}`, "err");
      }
    });
  });

  quickOcrBtn?.addEventListener("click", () => {
    sendToActiveTab({ type: "TRIGGER_SCREEN_OCR" }, (res, targetTab) => {
      triggerToadHop();
      if (res?.ok) {
        triggerMicroToast("🔍 Đang quét chữ trên khung hình!");
        if (isFullTabMode) activateTargetTabIfFullMode(targetTab);
        else window.close?.();
      } else {
        showStatus(`⚠ ${res?.error || "Không tìm thấy video đang phát."}`, "err");
      }
    });
  });

  const AUTO_UPDATE_POWERSHELL_CMD =
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/auto_update_windows.ps1 | iex"';

  function updateBridgeStatusUI(bridgeOnline) {
    if (autoBridgeStatusPill) {
      if (bridgeOnline) {
        autoBridgeStatusPill.textContent = "🟢 Auto-Sync đang chạy";
        autoBridgeStatusPill.style.background = "rgba(16, 185, 129, 0.2)";
        autoBridgeStatusPill.style.borderColor = "rgba(52, 211, 153, 0.55)";
        autoBridgeStatusPill.style.color = "#6ee7b7";
        autoBridgeStatusPill.title = "Cầu nối tự động kéo GitHub đang chạy ngầm trên máy (127.0.0.1:18765)";
      } else {
        autoBridgeStatusPill.textContent = "⚡ Bật Auto-Sync (1 lần)";
        autoBridgeStatusPill.style.background = "rgba(56, 189, 248, 0.16)";
        autoBridgeStatusPill.style.borderColor = "rgba(56, 189, 248, 0.45)";
        autoBridgeStatusPill.style.color = "#7dd3fc";
        autoBridgeStatusPill.title = "Bấm để xem hướng dẫn bật Tự động cập nhật ngầm vĩnh viễn trên máy";
      }
    }
    if (setupAutoBridgeBtn) {
      setupAutoBridgeBtn.style.display = bridgeOnline ? "none" : "inline-flex";
    }
  }

  let copyAutoUpdateBtnTimer = null;

  async function copyTextToClipboard(text, preferredInputEl = null) {
    const str = String(text ?? "");
    let copied = false;
    try {
      const ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      document.body.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, str.length);
      copied = Boolean(document.execCommand && document.execCommand("copy"));
      ta.remove();
    } catch {}
    if (!copied && preferredInputEl) {
      try {
        preferredInputEl.focus({ preventScroll: true });
        preferredInputEl.select();
        preferredInputEl.setSelectionRange?.(0, str.length);
        copied = Boolean(document.execCommand && document.execCommand("copy"));
      } catch {}
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(str);
        copied = true;
      } catch {}
    }
    if (preferredInputEl) {
      try {
        preferredInputEl.focus({ preventScroll: true });
        preferredInputEl.select();
        preferredInputEl.setSelectionRange?.(0, str.length);
      } catch {}
    }
    return copied;
  }

  function toggleBridgeSetupGuide(forceShow = false) {
    if (!bridgeSetupGuideBox) return;
    const willShow = forceShow || bridgeSetupGuideBox.style.display === "none";
    bridgeSetupGuideBox.style.display = willShow ? "block" : "none";
    if (willShow) {
      try {
        bridgeSetupGuideBox.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      } catch {}
      copyAutoUpdateSetupCommand();
    }
  }

  async function copyAutoUpdateSetupCommand() {
    if (bridgeSetupGuideBox) bridgeSetupGuideBox.style.display = "block";
    if (autoUpdateCmdInput && autoUpdateCmdInput.value !== AUTO_UPDATE_POWERSHELL_CMD) {
      autoUpdateCmdInput.value = AUTO_UPDATE_POWERSHELL_CMD;
    }
    const copied = await copyTextToClipboard(AUTO_UPDATE_POWERSHELL_CMD, autoUpdateCmdInput);
    triggerToadHop();
    if (copied) {
      if (copyAutoUpdateCmdBtn) {
        if (!copyAutoUpdateCmdBtn.dataset.defaultLabel) {
          copyAutoUpdateCmdBtn.dataset.defaultLabel = copyAutoUpdateCmdBtn.textContent.trim();
        }
        copyAutoUpdateCmdBtn.textContent = "✓ Đã copy lệnh vào máy tính!";
        if (copyAutoUpdateBtnTimer) clearTimeout(copyAutoUpdateBtnTimer);
        copyAutoUpdateBtnTimer = setTimeout(() => {
          copyAutoUpdateCmdBtn.textContent =
            copyAutoUpdateCmdBtn.dataset.defaultLabel ||
            "📋 Copy lệnh bật Auto-Update vĩnh viễn (Windows)";
        }, 1800);
      }
      triggerMicroToast("📋 Đã copy lệnh bật Auto-Update!");
      showStatus(
        "✓ Đã copy lệnh! Mở PowerShell (Win + X ➔ Terminal), dán (Ctrl+V) và nhấn Enter 1 lần duy nhất — từ nay mọi push mới trên GitHub sẽ tự tải & tự nạp lại 100%!",
        "ok"
      );
    } else {
      triggerMicroToast("⚠️ Hãy nhấn Ctrl + C để copy lệnh đang bôi đen!");
      showStatus(
        "⚠️ Trình duyệt chặn tự ghi clipboard — lệnh đã được bôi đen ở ô bên trên, bạn chỉ cần nhấn Ctrl + C để copy rồi dán vào PowerShell (Win + X ➔ Terminal)!",
        "err"
      );
    }
  }

  autoBridgeStatusPill?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleBridgeSetupGuide();
  });

  setupAutoBridgeBtn?.addEventListener("click", () => {
    toggleBridgeSetupGuide();
  });

  document.getElementById("closeBridgeGuideBtn")?.addEventListener("click", () => {
    if (bridgeSetupGuideBox) bridgeSetupGuideBox.style.display = "none";
  });

  copyAutoUpdateCmdBtn?.addEventListener("click", copyAutoUpdateSetupCommand);
  autoUpdateCmdInput?.addEventListener("click", () => {
    autoUpdateCmdInput.select();
    copyAutoUpdateSetupCommand();
  });

  forceHotReloadBtn?.addEventListener("click", () => {
    triggerMicroToast("🔄 Đang nạp nóng vào mọi tab...");
    chrome.runtime.sendMessage({ type: "APPLY_GITHUB_UPDATE_NOW", forceReloadAnyway: true }, () => void chrome.runtime.lastError);
  });

  let currentUpdateId = "";
  function renderUpdateBanner(st) {
    if (st && "bridgeOnline" in st) {
      updateBridgeStatusUI(Boolean(st.bridgeOnline));
    }
    if (!updateBanner) return;
    const autoOn = !autoCheckUpdatesInput || autoCheckUpdatesInput.checked;
    const shouldShow = Boolean(
      st?.hasUpdate &&
      st.updateId &&
      st.dismissedCommitSha !== st.updateId &&
      (autoOn || st._manualCheck)
    );
    if (!shouldShow) {
      updateBanner.style.display = "none";
      return;
    }

    currentUpdateId = st.updateId || "";
    const verChanged = Boolean(st.remoteVersion && st.remoteVersion !== (st.localVersion || localManifestVersion));
    if (updateBannerTitle) {
      updateBannerTitle.textContent = verChanged
        ? `🚀 Có bản mới v${st.remoteVersion}!`
        : `🚀 GitHub có cập nhật mới (#${st.remoteShortSha || "main"})!`;
    }
    if (updateBannerMeta) {
      const msgPart = st.commitMessage ? `${st.commitMessage}` : "Phát hiện thay đổi mới trên nhánh main";
      const fileCount = Array.isArray(st.changedFiles) ? st.changedFiles.length : 0;
      const hint = st.bridgeOnline
        ? ` (${fileCount || 1} file mới — bấm "⚡ Tự cập nhật & Nạp lại" để tự kéo về & áp dụng ngay không cần F5)`
        : fileCount > 0
        ? ` (${fileCount} file mới — bật Auto-Update ngầm 1 lần hoặc git pull rồi bấm Tự cập nhật & Nạp lại)`
        : " (Bật Auto-Update ngầm 1 lần hoặc git pull rồi bấm Tự cập nhật & Nạp lại)";
      updateBannerMeta.textContent = `${msgPart}${hint}`;
    }
    if (downloadZipUpdateLink) {
      downloadZipUpdateLink.href =
        "https://github.com/chu0n6-iot/VIE-Translate-by-me-/releases/latest/download/VIE-Translate-latest.zip";
    }
    if (openGithubUpdateLink) {
      openGithubUpdateLink.href = st.commitUrl || st.repoUrl || "https://github.com/chu0n6-iot/VIE-Translate-by-me-";
    }
    updateBanner.style.display = "block";
  }

  chrome.runtime.sendMessage({ type: "GET_UPDATE_STATUS" }, (res) => {
    if (!chrome.runtime.lastError && res?.ok) {
      renderUpdateBanner(res);
    }
  });

  if (checkUpdateMiniBtn) {
    checkUpdateMiniBtn.addEventListener("click", () => {
      checkUpdateMiniBtn.disabled = true;
      checkUpdateMiniBtn.textContent = "⏳...";
      showStatus("⏳ Đang kiểm tra cập nhật trên GitHub...", "wait");
      chrome.runtime.sendMessage({ type: "CHECK_GITHUB_UPDATE" }, (res) => {
        checkUpdateMiniBtn.disabled = false;
        checkUpdateMiniBtn.textContent = `v${localManifestVersion} ↻`;
        if (chrome.runtime.lastError || !res?.ok || res?.networkError) {
          showStatus("⚠ Không kiểm tra được GitHub lúc này (vui lòng kiểm tra kết nối mạng).", "err");
          return;
        }
        updateBridgeStatusUI(Boolean(res.bridgeOnline));
        if (res.autoReloading) {
          triggerToadHop();
          triggerMicroToast("⚡ Đang tự động cập nhật & nạp nóng!");
          showStatus(`⚡ Đã tự động kéo bản mới (#${String(res.appliedSha || "").slice(0, 7)}) & đang nạp nóng vào mọi tab!`, "ok");
          return;
        }
        if (res.hasUpdate) {
          res._manualCheck = true;
          renderUpdateBanner(res);
          triggerToadHop();
          setToadSay("Ộp! Có bản mới trên GitHub rồi nè! 🐸🚀");
          showStatus("🚀 Đã phát hiện push mới trên GitHub!", "ok");
        } else {
          renderUpdateBanner(res);
          triggerMicroToast("✅ Đang ở bản mới nhất!");
          showStatus("✓ Bạn đang dùng bản mới nhất khớp 100% với GitHub!", "ok");
        }
      });
    });
  }

  if (copyGitPullBtn) {
    copyGitPullBtn.addEventListener("click", async () => {
      const copied = await copyTextToClipboard("git pull origin main");
      triggerMicroToast(
        copied ? "📋 Đã copy: git pull origin main" : "⚠️ Không copy được: hãy gõ git pull origin main"
      );
    });
  }

  if (reloadExtBtn) {
    reloadExtBtn.addEventListener("click", () => {
      reloadExtBtn.disabled = true;
      const prevLabel = reloadExtBtn.textContent;
      reloadExtBtn.textContent = "⏳ Đang đồng bộ...";
      showStatus("⚡ Đang đồng bộ mã nguồn mới & tiêm nóng vào các tab...", "wait");
      chrome.runtime.sendMessage({ type: "APPLY_GITHUB_UPDATE_NOW" }, (res) => {
        reloadExtBtn.disabled = false;
        reloadExtBtn.textContent = prevLabel;
        if (chrome.runtime.lastError || res?.reloading) {
          triggerMicroToast("⚡ Đã cập nhật & nạp nóng!");
          return;
        }
        if (res?.needsBridgeSetup) {
          toggleBridgeSetupGuide(true);
          showStatus(
            "⚠ Thư mục trên ổ cứng chưa có file mới! Hãy bật 'Auto-Update ngầm' (chỉ 1 lần bên trên) hoặc chạy git pull để tự động nạp nhé.",
            "err"
          );
          return;
        }
        showStatus(`⚠ ${res?.error || "Không thể tự động nạp lúc này."}`, "err");
      });
    });
  }

  if (dismissUpdateBtn) {
    dismissUpdateBtn.addEventListener("click", () => {
      if (updateBanner) updateBanner.style.display = "none";
      chrome.runtime.sendMessage(
        { type: "DISMISS_UPDATE", updateId: currentUpdateId },
        () => void chrome.runtime.lastError
      );
    });
  }

  // Lắng nghe sự kiện khi tab Google AI Studio tự động nhập Key hoặc khi Cóc âm thầm chuyển model/key
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.backupKeys && typeof changes.backupKeys.newValue === "string") {
      const bkEl = document.getElementById("backupKeys");
      if (bkEl && document.activeElement !== bkEl && bkEl.value.trim() !== changes.backupKeys.newValue.trim()) {
        bkEl.value = changes.backupKeys.newValue;
        refreshEngineHealth();
      }
    }
    if (changes.geminiApiKey && typeof changes.geminiApiKey.newValue === "string") {
      keysByProvider.gemini = changes.geminiApiKey.newValue;
    }
    if (changes.groqApiKey && typeof changes.groqApiKey.newValue === "string") {
      keysByProvider.groq = changes.groqApiKey.newValue;
    }
    if (changes.lastAutoImportAt?.newValue) {
      chrome.storage.local.get(
        {
          provider: "gemini",
          apiKey: "",
          geminiApiKey: "",
          groqApiKey: "",
          verifiedKey: "",
          detectedModel: "",
          model: "auto",
          availableModels: []
        },
        (s) => {
          if (s.geminiApiKey) keysByProvider.gemini = s.geminiApiKey;
          if (s.groqApiKey) keysByProvider.groq = s.groqApiKey;
          providerSelect.value = s.provider;
          updateProviderUI(s.provider, false);
          apiKeyInput.value = s.apiKey;
          verifiedKey = s.verifiedKey;
          showModelList(s.availableModels, s.detectedModel, s.model || "auto");
          refreshEngineHealth();
          triggerToadHop();
          triggerMicroToast("🎉 Đã tự động nạp Key!");
          setToadSay(`Ộp ộp! Đã tự động lấy Key thành công: [${s.detectedModel}] 🐸✨`);
          showStatus(
            `✓ Đã tự động nhận & kích hoạt API Key từ Google AI Studio! Đang dùng [${s.detectedModel}].`,
            "ok"
          );
        }
      );
    } else {
      if (changes.apiKey && typeof changes.apiKey.newValue === "string") {
        const nextKey = changes.apiKey.newValue.trim();
        const nextProv = changes.provider?.newValue || providerSelect.value;
        if (nextProv && nextProv !== providerSelect.value) {
          providerSelect.value = nextProv;
          updateProviderUI(nextProv, false);
        }
        if (nextProv !== "openai" && document.activeElement !== apiKeyInput && apiKeyInput.value.trim() !== nextKey) {
          apiKeyInput.value = nextKey;
          if (nextKey === verifiedKey) showCompactConnectedMode(nextKey, nextProv);
        }
        refreshEngineHealth();
      } else if (changes.provider?.newValue && changes.provider.newValue !== providerSelect.value) {
        providerSelect.value = changes.provider.newValue;
        updateProviderUI(changes.provider.newValue, false);
        refreshEngineHealth();
      }
      if (changes.verifiedKey?.newValue) {
        chrome.storage.local.get(
          {
            provider: "gemini",
            apiKey: "",
            geminiApiKey: "",
            groqApiKey: "",
            verifiedKey: "",
            detectedModel: "",
            model: "auto",
            availableModels: []
          },
          (s) => {
            if (s.geminiApiKey) keysByProvider.gemini = s.geminiApiKey;
            if (s.groqApiKey) keysByProvider.groq = s.groqApiKey;
            verifiedKey = s.verifiedKey || "";
            if (s.provider && s.provider !== providerSelect.value) {
              providerSelect.value = s.provider;
              updateProviderUI(s.provider, false);
            }
            if (s.apiKey && s.apiKey !== apiKeyInput.value) {
              apiKeyInput.value = s.apiKey;
            }
            const curP = providerSelect.value;
            const curK = apiKeyInput.value.trim();
            if (
              curK &&
              curK === verifiedKey &&
              curP !== "gtx" &&
              curP !== "free_ai" &&
              curP !== "ollama" &&
              curP !== "openai"
            ) {
              const fallbackModels =
                curP === "groq"
                  ? ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]
                  : ["gemini-2.5-flash-lite", "gemini-2.0-flash-lite", "gemini-2.0-flash"];
              const modelsToShow =
                Array.isArray(s.availableModels) && s.availableModels.length > 0
                  ? s.availableModels
                  : fallbackModels;
              showModelList(modelsToShow, s.detectedModel || "", s.model || "auto");
            }
          }
        );
      }
      if (changes.detectedModel?.newValue && detectedModelBadge) {
        const newModel = changes.detectedModel.newValue;
        detectedModelBadge.textContent = `✓ Đang chạy: ${newModel} (Tự chuyển nếu hết Quota)`;
        detectedModelBadge.style.display = "inline-block";
      }
    }
    if (changes.vieUpdateState?.newValue) {
      const uv = changes.vieUpdateState.newValue;
      const updateId = uv.remoteCommitSha || (uv.remoteVersion ? `v${uv.remoteVersion}` : "");
      renderUpdateBanner({
        ...uv,
        localVersion: localManifestVersion,
        updateId,
        repoUrl: "https://github.com/chu0n6-iot/VIE-Translate-by-me-"
      });
    }
  });

  toggleKeyBtn.addEventListener("click", () => {
    const isHidden = apiKeyInput.type === "password";
    apiKeyInput.type = isHidden ? "text" : "password";
    toggleKeyBtn.textContent = isHidden ? "Ẩn" : "Hiện";
  });

  providerSelect.addEventListener("change", () => {
    const p = providerSelect.value;
    updateProviderUI(p);
    hideModelList();
    showStatus("");
    triggerToadHop();
    const friendlyProv = FRIENDLY_PROVIDER_NAMES[p] || p.toUpperCase();
    triggerMicroToast(`⚡ Chuyển bộ máy: ${friendlyProv}`);
    chrome.storage.local.set({ provider: p }, () => refreshEngineHealth());
    const key = apiKeyInput.value.trim();
    if (p !== "gtx" && p !== "free_ai" && p !== "ollama" && p !== "openai" && key && key === verifiedKey) {
      chrome.storage.local
        .get({ availableModels: [], model: "auto", detectedModel: "" })
        .then((s) => {
          const fallbackModels =
            p === "groq"
              ? ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]
              : ["gemini-2.5-flash-lite", "gemini-2.0-flash-lite", "gemini-2.0-flash"];
          const list =
            Array.isArray(s.availableModels) && s.availableModels.length > 0
              ? s.availableModels
              : fallbackModels;
          showModelList(
            list,
            s.detectedModel || (s.availableModels?.length ? s.availableModels[0] : ""),
            s.model
          );
        });
    }
  });

  function applyDetectedOpenAiKey(val, triggerTest = true) {
    const openaiKeyEl = document.getElementById("openaiApiKey");
    const openaiUrlEl = document.getElementById("openaiBaseUrl");
    const inferredUrl =
      typeof VieStorage !== "undefined" && VieStorage?.inferOpenAiBaseUrlFromKey
        ? VieStorage.inferOpenAiBaseUrlFromKey(val, openaiUrlEl?.value || "https://openrouter.ai/api/v1")
        : "https://openrouter.ai/api/v1";
    const resolvedKey =
      typeof VieOpenAI !== "undefined" && VieOpenAI?.resolveKeyAndBase
        ? VieOpenAI.resolveKeyAndBase(val, inferredUrl).apiKey
        : val;
    if (openaiUrlEl) {
      openaiUrlEl.value = inferredUrl;
      openaiUrlEl.dispatchEvent(new Event("change"));
    }
    if (openaiKeyEl) {
      openaiKeyEl.value = resolvedKey || val;
      openaiKeyEl.dispatchEvent(new Event("change"));
    }
    if (providerSelect.value !== "openai") {
      providerSelect.value = "openai";
      providerSelect.dispatchEvent(new Event("change"));
    } else {
      updateProviderUI("openai", true);
    }
    apiKeyInput.value = "";
    if (triggerTest && (resolvedKey || val).length >= 16) {
      autoDetectTimer = setTimeout(() => {
        document.getElementById("openaiTestBtn")?.click();
      }, 600);
    }
  }

  let autoDetectTimer = null;
  apiKeyInput.addEventListener("input", () => {
    const rawInput = apiKeyInput.value.trim();
    const multiKeys = parseMultiKeysFromText(rawInput);
    let val = rawInput;
    if (multiKeys.length > 1) {
      val = multiKeys[0];
      const extras = multiKeys.slice(1);
      if (backupKeysEl) {
        const existingExtras = backupKeysEl.value
          .split(/[\r\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const merged = Array.from(new Set([...existingExtras, ...extras])).filter((k) => k !== val);
        backupKeysEl.value = merged.join("\n");
        chrome.storage.local.set({ backupKeys: backupKeysEl.value.trim() }, () => refreshEngineHealth());
      }
      apiKeyInput.value = val;
    }

    const detected = detectProviderFromKey(val);
    if (detected === "openai") {
      if (autoDetectTimer) clearTimeout(autoDetectTimer);
      verifyToken++;
      applyDetectedOpenAiKey(val, true);
      return;
    }
    if (detected && providerSelect.value !== detected) {
      providerSelect.value = detected;
      updateProviderUI(detected, true);
    }

    if (providerSelect.value === "groq") keysByProvider.groq = val;
    if (providerSelect.value === "gemini") keysByProvider.gemini = val;

    if (val !== verifiedKey) {
      hideModelList();
    }

    if (autoDetectTimer) clearTimeout(autoDetectTimer);
    verifyToken++;
    if (val && val !== verifiedKey && detected && val.length >= 20) {
      chrome.storage.local.set({
        provider: providerSelect.value,
        apiKey: val,
        [`${detected}ApiKey`]: val
      });
      autoDetectTimer = setTimeout(() => verifyKey(val), 600);
    }
  });

  // Tự động áp dụng ngay mọi thay đổi về ngôn ngữ, xưng hô, phong cách, phông chữ, màu sắc
  let userTouchedSubPos = Boolean(stored.customSubPos);

  function syncInstantPreferences() {
    updateLivePreview();
    chrome.storage.local.set({
      enabled: enabledInput.checked,
      dualSub: dualSubInput.checked,
      fallbackToFree: fallbackInput.checked,
      autoAudioNoCC: autoAudioNoCCInput.checked,
      softenProfanity: softenProfanityInput ? softenProfanityInput.checked : true,
      hoverPauseDict: hoverPauseDictInput ? hoverPauseDictInput.checked : true,
      selectionTranslate: selectionTranslateInput ? selectionTranslateInput.checked : true,
      hotkeysEnabled: hotkeysEnabledInput ? hotkeysEnabledInput.checked : true,
      autoCheckUpdates: autoCheckUpdatesInput ? autoCheckUpdatesInput.checked : true,
      autoApplyUpdates: autoApplyUpdatesInput ? autoApplyUpdatesInput.checked : true,
      mobileFloatingDock: mobileFloatingDockInput ? mobileFloatingDockInput.checked : true,
      autoPersona: autoPersonaInput ? autoPersonaInput.checked : true,
      smartMergeCaptions: smartMergeCaptionsInput ? smartMergeCaptionsInput.checked : true,
      multiSpeakerSplit: multiSpeakerSplitInput ? multiSpeakerSplitInput.checked : true,
      filterNonSpeechSubtitles: filterNonSpeechSubtitlesInput ? filterNonSpeechSubtitlesInput.checked : true,
      targetLang: targetLangSelect.value,
      secondaryLang: secondaryLangSelect.value,
      pronounStyle: pronounStyleSelect ? pronounStyleSelect.value : "auto",
      translationStyle: translationStyleSelect.value,
      subBgStyle: subBgStyleSelect.value,
      subFont: subFontSelect.value,
      subBoxFit: subBoxFitSelect ? subBoxFitSelect.value : "auto",
      subBoxPadding: subBoxPaddingSelect ? subBoxPaddingSelect.value : "compact",
      subLineOrder: subLineOrderSelect ? subLineOrderSelect.value : "orig_top",
      subTextAlign: subTextAlignSelect ? subTextAlignSelect.value : "center",
      subTextStroke: subTextStrokeSelect ? subTextStrokeSelect.value : "normal",
      subBgOpacity: subBgOpacityInput ? subBgOpacityInput.value : "86",
      subBorderRadius: subBorderRadiusInput ? subBorderRadiusInput.value : "10",
      subLineGap: subLineGapInput ? subLineGapInput.value : "2",
      customSubPos: userTouchedSubPos,
      overlayWidth: overlayWidthInput ? Number(overlayWidthInput.value) || 72 : 72,
      subSize: subSizeInput.value,
      overlayScale: Number(subSizeInput.value) || 100,
      subBottomPos: subBottomPosInput.value,
      overlayBottom: Number(subBottomPosInput.value) || 6,
      subLeftPos: subLeftPosInput ? subLeftPosInput.value : "50",
      subColor: subColorInput.value,
      subSecondColor: subSecondColorInput.value
    });
  }

  // Hiệu ứng khi tick từng checkbox
  const checkboxConfigs = [
    [enabledInput, "Dịch phụ đề"],
    [dualSubInput, "Song ngữ 2 dòng"],
    [fallbackInput, "Dự phòng Google Translate"],
    [autoAudioNoCCInput, "AI Nghe & Dịch"],
    [softenProfanityInput, "Làm dịu từ tục"],
    [hoverPauseDictInput, "Chế độ học từ điển"],
    [selectionTranslateInput, "Dịch khi bôi đen"],
    [hotkeysEnabledInput, "Phím tắt nhanh"],
    [autoCheckUpdatesInput, "Tự báo cập nhật"],
    [autoApplyUpdatesInput, "Tự động cập nhật & nạp nóng"],
    [mobileFloatingDockInput, "Nút nổi Cóc Mobile"],
    [autoPersonaInput, "Nhận diện Persona"],
    [smartMergeCaptionsInput, "Ghép câu thông minh"],
    [multiSpeakerSplitInput, "Tách giọng đối thoại"],
    [filterNonSpeechSubtitlesInput, "Lọc tạp âm CC"]
  ];
  checkboxConfigs.forEach(([el, label]) => {
    if (!el) return;
    el.addEventListener("change", () => {
      syncInstantPreferences();
      animateTickRow(el, label);
    });
  });

  // Hiệu ứng khi đổi ngôn ngữ / xưng hô / phong cách / giao diện
  [
    targetLangSelect,
    secondaryLangSelect,
    pronounStyleSelect,
    translationStyleSelect,
    subBgStyleSelect,
    subFontSelect,
    subBoxFitSelect,
    subBoxPaddingSelect,
    subLineOrderSelect,
    subTextAlignSelect,
    subTextStrokeSelect
  ]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener("change", () => {
        syncInstantPreferences();
        flashPreviewStage();
        triggerToadHop();
        if (el === pronounStyleSelect) {
          chrome.runtime.sendMessage({ type: "CLEAR_CACHE" }, () => void chrome.runtime.lastError);
          triggerMicroToast("🗣️ Đã đồng bộ ngôi xưng mới!");
          setToadSay("Ộp! Cóc đã khóa ngôi xưng xuyên suốt cho bạn! 🐸🗣️");
        } else {
          triggerMicroToast("✨ Đã cập nhật tùy chỉnh!");
        }
      });
    });

  [
    overlayWidthInput,
    subSizeInput,
    subBottomPosInput,
    subLeftPosInput,
    subBgOpacityInput,
    subBorderRadiusInput,
    subLineGapInput,
    subColorInput,
    subSecondColorInput
  ]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener("input", () => {
        if (el === subBottomPosInput || el === subLeftPosInput) {
          userTouchedSubPos = true;
        }
        syncInstantPreferences();
        flashPreviewStage();
      });
      el.addEventListener("change", () => {
        if (el === subBottomPosInput || el === subLeftPosInput) {
          userTouchedSubPos = true;
        }
        syncInstantPreferences();
        if (el === subColorInput || el === subSecondColorInput) {
          triggerToadHop();
          triggerMicroToast(`🎨 Đã đổi màu ${el.value.toUpperCase()}`);
        } else {
          triggerMicroToast("📐 Đã cập nhật vị trí & kích thước!");
        }
      });
    });

  posQuickChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const b = chip.dataset.bottom || "6";
      const l = chip.dataset.left || "50";
      if (subBottomPosInput) subBottomPosInput.value = b;
      if (subLeftPosInput) subLeftPosInput.value = l;
      userTouchedSubPos = true;
      syncInstantPreferences();
      flashPreviewStage();
      triggerToadHop();
      triggerMicroToast(`📍 Đã đặt vị trí: ${chip.textContent.trim()}`);
    });
  });

  // Cho phép kéo trực tiếp hộp phụ đề trong khung Xem trước của Popup
  if (previewStage && previewBox) {
    let pDragging = false;
    let pStartX = 0;
    let pStartY = 0;
    let pOrigB = 6;
    let pOrigL = 50;

    previewBox.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      pDragging = true;
      previewBox.style.cursor = "grabbing";
      try { previewBox.setPointerCapture?.(e.pointerId); } catch {}
      pStartX = e.clientX;
      pStartY = e.clientY;
      pOrigB = Number(subBottomPosInput?.value) || 6;
      pOrigL = Number(subLeftPosInput?.value) || 50;
    });

    previewBox.addEventListener("pointermove", (e) => {
      if (!pDragging) return;
      const sRect = previewStage.getBoundingClientRect();
      if (!sRect.width || !sRect.height) return;
      const dy = ((pStartY - e.clientY) / sRect.height) * 100;
      const dx = ((e.clientX - pStartX) / sRect.width) * 100;
      const nextB = Math.max(1, Math.min(86, Math.round(pOrigB + dy)));
      const nextL = Math.max(12, Math.min(88, Math.round(pOrigL + dx)));
      if (subBottomPosInput) subBottomPosInput.value = String(nextB);
      if (subLeftPosInput) subLeftPosInput.value = String(nextL);
      userTouchedSubPos = true;
      updateLivePreview();
    });

    const endPreviewDrag = (e) => {
      if (!pDragging) return;
      pDragging = false;
      previewBox.style.cursor = "grab";
      try { previewBox.releasePointerCapture?.(e.pointerId); } catch {}
      syncInstantPreferences();
      triggerMicroToast(`📍 Đáy ${subBottomPosInput?.value}% • Ngang ${subLeftPosInput?.value || 50}%`);
    };
    previewBox.addEventListener("pointerup", endPreviewDrag);
    previewBox.addEventListener("pointercancel", endPreviewDrag);
  }

  swatches.forEach((sw) => {
    sw.addEventListener("click", () => {
      subColorInput.value = sw.dataset.color;
      sw.classList.remove("swatch-pop");
      void sw.offsetWidth;
      sw.classList.add("swatch-pop");
      syncInstantPreferences();
      flashPreviewStage();
      triggerToadHop();
      triggerMicroToast(`🎨 Đã chọn màu ${sw.title || sw.dataset.color}`);
    });
  });

  resetStyleBtn.addEventListener("click", () => {
    subBgStyleSelect.value = "toad";
    subFontSelect.value = "default";
    if (subBoxFitSelect) subBoxFitSelect.value = "auto";
    if (subBoxPaddingSelect) subBoxPaddingSelect.value = "compact";
    if (subLineOrderSelect) subLineOrderSelect.value = "orig_top";
    if (subTextAlignSelect) subTextAlignSelect.value = "center";
    if (subTextStrokeSelect) subTextStrokeSelect.value = "normal";
    if (overlayWidthInput) overlayWidthInput.value = "72";
    subSizeInput.value = "100";
    subBottomPosInput.value = "6";
    if (subLeftPosInput) subLeftPosInput.value = "50";
    if (subBgOpacityInput) subBgOpacityInput.value = "86";
    if (subBorderRadiusInput) subBorderRadiusInput.value = "10";
    if (subLineGapInput) subLineGapInput.value = "2";
    userTouchedSubPos = false;
    subColorInput.value = "#fef08a";
    subSecondColorInput.value = "#e2e8f0";
    syncInstantPreferences();
    flashPreviewStage();
    triggerToadHop();
    triggerMicroToast("↺ Đã khôi phục mặc định!");
    showStatus("✓ Đã khôi phục giao diện phụ đề Translate Toad mặc định (ôm gọn chữ, đáy 6%)!", "ok");
  });

  modelSelect.addEventListener("change", async () => {
    const m = modelSelect.value;
    await chrome.storage.local.set({
      model: m,
      detectedModel: m === "auto" ? stored.detectedModel : m
    });
    chrome.runtime.sendMessage({ type: "CLEAR_CACHE" }, () => void chrome.runtime.lastError);
    detectedModelBadge.textContent = `✓ Đang dùng model: ${m}`;
    detectedModelBadge.style.display = "inline-block";
    triggerToadHop();
    triggerMicroToast(`🤖 Model: ${m}`);
    showStatus(`✓ Đã chọn model [${m}]. Nếu model lỗi, Cóc tự chuyển sang model khác!`, "ok");
    refreshEngineHealth();
  });

  function applyImportedKeyList(rawText, requirePrimaryChange = false) {
    const parsedKeys = parseMultiKeysFromText(rawText);
    const match = (rawText || "").trim().match(CLIPBOARD_KEY_REGEX);
    const primaryCandidate = parsedKeys[0] || (match ? match[1] : "");
    if (!primaryCandidate) return false;
    if (requirePrimaryChange && primaryCandidate === apiKeyInput.value.trim() && parsedKeys.length <= 1) {
      return false;
    }
    const extraKeys = parsedKeys.filter((k) => k !== primaryCandidate);
    if (extraKeys.length > 0 && backupKeysEl) {
      const existing = backupKeysEl.value
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const merged = Array.from(new Set([...existing, ...extraKeys])).filter((k) => k !== primaryCandidate);
      backupKeysEl.value = merged.join("\n");
      chrome.storage.local.set({ backupKeys: backupKeysEl.value.trim() }, () => refreshEngineHealth());
    }
    const detected = detectProviderFromKey(primaryCandidate);
    if (detected === "openai") {
      applyDetectedOpenAiKey(primaryCandidate, true);
      return true;
    }
    if (detected) {
      providerSelect.value = detected;
      keysByProvider[detected] = primaryCandidate;
      updateProviderUI(detected, true);
    }
    apiKeyInput.value = primaryCandidate;
    verifyKey(primaryCandidate);
    return true;
  }

  async function tryAutoReadClipboard(silent = false) {
    try {
      const text = await navigator.clipboard.readText();
      if (applyImportedKeyList(text, false)) {
        return true;
      } else if (!silent) {
        showStatus(
          "⚠ Chưa thấy API Key trong Clipboard. Hãy bấm 'Lấy key tự động' hoặc '🌸 Dùng ngay không cần Key (Free Cloud AI)'!",
          "err"
        );
      }
    } catch {
      if (!silent) {
        showStatus(
          "⚠ Không thể đọc Clipboard. Hãy dán trực tiếp hoặc bấm '🌸 Dùng ngay không cần Key (Free Cloud AI)'!",
          "err"
        );
      }
    }
    return false;
  }

  pasteKeyBtn.addEventListener("click", () => {
    tryAutoReadClipboard(false);
  });

  autoImportBtn.addEventListener("click", async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (applyImportedKeyList(clipText, true)) {
        return;
      }
    } catch {
      // Tiếp tục mở Google AI Studio bên dưới
    }

    setToadSay("Ộp! Đang mở Google AI Studio để lấy Key cho bạn... 🐸🚀");
    showStatus("⏳ Đang kết nối tới Google AI Studio để tự động lấy API Key...", "wait");

    if (chrome.tabs && typeof chrome.tabs.query === "function") {
      chrome.tabs.query({ url: "https://aistudio.google.com/*" }, (tabs) => {
        if (tabs && tabs.length > 0) {
          const targetTab = tabs[0];
          chrome.tabs.sendMessage(
            targetTab.id,
            { type: "TRIGGER_AISTUDIO_AUTO_GRAB" },
            (res) => {
              if (!chrome.runtime.lastError && res?.triggered) {
                showStatus("⚡ Đang tự động trích xuất API Key từ tab Google AI Studio...", "wait");
                chrome.tabs.update(targetTab.id, { active: true });
              } else {
                chrome.tabs.update(targetTab.id, {
                  active: true,
                  url: "https://aistudio.google.com/apikey?vie_auto_import=1"
                });
              }
            }
          );
        } else {
          chrome.tabs.create({
            url: "https://aistudio.google.com/apikey?vie_auto_import=1"
          });
        }
      });
    } else {
      window.open("https://aistudio.google.com/apikey?vie_auto_import=1", "_blank");
    }
  });

  async function saveCurrentSettings(silent = false) {
    const key = apiKeyInput.value.trim();
    const p = providerSelect.value;
    if (p === "groq") keysByProvider.groq = key;
    if (p === "gemini") keysByProvider.gemini = key;

    const openaiKeyVal = (document.getElementById("openaiApiKey")?.value || "").trim();
    const effectiveApiKey =
      p === "openai"
        ? openaiKeyVal
        : p === "groq"
        ? keysByProvider.groq
        : p === "gemini"
        ? keysByProvider.gemini
        : "";

    const modelValue =
      modelField && modelField.style.display !== "none" && modelSelect.value
        ? modelSelect.value
        : "auto";

    syncInstantPreferences();
    await chrome.storage.local.set({
      provider: p,
      apiKey: effectiveApiKey,
      backupKeys: (document.getElementById("backupKeys")?.value || "").trim(),
      groqApiKey: keysByProvider.groq,
      geminiApiKey: keysByProvider.gemini,
      model: modelValue
    });
    refreshEngineHealth();

    if (!silent) {
      triggerToadHop();
      triggerMicroToast("Đã lưu");
      setToadSay("Đã lưu rồi nhé!");
      showStatus("✓ Đã lưu toàn bộ cài đặt thành công!", "ok");
      if (saveBtn) {
        const origText = saveBtn.textContent;
        saveBtn.classList.add("btn-saved-anim");
        saveBtn.textContent = "Đã lưu";
        setTimeout(() => {
          saveBtn.classList.remove("btn-saved-anim");
          saveBtn.textContent = origText;
        }, 1250);
      }
    }
  }

  function verifyKey(keyToTest, keepSelectedModel = false) {
    const key = (keyToTest || apiKeyInput.value || "").trim();
    if (!key) {
      showStatus(
        "⚠ Vui lòng nhập API Key, bấm 'Lấy key tự động', hoặc chọn '🌸 Dùng ngay không cần Key (Free Cloud AI)' ở trên.",
        "err"
      );
      return;
    }

    const token = ++verifyToken;
    setToadSay("Đợi Cóc vài giây để kiểm tra Key và dò model nhé... 🐸🔍");
    showStatus("⏳ Đang xác thực API Key và lấy danh sách model khả dụng...", "wait");
    testBtn.disabled = true;

    const preferred =
      keepSelectedModel && modelField && modelField.style.display !== "none"
        ? modelSelect.value
        : "auto";

    chrome.runtime.sendMessage(
      {
        type: "TEST_API",
        apiKey: key,
        provider: providerSelect.value,
        model: preferred
      },
      async (res) => {
        testBtn.disabled = false;
        if (token !== verifyToken || apiKeyInput.value.trim() !== key) return;

        if (chrome.runtime.lastError) {
          showStatus(`✗ Lỗi: ${chrome.runtime.lastError.message}`, "err");
          return;
        }
        if (!res?.ok) {
          verifiedKey = "";
          hideModelList();
          setToadSay("Ối! Key này chưa hợp lệ rồi, thử lấy lại Key nhé! 🐸💦");
          showStatus(`✗ API Key không dùng được: ${res?.error || "Không xác định"}`, "err");
          return;
        }

        if (res.provider && res.provider !== providerSelect.value) {
          providerSelect.value = res.provider;
          updateProviderUI(res.provider, true);
          if (res.provider === "groq") keysByProvider.groq = key;
          if (res.provider === "gemini") keysByProvider.gemini = key;
        }

        verifiedKey = key;
        showModelList(res.availableModels || [], res.modelUsed, preferred);

        await saveCurrentSettings(true);
        await chrome.storage.local.set({
          verifiedKey: key,
          availableModels: res.availableModels || [],
          detectedModel: res.modelUsed,
          model: preferred || "auto"
        });
        refreshEngineHealth();

        triggerToadHop();
        if (res.isQuotaExceeded) {
          triggerMicroToast(`🐸 Đã lưu Key (Tự động kích hoạt Dự phòng Miễn phí)`);
          setToadSay(`Key chuẩn rồi! Cóc tự động kích hoạt Dự phòng Không Giới Hạn khi Google hết Quota nhé! 🐸🛡️`);
          showStatus(
            `✓ API Key hợp lệ! Đã lưu thành công.\n🛡️ Lưu ý: Google đang tạm giới hạn lượt gọi ngày của Project này (${res.modelUsed}).\n✨ VIE-Translate đã TỰ ĐỘNG KÍCH HOẠT chế độ Dự phòng Google Translate Không Giới Hạn để bạn xem video ngay tức thì mà không cần chờ đợi!`,
            "ok"
          );
        } else {
          triggerMicroToast(`🐸 Kết nối: ${res.modelUsed}`);
          setToadSay(`Tuyệt vời! Cóc đang dịch bằng [${res.modelUsed}] 🐸🎧`);
          showStatus(
            `✓ API Key hợp lệ! Tìm thấy ${(res.availableModels || []).length} model. Đang dùng [${res.modelUsed}] (Tự động chuyển model khác nếu hết Quota).\nDịch thử: "${res.sample}"`,
            "ok"
          );
        }
      }
    );
  }

  saveBtn.addEventListener("click", async () => {
    await saveCurrentSettings(false);
    const key = apiKeyInput.value.trim();
    const p = providerSelect.value;
    if (
      p !== "free_ai" &&
      p !== "gtx" &&
      p !== "ollama" &&
      p !== "openai" &&
      key &&
      key !== verifiedKey
    ) {
      verifyKey(key);
    }
  });

  testBtn.addEventListener("click", () => {
    verifyKey(apiKeyInput.value.trim());
  });

  const LANG_SPEECH_MAP =
    typeof VieStorage !== "undefined" && VieStorage?.LANG_BCP47_MAP
      ? VieStorage.LANG_BCP47_MAP
      : {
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
          vi: "vi-VN"
        };

  function detectLanguageForSpeech(text, langHint = "") {
    const cleanHint = String(langHint || "").trim();
    const effectiveHint = cleanHint && cleanHint !== "all" && cleanHint !== "auto" ? cleanHint : "";
    if (typeof VieStorage !== "undefined" && typeof VieStorage?.detectLanguageForSpeech === "function") {
      const storageDetected = VieStorage.detectLanguageForSpeech(text, effectiveHint);
      if (storageDetected) {
        return LANG_SPEECH_MAP[storageDetected] || storageDetected;
      }
    }
    const t = String(text || "").trim();
    if (!t) return "en-US";
    if (/[\u3040-\u309F\u30A0-\u30FF]/.test(t)) return "ja-JP";
    if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(t)) return "ko-KR";
    if (/[\u4E00-\u9FFF]/.test(t)) {
      return /[歡迎謝謝請問對不起學習時間點樣這裏個們會說愛國語台灣體臺灣國學語門開關點書車長馬鳥魚風雲電現見話讀寫聽買賣東]/.test(t)
        ? "zh-TW"
        : "zh-CN";
    }
    if (/[\u0400-\u04FF]/.test(t)) return /[іїєґ]/i.test(t) ? "uk-UA" : "ru-RU";
    if (/[\u0E00-\u0E7F]/.test(t)) return "th-TH";
    if (/[\u0600-\u06FF]/.test(t)) return "ar-SA";
    if (/[\u0980-\u09FF]/.test(t)) return "bn-BD";
    if (/[\u0900-\u097F]/.test(t)) return "hi-IN";
    if (/[\u0370-\u03FF]/.test(t)) return "el-GR";
    if (/[\u0590-\u05FF]/.test(t)) return "he-IL";
    if (effectiveHint && LANG_SPEECH_MAP[effectiveHint]) return LANG_SPEECH_MAP[effectiveHint];
    // Match Vietnamese ONLY on Vietnamese-exclusive letters/tone marks so French/Spanish/Portuguese words aren't misread as vi-VN
    if (
      /[ăđơưĂĐƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ]/.test(t) ||
      /\b(?:không|được|nhưng|của|những|người|trong|chúng|mình|tôi|bạn)\b/i.test(t)
    ) {
      return "vi-VN";
    }
    if (
      /[œæçëï]|(?:\b(?:l'|d'|j'|qu'|s'|c'est|n'est|aujourd'hui|bonjour|merci|très|être|avec|dans|pour|vous|nous|boulangerie)\b)|[èêàâîôûù]|é/i.test(t) &&
      !/[ñ¿¡]/i.test(t)
    ) {
      return "fr-FR";
    }
    if (/[äöüß]/i.test(t)) return "de-DE";
    if (/[áéíóúñ¿¡]/i.test(t)) return "es-ES";
    if (/[ãõ]/i.test(t)) return "pt-PT";
    if (secondaryLangSelect?.value && LANG_SPEECH_MAP[secondaryLangSelect.value]) {
      return LANG_SPEECH_MAP[secondaryLangSelect.value];
    }
    return "en-US";
  }

  function getBestVoiceForLang(bcpLang) {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const cleanTarget = bcpLang.toLowerCase().replace("_", "-");
    const primaryTag = cleanTarget.split("-")[0];
    let match = voices.find((v) => (v.lang || "").toLowerCase().replace("_", "-") === cleanTarget);
    if (match) return match;
    const tagMatches = voices.filter((v) =>
      (v.lang || "").toLowerCase().replace("_", "-").startsWith(primaryTag)
    );
    if (tagMatches.length > 0) {
      const natural = tagMatches.find((v) => /google|natural|premium|online/i.test(v.name));
      return natural || tagMatches[0];
    }
    return null;
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {}
    };
  }

  function speakWordWithNativeVoice(word, langHint = "", rate = 0.95) {
    if (!("speechSynthesis" in window) || !word) return;
    const cleanWord = String(word).replace(/[♪♫♬♩]+/g, " ").replace(/\s+/g, " ").trim();
    if (!cleanWord) return;
    try {
      window.speechSynthesis.cancel();
      const targetLang = detectLanguageForSpeech(cleanWord, langHint);
      const u = new SpeechSynthesisUtterance(cleanWord);
      u.lang = targetLang;
      const voice = getBestVoiceForLang(targetLang);
      if (voice) {
        u.voice = voice;
      }
      const numericRate = Number(rate);
      u.rate = Number.isFinite(numericRate) && numericRate > 0
        ? Math.max(0.4, Math.min(2.0, numericRate))
        : 0.95;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }

  // ============================================================================
  // SỔ TỪ VỰNG HỌC NGOẠI NGỮ (VOCABULARY NOTEBOOK)
  // ============================================================================
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatVocabPron(pron, langCode = "") {
    const clean = String(pron || "").replace(/^\/+|\/+$/g, "").replace(/^\[+|\]+$/g, "").trim();
    if (!clean) return "";
    if (langCode === "zh-CN" || langCode === "zh-TW" || langCode === "ja" || langCode === "ko") {
      return `[${clean}]`;
    }
    return `/${clean}/`;
  }

  function getLangShortBadge(langCode) {
    if (!langCode) return "";
    if (typeof VieStorage !== "undefined" && VieStorage?.LANGUAGE_SHORT_BADGES?.[langCode]) {
      return VieStorage.LANGUAGE_SHORT_BADGES[langCode];
    }
    return String(langCode).toUpperCase();
  }

  function resolveVocabItemLang(item) {
    if (item?.lang) return item.lang;
    if (item?.sourceLang) return item.sourceLang;
    if (typeof VieStorage !== "undefined" && VieStorage?.normalizeSourceLangCode) {
      return VieStorage.normalizeSourceLangCode("", item?.word || item?.sentence || "");
    }
    return "";
  }

  function getVocabPosClass(posText) {
    const p = (posText || "").toLowerCase();
    if (/cụm động từ|phrasal/.test(p)) return "pos-phrasal";
    if (/thành ngữ|tục ngữ|\bproverb\b|\bidiom\b|cụm từ|\bphrase\b/.test(p)) return "pos-idiom";
    if (/lóng|\bslang\b/.test(p)) return "pos-slang";
    if (/trạng từ|phó từ|\badverb\b|\badv\b|부사|副詞|副词/.test(p)) return "pos-adv";
    if (/tính từ|\badj|형용사|形容詞|形容词/.test(p)) return "pos-adj";
    if (/động từ|\bverb\b|동사|動詞|动词/.test(p)) return "pos-verb";
    if (/danh từ|\bnoun\b|명사|名詞|名词/.test(p)) return "pos-noun";
    return "";
  }

  function categorizeVocabPos(posText) {
    const p = (posText || "").toLowerCase();
    if (/phrasal|cụm|thành ngữ|tục ngữ|proverb|idiom|lóng|slang|phrase/.test(p)) return "idiom";
    if (/trạng từ|phó từ|\badverb\b|\badv\b|부사|副詞|副词/.test(p)) return "adv";
    if (/tính từ|\badjective\b|\badj\b|형용사|形容詞|形容词/.test(p)) return "adj";
    if (/động từ|\bverb\b|동사|動詞|动词/.test(p)) return "verb";
    if (/danh từ|\bnoun\b|명사|名詞|名词/.test(p)) return "noun";
    return "other";
  }

  function stripToneMarks(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function mergeSavedVocabEntry(oldEntry, newEntry) {
    const prev = oldEntry && typeof oldEntry === "object" ? oldEntry : {};
    const next = newEntry && typeof newEntry === "object" ? newEntry : {};
    const pickArr = (a, b) => (Array.isArray(a) && a.length > 0 ? a : Array.isArray(b) ? b : []);
    const merged = {
      ...prev,
      ...next,
      word: next.word || prev.word || "",
      baseForm: next.baseForm || prev.baseForm || "",
      lang: next.lang || prev.lang || "",
      pron: next.pron || prev.pron || "",
      pos: next.pos && next.pos !== "Từ vựng" ? next.pos : prev.pos || next.pos || "Từ vựng",
      posCategory: next.posCategory || prev.posCategory || "",
      meaning: next.meaning || prev.meaning || "",
      meanings: pickArr(next.meanings, prev.meanings),
      usage: next.usage || prev.usage || "",
      note: next.note || prev.note || "",
      sentence: next.sentence || prev.sentence || "",
      cefr: next.cefr || prev.cefr || "",
      posVariants: pickArr(next.posVariants, prev.posVariants),
      examples: pickArr(next.examples, prev.examples),
      funFact: next.funFact || prev.funFact || prev.fact || "",
      collocations: pickArr(next.collocations, prev.collocations),
      savedAt: prev.savedAt || next.savedAt || Date.now(),
      updatedAt: Date.now()
    };
    // Preserve SRS spaced-repetition state & mastery progress!
    if (prev.srsReps !== undefined) merged.srsReps = prev.srsReps;
    if (prev.srsEase !== undefined) merged.srsEase = prev.srsEase;
    if (prev.srsInterval !== undefined) merged.srsInterval = prev.srsInterval;
    if (prev.srsNextAt !== undefined) merged.srsNextAt = prev.srsNextAt;
    if (prev.mastered !== undefined) merged.mastered = prev.mastered;
    return merged;
  }

  let currentPosFilter = "all";
  let currentSearchQuery = "";
  let cachedVocabList = [];
  let flashcardIdx = 0;
  let flashcardFlipped = false;
  let flashcardTargetKey = "";
  let flashcardDueOnly = false;
  let isGradingFlashcard = false;
  let flashcardClozeMode = false;
  let flashcardClozeRevealed = false;
  let flashcardClozeHinted = false;
  let flashcardClozeFeedback = "";
  let flashcardClozeFeedbackOk = false;

  function resetClozeCardState() {
    flashcardClozeRevealed = false;
    flashcardClozeHinted = false;
    flashcardClozeFeedback = "";
    flashcardClozeFeedbackOk = false;
  }

  function filterVocabByActiveLang(list) {
    const arr = (Array.isArray(list) ? list : []).filter((item) => item && typeof item === "object");
    const learningLang = learningLangSelect?.value || "all";
    if (learningLang === "all") return arr;
    return arr.filter(
      (item) => item.lang === learningLang || (!item.lang && resolveVocabItemLang(item) === learningLang)
    );
  }

  function renderVocabNotebook(vocabArr) {
    const list = (Array.isArray(vocabArr) ? vocabArr : []).filter((item) => item && typeof item === "object");
    cachedVocabList = list;
    const learningLang = learningLangSelect?.value || "all";
    const languageEntries = list
      .map((item, originalIdx) => ({ item, originalIdx }))
      .filter(
        ({ item }) =>
          learningLang === "all" ||
          item.lang === learningLang ||
          (!item.lang && resolveVocabItemLang(item) === learningLang)
      );
    const languageList = languageEntries.map(({ item }) => item);
    if (vocabCountBadge) {
      vocabCountBadge.textContent = languageList.length > 0 ? `(${languageList.length})` : "";
    }

    const countAllEl = document.getElementById("countAll");
    const countVerbEl = document.getElementById("countVerb");
    const countNounEl = document.getElementById("countNoun");
    const countAdjEl = document.getElementById("countAdj");
    const countAdvEl = document.getElementById("countAdv");
    const countIdiomEl = document.getElementById("countIdiom");
    const countOtherEl = document.getElementById("countOther");

    if (countAllEl) countAllEl.textContent = languageList.length ? `(${languageList.length})` : "";
    if (countVerbEl) {
      const c = languageList.filter((x) => categorizeVocabPos(x.posCategory || x.pos) === "verb").length;
      countVerbEl.textContent = c ? `(${c})` : "";
    }
    if (countNounEl) {
      const c = languageList.filter((x) => categorizeVocabPos(x.posCategory || x.pos) === "noun").length;
      countNounEl.textContent = c ? `(${c})` : "";
    }
    if (countAdjEl) {
      const c = languageList.filter((x) => categorizeVocabPos(x.posCategory || x.pos) === "adj").length;
      countAdjEl.textContent = c ? `(${c})` : "";
    }
    if (countAdvEl) {
      const c = languageList.filter((x) => categorizeVocabPos(x.posCategory || x.pos) === "adv").length;
      countAdvEl.textContent = c ? `(${c})` : "";
    }
    if (countIdiomEl) {
      const c = languageList.filter((x) => categorizeVocabPos(x.posCategory || x.pos) === "idiom").length;
      countIdiomEl.textContent = c ? `(${c})` : "";
    }
    if (countOtherEl) {
      const c = languageList.filter((x) => categorizeVocabPos(x.posCategory || x.pos) === "other").length;
      countOtherEl.textContent = c ? `(${c})` : "";
    }

    if (!vocabListEl) return;

    if (languageList.length === 0) {
      vocabListEl.innerHTML = `
        <div class="vocab-empty">
          🐸 <b>${learningLang === "all" ? "Sổ từ vựng của bạn đang trống!" : "Chưa có từ nào cho ngôn ngữ này."}</b><br>
          Bạn có thể nhập từ bất kỳ vào ô <b>📖 Tra từ</b> ở trên (Anh, Trung, Hàn, Nhật, Pháp, Đức, TBN...) hoặc bấm trực tiếp vào từ trên phụ đề video rồi chọn <b>⭐ Lưu từ</b>.
        </div>
      `;
      return;
    }

    const q = currentSearchQuery.trim().toLowerCase();
    const qToneless = q ? stripToneMarks(q) : "";
    const filteredList = languageEntries.filter(({ item }) => {
      if (currentPosFilter !== "all" && categorizeVocabPos(item.posCategory || item.pos) !== currentPosFilter) {
        return false;
      }
      if (!q) return true;
      const pronLower = (item.pron || "").toLowerCase();
      const pronMatch =
        pronLower.includes(q) || (qToneless.length >= 2 && stripToneMarks(pronLower).includes(qToneless));
      const sensesMatch =
        Array.isArray(item.meanings) &&
        item.meanings.some(
          (m) =>
            (m?.gloss || "").toLowerCase().includes(q) ||
            (m?.sample || "").toLowerCase().includes(q)
        );
      return (
        (item.word || "").toLowerCase().includes(q) ||
        (item.baseForm || "").toLowerCase().includes(q) ||
        pronMatch ||
        (item.meaning || "").toLowerCase().includes(q) ||
        sensesMatch ||
        (item.sentence || "").toLowerCase().includes(q) ||
        (item.usage || "").toLowerCase().includes(q) ||
        (item.note || "").toLowerCase().includes(q) ||
        (item.funFact || item.fact || "").toLowerCase().includes(q)
      );
    });

    if (filteredList.length === 0) {
      vocabListEl.innerHTML = `
        <div class="vocab-empty">
          Chưa có từ vựng nào thuộc nhóm này trong Sổ từ. Hãy chọn mục khác hoặc tra từ mới ở ô bên trên nhé!
        </div>
      `;
      return;
    }

    vocabListEl.innerHTML = "";
    filteredList.forEach(({ item, originalIdx }) => {
      const card = document.createElement("div");
      card.className = "vocab-item";
      const itemLang = resolveVocabItemLang(item);
      const langBadge = getLangShortBadge(itemLang);
      const pronDisp = formatVocabPron(item.pron, itemLang);
      const posClass = getVocabPosClass(item.pos);
      const meaningsList = Array.isArray(item.meanings) ? item.meanings.filter((m) => m && m.gloss) : [];
      const posVariants = Array.isArray(item.posVariants) ? item.posVariants.filter((v) => v && typeof v === "object") : [];
      const examplesList = Array.isArray(item.examples) ? item.examples.filter((ex) => ex && typeof ex === "object") : [];
      const rawRelated = Array.isArray(item.collocations) && item.collocations.length
        ? item.collocations
        : Array.isArray(item.synonyms) && item.synonyms.length
        ? item.synonyms
        : typeof item.collocations === "string"
        ? item.collocations.split(",").map((s) => s.trim()).filter(Boolean)
        : typeof item.synonyms === "string"
        ? item.synonyms.split(",").map((s) => s.trim()).filter(Boolean)
        : [];
      const synonymList = rawRelated.filter(Boolean);

      card.innerHTML = `
        <div class="vocab-item-top">
          <div class="vocab-word-group">
            <span class="vocab-word" title="Bấm để nghe phát âm giọng bản xứ">🔊 ${escapeHtml(item.word || "")}</span>
            ${item.baseForm ? `<span class="vocab-baseform">gốc: ${escapeHtml(item.baseForm)}</span>` : ""}
            ${langBadge ? `<span class="vocab-lang-pill">${escapeHtml(langBadge)}</span>` : ""}
            ${pronDisp ? `<span class="vocab-pron">${escapeHtml(pronDisp)}</span>` : ""}
            ${item.pos ? `<span class="vocab-pos ${posClass}">${escapeHtml(item.pos)}</span>` : ""}
            ${item.cefr ? `<span class="vocab-cefr-pill">${escapeHtml(item.cefr)}</span>` : ""}
          </div>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button type="button" class="btn-toggle-key vocab-study-btn" title="Học Flashcard từ này">🃏</button>
            <button type="button" class="btn-toggle-key vocab-del-btn" data-idx="${originalIdx}" style="padding:2px 6px;font-size:10.5px;" title="Xóa từ này">✕</button>
          </div>
        </div>
        <div class="vocab-meaning">🎯 ${escapeHtml(item.meaning || "")}</div>
        ${item.sentence ? `<div class="vocab-ctx">🎬 Ngữ cảnh: "${escapeHtml(item.sentence)}"</div>` : ""}
        ${
          meaningsList.length > 1
            ? `
        <div class="vocab-meanings-box">
          <div class="vocab-section-heading">📚 Các lớp nghĩa của từ (Đa nghĩa):</div>
          ${meaningsList
            .map(
              (m, idx) => `
            <div class="vocab-meaning-sense-row">
              <span class="vocab-sense-idx">${idx + 1}.</span>
              ${m.pos ? `<span class="vocab-pos ${getVocabPosClass(m.pos)}" style="font-size:9.5px;padding:0.5px 5px;">${escapeHtml(m.pos)}</span>` : ""}
              <span class="vocab-sense-gloss">${escapeHtml(m.gloss || "")}</span>
              ${m.sample ? `<span class="vocab-sense-sample">${escapeHtml(m.sample)}</span>` : ""}
            </div>`
            )
            .join("")}
        </div>`
            : ""
        }
        ${
          posVariants.length > 0
            ? `
        <div class="vocab-multipos-box">
          <div class="vocab-section-heading">🔄 So sánh khi dùng ở các từ loại khác nhau:</div>
          ${posVariants
            .map(
              (v) => `
            <div class="vocab-multipos-row">
              <span class="vocab-pos ${getVocabPosClass(v.pos)}" style="font-size:9.5px;padding:0.5px 5px;">${escapeHtml(v.pos)}</span>
              <span class="vocab-multipos-text">${escapeHtml(v.desc)}</span>
            </div>`
            )
            .join("")}
        </div>`
            : ""
        }
        ${item.usage ? `<div class="vocab-usage-box">✍️ <b>Cách dùng &amp; Dấu câu:</b> ${escapeHtml(item.usage)}</div>` : ""}
        ${
          examplesList.length > 0
            ? `
        <div class="vocab-examples-box">
          <div class="vocab-section-heading">🗣️ Ví dụ đặt câu thực tế:</div>
          ${examplesList
            .map(
              (ex) => `
            <div class="vocab-ex-item">
              <span class="vocab-ex-orig" title="Bấm để nghe đọc câu này">🔊 ${escapeHtml(ex.orig || "")}</span>
              ${ex.pron ? `<span class="vocab-ex-pron">${escapeHtml(ex.pron)}</span>` : ""}
              ${ex.trans ? `<span class="vocab-ex-trans">➔ ${escapeHtml(ex.trans)}</span>` : ""}
            </div>`
            )
            .join("")}
        </div>`
            : ""
        }
        ${item.fact || item.funFact ? `<div class="vocab-fact-box">✨ <b>Fact &amp; Mẹo nhớ:</b> ${escapeHtml(item.fact || item.funFact)}</div>` : ""}
        ${
          synonymList.length > 0
            ? `
        <div class="vocab-syn-row">
          <span style="font-weight:600;color:#94a3b8;">🧩 Đi kèm / Đồng nghĩa:</span>
          ${synonymList.map((s) => `<span class="vocab-syn-pill">${escapeHtml(s)}</span>`).join("")}
        </div>`
            : ""
        }
      `;

      card.querySelector(".vocab-word")?.addEventListener("click", () => {
        speakWordWithNativeVoice(item.word, itemLang);
      });

      card.querySelectorAll(".vocab-ex-orig").forEach((el, exIdx) => {
        el.addEventListener("click", () => {
          const ex = examplesList[exIdx];
          if (ex?.orig) speakWordWithNativeVoice(ex.orig, itemLang);
        });
      });

      card.querySelector(".vocab-study-btn")?.addEventListener("click", () => {
        flashcardTargetKey = getVocabItemKey(item);
        flashcardFlipped = false;
        flashcardDueOnly = false;
        resetClozeCardState();
        subnavFlashcardBtn?.click();
        setTimeout(() => document.getElementById("flashcardCardBox")?.focus(), 20);
      });

      card.querySelector(".vocab-del-btn")?.addEventListener("click", async () => {
        const next = list.filter((_, i) => i !== originalIdx);
        await chrome.storage.local.set({ savedVocab: next });
        renderVocabNotebook(next);
      });

      vocabListEl.appendChild(card);
    });
  }

  // TRA TỪ NHANH ĐA NGÔN NGỮ TRỰC TIẾP TRONG TAB TỪ VỰNG
  const vocabQuickLookupInput = document.getElementById("vocabQuickLookupInput");
  const vocabQuickLookupBtn = document.getElementById("vocabQuickLookupBtn");
  const vocabQuickLookupBox = document.getElementById("vocabQuickLookupBox");

  async function runPopupQuickLookup() {
    if (!vocabQuickLookupInput || !vocabQuickLookupBox) return;
    const rawQuery = vocabQuickLookupInput.value.trim();
    if (!rawQuery) {
      vocabQuickLookupInput.focus();
      return;
    }
    // Hỗ trợ nhập "từ | câu ví dụ" hoặc chỉ "từ"
    const pipeParts = rawQuery.split("|").map((p) => p.trim()).filter(Boolean);
    const word = pipeParts[0] || "";
    if (!word) {
      vocabQuickLookupBox.style.display = "block";
      vocabQuickLookupBox.innerHTML = `<div style="color:#fca5a5;font-size:11.5px;">⚠ Vui lòng nhập từ hợp lệ để tra cứu.</div>`;
      vocabQuickLookupInput.focus();
      return;
    }
    const sentence = pipeParts[1] || word;
    const selectedLearningLang =
      learningLangSelect && learningLangSelect.value !== "all" ? learningLangSelect.value : "";
    const NON_LATIN_CODES = new Set(["ja", "ko", "zh-CN", "zh-TW", "th", "ru", "uk", "ar", "hi", "bn", "el", "he"]);
    const scriptLang =
      typeof VieStorage !== "undefined" && VieStorage?.normalizeSourceLangCode
        ? VieStorage.normalizeSourceLangCode("", word)
        : "";
    const effectiveSourceLang =
      selectedLearningLang &&
      !NON_LATIN_CODES.has(selectedLearningLang) &&
      scriptLang &&
      NON_LATIN_CODES.has(scriptLang)
        ? scriptLang
        : selectedLearningLang;

    vocabQuickLookupBtn.disabled = true;
    vocabQuickLookupBtn.textContent = "⏳...";
    vocabQuickLookupBox.style.display = "block";
    vocabQuickLookupBox.innerHTML = `<div style="font-size:11.5px;color:#94a3b8;">⏳ Cóc đang phân tích từ loại, đa nghĩa &amp; mẫu câu cho <b>${escapeHtml(word)}</b>...</div>`;

    chrome.runtime.sendMessage(
      { type: "LOOKUP_WORD", word, sentence, sourceLang: effectiveSourceLang },
      (res) => {
        vocabQuickLookupBtn.disabled = false;
        vocabQuickLookupBtn.textContent = "Tra từ";

        if (chrome.runtime.lastError || !res?.ok) {
          vocabQuickLookupBox.innerHTML = `<div style="color:#fca5a5;font-size:11.5px;">⚠ Không thể tra từ lúc này. Vui lòng thử lại!</div>`;
          return;
        }

        const apiLang = res.sourceLang || res.lang || "";
        const srcLang =
          scriptLang && NON_LATIN_CODES.has(scriptLang) && (!apiLang || !NON_LATIN_CODES.has(apiLang))
            ? scriptLang
            : apiLang || effectiveSourceLang || resolveVocabItemLang({ word: res.word || word, sentence });
        const langBadge = getLangShortBadge(srcLang);
        const pronDisp = formatVocabPron(res.pron, srcLang);
        const meaningsList = Array.isArray(res.meanings) ? res.meanings.filter((m) => m && m.gloss) : [];
        const posVariants = Array.isArray(res.posVariants) ? res.posVariants.filter((v) => v && v.pos && v.desc) : [];
        const exList = Array.isArray(res.examples) ? res.examples.slice(0, 3) : [];
        const collocList = Array.isArray(res.collocations) ? res.collocations.slice(0, 5) : [];
        const factText = res.funFact || res.fact || "";

        speakWordWithNativeVoice(res.word || word, srcLang);

        vocabQuickLookupBox.innerHTML = `
          <div class="vocab-item-top">
            <div class="vocab-word-group">
              <span class="vocab-word" id="qlSpeakWordBtn" title="Bấm nghe phát âm">🔊 ${escapeHtml(res.word || word)}</span>
              ${res.baseForm ? `<span class="vocab-baseform">gốc: ${escapeHtml(res.baseForm)}</span>` : ""}
              ${langBadge ? `<span class="vocab-lang-pill">${escapeHtml(langBadge)}</span>` : ""}
              ${pronDisp ? `<span class="vocab-pron">${escapeHtml(pronDisp)}</span>` : ""}
              ${res.pos ? `<span class="vocab-pos ${getVocabPosClass(res.pos)}">${escapeHtml(res.pos)}</span>` : ""}
              ${res.cefr ? `<span class="vocab-cefr-pill">${escapeHtml(res.cefr)}</span>` : ""}
            </div>
            <div style="display:flex;gap:4px;">
              <button type="button" id="qlSaveVocabBtn" class="btn-add-glossary" style="padding:2px 8px;font-size:10.8px;">⭐ Lưu từ</button>
              <button type="button" id="qlCloseBoxBtn" class="btn-toggle-key" style="padding:2px 6px;font-size:10.5px;">✕</button>
            </div>
          </div>
          <div class="vocab-meaning">🎯 ${escapeHtml(res.meaning || "")}</div>
          ${
            meaningsList.length > 1
              ? `<div class="vocab-meanings-box">
                  <div class="vocab-section-heading">📚 Các lớp nghĩa của từ:</div>
                  ${meaningsList
                    .map(
                      (m, idx) => `
                    <div class="vocab-meaning-sense-row">
                      <span class="vocab-sense-idx">${idx + 1}.</span>
                      ${m.pos ? `<span class="vocab-pos ${getVocabPosClass(m.pos)}" style="font-size:9.5px;padding:0.5px 5px;">${escapeHtml(m.pos)}</span>` : ""}
                      <span class="vocab-sense-gloss">${escapeHtml(m.gloss || "")}</span>
                      ${m.sample ? `<span class="vocab-sense-sample">${escapeHtml(m.sample)}</span>` : ""}
                    </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
          ${
            posVariants.length > 0
              ? `<div class="vocab-multipos-box">
                  <div class="vocab-section-heading">🔄 So sánh từ loại khác nhau:</div>
                  ${posVariants
                    .map(
                      (v) => `
                    <div class="vocab-multipos-row">
                      <span class="vocab-pos ${getVocabPosClass(v.pos)}" style="font-size:9.5px;padding:0.5px 5px;">${escapeHtml(v.pos)}</span>
                      <span class="vocab-multipos-text">${escapeHtml(v.desc)}</span>
                    </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
          ${res.usage ? `<div class="vocab-usage-box">✍️ <b>Cách dùng &amp; Dấu câu:</b> ${escapeHtml(res.usage)}</div>` : ""}
          ${res.note ? `<div class="vocab-ctx" style="font-style:normal;">💡 <b>Ghi chú:</b> ${escapeHtml(res.note)}</div>` : ""}
          ${
            exList.length
              ? `<div class="vocab-examples-box">
                  <div class="vocab-section-heading">🗣️ Ví dụ đặt câu:</div>
                  ${exList
                    .map(
                      (ex, idx) => `
                    <div class="vocab-ex-item">
                      <span class="vocab-ex-orig ql-ex-speak" data-ex-idx="${idx}" title="Bấm để nghe câu này">🔊 ${escapeHtml(ex.orig || "")}</span>
                      ${ex.pron ? `<span class="vocab-ex-pron">${escapeHtml(ex.pron)}</span>` : ""}
                      ${ex.trans ? `<span class="vocab-ex-trans">➔ ${escapeHtml(ex.trans)}</span>` : ""}
                    </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
          ${factText ? `<div class="vocab-fact-box">✨ <b>Fact &amp; Mẹo nhớ:</b> ${escapeHtml(factText)}</div>` : ""}
          ${
            collocList.length
              ? `<div class="vocab-syn-row">
                  <span style="font-weight:600;color:#94a3b8;">🧩 Cụm từ:</span>
                  ${collocList.map((c) => `<span class="vocab-syn-pill">${escapeHtml(c)}</span>`).join("")}
                </div>`
              : ""
          }
        `;

        document.getElementById("qlSpeakWordBtn")?.addEventListener("click", () => {
          speakWordWithNativeVoice(res.word || word, srcLang);
        });
        vocabQuickLookupBox.querySelectorAll(".ql-ex-speak").forEach((el) => {
          el.addEventListener("click", () => {
            const ex = exList[Number(el.dataset.exIdx) || 0];
            if (ex?.orig) speakWordWithNativeVoice(ex.orig, srcLang);
          });
        });
        document.getElementById("qlCloseBoxBtn")?.addEventListener("click", () => {
          vocabQuickLookupBox.style.display = "none";
        });
        const saveQlBtn = document.getElementById("qlSaveVocabBtn");
        saveQlBtn?.addEventListener("click", async () => {
          const storedVocab = await chrome.storage.local.get({ savedVocab: [] });
          const curList = Array.isArray(storedVocab.savedVocab) ? storedVocab.savedVocab : [];
          const finalLang = srcLang || selectedLearningLang || "en";
          const newEntry = {
            word: res.word || word,
            baseForm: res.baseForm || "",
            lang: finalLang,
            pron: res.pron || "",
            pos: res.pos || "Từ vựng",
            posCategory: res.posCategory || "",
            meaning: res.meaning || "",
            meanings: meaningsList,
            usage: res.usage || "",
            note: res.note || "",
            sentence: sentence !== word ? sentence : (exList[0]?.orig || ""),
            cefr: res.cefr || "",
            posVariants,
            examples: exList,
            funFact: factText,
            collocations: collocList,
            savedAt: Date.now()
          };
          const existIdx = curList.findIndex((x) => {
            const sameWord = (x.word || "").trim().toLowerCase() === newEntry.word.trim().toLowerCase();
            if (!sameWord) return false;
            const xLang = x.lang || resolveVocabItemLang(x);
            return !xLang || !finalLang || xLang === finalLang;
          });
          const isNewWord = existIdx < 0;
          if (!isNewWord) {
            curList[existIdx] = mergeSavedVocabEntry(curList[existIdx], newEntry);
          } else {
            curList.unshift(newEntry);
          }
          const nextList = curList.slice(0, 300);
          await chrome.storage.local.set({ savedVocab: nextList });
          if (isNewWord) {
            await awardToadXp(4);
            saveQlBtn.textContent = "✓ Đã lưu (+4 XP)";
            triggerMicroToast("⭐ Đã lưu từ mới vào Sổ từ vựng (+4 XP)!");
          } else {
            saveQlBtn.textContent = "✓ Đã cập nhật";
            triggerMicroToast("⭐ Đã cập nhật từ trong Sổ (giữ nguyên SRS)!");
          }
          renderVocabNotebook(nextList);
        });
      }
    );
  }

  vocabQuickLookupBtn?.addEventListener("click", runPopupQuickLookup);
  vocabQuickLookupInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runPopupQuickLookup();
    }
  });

  const filterChips = document.querySelectorAll(".vocab-filter-chip");
  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      filterChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      currentPosFilter = chip.dataset.pos || "all";
      renderVocabNotebook(cachedVocabList);
    });
  });

  if (vocabSearchInput) {
    vocabSearchInput.addEventListener("input", () => {
      currentSearchQuery = vocabSearchInput.value || "";
      renderVocabNotebook(cachedVocabList);
    });
  }

  function getVocabItemKey(item) {
    return `${String(item?.word || "").toLowerCase()}__${String(item?.lang || "")}__${String(item?.savedAt || "")}`;
  }

  function computeNextSrsState(card, grade) {
    const now = Date.now();
    const prevReps = Number(card?.srsReps) || 0;
    const prevEase = Number(card?.srsEase) || 2.5;
    const prevInterval = Number(card?.srsInterval) || 0;

    let reps = prevReps;
    let intervalDays = prevInterval;
    let ease = prevEase;
    let mastered = Boolean(card?.mastered);

    if (grade === "again") {
      reps = 0;
      intervalDays = 0;
      ease = Math.max(1.3, prevEase - 0.2);
      mastered = false;
    } else if (grade === "hard") {
      reps = prevReps + 1;
      intervalDays = prevInterval > 0 ? Math.max(1, Math.round(prevInterval * 1.2)) : 1;
      ease = Math.max(1.3, prevEase - 0.15);
    } else if (grade === "good") {
      reps = prevReps + 1;
      if (reps === 1) intervalDays = 1;
      else if (reps === 2) intervalDays = 3;
      else intervalDays = Math.max(2, Math.round(prevInterval * prevEase));
    } else if (grade === "easy") {
      reps = prevReps + 1;
      intervalDays = Math.max(4, Math.round((prevInterval || 2) * prevEase * 1.3));
      ease = Math.min(3.0, prevEase + 0.15);
      mastered = true;
    }

    const delayMs = grade === "again" ? 60 * 1000 : intervalDays * 86400000;
    return {
      srsReps: reps,
      srsEase: Number(ease.toFixed(2)),
      srsInterval: intervalDays,
      srsNextAt: now + delayMs,
      mastered
    };
  }

  const fcClozeModeBtn = document.getElementById("fcClozeModeBtn");
  if (fcClozeModeBtn) {
    fcClozeModeBtn.addEventListener("click", () => {
      flashcardClozeMode = !flashcardClozeMode;
      flashcardFlipped = false;
      resetClozeCardState();
      renderFlashcard();
    });
  }

  function buildClozeMaskedHtml(sentence, word, revealed = false) {
    const rawSent = String(sentence || "").trim();
    const rawWord = String(word || "").trim();
    if (!rawSent) {
      return revealed
        ? `<span class="fc-cloze-answer">${escapeHtml(rawWord)}</span>`
        : `<span class="fc-cloze-blank">_____</span>`;
    }
    if (!rawWord) return escapeHtml(rawSent);
    const esc = rawWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const isLatinWord = /^[A-Za-zÀ-ỹ0-9'’_-]+(?:\s+[A-Za-zÀ-ỹ0-9'’_-]+)*$/.test(rawWord);
    let re;
    if (isLatinWord) {
      try {
        re = new RegExp(`(?<![\\p{L}\\p{N}_])${esc}(?![\\p{L}\\p{N}_])`, "giu");
      } catch {
        re = new RegExp(`\\b${esc}\\b`, "gi");
      }
    } else {
      re = new RegExp(esc, "gi");
    }
    let matches = [...rawSent.matchAll(re)];
    if (!matches.length && isLatinWord && rawWord.length >= 3) {
      try {
        const inflected = new RegExp(`(?<![\\p{L}\\p{N}_])${esc}[a-zA-ZÀ-ỹ'’]{0,5}(?![\\p{L}\\p{N}_])`, "giu");
        matches = [...rawSent.matchAll(inflected)];
      } catch {}
    }
    if (!matches.length) {
      const tail = revealed
        ? `<span class="fc-cloze-answer">${escapeHtml(rawWord)}</span>`
        : `<span class="fc-cloze-blank">_____</span>`;
      return `${escapeHtml(rawSent)} — ${tail}`;
    }
    let out = "";
    let lastIdx = 0;
    for (const m of matches) {
      const idx = m.index ?? 0;
      const matchedText = m[0] || rawWord;
      out += escapeHtml(rawSent.slice(lastIdx, idx));
      out += revealed
        ? `<span class="fc-cloze-answer">${escapeHtml(matchedText)}</span>`
        : `<span class="fc-cloze-blank">_____</span>`;
      lastIdx = idx + matchedText.length;
    }
    out += escapeHtml(rawSent.slice(lastIdx));
    return out;
  }

  function buildClozeHintText(word, pron = "") {
    const w = String(word || "").trim();
    if (!w) return "";
    const chars = Array.from(w);
    const masked = chars.map((ch, idx) => (idx === 0 || /\s/.test(ch) ? ch : "_")).join(" ");
    return pron ? `${masked} (${chars.length} ký tự • ${pron})` : `${masked} (${chars.length} ký tự)`;
  }

  function buildFlashcardToolbarHtml(learningLang, dueCount) {
    const langOpts = learningLangSelect
      ? [...learningLangSelect.options]
          .map(
            (o) =>
              `<option value="${escapeHtml(o.value)}"${o.value === learningLang ? " selected" : ""}>${escapeHtml(o.textContent)}</option>`
          )
          .join("")
      : `<option value="all">🌍 Tất cả ngôn ngữ</option>`;
    return `
      <div class="flashcard-toolbar">
        <select id="fcLangSelect" class="fc-lang-select" title="Chọn ngôn ngữ bộ thẻ Flashcard">${langOpts}</select>
        <button type="button" id="fcDueOnlyBtn" class="fc-due-toggle ${flashcardDueOnly ? "active" : ""}" aria-pressed="${flashcardDueOnly ? "true" : "false"}">Cần ôn hôm nay (${dueCount})</button>
      </div>`;
  }

  function wireFlashcardToolbarEvents() {
    document.getElementById("fcLangSelect")?.addEventListener("change", async (e) => {
      const nextLang = e.target.value || "all";
      if (learningLangSelect) learningLangSelect.value = nextLang;
      flashcardIdx = 0;
      flashcardFlipped = false;
      resetClozeCardState();
      await chrome.storage.local.set({ learningLang: nextLang });
      renderVocabNotebook(cachedVocabList);
      renderFlashcard();
    });
    document.getElementById("fcDueOnlyBtn")?.addEventListener("click", () => {
      flashcardDueOnly = !flashcardDueOnly;
      flashcardIdx = 0;
      flashcardFlipped = false;
      resetClozeCardState();
      renderFlashcard();
    });
  }

  function renderFlashcard() {
    if (fcClozeModeBtn) {
      fcClozeModeBtn.classList.toggle("active", flashcardClozeMode);
      fcClozeModeBtn.setAttribute("aria-pressed", flashcardClozeMode ? "true" : "false");
    }
    if (!flashcardStage) return;
    const learningLang = learningLangSelect?.value || "all";
    const filtered = (
      learningLang === "all"
        ? cachedVocabList
        : cachedVocabList.filter(
            (item) => item && (item.lang === learningLang || (!item.lang && resolveVocabItemLang(item) === learningLang))
          )
    ).filter((item) => item && typeof item === "object");

    const now = Date.now();
    const dueCount = filtered.filter((x) => !x.srsNextAt || x.srsNextAt <= now).length;
    const toolbarHtml = buildFlashcardToolbarHtml(learningLang, dueCount);

    if (!filtered.length) {
      flashcardStage.innerHTML = `
        ${toolbarHtml}
        <div class="vocab-empty">
          🃏 <b>Chưa có thẻ Flashcard nào!</b><br>
          Hãy tra từ mới ở tab <b>Sổ từ vựng</b> hoặc bấm từ trên phụ đề video rồi chọn <b>⭐ Lưu từ</b> để luyện tập ghi nhớ nhé.
        </div>`;
      wireFlashcardToolbarEvents();
      return;
    }

    const baseList = flashcardDueOnly
      ? filtered.filter((x) => !x.srsNextAt || x.srsNextAt <= now)
      : filtered;

    if (flashcardDueOnly && !baseList.length) {
      flashcardStage.innerHTML = `
        ${toolbarHtml}
        <div class="vocab-empty">
          🎉 <b>All caught up!</b><br>
          Bạn đã hoàn thành toàn bộ thẻ cần ôn hôm nay (${filtered.length} từ trong bộ).<br>
          <button type="button" id="fcStudyAheadBtn" class="btn-add-glossary" style="margin-top:8px;padding:5px 12px;">📚 Ôn trước tất cả</button>
        </div>`;
      wireFlashcardToolbarEvents();
      document.getElementById("fcStudyAheadBtn")?.addEventListener("click", () => {
        flashcardDueOnly = false;
        flashcardIdx = 0;
        flashcardFlipped = false;
        resetClozeCardState();
        renderFlashcard();
      });
      return;
    }

    const deck = [...baseList].sort((a, b) => {
      const aDue = !a.srsNextAt || a.srsNextAt <= now ? 0 : 1;
      const bDue = !b.srsNextAt || b.srsNextAt <= now ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      return (a.srsNextAt || 0) - (b.srsNextAt || 0);
    });
    if (flashcardTargetKey) {
      const targetIdx = deck.findIndex((x) => getVocabItemKey(x) === flashcardTargetKey);
      flashcardTargetKey = "";
      if (targetIdx >= 0) {
        flashcardIdx = targetIdx;
      }
    }
    if (flashcardIdx >= deck.length) flashcardIdx = 0;
    if (flashcardIdx < 0) flashcardIdx = deck.length - 1;
    const card = deck[flashcardIdx];
    const cardLang = resolveVocabItemLang(card);
    const cardLangBadge = getLangShortBadge(cardLang);
    const cardPron = formatVocabPron(card.pron, cardLang);
    const extraSenses = (Array.isArray(card.meanings) ? card.meanings : [])
      .map((m) => m?.gloss)
      .filter((g) => g && g !== card.meaning)
      .slice(0, 3);
    const firstEx = Array.isArray(card.examples) && card.examples[0] ? card.examples[0] : null;
    const masteredCount = filtered.filter((x) => x.mastered).length;
    const intervalLabel = card.srsInterval ? `Ôn lại sau ${card.srsInterval} ngày` : "Thẻ mới hôm nay";
    const clozeSentence = card.sentence || firstEx?.orig || "";

    flashcardStage.innerHTML = `
      ${toolbarHtml}
      <div class="flashcard-meta">
        <span>Thẻ <b>${flashcardIdx + 1}/${deck.length}</b> • Cần ôn: <b>${dueCount}</b></span>
        <span>✓ Thuộc: <b>${masteredCount}</b></span>
      </div>
      <div class="flashcard-card ${flashcardFlipped ? "is-flipped" : ""}" id="flashcardCardBox" tabindex="0" role="button" aria-label="Lật thẻ Flashcard" title="Bấm hoặc nhấn Space/Enter để lật thẻ">
        ${
          !flashcardFlipped
            ? flashcardClozeMode
              ? `<div class="flashcard-front flashcard-cloze-front">
                  <div style="margin-bottom:4px;">
                    ${cardLangBadge ? `<span class="vocab-lang-pill">${escapeHtml(cardLangBadge)}</span>` : ""}
                    ${card.pos ? `<span class="vocab-pos ${getVocabPosClass(card.pos)}">${escapeHtml(card.pos)}</span>` : ""}
                    <span class="vocab-cefr-pill">🧩 Điền từ</span>
                  </div>
                  <div class="flashcard-meaning">🎯 ${escapeHtml(card.meaning || "(Đoán từ còn thiếu trong câu)")}</div>
                  <div class="fc-cloze-sentence" id="fcClozeSentenceBox">${buildClozeMaskedHtml(clozeSentence, card.word, flashcardClozeRevealed)}</div>
                  <div class="fc-cloze-input-row">
                    <input type="text" id="fcClozeInput" class="fc-cloze-input" placeholder="Gõ từ còn thiếu &amp; Enter..." autocomplete="off" value="${flashcardClozeRevealed ? escapeHtml(card.word || "") : ""}" />
                    <button type="button" id="fcClozeCheckBtn" class="btn-toggle-key">✓</button>
                  </div>
                  ${flashcardClozeHinted ? `<div class="fc-cloze-hint-box">💡 Gợi ý: ${escapeHtml(buildClozeHintText(card.word, cardPron))}</div>` : ""}
                  ${flashcardClozeFeedback ? `<div class="fc-cloze-feedback ${flashcardClozeFeedbackOk ? "is-ok" : "is-err"}">${escapeHtml(flashcardClozeFeedback)}</div>` : ""}
                  <div class="fc-cloze-actions">
                    <button type="button" id="fcClozeHintBtn" class="btn-toggle-key" style="font-size:11px;padding:3px 8px;">💡 Gợi ý</button>
                    <button type="button" id="fcClozeRevealBtn" class="btn-toggle-key" style="font-size:11px;padding:3px 8px;">${flashcardClozeRevealed ? "🙈 Ẩn lại" : "👁️ Hiện đáp án"}</button>
                    <button type="button" id="fcSpeakBtn" class="btn-toggle-key" style="font-size:11px;padding:3px 8px;">🔊 Phát âm</button>
                    <button type="button" id="fcSpeakSlowBtn" class="btn-toggle-key fc-slow-tts-btn" style="font-size:11px;padding:3px 8px;" title="Nghe phát âm chậm 0.75x">🐢 0.75x</button>
                  </div>
                </div>`
              : `<div class="flashcard-front">
                  ${cardLangBadge ? `<div style="margin-bottom:4px;"><span class="vocab-lang-pill">${escapeHtml(cardLangBadge)}</span> ${card.pos ? `<span class="vocab-pos ${getVocabPosClass(card.pos)}">${escapeHtml(card.pos)}</span>` : ""}</div>` : ""}
                  <div class="flashcard-word">${escapeHtml(card.word || "")}</div>
                  ${cardPron ? `<div class="flashcard-pron">${escapeHtml(cardPron)}</div>` : ""}
                  <div style="margin-top:8px;display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
                    <button type="button" id="fcSpeakBtn" class="btn-toggle-key" style="font-size:11px;padding:3px 9px;">🔊 Phát âm</button>
                    <button type="button" id="fcSpeakSlowBtn" class="btn-toggle-key fc-slow-tts-btn" style="font-size:11px;padding:3px 8px;" title="Nghe phát âm chậm 0.75x">🐢 0.75x</button>
                    <span style="font-size:11px;color:#94a3b8;align-self:center;">${escapeHtml(intervalLabel)}</span>
                  </div>
                </div>`
            : `<div class="flashcard-back">
                <div style="margin-bottom:5px;display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;">
                  <span style="font-size:12px;font-weight:700;color:#fef08a;">${escapeHtml(card.word || "")}</span>
                  <button type="button" id="fcSpeakBtn" class="btn-toggle-key" style="font-size:10.5px;padding:2px 7px;">🔊 Phát âm</button>
                  <button type="button" id="fcSpeakSlowBtn" class="btn-toggle-key fc-slow-tts-btn" style="font-size:10.5px;padding:2px 7px;" title="Nghe phát âm chậm 0.75x">🐢 0.75x</button>
                </div>
                <div class="flashcard-meaning">🎯 ${escapeHtml(card.meaning || "")}</div>
                ${card.pos ? `<div style="margin-top:4px;font-size:11px;color:#7dd3fc;">[${escapeHtml(card.pos)}] ${card.cefr ? `• ${escapeHtml(card.cefr)}` : ""}</div>` : ""}
                ${extraSenses.length ? `<div style="margin-top:4px;font-size:11px;color:#bae6fd;">📚 Nghĩa khác: ${escapeHtml(extraSenses.join(" • "))}</div>` : ""}
                ${card.usage ? `<div style="margin-top:4px;font-size:10.8px;color:#fde68a;">✍️ ${escapeHtml(card.usage)}</div>` : ""}
                ${card.sentence ? `<div class="flashcard-ctx">"${escapeHtml(card.sentence)}"</div>` : firstEx?.orig ? `<div class="flashcard-ctx">"${escapeHtml(firstEx.orig)}"${firstEx.trans ? ` ➔ ${escapeHtml(firstEx.trans)}` : ""}</div>` : ""}
                ${card.note ? `<div style="margin-top:4px;font-size:11px;color:#cbd5e1;">💡 ${escapeHtml(card.note)}</div>` : ""}
              </div>`
        }
      </div>
      ${
        !flashcardFlipped
          ? `<div class="flashcard-flip-hint" id="fcFlipHintBtn">👆 Bấm vào thẻ (hoặc Space) để lật xem nghĩa &amp; ví dụ</div>`
          : `<div class="flashcard-srs-row">
              <button type="button" class="srs-btn srs-again" data-srs="again" title="Phím 1">😵 Quên</button>
              <button type="button" class="srs-btn srs-hard" data-srs="hard" title="Phím 2">😓 Khó</button>
              <button type="button" class="srs-btn srs-good" data-srs="good" title="Phím 3">🙂 Nhớ</button>
              <button type="button" class="srs-btn srs-easy" data-srs="easy" title="Phím 4">😎 Dễ (+10 XP)</button>
            </div>`
      }
      <div class="flashcard-controls">
        <button type="button" id="fcPrevBtn" class="btn-toggle-key">← Trước</button>
        <button type="button" id="fcShuffleBtn" class="btn-toggle-key">🔀 Trộn</button>
        <button type="button" id="fcMasteredBtn" class="btn-toggle-key" style="color:${card.mastered ? "#34d399" : "#fde68a"};">${card.mastered ? "✓ Đã thuộc" : "☆ Đánh dấu thuộc"}</button>
        <button type="button" id="fcNextBtn" class="btn-toggle-key">Tiếp →</button>
      </div>
    `;

    wireFlashcardToolbarEvents();

    document.getElementById("flashcardCardBox")?.addEventListener("click", (e) => {
      if (
        e.target.closest(
          "#fcSpeakBtn, #fcSpeakSlowBtn, #fcClozeInput, #fcClozeCheckBtn, #fcClozeHintBtn, #fcClozeRevealBtn"
        )
      ) {
        return;
      }
      flashcardFlipped = !flashcardFlipped;
      renderFlashcard();
    });
    document.getElementById("fcFlipHintBtn")?.addEventListener("click", () => {
      flashcardFlipped = true;
      renderFlashcard();
    });
    document.getElementById("fcSpeakBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      speakWordWithNativeVoice(card.word, cardLang);
    });
    document.getElementById("fcSpeakSlowBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      speakWordWithNativeVoice(card.word, cardLang, 0.75);
    });
    document.getElementById("fcClozeHintBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      flashcardClozeHinted = !flashcardClozeHinted;
      renderFlashcard();
    });
    document.getElementById("fcClozeRevealBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      flashcardClozeRevealed = !flashcardClozeRevealed;
      renderFlashcard();
    });
    const checkClozeInput = () => {
      const inp = document.getElementById("fcClozeInput");
      const guess = String(inp?.value || "").trim().toLowerCase();
      const targetWord = String(card.word || "").trim().toLowerCase();
      const baseWord = String(card.baseForm || "").trim().toLowerCase();
      if (!guess) return;
      if (guess === targetWord || (baseWord && guess === baseWord)) {
        flashcardClozeRevealed = true;
        flashcardClozeFeedback = "✓ Chính xác! Tuyệt vời!";
        flashcardClozeFeedbackOk = true;
      } else {
        flashcardClozeFeedback = "✗ Chưa khớp, thử lại hoặc bấm 💡 Gợi ý!";
        flashcardClozeFeedbackOk = false;
      }
      renderFlashcard();
      if (!flashcardClozeFeedbackOk) {
        const nextInp = document.getElementById("fcClozeInput");
        if (nextInp) {
          nextInp.value = guess;
          nextInp.focus();
        }
      }
    };
    document.getElementById("fcClozeCheckBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      checkClozeInput();
    });
    document.getElementById("fcClozeInput")?.addEventListener("click", (e) => e.stopPropagation());
    document.getElementById("fcClozeInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        checkClozeInput();
      }
    });
    document.getElementById("fcPrevBtn")?.addEventListener("click", () => {
      flashcardIdx = (flashcardIdx - 1 + deck.length) % deck.length;
      flashcardFlipped = false;
      resetClozeCardState();
      renderFlashcard();
    });
    document.getElementById("fcNextBtn")?.addEventListener("click", () => {
      flashcardIdx = (flashcardIdx + 1) % deck.length;
      flashcardFlipped = false;
      resetClozeCardState();
      renderFlashcard();
    });
    document.getElementById("fcShuffleBtn")?.addEventListener("click", () => {
      flashcardIdx = Math.floor(Math.random() * deck.length);
      flashcardFlipped = false;
      resetClozeCardState();
      renderFlashcard();
    });
    const updateCardInStorage = async (patchFn) => {
      const targetKey = getVocabItemKey(card);
      let updatedOne = false;
      const next = cachedVocabList.map((item) => {
        if (!updatedOne && (item === card || getVocabItemKey(item) === targetKey)) {
          updatedOne = true;
          return patchFn(item);
        }
        return item;
      });
      await chrome.storage.local.set({ savedVocab: next });
      cachedVocabList = next;
    };
    flashcardStage.querySelectorAll(".srs-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (isGradingFlashcard) return;
        isGradingFlashcard = true;
        try {
          const grade = btn.dataset.srs || "good";
          // Pick the next unreviewed due card in circular deck order BEFORE re-sorting and BEFORE async storage write
          let nextTarget = null;
          for (let step = 1; step < deck.length; step++) {
            const cand = deck[(flashcardIdx + step) % deck.length];
            if (!cand.srsNextAt || cand.srsNextAt <= now) {
              nextTarget = cand;
              break;
            }
          }
          if (!nextTarget && deck.length > 1) {
            nextTarget = deck[(flashcardIdx + 1) % deck.length];
          }
          flashcardTargetKey = nextTarget ? getVocabItemKey(nextTarget) : "";
          flashcardFlipped = false;
          resetClozeCardState();
          if (!flashcardTargetKey) {
            flashcardIdx = 0;
          }

          const srsPatch = computeNextSrsState(card, grade);
          await updateCardInStorage((item) => ({ ...item, ...srsPatch }));
          const xpGain = grade === "easy" ? 10 : grade === "good" ? 6 : 3;
          await awardToadXp(xpGain);
          triggerToadHop();
          triggerMicroToast(`+${xpGain} XP • SRS đã lên lịch!`);
          renderFlashcard();
        } finally {
          isGradingFlashcard = false;
        }
      });
    });
    document.getElementById("fcMasteredBtn")?.addEventListener("click", async () => {
      await updateCardInStorage((item) => ({ ...item, mastered: !item.mastered }));
      if (!card.mastered) await awardToadXp(5);
      renderFlashcard();
    });
  }

  document.addEventListener("keydown", (e) => {
    const vocabTabPane = document.getElementById("tab-vocab");
    if (!vocabTabPane?.classList.contains("active")) return;
    if (!paneFlashcardSub || paneFlashcardSub.style.display === "none") return;
    if (e.target && e.target.closest?.("input, textarea, select, [contenteditable]")) return;

    if (e.key === "ArrowLeft") {
      e.preventDefault();
      document.getElementById("fcPrevBtn")?.click();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      document.getElementById("fcNextBtn")?.click();
    } else if (e.key === " " || e.key === "Enter") {
      const activeBtn = e.target?.closest?.("button");
      if (activeBtn) return;
      if (document.getElementById("flashcardCardBox")) {
        e.preventDefault();
        flashcardFlipped = !flashcardFlipped;
        renderFlashcard();
      }
    } else if (flashcardFlipped && ["1", "2", "3", "4"].includes(e.key)) {
      const gradeMap = { 1: "again", 2: "hard", 3: "good", 4: "easy" };
      const srsBtn = flashcardStage?.querySelector(`.srs-btn[data-srs="${gradeMap[e.key]}"]`);
      if (srsBtn) {
        e.preventDefault();
        srsBtn.click();
      }
    }
  });

  renderVocabNotebook(stored.savedVocab || []);

  learningLangSelect?.addEventListener("change", async () => {
    flashcardIdx = 0;
    flashcardFlipped = false;
    resetClozeCardState();
    await chrome.storage.local.set({ learningLang: learningLangSelect.value });
    renderVocabNotebook(cachedVocabList);
    if (paneFlashcardSub && paneFlashcardSub.style.display !== "none") renderFlashcard();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.savedVocab) {
      renderVocabNotebook(changes.savedVocab.newValue || []);
      if (!isGradingFlashcard && paneFlashcardSub && paneFlashcardSub.style.display !== "none") {
        renderFlashcard();
      }
    }
    if (area === "local" && changes.toadStats) {
      renderToadStats(changes.toadStats.newValue);
    }
    if (area === "local" && changes.learningLang && learningLangSelect) {
      learningLangSelect.value = changes.learningLang.newValue || "all";
      renderVocabNotebook(cachedVocabList);
      if (!isGradingFlashcard && paneFlashcardSub && paneFlashcardSub.style.display !== "none") renderFlashcard();
    }
  });

  if (exportVocabBtn) {
    exportVocabBtn.addEventListener("click", async () => {
      const s = await chrome.storage.local.get({ savedVocab: [] });
      const rawList = s.savedVocab || [];
      const activeLang = learningLangSelect?.value || "all";
      const list = filterVocabByActiveLang(rawList);
      if (!list.length) {
        showStatus(
          rawList.length > 0
            ? "⚠ Chưa có từ vựng nào thuộc ngôn ngữ đang chọn để xuất!"
            : "⚠ Sổ từ vựng đang trống, hãy chạm từ trên phụ đề video để lưu trước nhé!",
          "err"
        );
        return;
      }
      const lines = list.map((v, i) => {
        const vLang = resolveVocabItemLang(v);
        const pronText = formatVocabPron(v.pron, vLang);
        const parts = [
          `${i + 1}. ${v.word}${v.baseForm ? ` (gốc: ${v.baseForm})` : ""} ${pronText ? `(${pronText})` : ""} [${v.pos || "Từ vựng"}]${vLang ? ` {${vLang.toUpperCase()}}` : ""}`,
          `   • Nghĩa chính: ${v.meaning}`
        ];
        if (Array.isArray(v.meanings) && v.meanings.length > 1) {
          parts.push(`   • Các lớp nghĩa (Đa nghĩa):`);
          v.meanings.forEach((m) => {
            parts.push(`     - ${m.pos ? `[${m.pos}] ` : ""}${m.gloss || ""}${m.sample ? ` (${m.sample})` : ""}`);
          });
        }
        if (v.usage) parts.push(`   • Cách dùng & Dấu câu: ${v.usage}`);
        if (v.sentence) parts.push(`   • Ngữ cảnh phim: "${v.sentence}"`);
        if (Array.isArray(v.posVariants) && v.posVariants.length) {
          parts.push(`   • So sánh khi dùng ở các từ loại khác nhau:`);
          v.posVariants.forEach((pv) => {
            parts.push(`     - [${pv.pos}]: ${pv.desc}`);
          });
        }
        if (Array.isArray(v.examples) && v.examples.length) {
          parts.push(`   • Ví dụ đặt câu thực tế:`);
          v.examples.forEach((ex) => {
            parts.push(`     - ${ex.orig || ""}${ex.pron ? ` (${ex.pron})` : ""}${ex.trans ? ` ➔ ${ex.trans}` : ""}`);
          });
        }
        const factText = v.funFact || v.fact;
        if (factText) parts.push(`   • Fact thú vị & Mẹo nhớ: ${factText}`);
        const relatedList = Array.isArray(v.collocations) && v.collocations.length
          ? v.collocations
          : Array.isArray(v.synonyms)
          ? v.synonyms
          : [];
        if (relatedList.length) {
          parts.push(`   • Đồng nghĩa / Đi kèm: ${relatedList.join(", ")}`);
        }
        return parts.join("\n");
      });
      const separator = "\n\n" + "—".repeat(45) + "\n\n";
      const blob = new Blob([lines.join(separator)], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const langSuffix = activeLang !== "all" ? `-${activeLang}` : "";
      a.download = `VIE-Translate-Vocab${langSuffix}-${new Date().toISOString().slice(0, 10)}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      showStatus(`✓ Đã xuất ${list.length} từ vựng ra file .txt!`, "ok");
    });
  }

  if (exportAnkiBtn) {
    exportAnkiBtn.addEventListener("click", async () => {
      const s = await chrome.storage.local.get({ savedVocab: [] });
      const rawList = s.savedVocab || [];
      const activeLang = learningLangSelect?.value || "all";
      const list = filterVocabByActiveLang(rawList);
      if (!list.length) {
        showStatus(
          rawList.length > 0 ? "⚠ Chưa có từ vựng nào thuộc ngôn ngữ đang chọn để xuất Anki!" : "⚠ Sổ từ vựng đang trống!",
          "err"
        );
        return;
      }
      const csvEsc = (v) => {
        let str = String(v ?? "").replace(/\r?\n/g, "<br>");
        if (/^[=+\-@\t\r]/.test(str)) {
          str = `'${str}`;
        }
        return `"${str.replace(/"/g, '""')}"`;
      };
      const rows = list.map((v) => {
        const vLang = resolveVocabItemLang(v);
        const pronText = formatVocabPron(v.pron, vLang);
        const front = `${v.word || ""}${pronText ? ` ${pronText}` : ""}`;
        const extraMeanings = Array.isArray(v.meanings) && v.meanings.length > 1
          ? `Đa nghĩa: ${v.meanings.map((m) => m.gloss).filter(Boolean).slice(0, 3).join("; ")}`
          : "";
        const back = [
          v.meaning || "",
          v.pos ? `[${v.pos}]` : "",
          extraMeanings,
          v.usage ? `Cách dùng: ${v.usage}` : "",
          v.sentence ? `Ngữ cảnh: ${v.sentence}` : ""
        ].filter(Boolean).join(" | ");
        const tag = [vLang || "", v.cefr || "VIE-Translate"].filter(Boolean).join(" ");
        return `${csvEsc(front)},${csvEsc(back)},${csvEsc(tag)}`;
      });
      const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const langSuffix = activeLang !== "all" ? `-${activeLang}` : "";
      a.download = `VIE-Translate-Anki${langSuffix}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      triggerMicroToast(`📥 Đã xuất ${list.length} thẻ Anki CSV!`);
      showStatus(`✓ Đã xuất ${list.length} từ vựng chuẩn Anki CSV!`, "ok");
    });
  }

  if (exportBackupBtn && importBackupBtn && importBackupFile) {
    exportBackupBtn.addEventListener("click", async () => {
      const all = await chrome.storage.local.get(null);
      const safeBackup = {
        version: localManifestVersion,
        exportedAt: new Date().toISOString(),
        settings: {
          enabled: all.enabled,
          dualSub: all.dualSub,
          provider: all.provider,
          fallbackToFree: all.fallbackToFree,
          autoAudioNoCC: all.autoAudioNoCC,
          mobileFloatingDock: all.mobileFloatingDock,
          chatReplyLang: all.chatReplyLang || "en",
          targetLang: all.targetLang,
          secondaryLang: all.secondaryLang,
          learningLang: all.learningLang || "all",
          translationStyle: all.translationStyle,
          pronounStyle: all.pronounStyle,
          autoPersona: all.autoPersona,
          smartMergeCaptions: all.smartMergeCaptions,
          multiSpeakerSplit: all.multiSpeakerSplit,
          filterNonSpeechSubtitles: all.filterNonSpeechSubtitles !== false,
          subFont: all.subFont,
          subSize: all.subSize,
          subColor: all.subColor,
          subSecondColor: all.subSecondColor,
          subBgStyle: all.subBgStyle,
          subBottomPos: all.subBottomPos,
          subLeftPos: all.subLeftPos,
          subBoxFit: all.subBoxFit,
          subBoxPadding: all.subBoxPadding,
          subLineOrder: all.subLineOrder || "orig_top",
          subTextAlign: all.subTextAlign || "center",
          subTextStroke: all.subTextStroke || "normal",
          subBgOpacity: all.subBgOpacity || "86",
          subBorderRadius: all.subBorderRadius ?? "10",
          subLineGap: all.subLineGap ?? "2",
          customSubPos: all.customSubPos,
          overlayWidth: all.overlayWidth,
          softenProfanity: all.softenProfanity,
          hoverPauseDict: all.hoverPauseDict,
          selectionTranslate: all.selectionTranslate,
          hotkeysEnabled: all.hotkeysEnabled,
          autoCheckUpdates: all.autoCheckUpdates,
          autoApplyUpdates: all.autoApplyUpdates,
          toadStats: all.toadStats || { xp: 0, streakDays: 0, lastStudyDate: "" }
        },
        toadStats: all.toadStats || { xp: 0, streakDays: 0, lastStudyDate: "" },
        customGlossary: Array.isArray(all.customGlossary) ? all.customGlossary : [],
        savedVocab: Array.isArray(all.savedVocab) ? all.savedVocab : []
      };
      const blob = new Blob([JSON.stringify(safeBackup, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `VIE-Translate-Backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      triggerMicroToast("💾 Đã tải file sao lưu JSON!");
    });

    function applySettingsToForm(s) {
      if (!s || typeof s !== "object") return;
      if ("enabled" in s && enabledInput) enabledInput.checked = Boolean(s.enabled);
      if ("dualSub" in s && dualSubInput) dualSubInput.checked = Boolean(s.dualSub);
      if ("provider" in s && providerSelect && s.provider) {
        providerSelect.value = s.provider;
        providerSelect.dispatchEvent(new Event("change"));
      }
      if ("fallbackToFree" in s && fallbackInput) fallbackInput.checked = Boolean(s.fallbackToFree);
      if ("autoAudioNoCC" in s && autoAudioNoCCInput) autoAudioNoCCInput.checked = Boolean(s.autoAudioNoCC);
      if ("softenProfanity" in s && softenProfanityInput) softenProfanityInput.checked = s.softenProfanity !== false;
      if ("hoverPauseDict" in s && hoverPauseDictInput) hoverPauseDictInput.checked = s.hoverPauseDict !== false;
      if ("selectionTranslate" in s && selectionTranslateInput) selectionTranslateInput.checked = s.selectionTranslate !== false;
      if ("hotkeysEnabled" in s && hotkeysEnabledInput) hotkeysEnabledInput.checked = s.hotkeysEnabled !== false;
      if ("autoCheckUpdates" in s && autoCheckUpdatesInput) autoCheckUpdatesInput.checked = s.autoCheckUpdates !== false;
      if ("autoApplyUpdates" in s && autoApplyUpdatesInput) autoApplyUpdatesInput.checked = s.autoApplyUpdates !== false;
      if ("mobileFloatingDock" in s && mobileFloatingDockInput) mobileFloatingDockInput.checked = s.mobileFloatingDock !== false;
      if ("toadStats" in s) renderToadStats(s.toadStats);
      if ("autoPersona" in s && autoPersonaInput) autoPersonaInput.checked = s.autoPersona !== false;
      if ("smartMergeCaptions" in s && smartMergeCaptionsInput) smartMergeCaptionsInput.checked = s.smartMergeCaptions !== false;
      if ("multiSpeakerSplit" in s && multiSpeakerSplitInput) multiSpeakerSplitInput.checked = s.multiSpeakerSplit !== false;
      if ("filterNonSpeechSubtitles" in s && filterNonSpeechSubtitlesInput) {
        filterNonSpeechSubtitlesInput.checked = s.filterNonSpeechSubtitles !== false;
      }
      if ("targetLang" in s && targetLangSelect && s.targetLang) targetLangSelect.value = s.targetLang;
      if ("secondaryLang" in s && secondaryLangSelect && s.secondaryLang) secondaryLangSelect.value = s.secondaryLang;
      if ("learningLang" in s && learningLangSelect && s.learningLang) learningLangSelect.value = s.learningLang;
      if ("pronounStyle" in s && pronounStyleSelect && s.pronounStyle) pronounStyleSelect.value = s.pronounStyle;
      if ("translationStyle" in s && translationStyleSelect && s.translationStyle) translationStyleSelect.value = s.translationStyle;
      if ("subBgStyle" in s && subBgStyleSelect && s.subBgStyle) subBgStyleSelect.value = s.subBgStyle;
      if ("subFont" in s && subFontSelect && s.subFont) subFontSelect.value = s.subFont;
      if ("subBoxFit" in s && subBoxFitSelect && s.subBoxFit) subBoxFitSelect.value = s.subBoxFit;
      if ("subBoxPadding" in s && subBoxPaddingSelect && s.subBoxPadding) subBoxPaddingSelect.value = s.subBoxPadding;
      if ("subLineOrder" in s && subLineOrderSelect && s.subLineOrder) subLineOrderSelect.value = s.subLineOrder;
      if ("subTextAlign" in s && subTextAlignSelect && s.subTextAlign) subTextAlignSelect.value = s.subTextAlign;
      if ("subTextStroke" in s && subTextStrokeSelect && s.subTextStroke) subTextStrokeSelect.value = s.subTextStroke;
      if ("overlayWidth" in s && overlayWidthInput && s.overlayWidth != null) overlayWidthInput.value = String(s.overlayWidth);
      if ("subSize" in s && subSizeInput && s.subSize != null) subSizeInput.value = String(s.subSize);
      if ("subBottomPos" in s && subBottomPosInput && s.subBottomPos != null) subBottomPosInput.value = String(s.subBottomPos);
      if ("subLeftPos" in s && subLeftPosInput && s.subLeftPos != null) subLeftPosInput.value = String(s.subLeftPos);
      if ("subBgOpacity" in s && subBgOpacityInput && s.subBgOpacity != null) subBgOpacityInput.value = String(s.subBgOpacity);
      if ("subBorderRadius" in s && subBorderRadiusInput && s.subBorderRadius != null) subBorderRadiusInput.value = String(s.subBorderRadius);
      if ("subLineGap" in s && subLineGapInput && s.subLineGap != null) subLineGapInput.value = String(s.subLineGap);
      if ("customSubPos" in s) userTouchedSubPos = Boolean(s.customSubPos);
      if ("subColor" in s && subColorInput && s.subColor) subColorInput.value = s.subColor;
      if ("subSecondColor" in s && subSecondColorInput && s.subSecondColor) subSecondColorInput.value = s.subSecondColor;
      updateLivePreview();
    }

    const ALLOWED_BACKUP_SETTINGS = new Set([
      "enabled",
      "dualSub",
      "provider",
      "fallbackToFree",
      "autoAudioNoCC",
      "mobileFloatingDock",
      "chatReplyLang",
      "targetLang",
      "secondaryLang",
      "learningLang",
      "translationStyle",
      "pronounStyle",
      "autoPersona",
      "smartMergeCaptions",
      "multiSpeakerSplit",
      "filterNonSpeechSubtitles",
      "subFont",
      "subSize",
      "subColor",
      "subSecondColor",
      "subBgStyle",
      "subBottomPos",
      "subLeftPos",
      "subBoxFit",
      "subBoxPadding",
      "subLineOrder",
      "subTextAlign",
      "subTextStroke",
      "subBgOpacity",
      "subBorderRadius",
      "subLineGap",
      "customSubPos",
      "overlayWidth",
      "softenProfanity",
      "hoverPauseDict",
      "selectionTranslate",
      "hotkeysEnabled",
      "autoCheckUpdates",
      "autoApplyUpdates"
    ]);

    importBackupBtn.addEventListener("click", () => importBackupFile.click());
    importBackupFile.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const raw = await file.text();
        const data = JSON.parse(raw);
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("Invalid backup object");
        }
        const updates = {};
        if (data.settings && typeof data.settings === "object" && !Array.isArray(data.settings)) {
          for (const key of ALLOWED_BACKUP_SETTINGS) {
            if (Object.prototype.hasOwnProperty.call(data.settings, key) && data.settings[key] !== undefined) {
              updates[key] = data.settings[key];
            }
          }
        }
        if (updates.subSize != null) updates.overlayScale = Number(updates.subSize) || 100;
        if (updates.subBottomPos != null) updates.overlayBottom = Number(updates.subBottomPos) || 6;

        const rawStats =
          data.toadStats && typeof data.toadStats === "object" && !Array.isArray(data.toadStats)
            ? data.toadStats
            : data.settings?.toadStats && typeof data.settings.toadStats === "object" && !Array.isArray(data.settings.toadStats)
            ? data.settings.toadStats
            : null;
        if (rawStats) {
          updates.toadStats = {
            xp: Math.max(0, Math.floor(Number(rawStats.xp) || 0)),
            streakDays: Math.max(0, Math.floor(Number(rawStats.streakDays) || 0)),
            lastStudyDate: typeof rawStats.lastStudyDate === "string" ? rawStats.lastStudyDate.slice(0, 20) : ""
          };
        }

        if (Array.isArray(data.customGlossary)) {
          updates.customGlossary = data.customGlossary
            .filter((g) => g && typeof g === "object" && !Array.isArray(g) && typeof g.src === "string" && g.src.trim() && typeof g.target === "string")
            .map((g) => ({ src: g.src.trim(), target: g.target }));
        }

        if (Array.isArray(data.savedVocab)) {
          updates.savedVocab = data.savedVocab
            .filter((v) => v && typeof v === "object" && !Array.isArray(v) && typeof v.word === "string" && v.word.trim())
            .map((v) => ({
              ...v,
              examples: Array.isArray(v.examples) ? v.examples.filter((ex) => ex && typeof ex === "object") : [],
              meanings: Array.isArray(v.meanings) ? v.meanings.filter((m) => m && typeof m === "object") : [],
              posVariants: Array.isArray(v.posVariants) ? v.posVariants.filter((pv) => pv && typeof pv === "object") : []
            }));
        }

        if (Object.keys(updates).length === 0) {
          throw new Error("Empty backup payload");
        }

        await chrome.storage.local.set(updates);
        applySettingsToForm(updates);
        triggerMicroToast("📂 Đã khôi phục dữ liệu!");
        showStatus("✓ Đã khôi phục Sổ từ, XP/Chuỗi ngày, Glossary & Cài đặt thành công!", "ok");
        if (updates.savedVocab) renderVocabNotebook(updates.savedVocab);
        if (updates.customGlossary) renderGlossaryList(updates.customGlossary);
      } catch {
        showStatus("✗ File JSON sao lưu không hợp lệ.", "err");
      } finally {
        importBackupFile.value = "";
      }
    });
  }

  if (clearVocabBtn) {
    let clearConfirmTimer = null;
    clearVocabBtn.addEventListener("click", async () => {
      if (!cachedVocabList.length) {
        showStatus("⚠ Sổ từ vựng đang trống.", "err");
        return;
      }
      if (clearVocabBtn.dataset.confirmPending !== "1") {
        clearVocabBtn.dataset.confirmPending = "1";
        clearVocabBtn.dataset.origLabel = clearVocabBtn.textContent;
        clearVocabBtn.textContent = "⚠ Xác nhận xóa?";
        showStatus("⚠ Bấm nút 'Xác nhận xóa?' thêm lần nữa trong 4 giây để xóa toàn bộ Sổ từ vựng.", "wait");
        if (clearConfirmTimer) clearTimeout(clearConfirmTimer);
        clearConfirmTimer = setTimeout(() => {
          delete clearVocabBtn.dataset.confirmPending;
          clearVocabBtn.textContent = clearVocabBtn.dataset.origLabel || "🗑️ Xóa hết";
        }, 4000);
        return;
      }
      if (clearConfirmTimer) clearTimeout(clearConfirmTimer);
      delete clearVocabBtn.dataset.confirmPending;
      clearVocabBtn.textContent = clearVocabBtn.dataset.origLabel || "🗑️ Xóa hết";
      await chrome.storage.local.set({ savedVocab: [] });
      renderVocabNotebook([]);
      showStatus("✓ Đã xóa sạch Sổ từ vựng.", "ok");
    });
  }

  // SUBNAV CHUYỂN ĐỔI: SỔ TỪ VỰNG <-> FLASHCARD <-> KHÓA THUẬT NGỮ (GLOSSARY)
  if (subnavVocabBtn && subnavGlossaryBtn) {
    const switchSubnav = (mode) => {
      subnavVocabBtn.classList.toggle("active", mode === "vocab");
      subnavFlashcardBtn?.classList.toggle("active", mode === "flashcard");
      subnavGlossaryBtn.classList.toggle("active", mode === "glossary");
      if (paneVocabSub) paneVocabSub.style.display = mode === "vocab" ? "block" : "none";
      if (paneFlashcardSub) paneFlashcardSub.style.display = mode === "flashcard" ? "block" : "none";
      if (paneGlossarySub) paneGlossarySub.style.display = mode === "glossary" ? "block" : "none";
      triggerToadHop();
      if (mode === "flashcard") renderFlashcard();
      if (mode === "glossary" && glossarySrcInput) glossarySrcInput.focus();
    };
    subnavVocabBtn.addEventListener("click", () => switchSubnav("vocab"));
    subnavFlashcardBtn?.addEventListener("click", () => switchSubnav("flashcard"));
    subnavGlossaryBtn.addEventListener("click", () => switchSubnav("glossary"));
  }

  // QUẢN LÝ KHÓA THUẬT NGỮ (CUSTOM GLOSSARY)
  function renderGlossaryList(list) {
    if (!glossaryListEl) return;
    const items = (Array.isArray(list) ? list : []).filter((item) => item && typeof item === "object");
    if (glossaryCountBadge) {
      glossaryCountBadge.textContent = items.length ? `(${items.length})` : "";
    }

    if (items.length === 0) {
      glossaryListEl.innerHTML = `
        <div class="vocab-empty" style="padding: 14px 10px;">
          🏷️ Chưa có thuật ngữ nào được khóa.<br>
          <span style="font-size: 11px; color: #94a3b8;">Nhập từ gốc và nghĩa tiếng Việt ở trên rồi bấm <b>+ Thêm</b> để AI luôn dịch chuẩn theo ý bạn!</span>
        </div>`;
      return;
    }

    glossaryListEl.innerHTML = "";
    items.forEach((item, idx) => {
      const el = document.createElement("div");
      el.className = "glossary-item";
      el.innerHTML = `
        <div class="glossary-item-text">
          <span class="glossary-src" title="${escapeHtml(item.src || "")}">${escapeHtml(item.src || "")}</span>
          <span class="glossary-arrow">➔</span>
          <span class="glossary-target" title="${escapeHtml(item.target || "")}">${escapeHtml(item.target || "")}</span>
        </div>
        <button type="button" class="glossary-del-btn" data-idx="${idx}" title="Xóa thuật ngữ này">✕</button>
      `;

      el.querySelector(".glossary-del-btn")?.addEventListener("click", async () => {
        const s = await chrome.storage.local.get({ customGlossary: [] });
        const curList = Array.isArray(s.customGlossary) ? s.customGlossary : [];
        const next = curList.filter((_, i) => i !== idx);
        await chrome.storage.local.set({ customGlossary: next });
        renderGlossaryList(next);
        chrome.runtime.sendMessage({ type: "CLEAR_CACHE" }, () => void chrome.runtime.lastError);
        triggerMicroToast("🗑️ Đã gỡ thuật ngữ!");
      });

      glossaryListEl.appendChild(el);
    });
  }

  async function handleAddGlossary() {
    if (!glossarySrcInput || !glossaryTargetInput) return;
    const src = (glossarySrcInput.value || "").trim();
    const target = (glossaryTargetInput.value || "").trim();
    if (!src) {
      showStatus("⚠ Vui lòng nhập từ hoặc cụm từ gốc cần khóa!", "err");
      glossarySrcInput.focus();
      return;
    }
    if (!target) {
      showStatus("⚠ Vui lòng nhập nghĩa / cách dịch mong muốn!", "err");
      glossaryTargetInput.focus();
      return;
    }
    const s = await chrome.storage.local.get({ customGlossary: [] });
    const list = Array.isArray(s.customGlossary) ? s.customGlossary : [];
    const existingIdx = list.findIndex(
      (item) => (item.src || "").toLowerCase() === src.toLowerCase()
    );
    if (existingIdx >= 0) {
      list[existingIdx].target = target;
    } else {
      list.unshift({ src, target });
    }
    await chrome.storage.local.set({ customGlossary: list });
    glossarySrcInput.value = "";
    glossaryTargetInput.value = "";
    renderGlossaryList(list);
    chrome.runtime.sendMessage({ type: "CLEAR_CACHE" }, () => void chrome.runtime.lastError);
    triggerToadHop();
    triggerMicroToast(`🏷️ Đã khóa: "${src}" ➔ "${target}"`);
    showStatus(`✓ Đã khóa thuật ngữ [${src} ➔ ${target}]! Cóc sẽ luôn tuân thủ quy tắc này.`, "ok");
  }

  if (addGlossaryBtn) {
    addGlossaryBtn.addEventListener("click", handleAddGlossary);
  }

  if (glossarySrcInput) {
    glossarySrcInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        glossaryTargetInput?.focus();
      }
    });
  }

  if (glossaryTargetInput) {
    glossaryTargetInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAddGlossary();
      }
    });
  }

  renderGlossaryList(stored.customGlossary || []);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.customGlossary) {
      renderGlossaryList(changes.customGlossary.newValue || []);
    }
  });
});
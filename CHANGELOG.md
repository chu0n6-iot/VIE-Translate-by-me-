# Changelog — VIE-Translate (Translate Toad AI)

## [2.2.0] - 2026-12-15 (Round 3 Stability, Mobile Landscape, Cloze SRS & Local AI Scan)

### ✨ Tính năng Mới (Round 3)
- **Cloze Quiz & Slow TTS (`popup/popup.html`, `popup/popup.js`, `background/background.js`)**: Bổ sung chế độ `🧩 Điền từ` (che từ vựng trong câu ví dụ kèm gợi ý/kiểm tra), nút nghe chậm `🐢 0.75x`, và đồng bộ số thẻ SRS cần ôn lên icon badge (không ghi đè badge `"MỚI"`).
- **Local AI Port Scanner & Capability Badges (`popup/ollama.js`, `popup/openai.js`, `popup/whisper.js`, `background/background.js`)**: Nút `🔍 Quét AI Local` tự dò cổng `11434`/`1234`/`1337`/`8000`/`8001` (phân biệt `/v1/models` với Whisper `/health`), gắn nhãn `Vision`/`Text`/`Embed`, ép `forceRefresh: true` khi test Ollama và thêm `CLEAR_TRANSLATE_CACHE` khi đổi model.
- **Bilingual Transcript, Touch Gestures & Selection `⭐` Lock (`content/player-toolbar.js`, `content/content.js`, `content/captions.js`, `content/dom.js`)**: Hydrate bản dịch từ `VieContent.getCachedTranslation` và thêm nút `🔁` lặp từng câu trong `📜 Bản ghi`; vuốt ngang `±1` câu (`stepCue`) & chạm đúp lặp câu (`loopCurrentCue`); khóa trạng thái `⭐ Đã lưu` qua preview → AI final.
- **Compact Stream Chat & Tone Chips (`content/chat-translate.js`, `content/overlay.css`)**: Thêm chế độ `💬 Gọn` (`.vie-chat-compact`) và chip giọng điệu (`Tự nhiên` / `Lịch sự` / `Hài hước`) cho ô nhập chat.

### 🔧 Sửa lỗi (Round 3)
- **Video & Mobile Landscape (`content/player-toolbar.js`, `content/dom.js`, `content/overlay.css`, `content/content.js`, `content/captions.js`)**: Portal bottom-sheet khi `vh <= 480` (`812x375` landscape) và hỗ trợ `--vie-vi-max` lên `26px` cho khung cao `>= 800px`; sửa kẹt ẩn phụ đề cùng chữ sau 5s im lặng (`autoHiddenForSilence`); kích hoạt `activeCueTiming` + `hasTimedCueActive` cho HTML5 `<track>` Auto-Pause tại `cue.end`.
- **Manga, Web & Chat (`content/manga.js`, `content/overlay.css`, `content/webpage.js`, `content/chat-translate.js`)**: Sửa crash `paintSingleBubbleRecord` trong `repaintCaptureCanvas` sang 2-pass `paintBubbleBackground` + `paintBubbleText`; mở `overflow: visible` cho `.vie-manga-region`; nối `SAVE_VOCAB` (+5 XP, dedupe) cho X-Ray; ưu tiên font hỗ trợ dấu tiếng Việt trước `Anime Ace BB`; hỗ trợ nested `<li>` `[[NT_n]]`, sibling sau Notion `contenteditable`, Gmail `div.a3s`, Twitch `[data-a-target="chat-message-text"]`/`[data-a-target="chat-input"]` và YT `#input[contenteditable]`.
- **API & Failover (`api/gemini.js`, `background/background.js`)**: Sửa `ReferenceError: apiKey` trong `transcribeSegmentsWithGeminiAudio` sang `geminiKey`; lọc model thiếu `generateContent` khi discovery và ưu tiên `models[0]` trong `TEST_API`/`AUTO_IMPORT_API_KEY`; đồng bộ `verifiedKey` & xóa model cũ trong `promoteWorkingKey`, gắn cooldown khi `TEST_ALL_POOL_KEYS` gặp `503/429/403`.
- **Kiểm tra Tự động (`test/run_tests.js`)**: Nâng bộ test lên **72/72 bài kiểm tra đạt 100% PASSED**.

## [2.1.0] - 2026-12-10 (Round 2 Stability, Learning Studio & Multi-Platform Polish)

### ✨ Tính năng Mới (Round 2)
- **Transcript Drawer (`content/player-toolbar.js`)**: Thêm tab `📜 Bản ghi` ngay trong popover trình phát video giúp xem toàn bộ phụ đề, tìm kiếm nhanh và bấm nhảy tới đúng mốc thời gian.
- **Auto-Pause theo `cue.end` (`content/captions.js`, `content/dom.js`)**: Tự động tạm dừng chính xác tại thời điểm kết thúc câu thoại (`cue.end + offset`) để luyện nghe/shadowing.
- **Per-Series Manga Glossary (`content/manga.js`, `background/background.js`)**: Lưu và áp dụng từ điển thuật ngữ riêng theo từng bộ truyện (`seriesGlossary`).
- **Pool Health Matrix (`popup/popup.html`, `popup/popup.js`)**: Bảng theo dõi trạng thái từng API Key trong Pool (hoạt động, cooldown, lỗi) và kiểm tra hàng loạt.
- **Token-Preserving Web & Chat (`content/webpage.js`, `content/chat-translate.js`)**: Bảo toàn thẻ/code/emoji (`[[NT_n]]`) khi dịch trang web và khung chat, chống race-condition bằng `sessionGen`.

### 🔧 Sửa lỗi & Tối ưu (Round 2)
- **Video, CSS & Streaming (`content/overlay.css`, `content/media-hook.js`, `content/captions.js`, `content/content.js`)**: Giữ `width: fit-content` với `margin-right: calc(-1 * var(--vie-left, 50%))` (bỏ `:hover` 520px); bắt `octet-stream` & XHR `arraybuffer`; lọc storyboard `#xywh=`, gộp phân đoạn `&sq=`/`.vtt`, nhận diện `youtube-nocookie.com`, không ghi đè đa video, dọn từ điển/vid khi `resetForNewVideo`; hỗ trợ xuất `.SRT` >500 câu qua `exportTransMap`.
- **Social, Manga, Web & DOM (`content/chat-translate.js`, `content/manga.js`, `content/dom.js`)**: Hỗ trợ Twitch chat & Telegram `.input-message-input` (loại trừ ô tìm kiếm); tách `</script>` khi xuất PDF, chống CSV formula injection khi xuất Excel, chặn tự bật trên `pixiv.net/artworks`, `deviantart.com`, `github.com` và mở hỗ trợ `manhwax.com`; bù `offsetParent` cho popup bôi đen & giữ nguyên `.NET` trong `cleanInteractiveTokenWord`.
- **API, Ops & Popup (`api/gemini.js`, `api/groq.js`, `api/openai.js`, `api/gtx.js`, `background/background.js`, `utils/storage.js`, `tools/`)**: Bổ sung `resetCooldowns()`, định tuyến `hf:` tới HuggingFace, nhận diện lỗi auth `403`, giữ `dict` khi tra từ ngữ cảnh nhiều câu ở GTX, nhận diện tiếng Bengal (`bn-BD`), `applyGlossaryOverrides` 1 lượt an toàn với `C++` → `Ngôn ngữ C++`, `-Encoding Unicode` cho `tools/auto_update_windows.ps1` và `verbose_json` cho `tools/whisper_server.py`.
- **Kiểm tra Tự động (`test/run_tests.js`)**: Nâng bộ test lên **66/66 bài kiểm tra đạt 100% PASSED**.

## [2.0.0] - 2026-12-04 (Mobile & Interactive Learning Studio Release)

### 🔧 Sửa lỗi Trọng yếu (P0 & P1 từ kiểm thử PC & Mobile)
- **Tương tác & Chữ phụ đề Video (`content/overlay.css`, `content/dom.js`)**:
  - Giữ `pointer-events: none` trên `.vie-overlay` để không cản click/tua thanh player, đồng thời bật `pointer-events: auto` trên `.vie-orig`, `.vie-vi`, `.vie-word` và `.vie-overlay.vie-dict-open` để bấm tra từ trực tiếp trên trình duyệt thật.
  - Chuyển cỡ chữ phụ đề sang container query (`cqw`) kết hợp `@container (max-width: 440px)` và `@media (max-width: 480px)`, tách 2 nút góc trên sang trái/phải tránh chồng lấn và cho phép cuộn ngang `.vie-learn-bar` trên Mobile.
  - Đồng bộ class `.vie-player-paused` theo sự kiện `pause`/`play`/`playing`/`ended` của thẻ `<video>` và hỗ trợ chạm dòng `.vie-vi` trên cảm ứng để bật/tắt thanh công cụ học tập.
  - Gọi `resyncActiveCaptions(video)` khi tua video (`seeking`/`seeked`) trên các trang không dùng timedtext YouTube (`handleSeek` & `handleGlobalSeek`).
- **Truyện tranh & Chụp quét (`content/manga.js`, `background/background.js`)**:
  - Thêm timeout cho `sendMessage` và safety timer `1800ms` khôi phục `toolbar.style.visibility` nếu API chụp màn hình treo; fallback `chrome.windows?.WINDOW_ID_CURRENT` trong `CAPTURE_VISIBLE_MANGA`.
  - Co giãn cỡ chữ inpainting theo `displayScale` cho ảnh 4K/HiDPI Webtoon, thay font `Georgia` sang font hỗ trợ đầy đủ dấu tiếng Việt (`Segoe UI`, `Noto Sans`, `Comic Sans MS`, `Arial`), dọn `state.regions` cũ theo ảnh trong `renderRegions`, và thay toàn bộ `alert()` bằng `showMangaNotice()`.
- **Dịch Chat, Bôi đen & Popup Studio (`content/chat-translate.js`, `content/selection.js`, `popup/popup.js`, `popup/popup.css`)**:
  - Tách listener `TOGGLE_WEBPAGE_TRANSLATE` khỏi `chat-translate.js` để không bật nhầm khi dịch web; thay thế thay DOM phá hủy bằng `.vie-chat-bilingual-card` giữ nguyên emoji/reaction/avatar kèm nút `↻ Thử lại`.
  - Hỗ trợ bôi đen/chọn chữ trên màn hình cảm ứng Mobile (`touchend`, `touchstart`, `selectionchange`).
  - Sửa `sendToActiveTab` tự tìm tab web gần nhất khi Popup mở ở tab riêng (Edge/Android Mobile); sửa nút `fcMasteredBtn` không ghi đè mất từ vựng của ngôn ngữ khác; co giãn width popup responsive (`max-width: 420px; min-width: 300px`).

### ✨ Tính năng Mới v2.0.0
- **Shadowing Loop A-B & Auto-Pause (`content/dom.js`, `content/content.js`)**: Bổ sung nút `🔁 Lặp A-B` và `⏸️ Tự dừng` ngay trên thanh học phụ đề giúp lặp đoạn thoại và tự dừng sau mỗi câu.
- **Manga Tap-to-Translate (`👆 Chạm dịch`) & TTS (`🔊`) (`content/manga.js`)**: Chạm 1 điểm vào bong bóng thoại để dịch ngay không cần kéo thả; thêm nút `✕ Hủy` khi khoanh vùng và nút `🔊` đọc thoại trên vùng chụp.
- **Live Reply Composer (`content/chat-translate.js`)**: Thêm nút `🐸 Dịch ô nhập` ngay cạnh ô soạn tin nhắn để dịch nhanh phản hồi.
- **Flashcard SRS (SM-2 lite) & Toad XP / 🔥 Streak (`popup/popup.js`, `popup/popup.html`)**: Ôn tập 4 mức (`Quên / Khó / Nhớ / Dễ`), lưu lịch ôn tập, cộng Toad XP & chuỗi ngày học, và tự nhận diện chữ Nhật/Hàn/Trung khi lưu từ (`saveWordToVocab`).
- **Mobile Floating Toad Mini-Dock (`#vie-mobile-dock`)**: Nút nổi `🐸 Toad AI ▾` trên màn hình hẹp/cảm ứng (bật/tắt trong Popup) giúp kích hoạt nhanh mọi chế độ chỉ bằng 1 chạm.

### 🧹 Hợp nhất Code & Đóng gói Sạch
- Hợp nhất toàn bộ 29 ngôn ngữ và câu mẫu vào `VieStorage.SUPPORTED_LANGUAGES` / `LANGUAGE_SAMPLES` (`utils/storage.js`), nạp động cho `#targetLang` và `#secondaryLang`.
- Loại bỏ file dư thừa `popup/enhanced.html` và `popup/language-options.js`, dọn `tools/` khỏi file ZIP phát hành và nâng bộ kiểm tra `test/run_tests.js` lên **46/46 test PASS**.

## [1.0.0] - 2026-11-25 (All-in-One Studio Release)

### 🚀 Hệ thống AI Engines Đa Nền Tảng (Cloud + Local + OpenAI-Compatible)
- **Universal OpenAI-Compatible Client (`api/openai.js` & `popup/openai.js`)**: Hỗ trợ **OpenRouter** (tự động ưu tiên model `:free` như Llama 3.3 70B, Gemma 3 27B, Qwen 3, DeepSeek), **DeepSeek**, **Cerebras**, **Mistral** hoặc custom endpoint tùy biến.
- **Tối ưu Google Gemini 2.5+ (`api/gemini.js`)**:
  - Tự động gắn `thinkingConfig: { thinkingBudget: 0 }` cho các dòng `gemini-2.5*` khi dịch phụ đề để đạt độ trễ thấp nhất (giữ nguyên tương thích cho `gemma`).
  - Lọc bỏ token suy nghĩ nội bộ (`thought: true`) trong `candidates[0].content.parts`, đảm bảo không bao giờ lấy nhầm reasoning text.
  - Loại bỏ tự động các model không phải text khi discovery (`-tts`, `-image`, `imagen`, `veo`, `learnlm`).
- **Từ điển & Giải thích Ngữ cảnh Đa Nhà Cung Cấp (`api/groq.js`, `api/ollama.js`, `api/openai.js`)**: `LOOKUP_WORD` và `EXPLAIN_SCENE` giờ hoạt động trơn tru trên Gemini, Groq, OpenRouter/OpenAI và Local AI (Ollama / LM Studio), kèm Key Pool xoay tua khi 429.
- **Local AI Vision OCR & Concurrency Limiter (`api/ollama.js`)**: Bổ sung `scanImageWithOllama` hỗ trợ cả Ollama native (`images[]`) lẫn LM Studio (`image_url`) cho Manga & Visual OCR offline, kèm giới hạn tối đa **2 request song song** (`MAX_LOCAL_CONCURRENT = 2`) bảo vệ VRAM.
- **Service Worker & Telemetry (`background/background.js`, `utils/storage.js`)**: Nâng LRU cache lên **2.500 mục**, thêm thống kê thời gian thực (`GET_ENGINE_STATS`), `RESET_COOLDOWNS`, và `TRANSLATE_PAGE_BATCH`.

### 🌐 Dịch Song Ngữ Cả Trang Web (Immersive Web Translator)
- **Module mới `content/webpage.js`**: Tự động phát hiện đoạn văn bản cần dịch (bỏ qua code, thanh điều hướng và đoạn đã là tiếng Việt), dịch cuốn theo khung nhìn bằng `IntersectionObserver` và chèn bản dịch gọn đẹp dưới đoạn gốc kèm pill nổi Ẩn/Hiện/Tắt. Kích hoạt qua `Alt + T`, nút **🌐 Dịch trang** trong Popup hoặc menu chuột phải.

### 🎬 Video Overlay, Kéo Thả, Xuất `.SRT` & Phím Tắt Nhanh
- **Bắt phụ đề YouTube & Đa nền tảng chuẩn xác (`content/youtube-hook.js`, `content/captions.js`, `content/content.js`)**:
  - Thêm hook thụ động `MAIN`-world bắt `/api/timedtext` của YouTube (hỗ trợ đầy đủ PO Token, JSON3 & XML).
  - Sửa lỗi `watchVideo` bỏ sót container phụ đề xuất hiện trễ sau khi bật CC, tách chuẩn `.caption-visual-line` / `.ytp-caption-segment`, thêm polling DOM dự phòng, hỗ trợ `/shorts/`, `/embed/`, `/live/`, và phát ngay `track.activeCues`.
  - Chống rớt phụ đề streaming khi `reqSeq` tăng nhanh và bổ sung **Zero-Blank Fallback** giữ dòng gốc nếu API dịch lỗi/rỗng.
- **Di chuyển phụ đề & Xuất SRT (`content/dom.js`, `content/content.js`)**: Thêm tay kéo `⠿ Vị trí` (double-click để đặt lại mặc định), nút `📋 Copy` câu đang phát và nút `📥 SRT` tải toàn bộ phụ đề song ngữ định dạng `.srt`.
- **Sửa lỗi đa video & hover pause**: Cập nhật `overlay._vieSettings` động và giới hạn dọn overlay theo từng container video.
- **Nâng cấp Popup Bôi đen (`content/selection.js`, `content/dom.js`)**: Nới rộng giới hạn chọn văn bản lên **2.500 ký tự**, tự neo vị trí an toàn trong viewport, thêm badge provider, nút phát âm/copy và nút **📖 Tra từ điển chi tiết & Lưu vào sổ từ** ngay trên popup.
- **Phím tắt nhanh (`Alt + V / D / T / S / L / , / .`)**: Bật/tắt phụ đề, chuyển 1/2 dòng, dịch cả trang web, OCR khung hình, AI Nghe & Dịch và chỉnh độ lệch phụ đề.

### 🐸 Popup Studio v1.0.0 (`popup/popup.html`, `popup/popup.js`, `popup/popup.css`)
- Thêm **Studio Quick Action Bar** & **Engine Health Bar** (kèm nút `↺ Reset Cooldown`).
- Tab Từ vựng bổ sung **Tìm kiếm từ vựng**, chế độ ôn tập **🃏 Flashcard** tương tác (lật thẻ, phát âm, xáo trộn, đánh dấu đã thuộc), xuất **Anki CSV**, và **💾 Sao lưu / 📂 Khôi phục JSON**.

### 🧪 Kiểm tra Tự động
- Nâng cấp bộ kiểm tra `test/run_tests.js` lên **32/32 bài test đạt 100% PASSED** (bao gồm kiểm tra cú pháp toàn bộ **25 file JS** và `manifest.json`).

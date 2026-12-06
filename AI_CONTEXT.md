# AI Context Map — VIE-Translate (Translate Toad AI)

> 💡 **Tự động kích hoạt cho AI**: Dự án đã tích hợp `.cursorrules` và `.agentrules` để AI tự động nạp ngữ cảnh từ file này trên **mọi prompt** mà không cần người dùng gõ tay `@AI_CONTEXT.md`.

## 0. Quy trình Làm việc & Tích hợp Agent Skills
- **Bắt buộc trước mỗi phiên phát triển/sửa code**: Luôn chạy `git fetch origin` & `git pull` để đồng bộ commit mới nhất từ remote repository trước khi thực hiện bất kỳ thay đổi nào. Quy tắc này đã được khóa cố định tại `.agentrules` và `.cursorrules`.
- **Google Agent Skills Catalog**: Dự án đã tích hợp đầy đủ bộ kỹ năng chính thức từ [google/skills](https://github.com/google/skills) (được định cấu hình tại `.agents/skills/` và khóa phiên bản qua `skills-lock.json`), hỗ trợ agent trong việc tích hợp Gemini API, Cloud Run, Firebase, và các giải pháp tối ưu AI/Cloud.

## 1. Sơ đồ Module & Nhiệm vụ Từng File
- [manifest.json](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/manifest.json): Cấu hình Chrome Extension Manifest V3 (v2.0.0), permissions & entry scripts.
- [utils/storage.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/utils/storage.js): Quản lý `chrome.storage.local`, `SUPPORTED_LANGUAGES` (29 ngôn ngữ + câu mẫu), settings, Persona, Multi-Speaker formatting & cache key.
- [api/gemini.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/gemini.js): Gọi Google Gemini API, prompt dịch thuật theo Persona, tách thoại Multi-Speaker, ép Glossary & tra từ điển.
- [api/groq.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/groq.js): Gọi Groq Cloud API siêu thanh, prompt Persona, Multi-Speaker & ép Glossary.
- [api/ollama.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/ollama.js): Local AI tùy chọn qua Ollama / LM Studio (localhost:11434 / 1234), tra từ, phân tích ngữ cảnh & Vision OCR local, concurrency cap 2 request, lỗi ➔ fallback GTX. UI: `popup/ollama.js`.
- [api/openai.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/openai.js): Universal OpenAI-Compatible client (OpenRouter `:free`, DeepSeek, Cerebras, Mistral & Custom URL), auto model discovery, từ điển & giải thích ngữ cảnh. UI: `popup/openai.js`.
- [api/whisper.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/whisper.js): Whisper local (CPU/GPU, luân phiên/dự phòng) cho AI Nghe; server mẫu `tools/whisper_server.py`; UI `popup/whisper.js`.
- [api/gtx.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/gtx.js): Bộ máy dự phòng Google Translate miễn phí tức thì + tra từ điển đa nghĩa/từ loại không cần Key (`lookupWord`, `explainScene`, cầu nối `tl=en` cho CJK/Pháp/Đức...).
- [api/lyrics.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/lyrics.js): Tìm kiếm và parse lời bài hát đồng bộ thời gian (LRC) từ LRCLIB.
- [api/updater.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/api/updater.js): Kiểm tra cập nhật GitHub 2 phút/lần (ETag + Atom fallback + diff SHA-1 blob cây `main`), theo dõi chữ ký file ổ cứng (`hasLocalDiskChangedSinceBoot`) & cầu nối Auto-Sync (`127.0.0.1:18765`, `tools/auto_updater.py`, `tools/auto_update_windows.ps1`).
- [background/background.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/background/background.js): Service worker: điều phối, nhận diện Persona, định dạng Multi-Speaker, ép Glossary, khóa xưng hô, tự động xoay tua/lưu API key khi hết lượt (`429/401/402/403`), tự động kéo cập nhật & tiêm nóng (`hotReinjectOpenTabs`) không cần F5.
- [content/content.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/content.js): Entry point mỏng nhẹ điều phối phụ đề, giữ preview 0ms & smart boundary debounce.
- [content/dom.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/dom.js): Tạo & render phụ đề (tách từ CJK/Thái bằng `Intl.Segmenter`), thẻ từ điển đa nghĩa (từ loại, đa nghĩa, mẫu câu/dấu câu) & coach.
- [content/player-toolbar.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/player-toolbar.js): Nút công cụ VIE-Translate gắn trực tiếp trên thanh điều khiển YouTube (`.ytp-right-controls`), trình phát video lớn (Twitch, Bilibili, Video.js, Plyr, JWPlayer, Artplayer, DPlayer, Shaka, Vimeo, Netflix) & dock gọn trên web HTML5 kèm popover tối hiện đại.
- [content/selection.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/selection.js): Bắt sự kiện bôi đen văn bản trên trang web và hiển thị bubble dịch nhanh.
- [content/captions.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/captions.js): Nhận diện video, tách lượt thoại Multi-Speaker, ghép câu ASR dở dang, sync lyrics.
- [content/youtube-hook.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/youtube-hook.js): Hook MAIN-world bắt thụ động `/api/timedtext` của YouTube (hỗ trợ PO Token) & metadata player.
- [content/manga.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/manga.js): Quét ưu tiên viewport + `IntersectionObserver` tự dịch khi cuộn, cắt dải dọc Webtoon (`computeTallStripSlices`), bám khung bong bóng thoại cục bộ (`refineRegionsWithLocalBubbles`), tái dùng bản dịch 1-pass không lặp API, Chụp quét (`CAPTURE_VISIBLE_MANGA`), Khoanh vùng (`Alt+X`), Chạm dịch 1 chạm, HiDPI inpainting, TTS (`🔊`), xuất PNG/PDF/Excel.
- [content/webpage.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/webpage.js): Dịch song ngữ toàn trang web theo viewport (`IntersectionObserver`), chèn bản dịch gọn dưới đoạn văn bản gốc kèm pill điều khiển nổi.
- [content/chat-translate.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/chat-translate.js): Dịch tin nhắn chat song ngữ (YouTube Live Chat, Twitch, Discord, Telegram, WhatsApp, Messenger) bằng thẻ `.vie-chat-bilingual-card` không phá DOM gốc + nút `🐸 Dịch ô nhập` & đồng bộ xuyên iframe.
- [content/overlay.css](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/overlay.css): CSS responsive (`cqw` + `@container` / `@media`), mobile dock, popup từ điển, chat card & trang web song ngữ.
- [content/aistudio-helper.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/aistudio-helper.js): Tự động phát hiện và trích xuất Gemini API Key từ tab Google AI Studio.
- [content/aistudio-page-hook.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/content/aistudio-page-hook.js): Hook clipboard trong MAIN world trên AI Studio để bắt Key tức thì.
- [popup/popup.html](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/popup/popup.html): Giao diện Studio v2.0.0 hợp nhất (6 Quick Action buttons, Toad XP/Streak, API, Ngôn ngữ, Giao diện, Sổ từ 29 ngôn ngữ, Tra từ nhanh & Flashcard SRS).
- [popup/popup.css](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/popup/popup.css): Phong cách giao diện cài đặt (dark theme, glassmorphism, micro-animations).
- [popup/popup.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/popup/popup.js): Điều khiển cài đặt API Key, Persona, Smart Boundary, Multi-Speaker, Sổ từ & Glossary.
- [popup/sfx.js](file:///home/antigravity/chu0n6-iot/VIE-Translate-by-me-/popup/sfx.js): Âm thanh tương tác WebAudio (tiếng cóc ộp, pop giọt nước, hợp âm lưu cài đặt).

## 2. Luồng Dữ liệu Chính (Data Flow)
`Video/DOM/Selection` ➔ `captions.js` (Smart Merge & Multi-Speaker) ➔ `content.js` (0ms preview) ➔ `background.js` (Persona + Multi-Speaker + Glossary) ➔ `api/gemini.js` / `groq.js` / `ollama.js` ➔ `dom.js` (Render tách dòng Người A / Người B).

## 3. Quy tắc Bắt buộc cho AI
1. **Luôn đọc `AI_CONTEXT.md` đầu tiên** để định vị chính xác file cần sửa theo đúng nhiệm vụ.
2. **TUYỆT ĐỐI KHÔNG đọc toàn bộ codebase** nếu chỉ cần sửa một module riêng biệt.
3. Không tái tạo "God file"; duy trì tính độc lập và kích thước nhỏ gọn của từng module.
4. Ghi chú kiến trúc v2.0.0 (Mobile & Interactive Learning Studio Release):
- Hợp nhất popup & ngôn ngữ: `popup/enhanced.html` và `popup/language-options.js` đã được gỡ bỏ; 29 ngôn ngữ & câu mẫu đặt tập trung tại `VieStorage.SUPPORTED_LANGUAGES` / `LANGUAGE_SAMPLES` (`utils/storage.js`) và nạp động vào `popup/popup.js`.
- Tương thích Mobile, Ultrawide (21:9) & Tuỳ biến Khung/Vị trí Phụ đề: `.vie-overlay` giữ `pointer-events: none` (chữ/từ/grips bật `pointer-events: auto`), mặc định `width: fit-content` ôm gọn câu thoại (`subBoxFit: auto|fixed`, `subBoxPadding`), tự giảm tỷ lệ `cqw` trên khung điện ảnh 21:9 (`--vie-aspect-damp` + `ResizeObserver`), nâng thanh tua YouTube theo pixel (`--vie-yt-controls-px`) khi hiện điều khiển, hỗ trợ kéo di chuyển 2 chiều (`✥`, `Alt+Drag`, `subBottomPos`/`subLeftPos`) và kéo cạnh/góc `⤡` thu phóng khung & cỡ chữ trực tiếp trên video; `#vie-mobile-dock` cho thiết bị cảm ứng.
- Học ngoại ngữ đa ngôn ngữ (29 ngôn ngữ): Tách từ thông minh cho chữ Trung/Nhật/Thái (`Intl.Segmenter`), từ điển giàu ngữ nghĩa (Từ loại Noun/Verb/Adj/Adv/Particle..., Đa nghĩa `meanings`, Mẫu câu & Dấu câu `usage`, Pinyin/Romaji/IPA, hoạt động cả khi có Key AI lẫn Free GTX `lookupWord`), thanh Tra từ nhanh trong Popup, Shadowing Loop A-B & Auto-Pause (`dom.js`/`content.js`), Flashcard SRS (SM-2 lite) + Toad XP/Streak (`popup.js`).
- Tự động cập nhật & nạp nóng GitHub Push (`api/updater.js` + `background.js` + `tools/auto_updater.py` / `tools/auto_update_windows.ps1`): kiểm tra mỗi 2 phút (`chrome.alarms`), tự kéo code mới qua cầu nối `127.0.0.1:18765` hoặc phát hiện thay đổi file ổ cứng (`hasLocalDiskChangedSinceBoot`), tự gọi `chrome.runtime.reload()` và tiêm nóng `overlay.css` + `content/*.js` (`hotReinjectOpenTabs`) vào các tab đang mở mà không cần F5.
- Tối ưu dịch thuật & telemetry: cache settings 0ms, LRU cache 2500 mục, `engineStats`, `thinkingBudget: 0` cho Gemini 2.5+, lọc non-text & thinking parts, OpenRouter/DeepSeek (`api/openai.js`), Key Pool đa provider.
- Local AI qua Ollama/LM Studio (`api/ollama.js`: concurrency cap 2, dictionary, scene coach, Local Vision OCR) và Whisper local (`api/whisper.js`, `tools/whisper_server.py`).
- Immersive Webpage & Chat Translator (`content/webpage.js`, `content/chat-translate.js`) + Drag-to-move overlay (`dom.js`) + Xuất phụ đề song ngữ `.SRT` (`content/content.js`) + Hotkeys `Alt+V/D/T/M/X/S/L/,/.`.
- Popup Studio v2.0.0 (`popup/popup.html` / `popup.js` / `openai.js`): 6 nút Quick Action Bar, Engine Health & Reset Cooldown, Flashcards SRS, tìm kiếm Sổ từ, xuất Anki CSV & Sao lưu/Khôi phục JSON.
- Multi-Speaker tách dòng (`formatMultiSpeakerDialogue`), Glossary ép thuật ngữ (`applyGlossaryOverrides`), Persona tự nhận diện (`detectVideoPersona`), gộp câu thông minh (`smartMergeCaptions`).
- Key Pool xoay tua & hồi phục 429 (`withKeyPool`, `keyCooldown`, `backupKeys`), toast hết key (`showQuotaToast`), cảnh báo tải lại (`startNoSubWatchdog`).
- Chống stack tràn câu (`limitTranslationLength`), reset video (`resetForNewVideo`), chống dính chữ (`normalizeSubtitleText`), âm thanh WebAudio (`popup/sfx.js`, `dom.js` `playUiSound`).

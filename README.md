# VIE-Translate — Translate Toad AI v2.0.0

<p align="center">
  <img src="assets/translate-toad.png" alt="Translate Toad" width="130">
</p>

<p align="center">
  <b>Manifest V3</b> • <b>v2.2.0</b> • <b>83/83 Tests Passing</b> • <b>MIT License</b> • <b>100% Miễn phí &amp; Mã nguồn mở</b>
</p>

<p align="center">
  <a href="assets/promo.mp4" title="Xem / Tải bản video HD 720p 30fps có nhạc nền Lo-Fi">
    <img src="assets/promo.gif" alt="VIE-Translate — Demo giới thiệu (53s: Phụ đề Video NASA ISS, Từ điển, Manga Pepper&Carrot Canon OCR, Live Chat & Web, Super-Pool, Flashcard SRS)" width="860">
  </a>
</p>

<p align="center">
  <sub>🎬 <b>Bản xem nhanh tự chạy (53s — 100% ảnh thực tế NASA &amp; Pepper&amp;Carrot):</b> Phụ đề Video, Từ điển, Manga Canon OCR, Live Chat &amp; Web, Super-Pool 0.1s, Flashcard SRS, Kiến trúc &amp; Cài đặt<br>🔊 <a href="assets/promo.mp4"><b>Xem / Tải bản Video HD 720p 30fps có nhạc nền Lo-Fi (<code>assets/promo.mp4</code>)</b></a></sub>
</p>

Tiện ích mở rộng trình duyệt **All-in-One AI Translator**: dịch phụ đề video song ngữ ngay trên trình phát, dịch trang web &amp; khung chat trực tiếp, dịch truyện tranh (OCR), tra từ điển ngữ cảnh 29 ngôn ngữ và ôn tập Flashcard SRS — hỗ trợ **Free Cloud AI 0-Key (Pollinations + 5 Cổng Google + On-Device AI)**, **6 Local AI Server**, và **15+ Cloud AI miễn phí tự động xoay vòng**.

---

## ✨ Tính năng Mới & Nổi bật (Cập nhật tuần qua)

- **🌸 Mở rộng Kho AI Đa Tầng (Không cần Key &amp; 15+ Hãng Lấy Key Miễn Phí):**
  - **Chế độ `Free Cloud AI Đa Tầng` (0 Key):** Kết hợp **Pollinations Cloud LLM (`openai-fast`)** + **5 Cổng Google Neural Mirrors** (`googleapis`, `clients5`, `translate.google`, `clients2`, `.com.vn`) + **Chromium On-Device Translator (`self.Translator`)** — chạy ngay không cần tài khoản, tự đổi cổng chống lỗi `429`.
  - **Kho Key Dự Phòng Đa Hãng (Super-Pool):** Cho phép dán chung key của **Gemini, Groq, OpenRouter, Cerebras (1M tok/ngày), Mistral (1B tok/tháng), GitHub Models, NVIDIA NIM, Cohere Aya, SambaNova, HuggingFace, SiliconFlow, Together, Fireworks, DeepSeek, xAI** vào cùng 1 ô — backend tự nhận diện đầu mã key để gọi đúng server và xoay vòng xuyên hãng trong 0.1 giây!
- **🎬 Thanh điều khiển gắn thẳng trên Video (`YouTube` &amp; mọi trình phát web):**
  - Xuất hiện trực tiếp trên thanh công cụ YouTube (`.ytp-right-controls`), Twitch, Bilibili, Netflix, Vimeo, Video.js, Plyr, JWPlayer và HTML5 `<video>`.
  - Mở bảng điều khiển kính mờ (Popover) để bật/tắt sub, chuyển 1/2 dòng, đổi bộ máy AI, chỉnh cỡ chữ, **Lặp A-B**, **Tự dừng**, chỉnh lệch sub (`±0.5s`), **OCR khung hình**, **Ngữ cảnh** và **Dịch Chat** ngay khi đang xem.
- **🎯 Phụ đề Thông minh, Kéo thả 2 Chiều &amp; Tự né Thanh tua:**
  - Khung phụ đề tự ôm gọn chữ (`fit-content`), tự đẩy lên khi thanh tua/timestamp YouTube hiện ra để không che nút hay thanh tiến trình, và tự cân tỷ lệ trên màn hình siêu rộng **21:9** lẫn **Mobile (`cqw`)**.
  - Kéo di chuyển tự do 2 chiều (`✥` hoặc `Alt + Kéo`) và kéo góc `⤡` chỉnh kích thước trực tiếp trên video.
- **📚 Học Ngoại ngữ &amp; Từ điển Đa nghĩa (29 ngôn ngữ):**
  - Bấm vào bất kỳ từ nào để xem **từ loại, đa nghĩa, phiên âm &amp; mẫu câu/dấu câu** (tách từ thông minh CJK/Thái bằng `Intl.Segmenter`; dùng được cả khi không có Key).
  - Luyện nghe nói với **Shadowing Loop A-B &amp; Tự dừng**, ôn tập **Flashcard SRS (SM-2 lite)**, tích lũy **Toad XP &amp; 🔥 Chuỗi ngày**, xuất **Anki CSV** &amp; phụ đề song ngữ **`.SRT`**.
- **📖 Dịch Truyện tranh (Manga / Webtoon) &amp; Quét Màn hình Nâng cấp:**
  - Quét ưu tiên vùng đang xem và tự dịch tiếp khi cuộn (`IntersectionObserver`), tự cắt dải Webtoon siêu dài, bám sát khung bong bóng thoại, tránh gọi lặp API khi đã có bản dịch.
  - Đầy đủ chế độ: **Quét toàn chương**, **`👆 Chạm dịch`** 1 điểm, **`✂️ Khoanh vùng`** (`Alt + X`), **`📸 Chụp quét`** (vượt ảnh blob/canvas/DRM), nhấn đúp để sửa chữ trực tiếp, đọc thoại **`🔊`** và xuất PNG / PDF / Excel.
- **💬 Dịch Khung Chat Trực tiếp &amp; Nút nổi Mobile:**
  - Hỗ trợ **YouTube Live Chat** (tin thường &amp; Super Chat), Twitch, Discord, Telegram Web, WhatsApp Web, Messenger bằng thẻ song ngữ giữ nguyên avatar/reaction gốc, nút **`💬 Chat`** đồng bộ xuyên iframe và nút **`🐸 Dịch gửi` đa ngôn ngữ** trả lời nhanh tương thích Slate.js/Lexical.
- **🤖 Tự động Cập nhật GitHub &amp; Tiêm nóng Không cần F5:**
  - Tự phát hiện commit mới trên `main` (kèm phát hiện thay đổi trên ổ cứng), hỗ trợ cầu nối Auto-Sync (`tools/enable_auto_update.bat` / `tools/auto_updater.py`) tự kéo code, reload extension và **tiêm nóng lại tab đang mở** mà không cần bấm F5.

---

## 🚀 Cài đặt Nhanh (3 Bước — Không cần Git)

1. **Tải bản đóng gói sạch:** 👉 **[Tải `VIE-Translate-latest.zip` tại GitHub Releases](https://github.com/chu0n6-iot/VIE-Translate-by-me-/releases/latest/download/VIE-Translate-latest.zip)** *(tự động build mới sau mỗi lần push `main`, xem thêm tại [GitHub Releases](https://github.com/chu0n6-iot/VIE-Translate-by-me-/releases/latest))*.
2. **Giải nén:** Chuột phải vào file `.zip` vừa tải ➔ **Extract All** vào một thư mục cố định.
3. **Nạp vào trình duyệt:**
   - Mở `chrome://extensions` *(hoặc `edge://extensions`, `coccoc://extensions`, `brave://extensions`)*.
   - Bật **Developer mode** (góc trên bên phải) ➔ bấm **Load unpacked** ➔ chọn thư mục vừa giải nén.
   - Ghim biểu tượng chú Cóc **Translate Toad** lên thanh công cụ để dùng ngay!

> 🔄 **Bật Tự động cập nhật (khuyên dùng):** Nhấp đúp `tools\enable_auto_update.bat` trong thư mục vừa giải nén (hoặc bấm **🤖 Bật Auto-Update ngầm** trong Popup) để tự cập nhật 100% khi có bản mới. Nếu cập nhật thủ công, chỉ cần giải nén bản `.zip` mới đè lên thư mục cũ và bấm **🔄 Nạp lại** trong Popup.

<details>
<summary><b>📦 Các cách cài đặt khác (Script 1 chạm, Android, Source ZIP, Git)</b></summary>

- **Windows (1 chạm — tự cài + bật Auto-Update ngầm):**
  Nhấp đúp [`tools/install.bat`](https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install.bat) hoặc mở PowerShell và chạy:
  ```powershell
  irm https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install_windows.ps1 | iex
  ```
- **macOS / Linux:**
  ```bash
  curl -fsSL https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install_unix.sh | bash
  ```
- **Điện thoại Android (Kiwi Browser / Mises / Lemur / Edge Canary):** Tải đúng file `VIE-Translate-latest.zip` từ Releases ➔ Mở Extensions ➔ Bật Developer mode ➔ **`+ (from .zip)`** ➔ chọn file `.zip` là chạy ngay. *(Không dùng `main.zip` trực tiếp trên Android).*
- **Tải mã nguồn `main.zip`:** [Download `main.zip`](https://github.com/chu0n6-iot/VIE-Translate-by-me-/archive/refs/heads/main.zip) ➔ giải nén và Load unpacked thư mục bên trong chứa `manifest.json`.
- **Dùng Git:** `git clone https://github.com/chu0n6-iot/VIE-Translate-by-me-.git` *(cập nhật: `git pull origin main`)*.

</details>

---

## 🤖 Danh sách Bộ máy AI (Không cần Key &amp; Lấy Key Miễn Phí)

### 🆓 1. Nhóm KHÔNG CẦN API KEY (Chạy ngay sau khi cài)

| Bộ máy | Cài đặt? | Hạn mức | Đặc điểm nổi bật |
| :--- | :---: | :---: | :--- |
| **🌸 Free Cloud AI Đa Tầng (`free_ai`)** | Không | Không giới hạn | Kết hợp **Pollinations Cloud LLM (`openai-fast`)** + **5 Cổng Google Neural** + **On-Device AI** |
| **⚡ Google Neural 5-Mirror (`gtx`)** | Không | Không giới hạn | Xoay vòng 5 máy chủ Google (`googleapis`, `clients5`, `translate.google`, `clients2`, `.com.vn`) chống `429` |
| **🧠 Chromium On-Device Translator** | Sẵn trên Chrome 138+ | Không giới hạn | Mô hình dịch nội bộ W3C `self.Translator` chạy thẳng trên máy khi mất cổng mạng |
| **🏠 6 Local AI Server (`ollama`)** | Cài trên PC | Vô cực (Offline) | Hỗ trợ **Ollama (`:11434`)**, **LM Studio (`:1234`)**, **Jan (`:1337`)**, **llama.cpp (`:8080`)**, **KoboldCpp (`:5001`)**, **vLLM (`:8000`)** + **Whisper Local** |

### 🔑 2. Nhóm LẤY KEY MIỄN PHÍ (Mở rộng Limit 100.000+ câu/ngày)

> 💡 **Mẹo cộng dồn Quota vô hạn:** Bạn có thể lấy 3–5 key miễn phí từ các hãng khác nhau bên dưới và dán chung tất cả vào ô **🔄 Kho Key Dự Phòng Đa Hãng** trong Popup. Cóc tự nhận diện định dạng key để gọi đúng server và tự nhảy sang hãng kế tiếp ngay khi chạm giới hạn `429`!

| Nhà cung cấp AI | Hạn mức Free | Cú pháp dán vào Kho Key | Link lấy Key miễn phí |
| :--- | :--- | :--- | :--- |
| **✨ Google Gemini (AI Studio)** | ~1.500 req/ngày/project | `AIza...` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| **🚀 Groq Cloud (LPU + Whisper)** | ~14.400 req/ngày | `gsk_...` | [console.groq.com/keys](https://console.groq.com/keys) |
| **⚡ Cerebras Inference** | **1.000.000 token/ngày** | `csk-...` | [cloud.cerebras.ai](https://cloud.cerebras.ai/) |
| **🇫🇷 Mistral AI (Experiment)** | **1.000.000.000 token/tháng** | `mistral:YOUR_KEY` | [console.mistral.ai/api-keys](https://console.mistral.ai/api-keys) |
| **🌐 OpenRouter (`25+ :free`)** | Miễn phí Gemma 3, Llama 3.3, Qwen 3 | `sk-or-...` | [openrouter.ai/keys](https://openrouter.ai/keys) |
| **🐙 GitHub Models** | Free GPT-4.1-mini, GPT-4o-mini, Llama 3.3 | `ghp_...` / `github_pat_...` | [github.com/settings/tokens](https://github.com/settings/tokens) |
| **🟢 NVIDIA NIM** | 1.000–5.000 credit miễn phí | `nvapi-...` | [build.nvidia.com](https://build.nvidia.com/explore/discover) |
| **🧠 Cohere (Aya Expanse 32B)** | 1.000 req/tháng (tối ưu Tiếng Việt) | `cohere:YOUR_KEY` | [dashboard.cohere.com/api-keys](https://dashboard.cohere.com/api-keys) |
| **🚀 SambaNova Cloud** | Free Developer Tier (RDU siêu nhanh) | `sambanova:YOUR_KEY` | [cloud.sambanova.ai/apis](https://cloud.sambanova.ai/apis) |
| **🤗 HuggingFace Router** | Hạn mức Inference miễn phí hàng tháng | `hf_...` | [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) |
| **💎 SiliconFlow** | Free vĩnh viễn Qwen2.5-7B &amp; GLM-4-9B | `siliconflow:YOUR_KEY` | [cloud.siliconflow.cn/account/ak](https://cloud.siliconflow.cn/account/ak) |
| **🔥 Together AI / Fireworks** | Model `-Free` &amp; Free Trial Credits | `tgp_v1_...` / `fw_...` | [api.together.ai](https://api.together.ai/settings/api-keys) / [fireworks.ai](https://fireworks.ai/account/api-keys) |
| **🌸 Pollinations API Key** | Tăng tốc không chờ nhịp 45s | `pk_...` | [enter.pollinations.ai](https://enter.pollinations.ai) |
| **🛠️ Custom OpenAI Endpoint** | Tùy server riêng / proxy | `https://domain/v1\|KEY` | Tương thích mọi chuẩn `/v1/chat/completions` |

---

## ⌨️ Phím tắt Nhanh

| Phím tắt | Chức năng |
| :--- | :--- |
| `Alt + V` | Bật / Tắt nhanh phụ đề video |
| `Alt + D` | Chuyển đổi Song ngữ 2 dòng / 1 dòng |
| `Alt + T` | Bật / Tắt dịch song ngữ cả trang web |
| `Alt + M` | Bật / Tắt dịch truyện tranh (Manga / Webtoon) |
| `Alt + X` | Khoanh vùng màn hình để chụp &amp; dịch OCR |
| `Alt + S` | Quét &amp; dịch chữ trực tiếp trên khung hình video (Visual OCR) |
| `Alt + L` | Bật / Tắt AI Nghe &amp; Dịch (video không có phụ đề) |
| `Alt + ,` / `Alt + .` | Chỉnh độ lệch phụ đề `-0.5s` / `+0.5s` (giữ `Shift` để nhảy `1s`) |

---

## 🗂️ Cấu trúc Dự án

```text
VIE-Translate-by-me-/
├── manifest.json            # Cấu hình Chrome Extension Manifest V3 (v2.0.0)
├── api/                     # Bộ máy dịch & OCR (gemini, groq, openai 15+ presets, ollama, gtx 5-mirror, whisper, lyrics, updater)
├── assets/                  # Icon & mascot Translate Toad
├── background/
│   └── background.js        # Service Worker: điều phối, LRU Cache 2500, Super-Pool đa hãng & tiêm nóng cập nhật
├── content/
│   ├── player-toolbar.js    # Thanh công cụ & Popover gắn trên YouTube / các trình phát video
│   ├── content.js           # Điều phối phụ đề, xuất .SRT, Hotkeys & Mobile Dock
│   ├── dom.js               # Overlay phụ đề kéo thả 2D, CJK segmenter, từ điển đa nghĩa & Lặp A-B
│   ├── captions.js          # Bắt phụ đề đa nền tảng, smart merge & AI Nghe
│   ├── youtube-hook.js      # Hook MAIN-world bắt thụ động /api/timedtext YouTube (PO Token safe)
│   ├── manga.js             # Quét truyện viewport-first, cắt dải Webtoon, Chạm dịch, Khoanh vùng & TTS
│   ├── webpage.js           # Dịch song ngữ toàn trang web theo khung nhìn
│   ├── chat-translate.js    # Dịch khung chat song ngữ (YouTube Live Chat, Twitch, Discord...) & Dịch ô nhập
│   ├── selection.js         # Bôi đen / chạm giữ dịch nhanh mọi trang web
│   ├── aistudio-helper.js   # Tự động bắt Gemini API Key trên Google AI Studio
│   ├── aistudio-page-hook.js
│   └── overlay.css          # Stylesheet responsive (cqw, ultrawide 21:9, mobile & dark theme)
├── popup/                   # Giao diện Studio Popup, Danh bạ AI Free, Sổ từ 29 ngôn ngữ & Flashcard SRS
├── utils/
│   └── storage.js           # Settings, nhận diện Key 15+ hãng, 29 ngôn ngữ đích, Persona & Cache key
├── tools/                   # Script cài đặt nhanh, Auto-Update Bridge & Whisper local server
└── test/
    ├── run_tests.js         # Bộ kiểm tra tự động toàn diện (83/83 tests)
    └── test_bench.html      # Trang test tương tác trực quan
```

---

## 🧪 Kiểm tra Hệ thống

Chạy toàn bộ **83 bài test tự động** (kiểm tra logic dịch thuật, xoay tua key đa hãng, Free Cloud AI 0-Key &amp; 5-Mirror Failover, phụ đề YouTube/HTML5/Messenger, Manga OCR, YouTube Live Chat, Visual OCR, Auto-Sync tiêm nóng không cần F5, chống lộ API Key và cú pháp tất cả file JS + `manifest.json`):

```bash
node test/run_tests.js
```

---

## 📄 Giấy phép

Phát hành theo giấy phép mã nguồn mở [MIT License](LICENSE). Mọi đóng góp (Pull Request, Issue) đều được hoan nghênh!

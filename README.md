# VIE-Translate — Translate Toad AI v2.0.0

<p align="center">
  <img src="assets/translate-toad.png" alt="Translate Toad" width="130">
</p>

<p align="center">
  <b>Manifest V3</b> • <b>v2.0.0</b> • <b>55/55 Tests Passing</b> • <b>MIT License</b> • <b>100% Miễn phí &amp; Mã nguồn mở</b>
</p>

Tiện ích mở rộng trình duyệt **All-in-One AI Translator**: dịch phụ đề video song ngữ ngay trên trình phát, dịch trang web &amp; khung chat trực tiếp, dịch truyện tranh (OCR), tra từ điển ngữ cảnh 29 ngôn ngữ và ôn tập Flashcard SRS — hỗ trợ **Local AI**, **OpenRouter / DeepSeek / Groq**, **Google Gemini** và **Google Translate miễn phí**.

---

## ✨ Tính năng Mới & Nổi bật (Cập nhật tuần qua)

- **🎬 Thanh điều khiển gắn thẳng trên Video (`YouTube` &amp; mọi trình phát web):**
  - Xuất hiện trực tiếp trên thanh công cụ YouTube (`.ytp-right-controls`), Twitch, Bilibili, Netflix, Vimeo, Video.js, Plyr, JWPlayer và HTML5 `<video>`.
  - Mở bảng điều khiển kính mờ (Popover) để bật/tắt sub, chuyển 1/2 dòng, đổi bộ máy AI, chỉnh cỡ chữ, **Lặp A-B**, **Tự dừng**, chỉnh lệch sub (`±0.5s`), **OCR khung hình**, **Ngữ cảnh** và **Dịch Chat** ngay khi đang xem.
- **🎯 Phụ đề Thông minh, Kéo thả 2 Chiều &amp; Tự né Thanh tua:**
  - Khung phụ đề tự ôm gọn chữ (`fit-content`), tự đẩy lên khi thanh tua/timestamp YouTube hiện ra để không che nút hay thanh tiến trình, và tự cân tỷ lệ trên màn hình siêu rộng **21:9** lẫn **Mobile (`cqw`)**.
  - Kéo di chuyển tự do 2 chiều (`✥` hoặc `Alt + Kéo`) và kéo góc `⤡` chỉnh kích thước trực tiếp trên video.
- **📚 Học Ngoại ngữ &amp; Từ điển Đa nghĩa (29 ngôn ngữ):**
  - Bấm vào bất kỳ từ nào để xem **từ loại, đa nghĩa, phiên âm &amp; mẫu câu/dấu câu** (tách từ thông minh CJK/Thái bằng `Intl.Segmenter`; dùng được cả khi chọn Google Translate Free không cần Key).
  - Luyện nghe nói với **Shadowing Loop A-B &amp; Tự dừng**, ôn tập **Flashcard SRS (SM-2 lite)**, tích lũy **Toad XP &amp; 🔥 Chuỗi ngày**, xuất **Anki CSV** &amp; phụ đề song ngữ **`.SRT`**.
- **🔑 Tự động Xoay tua &amp; Lưu API Key ở Backend:**
  - Khi Key chính hết lượt hoặc gặp lỗi (`429 / 401 / 402 / 403`), hệ thống tự động chuyển sang Key dự phòng trên cả **Gemini**, **Groq** và **OpenRouter/OpenAI**, tự lưu Key đang chạy làm Key chính và giữ cooldown bền vững qua restart — không bắt người dùng tự đổi tay.
- **📖 Dịch Truyện tranh (Manga / Webtoon) &amp; Quét Màn hình Nâng cấp:**
  - Quét ưu tiên vùng đang xem và tự dịch tiếp khi cuộn (`IntersectionObserver`), tự cắt dải Webtoon siêu dài, bám sát khung bong bóng thoại, tránh gọi lặp API khi đã có bản dịch.
  - Đầy đủ chế độ: **Quét toàn chương**, **`👆 Chạm dịch`** 1 điểm, **`✂️ Khoanh vùng`** (`Alt + X`), **`📸 Chụp quét`** (vượt ảnh blob/canvas/DRM), nhấn đúp để sửa chữ trực tiếp, đọc thoại **`🔊`** và xuất PNG / PDF / Excel.
- **💬 Dịch Khung Chat Trực tiếp &amp; Nút nổi Mobile:**
  - Hỗ trợ **YouTube Live Chat** (tin thường &amp; Super Chat), Twitch, Discord, Telegram Web, WhatsApp Web, Messenger bằng thẻ song ngữ giữ nguyên avatar/reaction gốc, nút **`💬 Chat`** đồng bộ xuyên iframe và nút **`🐸 Dịch ô nhập`** trả lời nhanh.
  - Quét chữ khung hình (**Visual OCR** / `Alt + S`) hoạt động ngay cả khi livestream/video không có sẵn phụ đề; menu **`🐸 Toad AI`** chỉ hiển thị gọn ở trang chính trên màn hình hẹp/cảm ứng (không bám nhầm vào iframe chat).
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

## 🤖 Chọn Bộ máy Dịch

Mở Popup chú Cóc và chọn **1 trong 5 bộ máy** tùy nhu cầu:

| Bộ máy | Chi phí | Cần Key? | Điểm mạnh |
| :--- | :---: | :---: | :--- |
| **⚡ Google Translate (GTX)** | Miễn phí | Không | Chạy ngay **0ms**, không giới hạn lượt, mặc định dự phòng |
| **✨ Google Gemini API** | Miễn phí | Có | Dịch mượt theo ngữ cảnh, `thinkingBudget: 0`, hỗ trợ Audio &amp; Vision OCR |
| **🚀 Groq Cloud** | Miễn phí | Có | Tốc độ siêu nhanh (~0.15s/câu), 14.400 lượt/ngày, Whisper &amp; Vision |
| **🌐 OpenRouter / DeepSeek / Cerebras / Mistral** | Miễn phí (`:free`) | Có | Hỗ trợ model `:free` (Llama 3.3, Gemma 3, Qwen 3, DeepSeek) &amp; Custom OpenAI URL |
| **🏠 Local AI (LM Studio / Ollama / Jan)** | Miễn phí 100% | Không | Chạy hoàn toàn trên máy, bảo mật tuyệt đối, hỗ trợ Local Vision OCR |

<details>
<summary><b>⚙️ Hướng dẫn thiết lập nhanh Gemini / OpenRouter / Local AI / Whisper</b></summary>

- **Google Gemini:** Lấy key miễn phí (`AIza...`) tại [aistudio.google.com/apikey](https://aistudio.google.com/apikey) hoặc bấm **Lấy key tự động** trong Popup. Có thể dán nhiều key vào ô **Key dự phòng** để backend tự động xoay tua.
- **OpenRouter / DeepSeek / Cerebras / Mistral:** Lấy key tại [openrouter.ai/keys](https://openrouter.ai/keys) ➔ chọn preset tương ứng trong Tab **Kết nối** ➔ **Kiểm tra &amp; nạp model**.
- **LM Studio (Khuyên dùng cho Local AI):** Cài [lmstudio.ai](https://lmstudio.ai) ➔ tải `Qwen 2.5 3B` (hoặc `Qwen 2.5 VL` cho OCR offline) ➔ bật **Local Server** (`http://localhost:1234/v1`) ➔ chọn preset **LM Studio (1234)** trong Popup.
- **Ollama:** Cài [ollama.com](https://ollama.com), chạy `ollama pull qwen2.5:3b`, khởi chạy với `OLLAMA_ORIGINS="*" ollama serve` (`$env:OLLAMA_ORIGINS="*"; ollama serve` trên PowerShell) ➔ chọn **Ollama (11434)** trong Popup.
- **Whisper Local cho AI Nghe offline (Tùy chọn):**
  ```bash
  pip install openai-whisper torch
  python tools/whisper_server.py --device cuda --port 8000 --model large-v3
  ```

</details>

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
├── api/                     # Bộ máy dịch & OCR (gemini, groq, openai, ollama, gtx, whisper, lyrics, updater)
├── assets/                  # Icon & mascot Translate Toad
├── background/
│   └── background.js        # Service Worker: điều phối, LRU Cache 2500, tự xoay tua Key & tiêm nóng cập nhật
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
├── popup/                   # Giao diện Studio Popup, Sổ từ 29 ngôn ngữ & Flashcard SRS
├── utils/
│   └── storage.js           # Settings, 29 ngôn ngữ đích, Persona & Cache key
├── tools/                   # Script cài đặt nhanh, Auto-Update Bridge & Whisper local server
└── test/
    ├── run_tests.js         # Bộ kiểm tra tự động toàn diện (55/55 tests)
    └── test_bench.html      # Trang test tương tác trực quan
```

---

## 🧪 Kiểm tra Hệ thống

Chạy toàn bộ **55 bài test tự động** (kiểm tra logic dịch thuật, xoay tua key, phụ đề YouTube/HTML5, Manga OCR, YouTube Live Chat, Visual OCR, Auto-Sync tiêm nóng không cần F5 và cú pháp tất cả file JS + `manifest.json`):

```bash
node test/run_tests.js
```

---

## 📄 Giấy phép

Phát hành theo giấy phép mã nguồn mở [MIT License](LICENSE). Mọi đóng góp (Pull Request, Issue) đều được hoan nghênh!

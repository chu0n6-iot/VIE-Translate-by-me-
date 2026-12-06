# VIE-Translate — Translate Toad AI v2.0.0

<p align="center">
  <img src="assets/translate-toad.png" alt="Translate Toad" width="140">
</p>

<p align="center">
  <b>Manifest V3</b> • <b>Version 2.0.0 (Mobile &amp; Interactive Studio)</b> • <b>55/55 Tests Passing</b> • <b>MIT License</b> • <b>100% Free &amp; Open Source</b>
</p>

Tiện ích mở rộng (Browser Extension) miễn phí, mã nguồn mở, **All-in-One Studio** giúp dịch phụ đề video song ngữ, dịch song ngữ cả trang web, dịch truyện tranh (OCR), tra từ điển ngữ cảnh &amp; ôn tập Flashcard bằng AI (**Local AI**, **OpenRouter / DeepSeek**, **Groq**, **Google Gemini**) hoặc **Google Translate Miễn Phí**. Hoàn toàn không quảng cáo.

---

## 🚀 Tải về & Cài đặt (Nhiều cách — Không cần biết Git)

Người dùng mới có thể chọn **1 trong 5 cách** dưới đây tùy theo thiết bị (trên máy tính **khuyên dùng Cách 1** để tiện ích **tự động cập nhật ngầm 100%** mỗi khi có bản mới trên GitHub):

### 🟢 Cách 1 (Khuyên dùng trên Windows / macOS / Linux — Cài 1 chạm & Tự động cập nhật 100%)
- **Trên Windows (không cần cài Git hay Python):**
  1. Tải file [`tools/install.bat`](https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install.bat) về máy rồi **nhấp đúp chuột** *(hoặc mở **PowerShell** bằng `Win + X` ➔ **Terminal**, dán dòng lệnh dưới và nhấn `Enter`)*:
     ```powershell
     irm https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install_windows.ps1 | iex
     ```
  2. Trình cài đặt sẽ tự tải bản mới nhất vào `%USERPROFILE%\VIE-Translate-by-me-`, **tự copy sẵn đường dẫn vào Clipboard** để bạn dán vào `Load unpacked` (Bước 2), đồng thời **bật sẵn Auto-Update chạy ngầm** — từ đó mọi bản push mới trên GitHub sẽ **tự kéo về & tự tiêm nóng ngay trên tab đang xem** mà không cần bấm Reload hay F5!
- **Trên macOS / Linux:** Mở Terminal và chạy 1 dòng lệnh:
  ```bash
  curl -fsSL https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install_unix.sh | bash
  ```

### 🟡 Cách 2 (Không cần Git): Tải file `.zip` đóng gói sạch từ GitHub Releases (Tự động build mới sau mỗi lần push `main`)
1. Tải thẳng gói tiện ích đóng gói sạch (luôn được GitHub Actions tự động cập nhật theo commit mới nhất trên `main`):
   👉 **[`VIE-Translate-latest.zip`](https://github.com/chu0n6-iot/VIE-Translate-by-me-/releases/latest/download/VIE-Translate-latest.zip)** *(hoặc xem trang [GitHub Releases](https://github.com/chu0n6-iot/VIE-Translate-by-me-/releases/latest))*
2. **Chuột phải ➔ Extract All / Giải nén** vào một thư mục cố định (ví dụ `C:\Users\<TênBạn>\VIE-Translate-by-me-`) rồi nạp vào trình duyệt (xem **Bước 2**).
3. **Bật Tự động cập nhật ngầm (tùy chọn, chỉ làm 1 lần):** Nhấp đúp file `tools\enable_auto_update.bat` bên trong thư mục vừa giải nén (hoặc bấm nút **`🤖 Bật Auto-Update ngầm`** trong Popup). Nếu muốn tắt bất kỳ lúc nào, chạy `tools\disable_auto_update.bat`.

### 🔵 Cách 3 (Tải trực tiếp mã nguồn nhánh `main`):
1. Bấm tải trực tiếp từ GitHub:
   👉 **[Tải mã nguồn nhánh `main` (`main.zip`)](https://github.com/chu0n6-iot/VIE-Translate-by-me-/archive/refs/heads/main.zip)** *(hoặc bấm nút xanh **`<> Code`** ➔ **`Download ZIP`**)*.
2. Giải nén file `VIE-Translate-by-me--main.zip` ➔ khi bấm **Load unpacked**, chọn **thư mục bên trong có chứa file `manifest.json`** (không chọn thư mục vỏ bọc bên ngoài).

### 📱 Cách 4 (Điện thoại Android — Không cần máy tính, không cần giải nén):
1. Cài trình duyệt hỗ trợ Extension Chrome trên Android: **Kiwi Browser**, **Mises Browser**, **Lemur Browser** hoặc **Edge Canary**.
2. Tải **đúng file [`VIE-Translate-latest.zip`](https://github.com/chu0n6-iot/VIE-Translate-by-me-/releases/latest/download/VIE-Translate-latest.zip)** từ [GitHub Releases](https://github.com/chu0n6-iot/VIE-Translate-by-me-/releases/latest) *(tự động chứa các commit mới nhất của nhánh `main`)*.
   - ⚠️ **Lưu ý quan trọng:** KHÔNG import trực tiếp file `Source code / main.zip` trên điện thoại vì file mã nguồn có thêm thư mục vỏ bọc khiến trình duyệt báo thiếu `manifest.json`.
3. Mở mục **Extensions** trong trình duyệt ➔ bật **Developer mode** ➔ bấm **`+ (from .zip/.crx/.user.js)`** ➔ chọn file `VIE-Translate-latest.zip` vừa tải là dùng được ngay!
4. Trên điện thoại, nhấn vào nút nổi **`🐸 Toad AI`** ở góc phải dưới để bật nhanh Dịch Web, Dịch Chat, Dịch Truyện, Chụp quét hoặc Khoanh vùng mà không cần nhớ phím tắt PC.

### 🛠️ Cách 5 (Dành cho lập trình viên dùng Git):
```bash
git clone https://github.com/chu0n6-iot/VIE-Translate-by-me-.git
```
*(Chạy `tools\enable_auto_update.bat` hoặc `python3 tools/auto_updater.py` 1 lần để tự pull & nạp nóng tự động, hoặc chạy `git pull origin main` — tiện ích sẽ tự phát hiện file đổi trên ổ cứng và tự nạp nóng trong 30 giây!).*

---

### Bước 2: Nạp Extension vào trình duyệt máy tính (Chrome, Edge, Cốc Cốc, Brave, Opera GX, Vivaldi)
1. Mở trình duyệt và gõ vào thanh địa chỉ rồi nhấn `Enter`:
   - **Google Chrome**: `chrome://extensions`
   - **Opera / Opera GX**: `opera://extensions`
   - **Microsoft Edge**: `edge://extensions`
   - **Cốc Cốc**: `coccoc://extensions`
   - **Brave / Vivaldi**: `brave://extensions` hoặc `vivaldi://extensions`
2. Bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên.
3. Bấm nút **Load unpacked** (Tải tiện ích đã giải nén) ➔ Chọn thư mục chứa `manifest.json` (`VIE-Translate-by-me-`).
4. Bấm vào biểu tượng mảnh ghép (**Extensions**) ở góc trên bên phải trình duyệt ➔ **Ghim (Pin)** biểu tượng chú Cóc **Translate Toad** lên thanh công cụ.
5. *Cập nhật về sau:* Nếu đã cài qua **Cách 1** hoặc đã bật `enable_auto_update.bat`, tiện ích **tự động cập nhật & tự tiêm nóng 100%** khi GitHub có push mới mà không cần mở lại trang Extensions hay bấm F5!

---

### Bước 3: Chọn bộ máy dịch phù hợp

Bấm vào biểu tượng chú Cóc trên thanh công cụ để mở bảng điều khiển **Translate Toad Studio**. Extension hỗ trợ linh hoạt 5 bộ máy dịch:

| Bộ máy | Chi phí | Cần Key? | Điểm mạnh nổi bật |
| :--- | :---: | :---: | :--- |
| **🏠 Local AI (LM Studio / Ollama / Jan)** | Miễn phí 100% | Không | Chạy trên phần cứng máy tính, bảo mật tuyệt đối, **không bao giờ hết Quota** (hỗ trợ cả Local Vision OCR) |
| **🌐 OpenRouter / DeepSeek / Cerebras / Mistral** | Miễn phí (`:free`) | Có | Hỗ trợ model `:free` trên OpenRouter (Llama 3.3 70B, Gemma 3, Qwen 3, DeepSeek) &amp; endpoint OpenAI-Compatible |
| **🚀 Groq Cloud** | Miễn phí | Có | Tốc độ siêu thanh (~0.15s/câu), hạn mức **14.400 lượt/ngày**, hỗ trợ Whisper nghe âm thanh |
| **✨ Google Gemini API** | Miễn phí | Có | Dịch sát ngữ cảnh điện ảnh, tối ưu độ trễ `thinkingBudget: 0` (Gemini 2.5+), hỗ trợ Audio &amp; Vision OCR |
| **⚡ Google Translate (GTX)** | Miễn phí 100% | Không | Kích hoạt tức thì **0ms**, không cần cài đặt hay API Key, tự động làm hệ thống cứu hộ dự phòng |

---

#### 🏠 Lựa chọn 1: Local AI (100% trên máy — Không cần Key, Vĩnh viễn)
Chạy hoàn toàn trên máy tính của bạn, không gửi dữ liệu ra ngoài, không phụ thuộc giới hạn API đám mây.

- **Cách 1: Dùng LM Studio (Dễ nhất cho Windows / macOS có giao diện đồ họa):**
  1. Tải và cài đặt [LM Studio](https://lmstudio.ai).
  2. Tìm kiếm và tải model **`Qwen 2.5 3B`** (hoặc `Qwen 2.5 7B`). Nếu muốn dùng **OCR truyện tranh / quét chữ trên video offline**, tải thêm model Vision như `Qwen 2.5 VL` hoặc `Gemma 3`.
  3. Chuyển sang tab **Developer / Local Server** (biểu tượng `<->`) ➔ Bấm **Start Server** (mặc định cổng `http://localhost:1234/v1`, đã bật sẵn CORS).
  4. Trong Extension: Chọn **Local AI** ➔ Bấm nút **LM Studio (1234)** ➔ Bấm **Kiểm tra &amp; tải danh sách model**.

- **Cách 2: Dùng Ollama:**
  1. Cài đặt [Ollama](https://ollama.com).
  2. Mở Terminal / PowerShell và tải model khuyên dùng:
     ```bash
     ollama pull qwen2.5:3b
     ```
     *(Tùy chọn cho Local Vision OCR offline: `ollama pull qwen2.5vl:7b` hoặc `ollama pull gemma3`)*
  3. Khởi chạy Ollama với biến môi trường cho phép Extension kết nối:
     - Trên **Windows (PowerShell)**:
       ```powershell
       $env:OLLAMA_ORIGINS="*"
       ollama serve
       ```
     - Trên **Windows (CMD)**:
       ```cmd
       set OLLAMA_ORIGINS=*
       ollama serve
       ```
     - Trên **macOS / Linux**:
       ```bash
       OLLAMA_ORIGINS="*" ollama serve
       ```
  4. Trong Extension: Chọn **Local AI** ➔ Bấm **Ollama (11434)** (hoặc **Jan (1337)**) ➔ Bấm **Kiểm tra &amp; tải danh sách model**.

> 💡 **Gợi ý Model Local tốt nhất:**
> - ⭐ **`qwen2.5:3b`** (Khuyên dùng số 1): Siêu nhẹ (~2GB VRAM), dịch tiếng Việt cực chuẩn, tốc độ 40–70 token/s.
> - ⭐ **`qwen2.5:7b`**: Dịch văn phong điện ảnh chuyên nghiệp (cần GPU 6GB+ VRAM).
> - 🖼️ **`qwen2.5vl:7b` / `gemma3`**: Hỗ trợ quét chữ trên màn hình video &amp; OCR truyện tranh hoàn toàn cục bộ.

---

#### 🌐 Lựa chọn 2: OpenRouter (`:free`) / DeepSeek / Cerebras / Mistral *(Mới ở v1.0.0)*
1. Lấy API Key miễn phí tại [openrouter.ai/keys](https://openrouter.ai/keys) (hoặc DeepSeek / Cerebras / Mistral).
2. Trong Popup ➔ Tab **Kết nối** ➔ mục **Dịch bằng** chọn **OpenRouter / DeepSeek / OpenAI-Compatible**.
3. Chọn nhanh preset **OpenRouter (Free)** / **DeepSeek** / **Cerebras** / **Mistral**, dán Key ➔ bấm **Kiểm tra kết nối &amp; nạp model**. Hệ thống tự động ưu tiên các model `:free` chất lượng cao như `llama-3.3-70b-instruct:free`, `gemma-3-27b-it:free`, `qwen3-32b:free`, `deepseek-chat-v3-0324:free`.

---

#### 🚀 Lựa chọn 3: Groq Cloud &amp; Google Gemini API (Cloud AI miễn phí)
- **Groq Cloud**: Đăng ký lấy Key (`gsk_...`) miễn phí tại [console.groq.com/keys](https://console.groq.com/keys) (~0.15s/câu, 14.400 lượt/ngày).
- **Google Gemini API**: Lấy Key (`AIza...`) miễn phí tại [aistudio.google.com](https://aistudio.google.com) hoặc bấm nút **Lấy key tự động** ngay trong Popup để Cóc tự bắt key từ AI Studio.
- *Mẹo Key Pool:* Dán thêm nhiều Key Gemini/Groq vào mục **Key dự phòng**, Cóc sẽ tự động xoay tua khi một key chạm ngưỡng giới hạn (429 Quota Exceeded). Bạn có thể bấm **↺ Reset Cooldown** trên thanh Engine Health bất cứ lúc nào.

---

#### ⚡ Lựa chọn 4: Google Translate Miễn Phí (0 cần cài đặt, 0 cần Key)
- Trong Popup, chọn **Dịch bằng:** ➔ `Google Translate (không cần key)`. Phụ đề và trang web được dịch tức thì, không giới hạn lượt xem.

---

### Bước 4: Sử dụng hàng ngày (5 Chế độ Chính)

1. **🎬 Xem Video &amp; Phụ đề Song ngữ (YouTube, Coursera, Udemy, Facebook, TikTok, Netflix, HTML5 `<video>`):**
   - Mở video bất kỳ và bật phụ đề (CC): Cóc tự động dịch hiển thị 2 dòng song ngữ (hoặc 1 dòng) mượt mà, tua video (**Seek**) cập nhật lại phụ đề tức thì **0ms**. Chữ phụ đề tự co giãn theo kích thước khung phát (`cqw`) để hiển thị gọn đẹp cả trên màn hình dọc Mobile.
   - **Shadowing Loop A-B &amp; Tự dừng (`🔁 Lặp A-B` / `⏸️ Tự dừng`):** Chạm vào dòng phụ đề hoặc rê chuột lên thanh công cụ để bật lặp đoạn A-B hoặc tự động tạm dừng sau mỗi câu thoại giúp luyện nghe &amp; nhại lại hiệu quả.
   - **Kéo thả vị trí &amp; Sao chép / Xuất `.SRT`:** Giữ nút **`⠿ Vị trí`** để kéo thả tùy ý (double-click để đặt lại mặc định); bấm **`📋 Copy`** để chép nhanh câu thoại; bấm **`📥 SRT`** (hoặc trong Popup) để tải toàn bộ phụ đề song ngữ định dạng `.srt` về máy.
   - **Quét chữ trên khung hình (Visual OCR):** Bấm nút **`🔍 OCR`** trên thanh phụ đề hoặc nhấn **`Alt + S`** để đọc &amp; giải thích ngữ cảnh biển báo, tin nhắn điện thoại, tài liệu xuất hiện trong phim.
   - **Video không có phụ đề CC:** Bấm **`🎙️ AI Nghe &amp; Dịch`** ở góc trên phải video (hoặc nhấn **`Alt + L`**) để AI nghe âm thanh/lời bài hát (tự động đồng bộ lời bài hát từ LRCLIB nếu là Music Video).

2. **🌐 Dịch Song Ngữ Cả Trang Web &amp; 💬 Dịch Khung Chat:**
   - **Dịch trang web:** Nhấn **`Alt + T`**, bấm **`🌐 Dịch trang`** trong Popup hoặc menu chuột phải để dịch cuộn theo khung nhìn bằng `IntersectionObserver`.
   - **Dịch tin nhắn Chat song ngữ + Soạn nhanh (`💬 Dịch Chat`):** Bấm **`💬 Dịch Chat`** trên thanh Quick Action (hoặc nút nổi `🐸 Toad AI` trên Mobile) để chèn bản dịch song ngữ gọn dưới mỗi bong bóng chat (giữ nguyên reaction/avatar gốc, có nút `↻ Thử lại` nếu lỗi mạng) kèm nút **`🐸 Dịch ô nhập`** ngay tại ô soạn tin nhắn.

3. **📖 Bôi đen Dịch Nhanh (Desktop &amp; Mobile Touch), Từ điển, Flashcard SRS &amp; Toad XP:**
   - **Bôi đen / Chạm giữ chọn văn bản (tối đa 2.500 ký tự)** trên PC lẫn cảm ứng Mobile để hiện bong bóng dịch nhanh, đọc phát âm `🔊`, copy `📋`, và lưu vào sổ từ.
   - **Sổ từ vựng &amp; Flashcard SRS (`Quên / Khó / Nhớ / Dễ`):** Lọc theo ngôn ngữ (hỗ trợ tự động nhận diện chữ Nhật/Hàn/Trung), ôn thẻ theo thuật toán lặp lại ngắt quãng SM-2 lite, nhận **Toad XP &amp; 🔥 Chuỗi ngày học**, xuất Anki CSV &amp; Sao lưu JSON.

4. **📚 Đọc Truyện Tranh &amp; Tiểu thuyết Web (Manga, Manhwa, Webtoon, MangaPlaza, Social/AO3):**
   - Hỗ trợ quét tự động toàn chương, **`📸 Chụp quét`** (vượt ảnh blob/canvas/DRM), **`✂️ Khoanh vùng`** (`Alt + X`, có nút `✕ Hủy` trên cảm ứng) và **`👆 Chạm dịch`** 1 chạm thẳng vào bong bóng thoại kèm nút đọc **`🔊`**. Hỗ trợ xuất PNG / PDF / Excel.

5. **📱 Nút nổi Cóc AI cho Mobile (`#vie-mobile-dock`):**
   - Trên màn hình hẹp hoặc thiết bị cảm ứng, nút **`🐸 Toad AI ▾`** gọn nhẹ cho phép gọi ngay Dịch trang, Dịch Chat, Dịch truyện, Chụp quét, Khoanh vùng hay OCR video mà không cần bàn phím vật lý.

---

## ⌨️ Bảng Phím Tắt Nhanh (Hotkeys)

| Phím tắt | Chức năng |
| :--- | :--- |
| `Alt + V` | Bật / Tắt nhanh phụ đề trên video |
| `Alt + D` | Chuyển nhanh chế độ Song ngữ 2 dòng / 1 dòng |
| `Alt + T` | Bật / Tắt dịch song ngữ toàn trang web |
| `Alt + M` | Kích hoạt / Bật tắt dịch truyện tranh (Manga) trên mọi trang |
| `Alt + X` | Khoanh vùng kéo chuột để chụp &amp; dịch thoại truyện (vượt DRM/blob/canvas) |
| `Alt + S` | Quét &amp; dịch chữ trực tiếp trên khung hình video (Visual OCR) |
| `Alt + L` | Bật / Tắt AI Nghe &amp; Dịch |
| `Alt + ,` / `Alt + .` | Chỉnh độ lệch phụ đề `-0.5s` / `+0.5s` (giữ `Shift` để nhảy `1s`) |

*(Có thể bật/tắt bộ phím tắt trong Tab **Kết nối** của Popup.)*

---

## ✨ Tính năng nổi bật &amp; Có gì mới ở v2.0.0

- **Tương thích hoàn hảo Desktop &amp; Mobile Touch:** Giao diện Popup và Overlay co giãn responsive (`cqw`), không cắt bớt nút ở màn hình hẹp 390px, hỗ trợ chạm phụ đề trên cảm ứng, bôi đen bằng `touchend`/`selectionchange`, và **Nút nổi Cóc AI (`#vie-mobile-dock`)**.
- **Shadowing Loop A-B &amp; Tự dừng (`dom.js` / `content.js`):** Lặp đoạn video bất kỳ hoặc tự động tạm dừng khi hết mỗi câu thoại để luyện nghe &amp; phát âm.
- **Nâng cấp Dịch Truyện &amp; Chụp quét (`manga.js` / `background.js`):** Thêm chế độ **`👆 Chạm dịch`** 1 bong bóng, nút **`🔊` đọc thoại** trên vùng chụp, nút `✕ Hủy` khi khoanh vùng trên cảm ứng, tỷ lệ font 4K/HiDPI tự động, và dọn bỏ hoàn toàn `alert()` chặn màn hình.
- **Dịch Chat Song Ngữ &amp; Soạn Tin Nhắn (`chat-translate.js`):** Giữ nguyên bong bóng gốc &amp; emoji reaction, hỗ trợ nút `↻ Thử lại` và nút **`🐸 Dịch ô nhập`** giúp phản hồi tức thì.
- **Flashcard SRS (SM-2 lite) &amp; Toad XP / 🔥 Streak (`popup.js`):** Ôn tập thông minh 4 mức (`Quên / Khó / Nhớ / Dễ`), tích lũy kinh nghiệm và chuỗi ngày học tập.
- **Đa ngôn ngữ hợp nhất (`utils/storage.js`):** Nạp động **29 ngôn ngữ** đích &amp; câu mẫu Live Preview từ một nguồn chuẩn duy nhất.
- **Key Pool, Local AI (Ollama/LM Studio), Whisper &amp; OpenRouter:** Giữ nguyên trọn vẹn khả năng xoay tua key, bảo vệ VRAM Local (`MAX_LOCAL_CONCURRENT = 2`), tách thoại Multi-Speaker &amp; ép Glossary.

---

## 🎧 Chạy Whisper Local cho AI Nghe &amp; Dịch (Tùy chọn)

Nếu muốn dùng tính năng **AI Nghe âm thanh video** hoàn toàn offline trên GPU/CPU cá nhân:

```bash
# Cài đặt thư viện:
pip install openai-whisper torch

# Chạy server GPU (khuyên dùng):
python tools/whisper_server.py --device cuda --port 8000 --model large-v3

# Hoặc chạy server CPU:
python tools/whisper_server.py --device cpu --port 8001 --model small
```

Trong bảng Cài đặt của Extension ➔ mở mục **🎧 AI Nghe local (Whisper)** và bật tính năng.

---

## 🗂️ Cấu trúc Dự án (Modular Architecture)

```text
VIE-Translate-by-me-/
├── manifest.json            # Cấu hình Chrome Extension Manifest V3 (v2.0.0)
├── utils/
│   └── storage.js           # Quản lý settings, 29 SUPPORTED_LANGUAGES, prompt builder & cache key
├── api/
│   ├── gemini.js            # Google Gemini REST/Vertex, thinkingBudget:0, Audio & Vision OCR
│   ├── groq.js              # Groq Cloud Chat, Whisper, Dictionary & Scene Coach
│   ├── openai.js            # Universal OpenAI-Compatible (OpenRouter, DeepSeek, Cerebras, Mistral)
│   ├── ollama.js            # Local AI (Ollama / LM Studio / Jan), Vision OCR & Concurrency Limiter
│   ├── gtx.js               # Google Translate miễn phí 0ms + Batch recovery
│   ├── whisper.js           # Local Whisper GPU/CPU client
│   ├── lyrics.js            # Tìm kiếm & đồng bộ lời bài hát LRC từ LRCLIB
│   └── updater.js           # Kiểm tra cập nhật GitHub (Semver + Git Blob SHA-1)
├── background/
│   └── background.js        # Service Worker điều phối, LRU Cache 2500, Key Pool & Telemetry
├── content/
│   ├── content.js           # Entry point phụ đề, SRT exporter & bộ phím tắt Hotkeys
│   ├── dom.js               # Overlay phụ đề kéo thả, từ điển, scene coach & popup bôi đen
│   ├── captions.js          # Bắt phụ đề đa nền tảng, YouTube timedtext, smart merge & audio capture
│   ├── youtube-hook.js      # Hook MAIN-world bắt thụ động /api/timedtext YouTube (PO Token safe)
│   ├── webpage.js           # Dịch song ngữ toàn trang web theo viewport (IntersectionObserver)
│   ├── chat-translate.js    # Dịch khung chat song ngữ không phá DOM gốc & nút dịch ô nhập
│   ├── manga.js             # Quét ngầm, Chụp quét, Khoanh vùng, Chạm dịch truyện tranh & xuất PNG/PDF/Excel
│   ├── selection.js         # Bắt sự kiện bôi đen văn bản Desktop + cảm ứng Mobile
│   └── overlay.css          # Stylesheet responsive cho phụ đề cqw, mobile dock, manga & chat cards
├── popup/
│   ├── popup.html / .css / .js  # Studio v2.0.0 hợp nhất, Flashcard SRS, Toad XP/Streak, Anki CSV & Backup JSON
│   ├── ollama.js / openai.js / whisper.js / sfx.js
├── tools/
│   ├── install.bat / install_windows.ps1 / install_unix.sh / build_zip.ps1
│   └── whisper_server.py    # Local OpenAI-compatible Whisper server
└── test/
    └── run_tests.js         # Bộ kiểm tra tự động toàn diện (47 test suites)
```

---

## 🛠️ Khắc phục sự cố thường gặp

- **Ollama báo lỗi `403 CORS`:** Hãy thoát hoàn toàn Ollama ở khay hệ thống (System Tray), sau đó bật lại bằng lệnh `set OLLAMA_ORIGINS=* && ollama serve` (CMD) hoặc `$env:OLLAMA_ORIGINS="*"; ollama serve` (PowerShell), hoặc chuyển sang dùng **LM Studio** (cổng `1234`, bật sẵn CORS).
- **Vừa kéo code mới (`git pull`) hoặc bật Extension nhưng trang web chưa nhận:** Bấm **Reload (↻)** extension ở `chrome://extensions` rồi bấm **`F5`** tải lại tab đang xem video/đọc báo.
- **API Key báo hết lượt (`429 Quota`):** Hệ thống sẽ tự động chuyển sang Key dự phòng hoặc Google Translate Free. Bạn có thể bấm **`↺ Reset Cooldown`** ngay trên thanh Engine Health ở đầu Popup sau khi quota hồi phục.

---

## 🧪 Kiểm tra hệ thống (Test Suite)

Dự án tích hợp bộ kiểm tra tự động toàn diện gồm **47 bài test** (kiểm tra logic dịch thuật, cache, failover, bắt phụ đề video &amp; timedtext, seek resync, Shadowing Loop A-B &amp; Auto-Pause, Vision OCR, xử lý lỗi billing/key, phát hiện bong bóng truyện tranh, dịch web &amp; chat song ngữ, mobile touch &amp; floating dock, Flashcard SRS &amp; cú pháp toàn bộ file JS + `manifest.json`):

```bash
node test/run_tests.js
```

---

## 📄 Giấy phép

Dự án được phát hành theo giấy phép mã nguồn mở [MIT License](LICENSE). Mọi đóng góp (Pull Request, Issue) đều được hoan nghênh!

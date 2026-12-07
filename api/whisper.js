/**
 * VIE-Translate — Translate Toad AI
 * api/whisper.js — Optional local Whisper (OpenAI-compatible server) with CPU/GPU routing
 */

(function (root) {
  "use strict";

  let rr = 0;

  function clean(u) {
    return (u || "").trim().replace(/\/+$/, "");
  }

  // mode: auto = GPU rồi CPU dự phòng | gpu | cpu | both = chạy song song luân phiên GPU+CPU
  function orderedUrls(s) {
    const gpu = clean(s.whisperGpuUrl);
    const cpu = clean(s.whisperCpuUrl);
    const mode = s.whisperMode || "auto";
    if (mode === "gpu") return [gpu].filter(Boolean);
    if (mode === "cpu") return [cpu].filter(Boolean);
    const list = [gpu, cpu].filter(Boolean);
    if (mode === "both" && list.length === 2) {
      const first = rr++ % 2;
      return first ? [list[1], list[0]] : list;
    }
    return list;
  }

  function extFromMime(mimeType) {
    const m = String(mimeType || "").toLowerCase();
    if (m.includes("mp4") || m.includes("m4a") || m.includes("aac")) return "audio.mp4";
    if (m.includes("mpeg") || m.includes("mp3")) return "audio.mp3";
    if (m.includes("webm")) return "audio.webm";
    if (m.includes("ogg") || m.includes("opus")) return "audio.ogg";
    if (m.includes("wav")) return "audio.wav";
    return "audio.webm";
  }

  function toAudioBlob(audioInput, mimeType) {
    const cleanMime = String(mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
    if (typeof Blob !== "undefined" && audioInput instanceof Blob) {
      return audioInput.type ? audioInput : new Blob([audioInput], { type: cleanMime });
    }
    if (audioInput instanceof Uint8Array) {
      return new Blob([audioInput], { type: cleanMime });
    }
    if (audioInput instanceof ArrayBuffer) {
      return new Blob([new Uint8Array(audioInput)], { type: cleanMime });
    }
    if (ArrayBuffer.isView(audioInput)) {
      return new Blob([new Uint8Array(audioInput.buffer, audioInput.byteOffset, audioInput.byteLength)], { type: cleanMime });
    }
    if (Array.isArray(audioInput)) {
      return new Blob([new Uint8Array(audioInput)], { type: cleanMime });
    }
    const bin = atob(String(audioInput || ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: cleanMime });
  }

  async function post(base, audioInput, mimeType, model, language, prompt, responseFormat = "json") {
    const blob = toAudioBlob(audioInput, mimeType);
    const filename = extFromMime(mimeType || blob.type);
    const form = new FormData();
    form.append("file", blob, filename);
    form.append("model", model || "whisper");
    form.append("response_format", responseFormat);
    if (language) form.append("language", language);
    if (prompt) form.append("prompt", prompt.slice(0, 200));
    const ctrl = new AbortController();
    const timeoutMs = responseFormat === "verbose_json" ? 35000 : 20000;
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}/v1/audio/transcriptions`, { method: "POST", body: form, signal: ctrl.signal });
      if (!res.ok) throw new Error(`Whisper HTTP ${res.status}`);
      const data = await res.json();
      if (responseFormat === "verbose_json") return data;
      return (data?.text || "").trim();
    } finally {
      clearTimeout(timer);
    }
  }

  async function transcribe(settings, audioBase64, mimeType, prompt = "") {
    const urls = orderedUrls(settings);
    if (!urls.length) throw new Error("Chưa cấu hình địa chỉ Whisper.");
    let lastErr = null;
    for (const u of urls) {
      try {
        return await post(u, audioBase64, mimeType, settings.whisperModel, settings.whisperLang, prompt, "json");
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("Whisper local không phản hồi.");
  }

  async function transcribeSegments(settings, audioInput, mimeType, prompt = "") {
    const urls = orderedUrls(settings);
    if (!urls.length) throw new Error("Chưa cấu hình địa chỉ Whisper.");
    let lastErr = null;
    for (const u of urls) {
      try {
        const data = await post(u, audioInput, mimeType, settings.whisperModel, settings.whisperLang, prompt, "verbose_json");
        const fullText = String(data?.text || "").trim();
        const rawSegs = Array.isArray(data?.segments) ? data.segments : [];
        const segments = rawSegs
          .map((seg) => {
            const text = String(seg?.text || "").trim();
            if (!text) return null;
            const start = Number.isFinite(Number(seg?.start)) ? Math.max(0, Number(seg.start)) : 0;
            const rawEnd = Number.isFinite(Number(seg?.end)) ? Number(seg.end) : start + 4;
            const end = Math.max(start + 0.4, rawEnd);
            return { start, end, text };
          })
          .filter(Boolean);
        if (!segments.length && fullText) {
          segments.push({ start: 0, end: 4, text: fullText });
        }
        return {
          text: fullText || segments.map((s) => s.text).join(" "),
          segments
        };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("Whisper local không phản hồi.");
  }

  async function ping(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    try {
      const res = await fetch(`${clean(url)}/health`, { signal: ctrl.signal });
      return res.ok ? await res.json().catch(() => ({ ok: true })) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  root.VieWhisper = { extFromMime, transcribe, transcribeSegments, ping };
})(typeof self !== "undefined" ? self : this);

/**
 * VIE-Translate — Translate Toad AI
 * content/media-hook.js — MAIN world passive WebVTT/SRT sniffer & MSE audio buffer assembler
 */

(function () {
  "use strict";
  try {
    if (/(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(String(location.hostname || ""))) {
      return;
    }
  } catch {}
  if (window.__vieMediaHookInstalled) return;
  window.__vieMediaHookInstalled = true;

  const MAX_SUBTITLE_CHARS = 600000;
  const MAX_MEDIA_SOURCES = 20;
  const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
  const MAX_MUXED_BYTES = 12 * 1024 * 1024;
  const SUBTITLE_URL_RE = /\.(?:vtt|srt)(?:$|[?#])|subtitle|caption|timedtext/i;
  const SUBTITLE_CT_RE = /text\/vtt|subrip|application\/x-subrip/i;
  const BINARY_MEDIA_EXT_RE = /\.(?:mp4|m4s|m4a|m4v|ts|webm|mkv|avi|mov|flv|mp3|aac|ogg|wav|jpg|jpeg|png|webp|gif|woff2?|m3u8|mpd)(?:$|[?#])/i;

  // =========================================================================
  // A. Passive WebVTT / SRT Caption Sniffer
  // =========================================================================

  function resolveUrl(raw) {
    const str = String(raw || "");
    if (!str) return "";
    try {
      return new URL(str, location.href).href;
    } catch {
      return str;
    }
  }

  function isYoutubeTimedtext(urlStr) {
    if (!urlStr || !urlStr.includes("/api/timedtext")) return false;
    try {
      const host = new URL(urlStr, location.href).hostname;
      return /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(host);
    } catch {
      return /youtube(?:-nocookie)?\.com/i.test(urlStr) || /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com)$/i.test(location.hostname || "");
    }
  }

  function isSubtitleCandidate(urlStr, contentType) {
    if (isYoutubeTimedtext(urlStr)) return false;
    const url = String(urlStr || "");
    const ct = String(contentType || "");
    if (url && BINARY_MEDIA_EXT_RE.test(url)) return false;
    if (ct && /^(?:video|audio|image|font)\/|mp4|webm|ogg|mpegurl|dash\+xml/i.test(ct)) {
      return false;
    }
    if (ct && /octet-stream/i.test(ct)) {
      return Boolean(url && SUBTITLE_URL_RE.test(url));
    }
    if (url && SUBTITLE_URL_RE.test(url)) return true;
    if (ct && SUBTITLE_CT_RE.test(ct)) return true;
    return false;
  }

  function emitSubtitleIfValid(url, body) {
    try {
      if (typeof body !== "string" || !body) return;
      if (body.length > MAX_SUBTITLE_CHARS) return;
      if (!body.includes("-->")) return;
      window.postMessage(
        {
          source: "vie-media-hook",
          type: "MEDIA_SUBTITLE_TEXT",
          url: String(url || ""),
          body
        },
        "*"
      );
    } catch {}
  }

  try {
    const origFetch = window.fetch;
    if (typeof origFetch === "function") {
      window.fetch = function (...args) {
        const promise = origFetch.apply(this, args);
        try {
          const rawUrl = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
          const reqUrl = resolveUrl(rawUrl);
          if (!isYoutubeTimedtext(reqUrl)) {
            promise
              .then((res) => {
                try {
                  if (!res || !res.ok || typeof res.clone !== "function") return;
                  const finalUrl = resolveUrl(res.url || reqUrl);
                  const ct = res.headers?.get?.("content-type") || "";
                  if (!isSubtitleCandidate(finalUrl, ct)) return;
                  const cl = Number(res.headers?.get?.("content-length"));
                  if (Number.isFinite(cl) && cl > MAX_SUBTITLE_CHARS * 4) return;
                  res
                    .clone()
                    .text()
                    .then((txt) => emitSubtitleIfValid(finalUrl, txt))
                    .catch(() => {});
                } catch {}
              })
              .catch(() => {});
          }
        } catch {}
        return promise;
      };
    }
  } catch {}

  try {
    if (typeof XMLHttpRequest !== "undefined" && XMLHttpRequest.prototype) {
      const origOpen = XMLHttpRequest.prototype.open;
      const origSend = XMLHttpRequest.prototype.send;

      XMLHttpRequest.prototype.open = function (method, url) {
        try {
          this._vieMediaUrl = resolveUrl(url);
        } catch {}
        return origOpen.apply(this, arguments);
      };

      XMLHttpRequest.prototype.send = function () {
        try {
          if (!this._vieMediaListening) {
            this._vieMediaListening = true;
            this.addEventListener("load", function () {
              try {
                if (this.status < 200 || this.status >= 300) return;
                const rt = this.responseType || "";
                if (rt !== "" && rt !== "text" && rt !== "arraybuffer" && rt !== "blob") return;
                const finalUrl = resolveUrl(this.responseURL || this._vieMediaUrl || "");
                const ct = this.getResponseHeader?.("content-type") || "";
                if (!isSubtitleCandidate(finalUrl, ct)) return;
                if (rt === "" || rt === "text") {
                  if (typeof this.responseText === "string") {
                    emitSubtitleIfValid(finalUrl, this.responseText);
                  }
                } else if (rt === "arraybuffer") {
                  if (
                    this.response instanceof ArrayBuffer &&
                    this.response.byteLength <= MAX_SUBTITLE_CHARS * 4 &&
                    typeof TextDecoder === "function"
                  ) {
                    const decoded = new TextDecoder("utf-8").decode(this.response);
                    emitSubtitleIfValid(finalUrl, decoded);
                  }
                } else if (rt === "blob") {
                  if (
                    this.response &&
                    typeof this.response.text === "function" &&
                    (!Number.isFinite(this.response.size) || this.response.size <= MAX_SUBTITLE_CHARS * 4)
                  ) {
                    this.response.text().then((txt) => emitSubtitleIfValid(finalUrl, txt)).catch(() => {});
                  }
                }
              } catch {}
            });
          }
        } catch {}
        return origSend.apply(this, arguments);
      };
    }
  } catch {}

  // =========================================================================
  // B. MSE (MediaSource + SourceBuffer) Clean Audio Buffer Assembler
  // =========================================================================

  const msByBlobUrl = new Map();
  const recordByMs = new WeakMap();
  const recordBySb = new WeakMap();

  function getOrCreateMsRecord(ms) {
    let rec = recordByMs.get(ms);
    if (!rec) {
      rec = {
        ms,
        blobUrl: "",
        revoked: false,
        revokedAt: 0,
        buffers: [],
        hasAudioBuffer: false
      };
      recordByMs.set(ms, rec);
    }
    return rec;
  }

  function touchBlobUrlRecord(blobUrl, msRecord) {
    if (!blobUrl || !msRecord) return;
    if (msByBlobUrl.has(blobUrl)) {
      msByBlobUrl.delete(blobUrl);
    }
    while (msByBlobUrl.size >= MAX_MEDIA_SOURCES) {
      let evictKey = null;
      for (const [k, v] of msByBlobUrl.entries()) {
        if (v.revoked && v.ms?.readyState === "closed") {
          evictKey = k;
          break;
        }
      }
      if (!evictKey) {
        for (const [k, v] of msByBlobUrl.entries()) {
          if (v.revoked) {
            evictKey = k;
            break;
          }
        }
      }
      if (!evictKey) {
        evictKey = msByBlobUrl.keys().next().value;
      }
      if (!evictKey) break;
      msByBlobUrl.delete(evictKey);
    }
    msByBlobUrl.set(blobUrl, msRecord);
  }

  function purgeBufferChunks(sbRecord) {
    sbRecord.initSegment = null;
    sbRecord.chunks = [];
    sbRecord.pending = [];
    sbRecord.totalBytes = 0;
  }

  function copyToUint8Array(data) {
    if (!data) return null;
    if (data instanceof ArrayBuffer) {
      if (data.byteLength === 0) return null;
      return new Uint8Array(new Uint8Array(data));
    }
    if (typeof SharedArrayBuffer !== "undefined" && data instanceof SharedArrayBuffer) {
      if (data.byteLength === 0) return null;
      return new Uint8Array(new Uint8Array(data));
    }
    if (ArrayBuffer.isView(data)) {
      if (data.byteLength === 0) return null;
      return new Uint8Array(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    }
    return null;
  }

  function containsAsciiInHead(bytes, token, limit = 128) {
    const len = Math.min(bytes.length, limit);
    const tLen = token.length;
    if (len < tLen) return false;
    for (let i = 0; i <= len - tLen; i++) {
      let match = true;
      for (let j = 0; j < tLen; j++) {
        if (bytes[i + j] !== token.charCodeAt(j)) {
          match = false;
          break;
        }
      }
      if (match) return true;
    }
    return false;
  }

  function isFmp4InitBytes(bytes) {
    return containsAsciiInHead(bytes, "ftyp", 128) || containsAsciiInHead(bytes, "moov", 128);
  }

  function concatUint8Arrays(parts) {
    let total = 0;
    for (let i = 0; i < parts.length; i++) {
      total += parts[i].byteLength;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (let i = 0; i < parts.length; i++) {
      out.set(parts[i], offset);
      offset += parts[i].byteLength;
    }
    return out;
  }

  function snapshotRanges(sb) {
    const out = [];
    try {
      const b = sb.buffered;
      for (let i = 0; i < b.length; i++) {
        out.push([b.start(i), b.end(i)]);
      }
    } catch {}
    return out;
  }

  function diffNewlyBufferedRange(prevRanges, sb) {
    const currRanges = snapshotRanges(sb);
    if (!currRanges.length) return null;

    const added = [];
    for (let i = 0; i < currRanges.length; i++) {
      let uncovered = [[currRanges[i][0], currRanges[i][1]]];
      for (let j = 0; j < prevRanges.length; j++) {
        const ps = prevRanges[j][0];
        const pe = prevRanges[j][1];
        const next = [];
        for (let k = 0; k < uncovered.length; k++) {
          const [s, e] = uncovered[k];
          if (pe <= s || ps >= e) {
            next.push([s, e]);
          } else {
            if (ps > s) next.push([s, ps]);
            if (pe < e) next.push([pe, e]);
          }
        }
        uncovered = next;
        if (!uncovered.length) break;
      }
      for (let k = 0; k < uncovered.length; k++) {
        if (uncovered[k][1] - uncovered[k][0] > 0.001) {
          added.push(uncovered[k]);
        }
      }
    }

    if (added.length > 0) {
      let minS = added[0][0];
      let maxE = added[0][1];
      for (let i = 1; i < added.length; i++) {
        if (added[i][0] < minS) minS = added[i][0];
        if (added[i][1] > maxE) maxE = added[i][1];
      }
      return [minS, maxE];
    }

    const last = currRanges[currRanges.length - 1];
    return prevRanges.length === 0 ? [last[0], last[1]] : null;
  }

  function shouldCaptureBuffer(sbRecord) {
    if (sbRecord.isAudio) return true;
    const msRec = sbRecord.msRecord;
    return msRec.buffers.length === 1 && !msRec.hasAudioBuffer && sbRecord.totalBytes < MAX_MUXED_BYTES;
  }

  function recordCapturedBytes(sbRecord, bytes, prevRanges) {
    const isInit =
      (!sbRecord.initSegment && sbRecord.chunks.length === 0) ||
      (isFmp4InitBytes(bytes) && !containsAsciiInHead(bytes, "moof", 128));

    if (isInit) {
      // Handle split ftyp + moov init chunks before media chunks arrive
      if (
        sbRecord.initSegment &&
        sbRecord.chunks.length === 0 &&
        !containsAsciiInHead(sbRecord.initSegment, "moov", 128) &&
        containsAsciiInHead(bytes, "moov", 128)
      ) {
        const merged = concatUint8Arrays([sbRecord.initSegment, bytes]);
        sbRecord.totalBytes += bytes.byteLength;
        sbRecord.initSegment = merged;
      } else {
        const prevInitLen = sbRecord.initSegment ? sbRecord.initSegment.byteLength : 0;
        sbRecord.totalBytes = sbRecord.totalBytes - prevInitLen + bytes.byteLength;
        sbRecord.initSegment = bytes;
      }
      return;
    }

    if (sbRecord.isAudio) {
      const initLen = sbRecord.initSegment ? sbRecord.initSegment.byteLength : 0;
      if (initLen + bytes.byteLength > MAX_AUDIO_BYTES) return;
      while (sbRecord.totalBytes + bytes.byteLength > MAX_AUDIO_BYTES && sbRecord.chunks.length > 0) {
        const evicted = sbRecord.chunks.shift();
        sbRecord.totalBytes -= evicted.bytes.byteLength;
      }
      if (sbRecord.totalBytes + bytes.byteLength > MAX_AUDIO_BYTES) return;
    } else if (sbRecord.totalBytes + bytes.byteLength > MAX_MUXED_BYTES) {
      return;
    }

    const chunk = {
      bytes,
      startSec: null,
      endSec: null,
      overwritten: false,
      initSegment: sbRecord.initSegment || null
    };
    sbRecord.chunks.push(chunk);
    sbRecord.totalBytes += bytes.byteLength;
    sbRecord.pending.push({ chunk, prevRanges });
  }

  try {
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const origCreateObjectURL = URL.createObjectURL;
      URL.createObjectURL = function (obj) {
        const url = origCreateObjectURL.apply(this, arguments);
        try {
          if (typeof MediaSource !== "undefined" && obj instanceof MediaSource && typeof url === "string") {
            const msRecord = getOrCreateMsRecord(obj);
            msRecord.blobUrl = url;
            msRecord.revoked = false;
            msRecord.revokedAt = 0;
            touchBlobUrlRecord(url, msRecord);
          }
        } catch {}
        return url;
      };
    }

    if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      const origRevokeObjectURL = URL.revokeObjectURL;
      URL.revokeObjectURL = function (url) {
        try {
          const rec = msByBlobUrl.get(url);
          if (rec) {
            rec.revoked = true;
            rec.revokedAt = Date.now();
          }
        } catch {}
        return origRevokeObjectURL.apply(this, arguments);
      };
    }
  } catch {}

  try {
    if (
      typeof MediaSource !== "undefined" &&
      MediaSource.prototype &&
      typeof MediaSource.prototype.addSourceBuffer === "function"
    ) {
      const origAddSourceBuffer = MediaSource.prototype.addSourceBuffer;
      MediaSource.prototype.addSourceBuffer = function (mimeType) {
        const sb = origAddSourceBuffer.apply(this, arguments);
        try {
          const msRecord = getOrCreateMsRecord(this);
          const mimeStr = String(mimeType || "");
          const sbRecord = {
            sb,
            msRecord,
            mimeType: mimeStr,
            isAudio: /^audio\//i.test(mimeStr),
            isVideo: /^video\//i.test(mimeStr),
            initSegment: null,
            chunks: [],
            pending: [],
            totalBytes: 0
          };
          msRecord.buffers.push(sbRecord);
          recordBySb.set(sb, sbRecord);

          if (sbRecord.isAudio) {
            msRecord.hasAudioBuffer = true;
            for (const other of msRecord.buffers) {
              if (other !== sbRecord && !other.isAudio) {
                purgeBufferChunks(other);
              }
            }
          }

          sb.addEventListener("updateend", () => {
            try {
              const currRanges = snapshotRanges(sb);
              while (sbRecord.pending.length > 0) {
                const item = sbRecord.pending.shift();
                const range = diffNewlyBufferedRange(item.prevRanges, sb);
                if (range) {
                  item.chunk.startSec = range[0];
                  item.chunk.endSec = range[1];
                } else if (item.prevRanges.length > 0 && currRanges.length > 0) {
                  item.chunk.overwritten = true;
                }
              }
            } catch {}
          });
        } catch {}
        return sb;
      };
    }
  } catch {}

  try {
    if (
      typeof SourceBuffer !== "undefined" &&
      SourceBuffer.prototype &&
      typeof SourceBuffer.prototype.appendBuffer === "function"
    ) {
      const origAppendBuffer = SourceBuffer.prototype.appendBuffer;
      SourceBuffer.prototype.appendBuffer = function (data) {
        let sbRecord = null;
        let copied = null;
        let prevRanges = null;
        try {
          sbRecord = recordBySb.get(this) || null;
          if (sbRecord && shouldCaptureBuffer(sbRecord)) {
            copied = copyToUint8Array(data);
            if (copied) {
              prevRanges = snapshotRanges(this);
            }
          }
        } catch {}

        const ret = origAppendBuffer.apply(this, arguments);

        try {
          if (sbRecord && copied) {
            if (sbRecord.msRecord.blobUrl) {
              touchBlobUrlRecord(sbRecord.msRecord.blobUrl, sbRecord.msRecord);
            }
            recordCapturedBytes(sbRecord, copied, prevRanges || []);
          }
        } catch {}
        return ret;
      };
    }

    if (
      typeof SourceBuffer !== "undefined" &&
      SourceBuffer.prototype &&
      typeof SourceBuffer.prototype.remove === "function"
    ) {
      const origRemove = SourceBuffer.prototype.remove;
      SourceBuffer.prototype.remove = function (start, end) {
        try {
          const sbRecord = recordBySb.get(this) || null;
          const s = Number(start);
          const e = Number(end);
          if (sbRecord && Number.isFinite(s) && Number.isFinite(e) && e > s) {
            const kept = [];
            let newBytes = sbRecord.initSegment ? sbRecord.initSegment.byteLength : 0;
            for (let i = 0; i < sbRecord.chunks.length; i++) {
              const c = sbRecord.chunks[i];
              if (
                typeof c.startSec === "number" &&
                typeof c.endSec === "number" &&
                c.startSec >= s - 0.01 &&
                c.endSec <= e + 0.01
              ) {
                continue;
              }
              kept.push(c);
              newBytes += c.bytes.byteLength;
            }
            sbRecord.chunks = kept;
            sbRecord.totalBytes = newBytes;
          }
        } catch {}
        return origRemove.apply(this, arguments);
      };
    }
  } catch {}

  function selectTargetSourceBuffer(msRecord) {
    if (!msRecord || !Array.isArray(msRecord.buffers)) return null;
    const audioBufs = msRecord.buffers.filter((b) => b.isAudio && (b.initSegment || b.chunks.length > 0));
    if (audioBufs.length > 0) {
      for (let i = audioBufs.length - 1; i >= 0; i--) {
        if (audioBufs[i].chunks.length > 0) return audioBufs[i];
      }
      return audioBufs[audioBufs.length - 1];
    }
    if (!msRecord.hasAudioBuffer && msRecord.buffers.length === 1) {
      const single = msRecord.buffers[0];
      if (single.initSegment || single.chunks.length > 0) return single;
    }
    return null;
  }

  function replyMseError(reqId, blobUrl, reason = "NO_MSE_AUDIO") {
    window.postMessage(
      {
        source: "vie-media-hook",
        type: "MSE_AUDIO_PAYLOAD",
        reqId,
        blobUrl,
        ok: false,
        reason
      },
      "*"
    );
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.source !== "vie-content-media" || e.data.type !== "REQUEST_MSE_AUDIO") {
      return;
    }
    const { reqId, blobUrl, fromTime, maxDurationSec } = e.data;
    try {
      const msRecord = blobUrl ? msByBlobUrl.get(blobUrl) : null;
      const sbRecord = selectTargetSourceBuffer(msRecord);
      if (!sbRecord) {
        replyMseError(reqId, blobUrl);
        return;
      }

      const startWin = Number.isFinite(Number(fromTime)) ? Math.max(0, Number(fromTime)) : 0;
      const durWin = Number.isFinite(Number(maxDurationSec)) && Number(maxDurationSec) > 0 ? Number(maxDurationSec) : 120;
      const endWin = startWin + durWin;

      const ranges = snapshotRanges(sbRecord.sb);
      if (ranges.length > 0 && ranges[ranges.length - 1][1] < startWin) {
        replyMseError(reqId, blobUrl);
        return;
      }

      const activeChunks = sbRecord.chunks.filter((c) => !c.overwritten);
      const hasTimestamps = activeChunks.some(
        (c) => typeof c.startSec === "number" && typeof c.endSec === "number" && c.endSec >= c.startSec
      );
      const relevantChunks = hasTimestamps
        ? activeChunks.filter(
            (c) =>
              typeof c.startSec === "number" &&
              typeof c.endSec === "number" &&
              c.endSec >= c.startSec &&
              c.endSec >= startWin &&
              c.startSec <= endWin
          )
        : (startWin > 0 && ranges.length === 0 ? [] : activeChunks);

      if (sbRecord.chunks.length > 0 && relevantChunks.length === 0) {
        replyMseError(reqId, blobUrl);
        return;
      }

      const parts = [];
      const initSeg = relevantChunks[0]?.initSegment || sbRecord.initSegment;
      if (initSeg) {
        parts.push(initSeg);
      }
      for (let i = 0; i < relevantChunks.length; i++) {
        parts.push(relevantChunks[i].bytes);
      }

      if (!parts.length) {
        replyMseError(reqId, blobUrl);
        return;
      }

      const combined = concatUint8Arrays(parts);
      const cleanMime = (sbRecord.mimeType || "audio/mp4").split(";")[0].trim().toLowerCase() || "audio/mp4";

      let bufferedStart = null;
      let bufferedEnd = null;
      for (let i = 0; i < relevantChunks.length; i++) {
        const c = relevantChunks[i];
        if (typeof c.startSec === "number" && (bufferedStart === null || c.startSec < bufferedStart)) {
          bufferedStart = c.startSec;
        }
        if (typeof c.endSec === "number" && (bufferedEnd === null || c.endSec > bufferedEnd)) {
          bufferedEnd = c.endSec;
        }
      }
      if (bufferedStart === null || bufferedEnd === null) {
        if (ranges.length > 0) {
          bufferedStart = ranges[0][0];
          bufferedEnd = ranges[ranges.length - 1][1];
        }
      }

      window.postMessage(
        {
          source: "vie-media-hook",
          type: "MSE_AUDIO_PAYLOAD",
          reqId,
          blobUrl,
          ok: true,
          mimeType: cleanMime,
          bytes: combined,
          bufferedStart,
          bufferedEnd
        },
        "*"
      );
    } catch {
      replyMseError(reqId, blobUrl);
    }
  });
})();

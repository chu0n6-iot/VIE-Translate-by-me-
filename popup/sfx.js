// Âm thanh tương tác Pond & Toad (WebAudio formant-filtered thuần — tiếng ếch ộp tự nhiên, êm tai)
(function () {
  let ctx = null;
  let masterGain = null;
  let on = localStorage.getItem("vieSfx") !== "off";
  let lastPlayAt = 0;
  let lastSliderSound = 0;
  const toggle = document.getElementById("sfxToggle");

  const sync = () => {
    if (toggle) {
      toggle.textContent = on ? "🔊" : "🔇";
      toggle.classList.toggle("muted", !on);
      toggle.title = on ? "Âm thanh đang bật (Bấm để tắt)" : "Âm thanh đang tắt (Bấm để bật)";
    }
  };

  // Đồng bộ trạng thái bật/tắt âm thanh sang chrome.storage.local để content script (video/manga/web) cũng tuân theo
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local?.get) {
      chrome.storage.local.get({ sfxEnabled: true }, (res) => {
        if (chrome.runtime?.lastError) return;
        if (typeof res?.sfxEnabled === "boolean") {
          on = res.sfxEnabled;
          try { localStorage.setItem("vieSfx", on ? "on" : "off"); } catch {}
          sync();
        }
      });
    }
  } catch {}

  function getAudioBus() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.85;
        masterGain.connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return { ac: ctx, out: masterGain || ctx.destination };
    } catch {
      return null;
    }
  }

  function throttle(minGapMs = 24) {
    const now = Date.now();
    if (now - lastPlayAt < minGapMs) return true;
    lastPlayAt = now;
    return false;
  }

  // Tổng hợp 1 nhịp "ộp" hữu cơ: sóng răng cưa/tam giác rung thanh quản (LFO ~36Hz) đi qua bộ lọc Formant cổ họng cóc
  function playSingleCroak(ac, out, startTime, {
    baseFreq = 128,
    peakFreq = 186,
    endFreq = 112,
    formantStart = 360,
    formantPeak = 880,
    formantEnd = 310,
    duration = 0.13,
    volume = 0.085,
    vibratoHz = 36
  } = {}) {
    const carrier = ac.createOscillator();
    const subOsc = ac.createOscillator();
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    const formant = ac.createBiquadFilter();
    const warmth = ac.createBiquadFilter();
    const env = ac.createGain();

    carrier.type = "sawtooth";
    carrier.frequency.setValueAtTime(baseFreq, startTime);
    carrier.frequency.exponentialRampToValueAtTime(peakFreq, startTime + duration * 0.42);
    carrier.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);

    subOsc.type = "triangle";
    subOsc.frequency.setValueAtTime(baseFreq * 0.5, startTime);
    subOsc.frequency.exponentialRampToValueAtTime(endFreq * 0.52, startTime + duration);

    // Rung túi hơi cổ họng chú ếch
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(vibratoHz, startTime);
    lfoGain.gain.setValueAtTime(18, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);

    // Formant bandpass tạo độ vang rỗng đúng tiếng "ộp!" tròn trịa
    formant.type = "bandpass";
    formant.Q.setValueAtTime(3.8, startTime);
    formant.frequency.setValueAtTime(formantStart, startTime);
    formant.frequency.exponentialRampToValueAtTime(formantPeak, startTime + duration * 0.45);
    formant.frequency.exponentialRampToValueAtTime(formantEnd, startTime + duration);

    warmth.type = "lowpass";
    warmth.frequency.setValueAtTime(1500, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    env.gain.exponentialRampToValueAtTime(volume * 0.72, startTime + duration * 0.58);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const subGain = ac.createGain();
    subGain.gain.setValueAtTime(0.32, startTime);

    carrier.connect(formant);
    subOsc.connect(subGain).connect(formant);
    formant.connect(warmth).connect(env).connect(out);

    carrier.start(startTime);
    subOsc.start(startTime);
    lfo.start(startTime);

    const stopAt = startTime + duration + 0.02;
    carrier.stop(stopAt);
    subOsc.stop(stopAt);
    lfo.stop(stopAt);
  }

  // 1. Tiếng ếch ộp đôi đặc trưng ("Ộp — Ộp!")
  function soundFrog() {
    if (!on || throttle(60)) return;
    const bus = getAudioBus();
    if (!bus) return;
    const t0 = bus.ac.currentTime + 0.005;
    playSingleCroak(bus.ac, bus.out, t0, {
      baseFreq: 118,
      peakFreq: 162,
      endFreq: 106,
      formantStart: 320,
      formantPeak: 740,
      formantEnd: 290,
      duration: 0.115,
      volume: 0.085,
      vibratoHz: 34
    });
    playSingleCroak(bus.ac, bus.out, t0 + 0.135, {
      baseFreq: 138,
      peakFreq: 215,
      endFreq: 126,
      formantStart: 400,
      formantPeak: 980,
      formantEnd: 360,
      duration: 0.145,
      volume: 0.095,
      vibratoHz: 42
    });
  }

  // 1b. Tiếng "ộp" đơn gọn nhẹ, dễ thương cho nút thao tác chính
  function soundCroakSoft() {
    if (!on || throttle(36)) return;
    const bus = getAudioBus();
    if (!bus) return;
    const jitter = 0.96 + Math.random() * 0.08;
    const t0 = bus.ac.currentTime + 0.004;
    playSingleCroak(bus.ac, bus.out, t0, {
      baseFreq: 132 * jitter,
      peakFreq: 196 * jitter,
      endFreq: 122 * jitter,
      formantStart: 380,
      formantPeak: 900,
      formantEnd: 340,
      duration: 0.11,
      volume: 0.072,
      vibratoHz: 38
    });
  }

  // 2. Tiếng giọt nước / bong bóng ao êm tai (Organic Water Drop Pop)
  function soundPop(freq = 540) {
    if (!on || throttle(24)) return;
    const bus = getAudioBus();
    if (!bus) return;
    const { ac, out } = bus;
    const t0 = ac.currentTime;
    const pitch = freq * (0.97 + Math.random() * 0.06);

    const osc = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    const gain = ac.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(pitch * 0.82, t0);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.48, t0 + 0.042);

    filt.type = "lowpass";
    filt.frequency.setValueAtTime(2200, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.055, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);

    osc.connect(filt).connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + 0.06);
  }

  // 3. Tiếng gạt công tắc Bật (bật + ộp nhẹ) / Tắt (giọt nước trầm)
  function soundToggle(isTurningOn = true) {
    if (!on || throttle(24)) return;
    const bus = getAudioBus();
    if (!bus) return;
    const { ac, out } = bus;
    const t0 = ac.currentTime;

    if (isTurningOn) {
      playSingleCroak(ac, out, t0, {
        baseFreq: 150,
        peakFreq: 225,
        endFreq: 165,
        formantStart: 460,
        formantPeak: 960,
        formantEnd: 520,
        duration: 0.09,
        volume: 0.062,
        vibratoHz: 44
      });
      return;
    }

    const osc = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(270, t0 + 0.068);

    filt.type = "lowpass";
    filt.frequency.setValueAtTime(1100, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.048, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);

    osc.connect(filt).connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + 0.082);
  }

  // 4. Tiếng Lưu Cài Đặt Thành Công (Hợp âm ngũ cung êm + ộp vui)
  function soundSuccess() {
    if (!on || throttle(40)) return;
    const bus = getAudioBus();
    if (!bus) return;
    const { ac, out } = bus;
    const t0 = ac.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const start = t0 + idx * 0.05;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.042, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      osc.connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + 0.23);
    });

    playSingleCroak(ac, out, t0 + 0.16, {
      baseFreq: 148,
      peakFreq: 220,
      endFreq: 155,
      formantStart: 420,
      formantPeak: 960,
      formantEnd: 460,
      duration: 0.105,
      volume: 0.055,
      vibratoHz: 40
    });
  }

  // 5. Tiếng Test Key vui vẻ (Fanfare)
  function soundFanfare() {
    if (!on || throttle(40)) return;
    const bus = getAudioBus();
    if (!bus) return;
    const { ac, out } = bus;
    const t0 = ac.currentTime;
    const notes = [587.33, 783.99, 987.77];

    notes.forEach((freq, idx) => {
      const start = t0 + idx * 0.062;
      const osc = ac.createOscillator();
      const filt = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      filt.type = "lowpass";
      filt.frequency.setValueAtTime(2600, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.048, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

      osc.connect(filt).connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + 0.17);
    });
  }

  // 6. Tiếng chuyển Tab nhẹ nhàng (Wooden Haptic Tap)
  function soundTab() {
    if (!on || throttle(22)) return;
    const bus = getAudioBus();
    if (!bus) return;
    const { ac, out } = bus;
    const t0 = ac.currentTime;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(760, t0);
    osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.024);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.032, t0 + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.028);

    osc.connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + 0.032);
  }

  // 7. Tiếng rê thanh trượt (Soft Bubble Scrub)
  function soundSlider() {
    if (!on) return;
    const now = Date.now();
    if (now - lastSliderSound < 52) return;
    lastSliderSound = now;
    soundPop(660);
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("#sfxToggle")) return;
    if (e.target.closest(".toad-avatar-wrap")) return soundFrog();
    if (e.target.closest("#saveBtn")) return soundSuccess();
    if (e.target.closest("#testBtn, #testAllPoolKeysBtn")) return soundFanfare();
    if (e.target.closest(".quick-act-btn, #autoImportBtn, #useFreeAiInstantBtn, #resetCooldownBtn, #poolResetCooldownBtn")) {
      return soundCroakSoft();
    }
    if (e.target.closest(".tab-btn")) return soundTab();
    if (e.target.closest(".swatch")) return soundPop(740);
    if (e.target.closest("button")) return soundPop(520);
  });

  document.addEventListener("change", (e) => {
    if (e.target.matches("input[type=checkbox]")) {
      soundToggle(e.target.checked);
    } else if (e.target.matches("select")) {
      soundPop(580);
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.matches("input[type=range]")) {
      soundSlider();
    }
  });

  if (toggle) {
    toggle.addEventListener("click", () => {
      on = !on;
      try { localStorage.setItem("vieSfx", on ? "on" : "off"); } catch {}
      try { chrome?.storage?.local?.set?.({ sfxEnabled: on }); } catch {}
      sync();
      if (on) soundCroakSoft();
    });
  }
  sync();

  window.VieSfx = {
    frog: soundFrog,
    croak: soundCroakSoft,
    pop: soundPop,
    toggle: soundToggle,
    success: soundSuccess,
    fanfare: soundFanfare,
    tab: soundTab
  };
})();

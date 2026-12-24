// Motor de Áudio Cinematográfico 2026: Foley Realista, Reverb de Deserto, Sub-bass & Ambiência de Arrakis

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.reverbSend = null;
    this.noiseBuf = null;
    this.brownBuf = null;
    this.ambientGain = null;
    this.ambientFilter = null;
    this.muted = false;
    this.lastPlayed = {};
    this.ambientStarted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master Compressor para som cinematográfico encorpado sem clipar
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      // Reverb procedural de cânion desértico
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this.createImpulseResponse(1.6, 2.8);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.28;
      this.reverbSend.connect(this.reverb);
      this.reverb.connect(this.master);

      // Buffers reutilizáveis de ruído branco e marrom (alta performance)
      this.noiseBuf = this.createNoiseBuffer(2.0, false);
      this.brownBuf = this.createNoiseBuffer(4.0, true);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.ambientStarted) {
      this.startAmbience();
    }
  }

  createImpulseResponse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  createNoiseBuffer(seconds, brown = false) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(1, len, rate);
    const out = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.025 * white) / 1.025;
        out[i] = Math.max(-1, Math.min(1, last * 3.8));
      } else {
        out[i] = white;
      }
    }
    return buf;
  }

  startAmbience() {
    if (!this.ctx || !this.brownBuf) return;
    this.ambientStarted = true;
    const t = this.ctx.currentTime;

    // Vento contínuo de Arrakis
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.brownBuf;
    wind.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, t);
    filter.Q.value = 1.4;

    // LFO suave modulando a rajada de vento
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(t);

    const windGain = this.ctx.createGain();
    windGain.gain.setValueAtTime(0.055, t);
    wind.connect(filter);
    filter.connect(windGain);
    windGain.connect(this.master);
    wind.start(t);

    // Drone cinematográfico sutil em D menor (atmosfera épica de filme)
    const droneOsc = this.ctx.createOscillator();
    droneOsc.type = 'sine';
    droneOsc.frequency.value = 55; // A1 sub-bass quente
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.022;
    droneOsc.connect(droneGain);
    droneGain.connect(this.master);
    droneOsc.start(t);

    this.ambientGain = windGain;
    this.ambientFilter = filter;
  }

  setSandstorm(active) {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const t = this.ctx.currentTime;
    this.ambientGain.gain.setTargetAtTime(active ? 0.14 : 0.055, t, 0.8);
    this.ambientFilter.frequency.setTargetAtTime(active ? 440 : 220, t, 0.8);
  }

  haptic(ms = 10) {
    if (!this.muted && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch {}
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  canPlay(key, minGapMs = 55) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
    const now = performance.now();
    if (this.lastPlayed[key] && now - this.lastPlayed[key] < minGapMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  playFilteredNoise({ dur = 0.25, vol = 0.2, startFreq = 1200, endFreq = 150, type = 'lowpass', q = 1, brown = false, wet = 0.3 }) {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = brown ? this.brownBuf : this.noiseBuf;
    const offset = Math.random() * 0.6;

    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(startFreq, t);
    if (endFreq !== startFreq) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
    }

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    if (wet > 0) g.connect(this.reverbSend);

    src.start(t, offset, dur + 0.05);
  }

  playPunch({ startFreq = 120, endFreq = 32, dur = 0.22, vol = 0.25, type = 'sine', wet = 0.2 }) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, endFreq), t + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc.connect(g);
    g.connect(this.master);
    if (wet > 0) g.connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // ===== UI FOLEY MODERNO 2026 =====
  select() {
    this.haptic(8);
    if (!this.canPlay('select', 60)) return;
    // Clique tátil metálico suave + micro-ressonância
    this.playFilteredNoise({ dur: 0.03, vol: 0.07, startFreq: 2400, endFreq: 900, type: 'bandpass', q: 2.5, wet: 0 });
    this.playPunch({ startFreq: 420, endFreq: 260, dur: 0.045, vol: 0.04, type: 'sine', wet: 0.1 });
  }

  order() {
    this.haptic(10);
    if (!this.canPlay('order', 80)) return;
    // Confirmação tática holográfica quente (sem ondas quadradas!)
    this.playPunch({ startFreq: 392, endFreq: 392, dur: 0.08, vol: 0.055, type: 'sine', wet: 0.25 });
    setTimeout(() => {
      if (this.ctx) this.playPunch({ startFreq: 523.25, endFreq: 523.25, dur: 0.11, vol: 0.05, type: 'sine', wet: 0.35 });
    }, 55);
  }

  place() {
    this.haptic(22);
    if (!this.canPlay('place', 120)) return;
    // Impacto hidráulico pesado de concreto + travamento metálico
    this.playPunch({ startFreq: 95, endFreq: 28, dur: 0.28, vol: 0.28, type: 'sine', wet: 0.35 });
    this.playFilteredNoise({ dur: 0.24, vol: 0.16, startFreq: 750, endFreq: 140, brown: true, wet: 0.3 });
    setTimeout(() => {
      if (this.ctx) this.playFilteredNoise({ dur: 0.08, vol: 0.08, startFreq: 1800, endFreq: 600, type: 'bandpass', q: 3, wet: 0.2 });
    }, 70);
  }

  buildDone() {
    this.haptic([12, 24, 12]);
    if (!this.canPlay('buildDone', 300)) return;
    // Acorde cinematográfico quente em Dó-Sol-Ré (sine suave com reverb)
    [293.66, 440, 587.33].forEach((freq, i) => {
      setTimeout(() => {
        if (this.ctx) this.playPunch({ startFreq: freq, endFreq: freq, dur: 0.35, vol: 0.05, type: 'sine', wet: 0.6 });
      }, i * 65);
    });
  }

  rankUp() {
    if (!this.canPlay('rankUp', 400)) return;
    [440, 554.37, 659.25].forEach((freq, i) => {
      setTimeout(() => {
        if (this.ctx) this.playPunch({ startFreq: freq, endFreq: freq * 1.01, dur: 0.28, vol: 0.055, type: 'triangle', wet: 0.5 });
      }, i * 70);
    });
  }

  airlift() {
    if (!this.canPlay('airlift', 450)) return;
    // Som de propulsor/asas do Carryall passando baixo
    this.playFilteredNoise({ dur: 0.45, vol: 0.11, startFreq: 260, endFreq: 680, type: 'bandpass', q: 2, brown: true, wet: 0.3 });
  }

  // ===== ARMAS REALISTAS =====
  shoot(kind = 'cannon') {
    if (!this.canPlay('shoot_' + kind, 60)) return;
    if (kind === 'mg' || kind === 'laser') {
      // Rajada seca de metralhadora tática
      this.playFilteredNoise({ dur: 0.065, vol: 0.12, startFreq: 2600, endFreq: 550, type: 'bandpass', q: 1.5, wet: 0.15 });
      this.playPunch({ startFreq: 240, endFreq: 95, dur: 0.05, vol: 0.08, type: 'triangle', wet: 0.1 });
    } else if (kind === 'missile') {
      // Ignição de míssil com empuxo de jato
      this.playFilteredNoise({ dur: 0.32, vol: 0.16, startFreq: 1900, endFreq: 420, type: 'bandpass', q: 1.2, wet: 0.35 });
      this.playPunch({ startFreq: 150, endFreq: 65, dur: 0.18, vol: 0.12, type: 'sine', wet: 0.25 });
    } else if (kind === 'sonic') {
      // Onda sônica grave ressonante estilo filme Duna
      this.playPunch({ startFreq: 185, endFreq: 52, dur: 0.36, vol: 0.2, type: 'sine', wet: 0.65 });
      this.playFilteredNoise({ dur: 0.28, vol: 0.09, startFreq: 1100, endFreq: 320, type: 'bandpass', q: 5, wet: 0.5 });
    } else if (kind === 'plasma') {
      // Disparo pesado de plasma Devastador
      this.playPunch({ startFreq: 140, endFreq: 30, dur: 0.32, vol: 0.26, type: 'sawtooth', wet: 0.45 });
      this.playFilteredNoise({ dur: 0.26, vol: 0.18, startFreq: 1300, endFreq: 160, brown: true, wet: 0.4 });
    } else {
      // Canhão de tanque 120mm realista: sub-bass punch + onda de choque + eco no deserto
      this.playPunch({ startFreq: 135, endFreq: 34, dur: 0.24, vol: 0.25, type: 'sine', wet: 0.35 });
      this.playFilteredNoise({ dur: 0.2, vol: 0.19, startFreq: 1400, endFreq: 180, brown: false, wet: 0.4 });
    }
  }

  explode(big = false) {
    if (big) this.haptic([30, 18, 45]);
    if (!this.canPlay(big ? 'bigExp' : 'exp', 70)) return;
    // Explosão cinematográfica multi-camada
    const dur = big ? 1.15 : 0.55;
    this.playPunch({
      startFreq: big ? 75 : 105,
      endFreq: 18,
      dur: big ? 0.72 : 0.35,
      vol: big ? 0.42 : 0.25,
      type: 'sine',
      wet: 0.6,
    });
    this.playFilteredNoise({
      dur,
      vol: big ? 0.34 : 0.2,
      startFreq: big ? 950 : 1200,
      endFreq: 65,
      brown: true,
      wet: 0.7,
    });
    if (big) {
      // Estilhaços e fogo crepitante
      this.playFilteredNoise({ dur: 0.45, vol: 0.14, startFreq: 2400, endFreq: 380, type: 'bandpass', q: 1.5, wet: 0.4 });
    }
  }

  worm() {
    this.haptic([45, 25, 65]);
    if (!this.canPlay('worm', 900)) return;
    // Tremor sísmico profundo de Shai-Hulud + avalanche de areia
    this.playPunch({ startFreq: 56, endFreq: 22, dur: 1.0, vol: 0.38, type: 'sine', wet: 0.6 });
    this.playFilteredNoise({ dur: 1.1, vol: 0.28, startFreq: 360, endFreq: 75, brown: true, wet: 0.55 });
  }

  alert() {
    this.haptic(20);
    if (!this.canPlay('alert', 1400)) return;
    // Pulso de radar tático moderno (duplo pulso suave grave-médio)
    this.playPunch({ startFreq: 493.88, endFreq: 493.88, dur: 0.12, vol: 0.08, type: 'sine', wet: 0.4 });
    setTimeout(() => {
      if (this.ctx) this.playPunch({ startFreq: 392.0, endFreq: 392.0, dur: 0.18, vol: 0.08, type: 'sine', wet: 0.4 });
    }, 150);
  }
}

const SFX = new SoundEngine();

// Web Audio 合成音效引擎。所有入口全包裹 try/catch：浏览器不支持或自动播放被拦截时静默降级，
// 绝不影响游戏主流程。包含：主音量 / 静音、信号音色档案、轻量环境电码、低频 drone 氛围与后台暂停。
import { MORSE_MAP } from '../core/morse.js';

/**
 * 按观测对象类别返回信号音色档案（纯函数）：
 * 不同天体 / 探测器 / 星系拥有不同的波形、泛音与颤音，不再只是频率不同的同一种正弦音。
 */
export function getSignalTimbre(obj) {
  const base = { wave: 'sine', harmonic: 0, detune: 0, tremolo: 0 };
  if (!obj) return base;
  if (obj.isEnding) return { wave: 'sine', harmonic: 0.32, detune: 5, tremolo: 0.12 };
  if (obj.isGalaxy) return { wave: 'triangle', harmonic: 0.18, detune: 6, tremolo: 0.08 };
  if (obj.isProbe) return { wave: 'triangle', harmonic: 0.45, detune: -4, tremolo: 0.2 };
  if (obj.hasThickClouds) return { wave: 'sawtooth', harmonic: 0, detune: 0, tremolo: 0.14 };
  if (obj.hasSpot || obj.hasRing) return { wave: 'triangle', harmonic: 0.22, detune: 3, tremolo: 0.05 };
  if (obj.hasMoon) return { wave: 'sine', harmonic: 0.28, detune: 4, tremolo: 0.06 };
  if (obj.thinRing) return { wave: 'sine', harmonic: 0.12, detune: -3, tremolo: 0.05 };
  if (obj.hasHeart) return { wave: 'sine', harmonic: 0.38, detune: 2, tremolo: 0.1 };
  if (obj.masked) return { wave: 'sine', harmonic: 0.15, detune: -2, tremolo: 0.08 };
  return base;
}

/** 环境预警电码（猎手扫描波 / 高危警报）的独立轻量音色：三角波、偏右声像、低截止，不与接收信号混淆。 */
export const ENV_MORSE_TIMBRE = { wave: 'triangle', harmonic: 0, detune: 0, tremolo: 0.1 };

export const AudioSys = {
  ctx: null,
  master: null,
  muted: false,
  volume: 0.8,
  backgroundPaused: false,
  txOsc: null,
  ambientStarted: false,
  ambientGain: null,
  ambientNodes: [],

  applyMasterGain() {
    if (!this.master) return;
    try {
      this.master.gain.value = this.muted ? 0 : 0.8 * this.volume;
    } catch {
      /* ignore */
    }
  },

  ensure() {
    if (this.backgroundPaused) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.applyMasterGain();
        this.master.connect(this.ctx.destination);
      }
      this.applyMasterGain();
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  },

  /**
   * 合成一声莫尔斯音。
   * timbre 可选：{ wave, harmonic, detune, tremolo }，缺省为纯正弦（与旧版一致）。
   */
  beep(freq, durSec, vol, pan, cutoff, timbre) {
    if (this.muted) return;
    try {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const now = ctx.currentTime;
      const dur = typeof durSec === 'number' ? durSec : 0.12;
      const v = typeof vol === 'number' ? vol : 0.18;
      const p = typeof pan === 'number' ? Math.max(-1, Math.min(1, pan)) : 0;
      const c = typeof cutoff === 'number' ? cutoff : 2800;
      const t = timbre || {};
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = t.wave || 'sine';
      osc.frequency.setValueAtTime(freq || 560, now);
      if (t.detune) osc.detune.setValueAtTime(t.detune, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(c, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.01);
      gain.gain.setValueAtTime(v, now + Math.max(0.02, dur - 0.015));
      gain.gain.linearRampToValueAtTime(0.001, now + dur);
      osc.connect(filter);
      filter.connect(gain);

      // 泛音：叠加一个二倍频正弦，给天体 / 探测器不同的音色性格。
      if (t.harmonic > 0) {
        const harm = ctx.createOscillator();
        const hg = ctx.createGain();
        harm.type = 'sine';
        harm.frequency.setValueAtTime((freq || 560) * 2, now);
        hg.gain.setValueAtTime(0.001, now);
        hg.gain.linearRampToValueAtTime(Math.max(0.001, v * t.harmonic), now + 0.01);
        hg.gain.setValueAtTime(Math.max(0.001, v * t.harmonic), now + Math.max(0.02, dur - 0.015));
        hg.gain.linearRampToValueAtTime(0.001, now + dur);
        harm.connect(hg);
        hg.connect(filter);
        harm.start(now);
        harm.stop(now + dur + 0.02);
      }
      // 颤音：低频振荡器轻推音量，制造「老旧电台」的抖动感。
      if (t.tremolo > 0) {
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(7, now);
        lg.gain.setValueAtTime(v * t.tremolo * 0.45, now);
        lfo.connect(lg);
        lg.connect(gain.gain);
        lfo.start(now);
        lfo.stop(now + dur + 0.02);
      }

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(p, now);
        gain.connect(panner);
        panner.connect(this.master);
      } else {
        gain.connect(this.master);
      }
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      /* 音频不可用时静默降级 */
    }
  },

  sonar() {
    if (this.muted) return;
    try {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.52);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.6);
    } catch {
      /* ignore */
    }
  },

  hunterAlarm(isLock) {
    if (this.muted) return;
    try {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isLock ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(isLock ? 190 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(isLock ? 95 : 70, now + 0.48);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isLock ? 0.16 : 0.09, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.6);
    } catch {
      /* ignore */
    }
  },

  /** 猎手扫描波 / 高危警报用的短促环境电码：独立轻音色 + 偏右声像 + 低音量。 */
  playEnvMorse(letter, freq, vol, dotSec) {
    try {
      const code = MORSE_MAP[String(letter || '').toUpperCase()];
      if (!code || this.muted) return;
      const dot = typeof dotSec === 'number' ? dotSec : 0.09;
      let t = 0;
      for (let i = 0; i < code.length; i++) {
        const sym = code[i];
        const dur = sym === '-' ? dot * 2.6 : dot;
        setTimeout(
          () =>
            AudioSys.beep(
              freq || 260,
              dur,
              typeof vol === 'number' ? vol : 0.08,
              0.45,
              900,
              ENV_MORSE_TIMBRE
            ),
          t
        );
        t += dur * 1000 + dot * 900;
      }
    } catch {
      /* ignore */
    }
  },

  /** 实时合成环境氛围：低频 drone 长音 + 缓慢 LFO + 低通褐噪声，零素材、零版权。 */
  startAmbient() {
    try {
      if (this.ambientStarted) return;
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const gain = ctx.createGain();
      gain.gain.value = 0.6;
      gain.connect(this.master);
      const nodes = [];
      const drones = [
        { f: 55, type: 'sine', g: 0.12, lfo: 0.05 },
        { f: 82.5, type: 'triangle', g: 0.045, lfo: 0.07 },
        { f: 110.3, type: 'sine', g: 0.03, lfo: 0.043 },
      ];
      for (const d of drones) {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = d.type;
        osc.frequency.value = d.f;
        og.gain.value = d.g;
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = d.lfo;
        lg.gain.value = d.g * 0.45;
        lfo.connect(lg);
        lg.connect(og.gain);
        osc.connect(og);
        og.connect(gain);
        osc.start();
        lfo.start();
        nodes.push(osc, lfo);
      }
      try {
        const len = Math.floor(ctx.sampleRate * 2);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.2;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 260;
        const ng = ctx.createGain();
        ng.gain.value = 0.08;
        src.connect(lp);
        lp.connect(ng);
        ng.connect(gain);
        src.start();
        nodes.push(src);
      } catch {
        /* 噪声缓冲创建失败不影响 drone */
      }
      this.ambientGain = gain;
      this.ambientNodes = nodes;
      this.ambientStarted = true;
    } catch {
      /* ignore */
    }
  },

  /** 页面切到后台：暂停 AudioContext 与发报振荡器，避免后台仍在出声。 */
  pauseForBackground() {
    this.backgroundPaused = true;
    this.stopTx();
    try {
      if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        this.ctx.suspend().catch(() => {});
      }
    } catch {
      /* ignore */
    }
  },

  resumeFromBackground() {
    this.backgroundPaused = false;
    try {
      if (this.ctx && typeof this.ctx.resume === 'function') this.ctx.resume().catch(() => {});
    } catch {
      /* ignore */
    }
  },

  startTx(freq) {
    if (this.muted) return;
    try {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      this.stopTx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq || 620;
      gain.gain.value = 0.2;
      osc.connect(gain);
      gain.connect(this.master);
      osc.start();
      this.txOsc = osc;
    } catch {
      /* ignore */
    }
  },

  stopTx() {
    try {
      if (this.txOsc) {
        this.txOsc.stop();
        this.txOsc.disconnect();
        this.txOsc = null;
      }
    } catch {
      /* ignore */
    }
  },

  chord() {
    if (this.muted) return;
    try {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const now = ctx.currentTime;
      const master = this.master;
      [523.25, 659.25, 783.99].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.001, now + i * 0.06);
        gain.gain.linearRampToValueAtTime(0.1, now + i * 0.06 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.45);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.48);
      });
    } catch {
      /* ignore */
    }
  },

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) this.stopTx();
    this.applyMasterGain();
    return this.muted;
  },

  toggleMute() {
    return this.setMuted(!this.muted);
  },

  setVolume(v) {
    const n = Number(v);
    this.volume = Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0.8));
    this.applyMasterGain();
    return this.volume;
  },
};

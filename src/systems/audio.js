// Web Audio 合成音效引擎。所有入口全包裹 try/catch：浏览器不支持或自动播放被拦截时静默降级，
// 绝不影响游戏主流程。
import { MORSE_MAP } from '../core/morse.js';

export const AudioSys = {
  ctx: null,
  master: null,
  muted: false,
  txOsc: null,

  ensure() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.8;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  },

  beep(freq, durSec, vol, pan, cutoff) {
    try {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const now = ctx.currentTime;
      const dur = typeof durSec === 'number' ? durSec : 0.12;
      const v = typeof vol === 'number' ? vol : 0.18;
      const p = typeof pan === 'number' ? Math.max(-1, Math.min(1, pan)) : 0;
      const c = typeof cutoff === 'number' ? cutoff : 2800;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq || 560, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(c, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.01);
      gain.gain.setValueAtTime(v, now + Math.max(0.02, dur - 0.015));
      gain.gain.linearRampToValueAtTime(0.001, now + dur);
      osc.connect(filter);
      filter.connect(gain);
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

  /** 猎手扫描波 / 高危警报用的短促环境电码。 */
  playEnvMorse(letter, freq, vol, dotSec) {
    try {
      const code = MORSE_MAP[String(letter || '').toUpperCase()];
      if (!code || this.muted) return;
      const dot = typeof dotSec === 'number' ? dotSec : 0.09;
      let t = 0;
      for (let i = 0; i < code.length; i++) {
        const sym = code[i];
        const dur = sym === '-' ? dot * 2.6 : dot;
        setTimeout(() => AudioSys.beep(freq || 260, dur, typeof vol === 'number' ? vol : 0.11, 0, 1200), t);
        t += dur * 1000 + dot * 900;
      }
    } catch {
      /* ignore */
    }
  },

  startTx(freq) {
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

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopTx();
    return this.muted;
  },
};

// 通信面板示波器画布。
import { $ } from './dom.js';
import { state } from '../core/store.js';

let scopeCanvas = null;
let sctx = null;

export function initScopeRenderer() {
  scopeCanvas = $('scopeCanvas');
  sctx = scopeCanvas ? scopeCanvas.getContext('2d') : null;
}

export function drawScope() {
  if (!scopeCanvas || !sctx) return;
  const w = scopeCanvas.width;
  const h = scopeCanvas.height;
  sctx.fillStyle = 'rgba(2,6,14,0.92)';
  sctx.fillRect(0, 0, w, h);
  sctx.strokeStyle = state.signalPulse > 0.5 ? '#fcd34d' : '#2dd4bf';
  sctx.lineWidth = 1.8;
  sctx.beginPath();
  const amp = state.signalPulse > 0.5 ? 18 : 3;
  for (let x = 0; x < w; x += 4) {
    const y = h / 2 + Math.sin(x * 0.14 + state.time * 22) * amp + (Math.random() - 0.5) * 3;
    if (x === 0) sctx.moveTo(x, y);
    else sctx.lineTo(x, y);
  }
  sctx.stroke();
}

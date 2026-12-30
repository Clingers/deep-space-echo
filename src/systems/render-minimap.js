// 右上角战争迷雾小地图：按章节配置统一绘制河外星系，太阳系额外叠加星系 / 穿梭门 / 标记。
import { $ } from '../ui/dom.js';
import { state } from '../core/store.js';
import { MINI_SIZE, getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import { getActiveFogCanvas } from './fog.js';
import { BODIES, GALAXIES, WARP_GATES } from '../data/index.js';

let miniCanvas = null;
let mctx = null;

export function initMinimapRenderer() {
  miniCanvas = $('minimapCanvas');
  mctx = miniCanvas ? miniCanvas.getContext('2d') : null;
}

export function drawMinimap() {
  if (!mctx) return;
  const S = MINI_SIZE;
  const C = S / 2;
  const universe = getUniverse(state.universe);
  const scale = S / (universe.mapRadius * 2);
  const toX = (wx) => C + wx * scale;
  const toY = (wy) => C + wy * scale;

  mctx.fillStyle = universe.minimapBackground;
  mctx.fillRect(0, 0, S, S);

  mctx.fillStyle = universe.minimapCenter.color;
  mctx.beginPath();
  mctx.arc(C, C, universe.minimapCenter.radius, 0, Math.PI * 2);
  mctx.fill();

  if (universe.remote) {
    for (const target of universe.targets) {
      if (!state.discovered.has(target.id)) continue;
      const p = getPos(target, state);
      mctx.fillStyle = state.cleared.has(target.id) ? '#4ade80' : target.color;
      mctx.beginPath();
      mctx.arc(toX(p.x), toY(p.y), 3, 0, Math.PI * 2);
      mctx.fill();
    }
  } else {
    for (const body of BODIES) {
      if (!state.discovered.has(body.id)) continue;
      const p = getPos(body, state);
      mctx.fillStyle = state.cleared.has(body.id) ? '#4ade80' : body.color;
      mctx.beginPath();
      mctx.arc(toX(p.x), toY(p.y), 2.5, 0, Math.PI * 2);
      mctx.fill();
    }
    for (const galaxy of GALAXIES) {
      if (!state.discovered.has(galaxy.id)) continue;
      const p = getPos(galaxy, state);
      mctx.fillStyle = galaxy.color;
      mctx.beginPath();
      mctx.ellipse(toX(p.x), toY(p.y), 3.5, 2, 0.4, 0, Math.PI * 2);
      mctx.fill();
    }
    for (const gate of WARP_GATES) {
      const p = getPos(gate, state);
      mctx.strokeStyle = '#2dd4bf';
      mctx.strokeRect(toX(p.x) - 2, toY(p.y) - 2, 4, 4);
    }
  }

  mctx.drawImage(getActiveFogCanvas(), 0, 0);

  if (!universe.remote) {
    for (const pin of state.mapPins) {
      mctx.fillStyle = '#fcd34d';
      mctx.fillRect(toX(pin.x) - 2, toY(pin.y) - 2, 4, 4);
    }
  }

  // 猎手大致方位提示：小红点 + 扩散圈（追踪中变亮变红，逼近警告时琥珀色），不再只能靠主画面找猎手。
  if (state.hunter.active) {
    const hx = toX(state.hunter.x);
    const hy = toY(state.hunter.y);
    const hunting = state.hunter.state === 'hunt';
    const caution = !hunting && state.hunterCaution;
    const pulse = 3 + ((state.time * 5) % 5);
    mctx.save();
    mctx.strokeStyle = hunting
      ? 'rgba(239,68,68,0.9)'
      : caution
        ? 'rgba(252,211,77,0.8)'
        : 'rgba(239,68,68,0.45)';
    mctx.lineWidth = 1.4;
    mctx.beginPath();
    mctx.arc(hx, hy, pulse, 0, Math.PI * 2);
    mctx.stroke();
    mctx.fillStyle = hunting ? '#ef4444' : caution ? '#fcd34d' : '#f87171';
    mctx.beginPath();
    mctx.arc(hx, hy, hunting ? 3.2 : 2.4, 0, Math.PI * 2);
    mctx.fill();
    mctx.restore();
  }

  mctx.fillStyle =
    state.silentMode && !(state.silentPowerDown > 0) && !universe.remote ? '#38bdf8' : '#2dd4bf';
  mctx.beginPath();
  mctx.arc(toX(state.ship.x), toY(state.ship.y), 3, 0, Math.PI * 2);
  mctx.fill();
}

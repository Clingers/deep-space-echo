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

  mctx.fillStyle = state.silentMode && !universe.remote ? '#38bdf8' : '#2dd4bf';
  mctx.beginPath();
  mctx.arc(toX(state.ship.x), toY(state.ship.y), 3, 0, Math.PI * 2);
  mctx.fill();
}

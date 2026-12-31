// 三层独立战争迷雾画布（太阳系 / M31 / M51），以 destination-out 径向渐变擦除。
import { state } from '../core/store.js';
import { MINI_SIZE, getUniverse } from '../core/chapters.js';
import { SONAR_RADIUS } from '../core/rules.js';

function createFogLayer(color) {
  const canvas = document.createElement('canvas');
  canvas.width = MINI_SIZE;
  canvas.height = MINI_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, MINI_SIZE, MINI_SIZE);
  return { canvas, ctx };
}

const LAYERS = {
  solar: createFogLayer(getUniverse('solar').fogColor),
  m31: createFogLayer(getUniverse('m31').fogColor),
  m51: createFogLayer(getUniverse('m51').fogColor),
};

/** 在指定星系的迷雾层上擦出半径 worldRadius 的可见圆（世界坐标 → 小地图坐标）。 */
export function revealFogAt(universeId, wx, wy, worldRadius) {
  const u = getUniverse(universeId);
  const layer = LAYERS[u.id];
  const ctx = layer.ctx;
  const scale = MINI_SIZE / (u.mapRadius * 2);
  const cx = MINI_SIZE / 2 + wx * scale;
  const cy = MINI_SIZE / 2 + wy * scale;
  const r = Math.max(4, worldRadius * scale);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const grad = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 重新覆盖三张迷雾层并揭开出生点周围。 */
export function resetFog() {
  Object.keys(LAYERS).forEach((id) => {
    const layer = LAYERS[id];
    layer.ctx.globalCompositeOperation = 'source-over';
    layer.ctx.fillStyle = getUniverse(id).fogColor;
    layer.ctx.fillRect(0, 0, MINI_SIZE, MINI_SIZE);
  });
  revealFogAt('solar', 0, 0, 280);
  revealFogAt('solar', state.ship.x, state.ship.y, SONAR_RADIUS);
  revealFogAt('m31', 0, 0, SONAR_RADIUS);
  revealFogAt('m51', 0, 0, SONAR_RADIUS);
}

/** 当前所在星系的迷雾画布（供小地图叠加）。 */
export function getActiveFogCanvas() {
  return LAYERS[getUniverse(state.universe).id].canvas;
}

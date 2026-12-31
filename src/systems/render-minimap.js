// 右上角战争迷雾小地图（战术面板）：
// 分层顺序：背景 → 轨道淡线 → 掩体区域 → 迷雾 → 已发现目标 / 穿梭门 → 周期掩体标记
// → 猎手扫描波环 → 标记图钉 → 猎手位置 → 当前视口框 → 航点连线 → 飞船。
import { $ } from '../ui/dom.js';
import { state } from '../core/store.js';
import { MINI_SIZE, getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import { getActiveFogCanvas } from './fog.js';
import { BODIES, PROBES, GALAXIES, WARP_GATES } from '../data/index.js';
import {
  JUPITER_STORM_DURATION,
  JUPITER_STORM_PERIOD,
  MERCURY_FLARE_DURATION,
  MERCURY_FLARE_PERIOD,
} from '../core/rules.js';
import { getHazardCycle, getMinimapViewportRect, getWaypointPosition } from '../core/nav.js';

const JUPITER = BODIES.find((body) => body.id === 'jupiter');
const MERCURY = BODIES.find((body) => body.id === 'mercury');

let miniCanvas = null;
let mctx = null;

export function initMinimapRenderer() {
  miniCanvas = $('minimapCanvas');
  mctx = miniCanvas ? miniCanvas.getContext('2d') : null;
}

function drawOrbitLines(ctx, universe, scale, C) {
  const orbits = new Set();
  if (universe.remote) {
    for (const target of universe.targets) orbits.add(target.orbit);
    if (universe.hunterOrbit) orbits.add(universe.hunterOrbit);
  } else {
    for (const group of [BODIES, PROBES, GALAXIES, WARP_GATES]) {
      for (const obj of group) orbits.add(obj.orbit);
    }
  }
  ctx.save();
  ctx.strokeStyle = (universe.art && universe.art.orbitStroke) || 'rgba(148,163,184,0.14)';
  ctx.lineWidth = 0.8;
  for (const orbit of orbits) {
    const r = orbit * scale;
    if (r < 0.8 || r > C + 0.5) continue;
    ctx.beginPath();
    ctx.arc(C, C, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCovers(ctx, universe, scale, C) {
  ctx.save();
  if (universe.remote) {
    for (const cover of universe.covers || []) {
      const cx = C + cover.x * scale;
      const cy = C + cover.y * scale;
      const cr = Math.max(1.5, cover.r * scale);
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fillStyle = cover.type === 'halo' ? 'rgba(167,139,250,0.16)' : 'rgba(244,114,182,0.14)';
      ctx.fill();
      ctx.strokeStyle = cover.type === 'halo' ? 'rgba(196,181,253,0.42)' : 'rgba(249,168,212,0.42)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  } else if (universe.belt) {
    const inner = universe.belt.inner * scale;
    const outer = universe.belt.outer * scale;
    ctx.beginPath();
    ctx.arc(C, C, (inner + outer) / 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(251,191,36,0.12)';
    ctx.lineWidth = Math.max(1, outer - inner);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(251,191,36,0.22)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(C, C, inner, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(C, C, outer, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function fillTargetDot(ctx, x, y, color, cleared, radius = 2.5) {
  ctx.fillStyle = cleared ? '#4ade80' : color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function fillTargetDiamond(ctx, x, y, color, cleared, radius = 3.4) {
  ctx.fillStyle = cleared ? '#4ade80' : color;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius, y);
  ctx.closePath();
  ctx.fill();
}

function drawTargets(ctx, universe, scale, C, toX, toY) {
  if (universe.remote) {
    for (const target of universe.targets) {
      if (!state.discovered.has(target.id)) continue;
      const p = getPos(target, state);
      fillTargetDot(ctx, toX(p.x), toY(p.y), target.color, state.cleared.has(target.id), 3);
    }
    return;
  }
  for (const body of BODIES) {
    if (!state.discovered.has(body.id)) continue;
    const p = getPos(body, state);
    fillTargetDot(ctx, toX(p.x), toY(p.y), body.color, state.cleared.has(body.id), 2.5);
  }
  for (const probe of PROBES) {
    if (!state.discovered.has(probe.id)) continue;
    const p = getPos(probe, state);
    fillTargetDiamond(ctx, toX(p.x), toY(p.y), probe.color, state.cleared.has(probe.id));
  }
  for (const galaxy of GALAXIES) {
    if (!state.discovered.has(galaxy.id)) continue;
    const p = getPos(galaxy, state);
    ctx.fillStyle = state.cleared.has(galaxy.id) ? '#4ade80' : galaxy.color;
    ctx.beginPath();
    ctx.ellipse(toX(p.x), toY(p.y), 3.5, 2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const gate of WARP_GATES) {
    const p = getPos(gate, state);
    const gx = toX(p.x);
    const gy = toY(p.y);
    if (state.discoveredGates.has(gate.id)) {
      ctx.fillStyle = 'rgba(45,212,191,0.35)';
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
    }
    ctx.strokeStyle = state.discoveredGates.has(gate.id) ? '#5eead4' : '#2dd4bf';
    ctx.lineWidth = 1;
    ctx.strokeRect(gx - 2, gy - 2, 4, 4);
  }
  // 周期掩体标记：木星磁暴 / 水星耀斑冷却时淡显进度弧，爆发时高亮剩余时间弧。
  const hazards = [
    { body: JUPITER, period: JUPITER_STORM_PERIOD, duration: JUPITER_STORM_DURATION, color: '#fb923c' },
    { body: MERCURY, period: MERCURY_FLARE_PERIOD, duration: MERCURY_FLARE_DURATION, color: '#facc15' },
  ];
  for (const hazard of hazards) {
    if (!hazard.body) continue;
    const p = getPos(hazard.body, state);
    const hx = toX(p.x);
    const hy = toY(p.y);
    const cycle = getHazardCycle(state.time, hazard.period, hazard.duration);
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    if (cycle.active) {
      const remainRatio = hazard.duration > 0 ? cycle.remaining / hazard.duration : 0;
      ctx.arc(hx, hy, 6.4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remainRatio);
      ctx.strokeStyle = hazard.color;
      ctx.lineWidth = 1.8;
    } else {
      const progress = Math.max(0, Math.min(1, cycle.progress));
      ctx.arc(hx, hy, 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.strokeStyle = 'rgba(251,191,36,0.55)';
      ctx.lineWidth = 1.1;
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawScanWaves(ctx, scale, toX, toY) {
  const sweeps = state.hunter && state.hunter.sweeps ? state.hunter.sweeps : [];
  if (!sweeps.length) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(248,113,113,0.58)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 2]);
  for (const sweep of sweeps) {
    ctx.beginPath();
    ctx.arc(toX(sweep.x), toY(sweep.y), Math.max(1, sweep.r * scale), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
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

  drawOrbitLines(mctx, universe, scale, C);
  drawCovers(mctx, universe, scale, C);

  // 迷雾在目标与掩体之上，保持战争迷雾的遮蔽感；已发现目标与 UI 叠加层画在迷雾之上。
  mctx.drawImage(getActiveFogCanvas(), 0, 0);
  drawTargets(mctx, universe, scale, C, toX, toY);
  drawScanWaves(mctx, scale, toX, toY);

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

  // 当前视口框：把主画布可见范围投射到小地图，便于判断「正在看哪一块」。
  const view = getMinimapViewportRect({
    camX: state.cam.x,
    camY: state.cam.y,
    zoom: state.cam.zoom,
    viewW: typeof window !== 'undefined' ? window.innerWidth : 0,
    viewH: typeof window !== 'undefined' ? window.innerHeight : 0,
    mapRadius: universe.mapRadius,
    size: S,
  });
  if (view.w > 0 && view.h > 0) {
    mctx.save();
    mctx.fillStyle = 'rgba(45,212,191,0.06)';
    mctx.strokeStyle = 'rgba(45,212,191,0.5)';
    mctx.lineWidth = 1;
    mctx.fillRect(view.x, view.y, view.w, view.h);
    mctx.strokeRect(view.x, view.y, view.w, view.h);
    mctx.restore();
  }

  // 航点连线与端点。
  if (state.waypoint) {
    const wp = getWaypointPosition(state.waypoint, state) || state.waypoint;
    const sx = toX(state.ship.x);
    const sy = toY(state.ship.y);
    const wx = toX(wp.x);
    const wy = toY(wp.y);
    mctx.save();
    mctx.strokeStyle = 'rgba(252,211,77,0.55)';
    mctx.lineWidth = 1;
    mctx.setLineDash([3, 3]);
    mctx.beginPath();
    mctx.moveTo(sx, sy);
    mctx.lineTo(wx, wy);
    mctx.stroke();
    mctx.setLineDash([]);
    mctx.strokeStyle = '#fcd34d';
    mctx.beginPath();
    mctx.arc(wx, wy, state.waypoint.targetId ? 4 : 2.6, 0, Math.PI * 2);
    mctx.stroke();
    mctx.restore();
  }

  mctx.fillStyle =
    state.silentMode && !(state.silentPowerDown > 0) && !universe.remote ? '#38bdf8' : '#2dd4bf';
  mctx.beginPath();
  mctx.arc(toX(state.ship.x), toY(state.ship.y), 3, 0, Math.PI * 2);
  mctx.fill();
}

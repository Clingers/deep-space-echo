// 主世界渲染：星空、太阳系 / 河外星系、飞船、猎手、声纳波与粒子。
// 河外星系（M31 / M51）共用同一套绘制逻辑，差异全部来自 chapters.js 的 art / covers / mechanic 配置。
import { $, prefersReducedMotion } from '../ui/dom.js';
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import {
  HUNTER_CAUTION_FACTOR,
  LABEL_RADIUS,
  TUTORIAL_CALIBRATION_RADIUS,
  getHunterSightRadius,
  getSignalHint,
} from '../core/rules.js';
import { BODIES, PROBES, GALAXIES, WARP_GATES } from '../data/index.js';

let canvas = null;
let ctx = null;
let labelQueue = [];
let view = { left: -1e9, right: 1e9, top: -1e9, bottom: 1e9 };

export function initWorldRenderer() {
  canvas = $('gameCanvas');
  ctx = canvas ? canvas.getContext('2d') : null;
}

export function resizeWorldCanvas() {
  if (!canvas || !ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** 把标签加入本帧队列，flushLabels 时统一做视口裁剪与贪心避让。 */
function queueLabel(text, x, y, color, font = '12px monospace', priority = 1, offsetY = 0) {
  labelQueue.push({ text, x, y, color, font, priority, offsetY });
}

function inView(x, y, margin = 160) {
  return (
    x >= view.left - margin && x <= view.right + margin && y >= view.top - margin && y <= view.bottom + margin
  );
}

/**
 * 标签层：优先级高的先放（已完成 > 已发现 > 信号提示），其余标签若与已放置标签重叠，
 * 依次尝试向上偏移 1~3 行；仍冲突则本帧隐藏，避免文字叠字。
 */
function flushLabels() {
  if (!labelQueue.length) return;
  const sorted = labelQueue.slice().sort((a, b) => b.priority - a.priority);
  const placed = [];
  const pad = 4;
  for (const l of sorted) {
    const size = parseInt(l.font, 10) || 12;
    if (l.x < view.left - 220 || l.x > view.right + 220 || l.y < view.top - 120 || l.y > view.bottom + 40) {
      continue;
    }
    ctx.font = l.font;
    const w = ctx.measureText(l.text).width;
    const h = size + 4;
    let drawY = l.y + l.offsetY;
    let ok = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      const cy = l.y + l.offsetY - attempt * (h + 2);
      const rect = { l: l.x - w / 2 - pad, r: l.x + w / 2 + pad, t: cy - h, b: cy + pad };
      const hit = placed.some((p) => rect.l < p.r && rect.r > p.l && rect.t < p.b && rect.b > p.t);
      if (!hit) {
        placed.push(rect);
        drawY = cy;
        ok = true;
        break;
      }
    }
    if (!ok) continue;
    ctx.font = l.font;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(2,6,14,0.72)';
    ctx.fillText(l.text, l.x + 1, drawY + 1);
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, l.x, drawY);
  }
  labelQueue = [];
}

function drawStarsLayer(w, h, arr, parallax, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    ctx.globalAlpha = s.a;
    ctx.fillRect(
      (((s.x - state.cam.x * parallax) % w) + w) % w,
      (((s.y - state.cam.y * parallax) % h) + h) % h,
      s.r,
      s.r
    );
  }
  ctx.globalAlpha = 1;
}

/** 未知目标的声纳回波光点：脉冲圆环 + 中心亮点（不再显示 ??? 或内部代号）。 */
function drawUnknownBlip(x, y, radius, color, phase) {
  const pulse = prefersReducedMotion() ? 0 : Math.sin(state.time * 2.2 + phase) * 0.16;
  const r = Math.max(8, radius * (0.55 + pulse));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, r + 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(x, y, r + 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 河外星系专属环境视觉：M31 引力井 / 暗物质晕，M51 潮汐桥流与尘埃带。 */
function drawRemoteMechanics(universe) {
  const art = universe.art;
  if (universe.mechanic === 'gravityWell' && universe.gravityWells) {
    for (const well of universe.gravityWells) {
      ctx.save();
      ctx.strokeStyle = 'rgba(129,140,248,0.22)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const rr = well.r * (0.35 + i * 0.22);
        const spin = state.time * (0.25 + i * 0.08);
        ctx.beginPath();
        ctx.arc(well.x, well.y, rr, spin, spin + Math.PI * 1.35);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  if (universe.mechanic === 'tidalStream' && universe.tidal) {
    const t = universe.tidal;
    const sway = prefersReducedMotion() ? 0 : Math.sin(state.time * 0.9) * 14;
    ctx.save();
    ctx.strokeStyle = 'rgba(244,114,182,0.08)';
    ctx.lineWidth = t.corridor * 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t.from.x, t.from.y);
    ctx.quadraticCurveTo(220 + sway, -140 - sway, t.to.x, t.to.y);
    ctx.stroke();
    // 流动的潮汐粒子：沿桥方向漂移，提示「会被推着走」。
    const flow = [0, 1, 2, 3, 4];
    for (const i of flow) {
      const u = (((state.time * 0.09 + i * 0.2) % 1) + 1) % 1;
      const x = t.from.x + (t.to.x - t.from.x) * u + sway * Math.sin(u * Math.PI);
      const y = t.from.y + (t.to.y - t.from.y) * u - 46 * Math.sin(u * Math.PI) - sway * 0.4 * u;
      ctx.fillStyle = `rgba(253,164,175,${0.55 * (1 - u * 0.6)})`;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const cover of universe.covers || []) {
    const halo = cover.type === 'halo';
    ctx.save();
    ctx.fillStyle = halo ? 'rgba(99,102,241,0.09)' : 'rgba(244,114,182,0.07)';
    ctx.beginPath();
    ctx.arc(cover.x, cover.y, cover.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = halo ? 'rgba(165,180,252,0.45)' : 'rgba(249,168,212,0.42)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 8]);
    ctx.beginPath();
    ctx.arc(cover.x, cover.y, cover.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (inView(cover.x, cover.y, cover.r)) {
      queueLabel(
        cover.label,
        cover.x,
        cover.y - cover.r - 6,
        halo ? 'rgba(196,181,253,0.85)' : 'rgba(251,207,232,0.85)',
        '9px monospace',
        0
      );
    }
  }
  // 强化星系族特征：M31 蓝紫双核对峙；M51 玫瑰潮汐桥。
  if (art.bridge) {
    ctx.save();
    ctx.strokeStyle = art.bridgeStroke;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(220, -140, 480, -260);
    ctx.stroke();
    ctx.restore();
  }
}

function drawRemoteWorld(universe) {
  const art = universe.art;
  const glow = ctx.createRadialGradient(0, 0, 40, 0, 0, 1280);
  for (const [stop, color] of art.gradient) glow.addColorStop(stop, color);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 1280, 0, Math.PI * 2);
  ctx.fill();

  drawRemoteMechanics(universe);

  for (const core of art.cores) {
    ctx.fillStyle = core.color;
    ctx.beginPath();
    ctx.arc(core.x, core.y, core.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = 1;
  ctx.strokeStyle = art.orbitStroke;
  for (const target of universe.targets) {
    ctx.beginPath();
    ctx.arc(0, 0, target.orbit, 0, Math.PI * 2);
    ctx.stroke();
  }

  universe.targets.forEach((target, idx) => {
    const p = getPos(target, state);
    if (!inView(p.x, p.y, 80)) return;
    const known = state.discovered.has(target.id);
    const done = state.cleared.has(target.id);
    const dist = Math.hypot(state.ship.x - p.x, state.ship.y - p.y);

    if (!known) {
      drawUnknownBlip(p.x, p.y, target.radius, art.unknownColor, idx * 1.3);
    } else {
      ctx.fillStyle = target.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, target.radius, 0, Math.PI * 2);
      ctx.fill();
      const halo = ctx.createRadialGradient(p.x, p.y, target.radius * 0.4, p.x, p.y, target.radius * 1.8);
      halo.addColorStop(0, 'rgba(255,255,255,0.16)');
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(p.x, p.y, target.radius * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (target.isReturnGate && known) {
      const wob = prefersReducedMotion() ? 0 : Math.sin(state.time * 4) * 3;
      ctx.strokeStyle = 'rgba(45,212,191,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, target.radius + 10 + wob, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (known) {
      const labelRange = done ? LABEL_RADIUS * 1.35 : LABEL_RADIUS;
      if (dist <= labelRange) {
        queueLabel(
          done ? `✓ ${target.name}` : target.label || target.name,
          p.x,
          p.y - target.radius - 14,
          done ? '#fcd34d' : art.knownTextColor,
          '12px monospace',
          done ? 3 : 2
        );
      }
    } else {
      const hint = getSignalHint(dist);
      if (hint) {
        queueLabel(
          `◇ 信号 · ${hint}`,
          p.x,
          p.y - target.radius - 14,
          art.unknownTextColor,
          '10px monospace',
          0
        );
      }
    }
  });
}

/** 星系形态：按 gType 画出螺旋 / 三角 / 不规则 / 矮星系 / 涡状 / 草帽的差异。 */
function drawGalaxyShape(galaxy, known) {
  const r = galaxy.radius;
  const color = known ? galaxy.color : 'rgba(100,116,139,0.75)';
  ctx.save();
  if (galaxy.gType === 'spiral' || galaxy.gType === 'whirlpool' || galaxy.gType === 'tri') {
    const arms = galaxy.gType === 'tri' ? 3 : galaxy.gType === 'whirlpool' ? 4 : 2;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = galaxy.gType === 'whirlpool' ? 2.2 : 1.6;
    for (let a = 0; a < arms; a++) {
      const base = (a / arms) * Math.PI * 2;
      ctx.beginPath();
      for (let s = 0; s <= 14; s++) {
        const u = s / 14;
        const ang = base + u * (galaxy.gType === 'whirlpool' ? 2.6 : 2.1);
        const rad = r * (0.3 + u * 0.95);
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad * 0.55;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    if (galaxy.gType === 'whirlpool') {
      // 伴星系 NGC 5195 的小光点。
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(r * 0.95, -r * 0.45, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (galaxy.gType === 'sombrero') {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.25, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = known ? '#fef3c7' : '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.42, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,8,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.18, r * 1.2, r * 0.18, 0, 0, Math.PI);
    ctx.stroke();
  } else if (galaxy.gType === 'irregular' || galaxy.gType === 'dwarf') {
    const blobs = galaxy.gType === 'dwarf' ? 6 : 10;
    ctx.fillStyle = color;
    for (let i = 0; i < blobs; i++) {
      const ang = i * 2.1;
      const rad = (galaxy.gType === 'dwarf' ? 0.45 : 0.75) * r * ((i % 3) / 3 + 0.35);
      ctx.globalAlpha = 0.35 + (i % 3) * 0.16;
      ctx.beginPath();
      ctx.arc(
        Math.cos(ang) * rad,
        Math.sin(ang) * rad * 0.7,
        galaxy.gType === 'dwarf' ? 5 : 4,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSolarWorld() {
  const sunGlow = ctx.createRadialGradient(0, 0, 20, 0, 0, 210);
  sunGlow.addColorStop(0, '#fff7cc');
  sunGlow.addColorStop(0.25, 'rgba(251,191,36,0.72)');
  sunGlow.addColorStop(0.6, 'rgba(245,158,11,0.18)');
  sunGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(45,212,191,0.11)';
  for (const body of BODIES) {
    ctx.beginPath();
    ctx.arc(0, 0, body.orbit, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const a of state.asteroids) {
    if (!inView(Math.cos(a.angle) * a.orbit, Math.sin(a.angle) * a.orbit, 20)) continue;
    ctx.fillStyle = a.tint;
    ctx.beginPath();
    ctx.arc(Math.cos(a.angle) * a.orbit, Math.sin(a.angle) * a.orbit, a.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const body of BODIES) {
    const p = getPos(body, state);
    if (!inView(p.x, p.y, 260)) continue;
    const known = state.discovered.has(body.id);
    const done = state.cleared.has(body.id);
    const dist = Math.hypot(state.ship.x - p.x, state.ship.y - p.y);

    if (body.stormRadius) {
      const sr = body.stormRadius + (state.jupiterBurstActive ? 35 : 0);
      ctx.strokeStyle = state.jupiterBurstActive ? 'rgba(192,132,252,0.7)' : 'rgba(168,85,247,0.28)';
      ctx.lineWidth = state.jupiterBurstActive ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, sr, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (body.hasSolarFlare) {
      const fr = body.flareRadius + (state.solarFlareActive ? 26 : 0);
      ctx.strokeStyle = state.solarFlareActive ? 'rgba(251,146,60,0.7)' : 'rgba(251,191,36,0.22)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, fr, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (!state.tutorialDone && body.id === 'pluto') {
      ctx.save();
      ctx.strokeStyle = 'rgba(45,212,191,0.36)';
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, TUTORIAL_CALIBRATION_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (body.hasRing || body.thinRing) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(body.thinRing ? 1.35 : -0.35);
      ctx.strokeStyle = known ? 'rgba(252,211,77,0.4)' : 'rgba(100,116,139,0.25)';
      ctx.lineWidth = body.hasRing ? 9 : 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, body.radius * 2.1, body.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (known) {
      ctx.fillStyle = body.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, body.radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawUnknownBlip(p.x, p.y, body.radius, '#64748b', p.x * 0.01);
    }

    // 天体细节：木星大红斑、冥王星心形冰原、金星硫酸云带。
    if (body.hasSpot && known) {
      const ang = state.time * 0.35;
      ctx.fillStyle = 'rgba(185,28,28,0.82)';
      ctx.beginPath();
      ctx.ellipse(
        p.x + Math.cos(ang) * body.radius * 0.36,
        p.y + Math.sin(ang) * body.radius * 0.2,
        body.radius * 0.32,
        body.radius * 0.17,
        -0.3,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    if (body.hasHeart) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const s = body.radius / 13;
      ctx.scale(s, s);
      ctx.fillStyle = known ? 'rgba(254,243,199,0.88)' : 'rgba(148,163,184,0.55)';
      ctx.beginPath();
      ctx.moveTo(0, 7.5);
      ctx.bezierCurveTo(-13, -2.5, -7.5, -12, 0, -4.5);
      ctx.bezierCurveTo(7.5, -12, 13, -2.5, 0, 7.5);
      ctx.fill();
      ctx.restore();
    }
    if (body.hasThickClouds && known) {
      ctx.save();
      ctx.strokeStyle = 'rgba(254,240,138,0.65)';
      ctx.lineWidth = 1.6;
      const drift = prefersReducedMotion() ? 0 : state.time * 0.5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, body.radius * (0.35 + i * 0.22), drift + i * 1.4, drift + i * 1.4 + 1.7);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (body.hasMoon) {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(
        p.x + Math.cos(state.time * 1.2) * 38,
        p.y + Math.sin(state.time * 1.2) * 38,
        4.5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    if (known) {
      const labelRange = done ? LABEL_RADIUS * 1.35 : LABEL_RADIUS;
      if (dist <= labelRange) {
        queueLabel(
          done ? `✓ ${body.name}` : body.label,
          p.x,
          p.y - body.radius - 14,
          done ? '#fcd34d' : '#e6f7f4',
          '12px monospace',
          done ? 3 : 2
        );
      }
    } else {
      const hint = getSignalHint(dist);
      if (hint) {
        queueLabel(`◇ 信号 · ${hint}`, p.x, p.y - body.radius - 14, '#94a3b8', '10px monospace', 0);
      }
    }
  }

  for (const probe of PROBES) {
    const p = getPos(probe, state);
    if (!inView(p.x, p.y, 60)) continue;
    const known = state.discovered.has(probe.id);
    const got = state.modules.has(probe.moduleId);
    const dist = Math.hypot(state.ship.x - p.x, state.ship.y - p.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = got ? '#4ade80' : known ? probe.color : '#475569';
    ctx.fillRect(-5.5, -5.5, 11, 11);
    ctx.restore();
    if (known) {
      if (dist <= LABEL_RADIUS) {
        queueLabel(
          got ? `★ ${probe.moduleName}` : `◇ ${probe.name}`,
          p.x,
          p.y - 14,
          got ? '#86efac' : '#c4b5fd',
          '10px monospace',
          got ? 3 : 2
        );
      }
    } else {
      const hint = getSignalHint(dist);
      if (hint) queueLabel(`◇ 信号 · ${hint}`, p.x, p.y - 14, '#94a3b8', '10px monospace', 0);
    }
  }

  WARP_GATES.forEach((gate, idx) => {
    const p = getPos(gate, state);
    if (!inView(p.x, p.y, 60)) return;
    const known = state.discoveredGates.has(gate.id);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(state.time * 0.9 + idx);
    ctx.strokeStyle = known ? '#2dd4bf' : 'rgba(56,189,248,0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      if (s === 0) ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
      else ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    if (known) {
      queueLabel(`⇶ ${gate.code}`, p.x, p.y - 26, '#5eead4', '10px monospace', 2);
    } else if (getSignalHint(Math.hypot(state.ship.x - p.x, state.ship.y - p.y))) {
      queueLabel('◇ 信号 · 未知锚点', p.x, p.y - 26, '#7dd3fc', '10px monospace', 0);
    }
  });

  GALAXIES.forEach((galaxy, idx) => {
    const p = getPos(galaxy, state);
    if (!inView(p.x, p.y, 140)) return;
    const known = state.discovered.has(galaxy.id);
    const dist = Math.hypot(state.ship.x - p.x, state.ship.y - p.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (!prefersReducedMotion()) ctx.rotate(state.time * 0.12 + idx);
    if (!known) {
      drawUnknownBlip(0, 0, galaxy.radius * 0.7, '#64748b', idx * 0.9);
    } else {
      const gg = ctx.createRadialGradient(0, 0, 4, 0, 0, galaxy.radius * 1.9);
      gg.addColorStop(0, '#fff');
      gg.addColorStop(0.35, galaxy.color);
      gg.addColorStop(1, 'transparent');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.ellipse(0, 0, galaxy.radius * 1.9, galaxy.radius * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      drawGalaxyShape(galaxy, known);
    }
    ctx.restore();
    if (known) {
      if (dist <= LABEL_RADIUS) {
        queueLabel(`✦ ${galaxy.name}`, p.x, p.y - galaxy.radius - 12, '#e9d5ff', '11px monospace', 2);
      }
    } else {
      const hint = getSignalHint(dist);
      if (hint) queueLabel(`◇ 信号 · ${hint}`, p.x, p.y - galaxy.radius - 12, '#94a3b8', '10px monospace', 0);
    }
  });
}

function drawActors() {
  if (state.flash) {
    const f = state.flash;
    const t = 1 - f.life / f.max;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t) * 0.85;
    ctx.strokeStyle = f.color || '#2dd4bf';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 12 + t * 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (state.decoy) {
    ctx.strokeStyle = 'rgba(252,211,77,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(state.decoy.x, state.decoy.y, 12 + ((state.time * 38) % 24), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fcd34d';
    ctx.beginPath();
    ctx.arc(state.decoy.x, state.decoy.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (state.hunter.active) {
    const ht = state.hunter;
    for (const sweep of ht.sweeps) {
      ctx.strokeStyle = `rgba(239,68,68,${Math.max(0.08, (1 - sweep.r / sweep.maxR) * 0.65)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(sweep.x, sweep.y, sweep.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 逼近警告环：进入有效目视半径 ×1.3 时以琥珀色虚线圈提示「还没被发现，但很近了」。
    if (state.hunterCaution && ht.state !== 'hunt') {
      const universe = getUniverse(state.universe);
      const ringR = getHunterSightRadius(state, universe.hunterSightRadius) * HUNTER_CAUTION_FACTOR;
      ctx.save();
      ctx.strokeStyle = 'rgba(252,211,77,0.42)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 9]);
      ctx.beginPath();
      ctx.arc(ht.x, ht.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(ht.x, ht.y);
    ctx.rotate(state.time * 2.5);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 14);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  for (const wave of state.sonarWaves) {
    ctx.strokeStyle = `rgba(45,212,191,${(1 - wave.r / wave.maxR) * 0.78})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const pt of state.particles) {
    ctx.fillStyle = pt.spark
      ? `rgba(252,211,77,${pt.life / pt.max})`
      : `rgba(56,189,248,${pt.life / pt.max})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.spark ? 3 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 飞船：静默完成断电为暗色 + 蓝边；断电中为琥珀色，提示尚未完全隐身。
  const silentHidden = state.silentMode && !(state.silentPowerDown > 0);
  const poweringDown = state.silentMode && state.silentPowerDown > 0;
  ctx.save();
  ctx.translate(state.ship.x, state.ship.y);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = silentHidden ? '#334155' : poweringDown ? '#78350f' : '#e6f7f4';
  ctx.strokeStyle = silentHidden ? '#38bdf8' : poweringDown ? '#fcd34d' : '#2dd4bf';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-10, -8);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawWorld() {
  if (!ctx) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const universe = getUniverse(state.universe);
  const zoom = state.cam.zoom || 1;
  const halfW = w / 2 / zoom + 80;
  const halfH = h / 2 / zoom + 80;
  view = {
    left: state.cam.x - halfW,
    right: state.cam.x + halfW,
    top: state.cam.y - halfH,
    bottom: state.cam.y + halfH,
  };
  labelQueue = [];

  ctx.fillStyle = universe.background;
  ctx.fillRect(0, 0, w, h);
  drawStarsLayer(w, h, state.starsFar, 0.06, '#a5f3fc');
  drawStarsLayer(w, h, state.starsMid, 0.14, '#e0f2fe');
  drawStarsLayer(w, h, state.starsNear, 0.28, '#ffffff');

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-state.cam.x, -state.cam.y);

  if (universe.remote) drawRemoteWorld(universe);
  else drawSolarWorld();
  drawActors();
  flushLabels();

  ctx.restore();
}

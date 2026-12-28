// 主世界渲染：星空、太阳系 / 河外星系、飞船、猎手、声纳波与粒子。
// 河外星系（M31 / M51）共用同一套绘制逻辑，差异全部来自 chapters.js 的 art 配置。
import { $ } from '../ui/dom.js';
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import { TUTORIAL_CALIBRATION_RADIUS } from '../core/rules.js';
import { BODIES, PROBES, GALAXIES, WARP_GATES } from '../data/index.js';

let canvas = null;
let ctx = null;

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

function drawRemoteWorld(universe) {
  const art = universe.art;
  const glow = ctx.createRadialGradient(0, 0, 40, 0, 0, 1280);
  for (const [stop, color] of art.gradient) glow.addColorStop(stop, color);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 1280, 0, Math.PI * 2);
  ctx.fill();

  if (art.bridge) {
    ctx.strokeStyle = art.bridgeStroke;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(220, -140, 480, -260);
    ctx.stroke();
  }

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

  for (const target of universe.targets) {
    const p = getPos(target, state);
    const known = state.discovered.has(target.id);
    const done = state.cleared.has(target.id);

    ctx.fillStyle = known ? target.color : art.unknownColor;
    ctx.beginPath();
    ctx.arc(p.x, p.y, target.radius, 0, Math.PI * 2);
    ctx.fill();

    if (target.isReturnGate) {
      ctx.strokeStyle = 'rgba(45,212,191,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, target.radius + 10 + Math.sin(state.time * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = done ? '#fcd34d' : known ? art.knownTextColor : art.unknownTextColor;
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      done ? `✓ ${target.name}` : known ? target.label || target.name : art.unknownLabel,
      p.x,
      p.y - target.radius - 14
    );
  }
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
    ctx.fillStyle = a.tint;
    ctx.beginPath();
    ctx.arc(Math.cos(a.angle) * a.orbit, Math.sin(a.angle) * a.orbit, a.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const body of BODIES) {
    const p = getPos(body, state);
    const known = state.discovered.has(body.id);
    const done = state.cleared.has(body.id);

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
    ctx.fillStyle = known ? body.color : '#2a394c';
    ctx.beginPath();
    ctx.arc(p.x, p.y, body.radius, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = done ? '#fcd34d' : known ? '#e6f7f4' : '#64748b';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(done ? `✓ ${body.name}` : known ? body.label : '???', p.x, p.y - body.radius - 14);
  }

  for (const probe of PROBES) {
    const p = getPos(probe, state);
    const known = state.discovered.has(probe.id);
    const got = state.modules.has(probe.moduleId);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = got ? '#4ade80' : known ? probe.color : '#475569';
    ctx.fillRect(-5.5, -5.5, 11, 11);
    ctx.restore();
    ctx.fillStyle = got ? '#86efac' : known ? '#c4b5fd' : '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      got ? `★ ${probe.moduleName}` : known ? `◇ ${probe.name}` : `◇ ${probe.codeLabel}`,
      p.x,
      p.y - 14
    );
  }

  WARP_GATES.forEach((gate, idx) => {
    const p = getPos(gate, state);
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
    ctx.fillStyle = known ? '#5eead4' : '#7dd3fc';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`⇶ ${gate.code}`, p.x, p.y - 26);
  });

  GALAXIES.forEach((galaxy, idx) => {
    const p = getPos(galaxy, state);
    const known = state.discovered.has(galaxy.id);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(state.time * 0.12 + idx);
    const gg = ctx.createRadialGradient(0, 0, 4, 0, 0, galaxy.radius * 1.9);
    gg.addColorStop(0, known ? '#fff' : 'rgba(148,163,184,0.6)');
    gg.addColorStop(0.35, known ? galaxy.color : 'rgba(71,85,105,0.35)');
    gg.addColorStop(1, 'transparent');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.ellipse(0, 0, galaxy.radius * 1.9, galaxy.radius * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = known ? '#e9d5ff' : '#64748b';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(known ? `✦ ${galaxy.name}` : `◎ ${galaxy.codeLabel}`, p.x, p.y - galaxy.radius - 12);
  });
}

function drawActors() {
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

  ctx.save();
  ctx.translate(state.ship.x, state.ship.y);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = state.silentMode ? '#334155' : '#e6f7f4';
  ctx.strokeStyle = state.silentMode ? '#38bdf8' : '#2dd4bf';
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

  ctx.fillStyle = universe.background;
  ctx.fillRect(0, 0, w, h);
  drawStarsLayer(w, h, state.starsFar, 0.06, '#a5f3fc');
  drawStarsLayer(w, h, state.starsMid, 0.14, '#e0f2fe');
  drawStarsLayer(w, h, state.starsNear, 0.28, '#ffffff');

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(state.cam.zoom, state.cam.zoom);
  ctx.translate(-state.cam.x, -state.cam.y);

  if (universe.remote) drawRemoteWorld(universe);
  else drawSolarWorld();
  drawActors();

  ctx.restore();
}

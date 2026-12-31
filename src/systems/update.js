// 每帧主循环逻辑：轨道推进、飞船操控、掩护区、猎人、声纳探测与 UI 轻量刷新。
import { $, vibrate, getDefaultZoom, prefersReducedMotion } from '../ui/dom.js';
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import { saveGame } from '../core/save.js';
import { showToast } from '../ui/feedback.js';
import {
  addExposure,
  EXPOSURE_BOOST_RATE,
  EXPOSURE_HIGH_WARN,
  EXPOSURE_HYPER_RATE,
  EXPOSURE_THRUST_RATE,
  JUPITER_STORM_DURATION,
  JUPITER_STORM_PERIOD,
  MERCURY_FLARE_DURATION,
  MERCURY_FLARE_PERIOD,
  SONAR_HIT_PADDING,
  SHIP_THRUST,
  SHIP_BOOST_THRUST,
  SHIP_HYPER_THRUST,
  SHIP_DAMP,
  WARP_CAP_MAX,
  WARP_CAP_DRAIN,
  WARP_CAP_RECHARGE,
  getDecayRate,
  SONAR_WAVE_SPEED,
} from '../core/rules.js';
import {
  AU_UNITS,
  WAYPOINT_CLEAR_RADIUS,
  WAYPOINT_TARGET_CLEAR_RADIUS,
  formatEta,
  getHazardCycle,
  getWaypointDrive,
  getWaypointEta,
  getWaypointPosition,
} from '../core/nav.js';
import { BODIES, PROBES, GALAXIES, WARP_GATES } from '../data/index.js';
import { AudioSys } from './audio.js';
import { revealFogAt } from './fog.js';
import { updateHunter } from './hunter.js';
import { checkTutorialExit, endTutorial } from './progression.js';
import { refreshUI, updateExposureUI } from '../ui/hud.js';
import { openComm } from '../ui/comm.js';

const PLUTO = BODIES.find((body) => body.id === 'pluto');
const JUPITER = BODIES.find((body) => body.id === 'jupiter');
const MERCURY = BODIES.find((body) => body.id === 'mercury');
const SOLAR_ORBIT_GROUPS = [BODIES, PROBES, GALAXIES, WARP_GATES];

let lastWarpCapPct = -1;

function updateWarpCapUi() {
  if (!state.modules.has('warp')) return;
  const pct = Math.round(state.warpCap);
  if (pct === lastWarpCapPct) return;
  lastWarpCapPct = pct;
  $('warpCapFill').style.width = `${pct}%`;
  $('warpCapVal').textContent = `${pct}%`;
}

function advanceOrbits(dt) {
  const universe = getUniverse(state.universe);
  if (universe.remote) {
    for (const target of universe.targets) {
      state.angles[target.id] += target.speed * dt;
    }
    return;
  }
  for (const group of SOLAR_ORBIT_GROUPS) {
    for (const obj of group) {
      state.angles[obj.id] += obj.speed * dt;
    }
  }
  for (const asteroid of state.asteroids) {
    asteroid.angle += asteroid.speed * dt;
  }
}

function applyEnvironmentForces(dt) {
  const universe = getUniverse(state.universe);
  const ship = state.ship;
  if (universe.mechanic === 'gravityWell' && universe.gravityWells) {
    for (const well of universe.gravityWells) {
      const dx = well.x - ship.x;
      const dy = well.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < well.r) {
        const accel = well.pull * (1 - dist / well.r);
        ship.vx += (dx / dist) * accel * dt;
        ship.vy += (dy / dist) * accel * dt;
        break;
      }
    }
  }
  if (universe.mechanic === 'tidalStream' && universe.tidal) {
    const t = universe.tidal;
    const sx = t.to.x - t.from.x;
    const sy = t.to.y - t.from.y;
    const len2 = sx * sx + sy * sy;
    const u = Math.max(0, Math.min(1, ((ship.x - t.from.x) * sx + (ship.y - t.from.y) * sy) / len2));
    const px = t.from.x + sx * u;
    const py = t.from.y + sy * u;
    if (Math.hypot(ship.x - px, ship.y - py) < t.corridor) {
      const len = Math.sqrt(len2);
      const pulse = 0.65 + 0.35 * Math.sin(state.time * 0.5);
      ship.vx += (sx / len) * t.strength * pulse * dt;
      ship.vy += (sy / len) * t.strength * pulse * dt;
    }
  }
}

function updateMovement(dt) {
  let ax = 0;
  let ay = 0;
  if (state.gameState === 'explore' && !state.silentMode) {
    if (state.joystick.active && (state.joystick.dx !== 0 || state.joystick.dy !== 0)) {
      ax = state.joystick.dx;
      ay = state.joystick.dy;
    } else {
      if (state.keys.KeyW || state.keys.ArrowUp) ay -= 1;
      if (state.keys.KeyS || state.keys.ArrowDown) ay += 1;
      if (state.keys.KeyA || state.keys.ArrowLeft) ax -= 1;
      if (state.keys.KeyD || state.keys.ArrowRight) ax += 1;
    }
  }

  const hasWarp = state.modules.has('warp');
  const wantBoost = Boolean(
    (state.keys.ShiftLeft || state.keys.ShiftRight || state.joystick.boost) && !state.silentMode
  );
  const boost = wantBoost && (!hasWarp || state.warpCap > 2);
  const hyper = hasWarp && boost;

  if (ax !== 0 || ay !== 0) {
    state.waypoint = null;
    const len = Math.hypot(ax, ay);
    if (len > 1) {
      ax /= len;
      ay /= len;
    }
  } else if (state.waypoint && state.gameState === 'explore' && !state.silentMode) {
    const targetPos = getWaypointPosition(state.waypoint, state) || state.waypoint;
    // 吸附目标的航点跟随目标轨道位置。
    state.waypoint.x = targetPos.x;
    state.waypoint.y = targetPos.y;
    const arriveRadius = state.waypoint.targetId ? WAYPOINT_TARGET_CLEAR_RADIUS : WAYPOINT_CLEAR_RADIUS;
    const drive = getWaypointDrive({
      dx: targetPos.x - state.ship.x,
      dy: targetPos.y - state.ship.y,
      vx: state.ship.vx,
      vy: state.ship.vy,
      arriveRadius,
    });
    if (drive.done) {
      state.waypoint = null;
      state.ship.vx = 0;
      state.ship.vy = 0;
      showToast('✦ 已抵达航点并自动停稳');
    } else if (drive.ax !== 0 || drive.ay !== 0) {
      ax = drive.ax;
      ay = drive.ay;
    }
  }

  // 河外星系专属环境力：M31 双核引力井牵引 / M51 潮汐流推动（静默漂流时不受外力影响）。
  if (state.gameState === 'explore' && !state.silentMode) {
    applyEnvironmentForces(dt);
  }

  const thrust = hyper ? SHIP_HYPER_THRUST : boost ? SHIP_BOOST_THRUST : SHIP_THRUST;
  if (ax !== 0 || ay !== 0) {
    const ship = state.ship;
    ship.vx += ax * thrust * dt;
    ship.vy += ay * thrust * dt;
    ship.angle = Math.atan2(ay, ax);
    addExposure(
      state,
      (hyper ? EXPOSURE_HYPER_RATE : boost ? EXPOSURE_BOOST_RATE : EXPOSURE_THRUST_RATE) * dt
    );
    if (hyper) state.warpCap = Math.max(0, state.warpCap - WARP_CAP_DRAIN * dt);
    const exhaust = hyper ? 260 : boost ? 140 : 65;
    state.particles.push({
      x: ship.x - Math.cos(ship.angle) * 14,
      y: ship.y - Math.sin(ship.angle) * 14,
      vx: -Math.cos(ship.angle) * exhaust,
      vy: -Math.sin(ship.angle) * exhaust,
      life: hyper ? 0.68 : 0.4,
      max: hyper ? 0.68 : 0.4,
      boost,
      spark: hyper,
    });
  } else {
    // 静默断电完成前只按闲置速率降温——断电不是瞬间生效的零成本隐身。
    // 通信面板内闲置衰减为 0（getDecayRate）：猜错代价不能坐在面板里等掉，静默衰减保留。
    state.warpCap = Math.min(WARP_CAP_MAX, state.warpCap + WARP_CAP_RECHARGE * dt);
    state.exposure = Math.max(0, state.exposure - getDecayRate(state) * dt);
  }
  updateWarpCapUi();

  const damp = Math.pow(state.silentMode ? 0.65 : SHIP_DAMP, dt);
  const ship = state.ship;
  ship.vx *= damp;
  ship.vy *= damp;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  const maxR = getUniverse(state.universe).shipMaxRadius;
  const rShip = Math.hypot(ship.x, ship.y);
  if (rShip > maxR) {
    ship.x = (ship.x / rShip) * maxR;
    ship.y = (ship.y / rShip) * maxR;
  }
  revealFogAt(state.universe, ship.x, ship.y, 230);

  state.activeGate = null;
  if (state.universe === 'solar') {
    for (const gate of WARP_GATES) {
      const gp = getPos(gate, state);
      if (Math.hypot(ship.x - gp.x, ship.y - gp.y) < 75) {
        state.activeGate = gate;
        state.discoveredGates.add(gate.id);
        break;
      }
    }
  }
  $('btnWarpGate').classList.toggle('hidden', !state.activeGate || state.gameState !== 'explore');

  const baseZoom = getDefaultZoom();
  const targetZoom = hyper ? baseZoom * 0.62 : boost ? baseZoom * 0.78 : baseZoom;
  const cam = state.cam;
  const camEase = Math.min(1, dt * 5);
  cam.x += (ship.x + ship.vx * 0.25 - cam.x) * camEase;
  cam.y += (ship.y + ship.vy * 0.25 - cam.y) * camEase;
  cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 3.5);
}

function updateEnvironment() {
  state.jupiterBurstActive = getHazardCycle(state.time, JUPITER_STORM_PERIOD, JUPITER_STORM_DURATION).active;
  state.solarFlareActive = getHazardCycle(state.time, MERCURY_FLARE_PERIOD, MERCURY_FLARE_DURATION).active;
  state.inStorm = false;
  state.coverType = '';
  state.ringNoiseActive = false;

  if (state.universe === 'solar') {
    if (JUPITER && state.jupiterBurstActive) {
      const jp = getPos(JUPITER, state);
      if (Math.hypot(state.ship.x - jp.x, state.ship.y - jp.y) < JUPITER.stormRadius + 35) {
        state.inStorm = true;
        state.coverType = 'storm';
      }
    }
    if (MERCURY && state.solarFlareActive && !state.coverType) {
      const mp = getPos(MERCURY, state);
      if (Math.hypot(state.ship.x - mp.x, state.ship.y - mp.y) < MERCURY.flareRadius + 28) {
        state.inStorm = true;
        state.coverType = 'storm';
      }
    }
    const belt = getUniverse('solar').belt;
    const dSun = Math.hypot(state.ship.x, state.ship.y);
    if (dSun > belt.inner && dSun < belt.outer) {
      state.ringNoiseActive = true;
      state.beltDiscovered = true;
      if (!state.coverType) state.coverType = 'asteroid';
    }
  } else {
    // 河外星系专属掩护区：M31 暗物质晕 / M51 潮汐尘埃带。
    const covers = getUniverse(state.universe).covers || [];
    for (const cover of covers) {
      if (Math.hypot(state.ship.x - cover.x, state.ship.y - cover.y) < cover.r) {
        state.coverType = cover.type;
        break;
      }
    }
  }

  $('coverWarn').classList.toggle('hidden', !state.coverType);
  $('stormWarn').classList.toggle(
    'hidden',
    !state.inStorm && !(state.ringNoiseActive && !state.modules.has('filter'))
  );
}

function updateNavigation(dt) {
  const nav = $('navIndicator');
  if (state.gameState !== 'explore') {
    if (nav) nav.classList.add('hidden');
    return;
  }
  // 指引阶段：始终指向冥王星校准区。
  if (!state.tutorialDone && state.universe === 'solar' && PLUTO) {
    checkTutorialExit(dt);
    const plp = getPos(PLUTO, state);
    const dx = plp.x - state.ship.x;
    const dy = plp.y - state.ship.y;
    nav.classList.remove('hidden');
    $('navDist').textContent = `${(Math.hypot(dx, dy) / AU_UNITS).toFixed(2)} AU`;
    $('navArrow').style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    const hint = $('navHint');
    if (hint) hint.textContent = '指引导航开启中';
    return;
  }
  // 正式探索：有航点才显示方位箭头、距离与 ETA。
  if (!state.waypoint) {
    nav.classList.add('hidden');
    return;
  }
  const pos = getWaypointPosition(state.waypoint, state) || state.waypoint;
  const dx = pos.x - state.ship.x;
  const dy = pos.y - state.ship.y;
  const dist = Math.hypot(dx, dy);
  nav.classList.remove('hidden');
  $('navDist').textContent = `${(dist / AU_UNITS).toFixed(2)} AU`;
  $('navArrow').style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  const hint = $('navHint');
  if (hint) hint.textContent = `航点导航 · ETA ${formatEta(getWaypointEta(dist))}`;
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  if (state.flash) {
    state.flash.life -= dt;
    if (state.flash.life <= 0) state.flash = null;
  }
}

function updateSonarWaves(dt) {
  const targets = getUniverse(state.universe).targets;
  for (let si = state.sonarWaves.length - 1; si >= 0; si--) {
    const wave = state.sonarWaves[si];
    wave.r += SONAR_WAVE_SPEED * dt;
    if (!wave.hit) {
      for (const obj of targets) {
        const tp = getPos(obj, state);
        const hitRange = SONAR_HIT_PADDING + (obj.radius || 14);
        if (Math.abs(Math.hypot(tp.x - wave.x, tp.y - wave.y) - wave.r) < hitRange) {
          wave.hit = true;
          state.discovered.add(obj.id);
          if (obj.id !== 'pluto' && !state.tutorialDone) {
            endTutorial('已接入深空目标，暗影猎手已上线！');
          }
          // 发现反馈：目标处扩散光环 + 粒子爆散（减少动态偏好时只保留光环）。
          state.flash = { x: tp.x, y: tp.y, life: 0.55, max: 0.55, color: obj.color || '#2dd4bf' };
          if (!prefersReducedMotion()) {
            for (let i = 0; i < 14; i++) {
              const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
              const spd = 60 + Math.random() * 110;
              state.particles.push({
                x: tp.x,
                y: tp.y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0.55,
                max: 0.55,
                spark: i % 2 === 0,
              });
            }
          }
          refreshUI();
          AudioSys.beep(obj.freq, 0.14, 0.18, 0, 2800);
          vibrate([30, 40, 30]);
          openComm(obj);
          break;
        }
      }
    }
    if (wave.r >= wave.maxR) state.sonarWaves.splice(si, 1);
  }
}

function updateKeyHoldUi() {
  if (!state.keyDown) return;
  const held = Math.round(performance.now() - state.keyDownAt);
  $('holdFill').style.width = `${Math.min(100, (held / 420) * 100)}%`;
  $('holdFill').style.backgroundColor = held >= 210 ? '#2dd4bf' : '#fcd34d';
  $('holdMs').textContent = `${held}ms`;
}

function updateHighExposureWarning(dt) {
  if (state.exposure < EXPOSURE_HIGH_WARN || state.gameState !== 'explore') return;
  state.dangerWarnCd -= dt;
  if (state.dangerWarnCd <= 0) {
    AudioSys.playEnvMorse('E', 760, 0.03, 0.055);
    state.dangerWarnCd = 1.65;
  }
}

export function update(dt) {
  state.time += dt;
  advanceOrbits(dt);
  if (state.gameState === 'menu' || state.gameState === 'practice') return;

  state.stats.playTime += dt;
  if (state.ship.scanCd > 0) state.ship.scanCd = Math.max(0, state.ship.scanCd - dt);
  if (state.decoyCd > 0) state.decoyCd = Math.max(0, state.decoyCd - dt);
  if (state.silentCd > 0) state.silentCd = Math.max(0, state.silentCd - dt);
  if (state.silentMode && state.silentPowerDown > 0) {
    state.silentPowerDown = Math.max(0, state.silentPowerDown - dt);
    if (state.silentPowerDown <= 0) showToast('☾ 静默断电完成：已屏蔽猎手侦测');
  }
  if (state.decoy) {
    state.decoy.life -= dt;
    if (state.decoy.life <= 0) state.decoy = null;
  }

  updateMovement(dt);
  updateEnvironment();
  updateHunter(dt);
  updateNavigation(dt);
  updateParticles(dt);
  updateSonarWaves(dt);
  updateKeyHoldUi();
  updateHighExposureWarning(dt);
  updateExposureUI();

  // 定期自动存档（探索中每 5 秒一次；关键节点另由各模块显式触发）。
  state.autosaveCd -= dt;
  if (state.autosaveCd <= 0 && state.gameState === 'explore') {
    state.autosaveCd = 5;
    saveGame(state);
  }
}

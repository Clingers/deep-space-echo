// 每帧主循环逻辑：轨道推进、飞船操控、掩护区、猎人、声纳探测与 UI 轻量刷新。
import { $, vibrate, getDefaultZoom } from '../ui/dom.js';
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import {
  addExposure,
  EXPOSURE_BOOST_RATE,
  EXPOSURE_DECAY_IDLE,
  EXPOSURE_DECAY_SILENT,
  EXPOSURE_HIGH_WARN,
  EXPOSURE_HYPER_RATE,
  EXPOSURE_THRUST_RATE,
  SONAR_HIT_PADDING,
  SONAR_WAVE_SPEED,
} from '../core/rules.js';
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
    const dx = state.waypoint.x - state.ship.x;
    const dy = state.waypoint.y - state.ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 24) state.waypoint = null;
    else {
      ax = dx / dist;
      ay = dy / dist;
    }
  }

  const thrust = hyper ? 1260 : boost ? 580 : 320;
  if (ax !== 0 || ay !== 0) {
    const ship = state.ship;
    ship.vx += ax * thrust * dt;
    ship.vy += ay * thrust * dt;
    ship.angle = Math.atan2(ay, ax);
    addExposure(
      state,
      (hyper ? EXPOSURE_HYPER_RATE : boost ? EXPOSURE_BOOST_RATE : EXPOSURE_THRUST_RATE) * dt
    );
    if (hyper) state.warpCap = Math.max(0, state.warpCap - 36 * dt);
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
    state.warpCap = Math.min(100, state.warpCap + 22 * dt);
    state.exposure = Math.max(
      0,
      state.exposure - (state.silentMode ? EXPOSURE_DECAY_SILENT : EXPOSURE_DECAY_IDLE) * dt
    );
  }
  updateWarpCapUi();

  const damp = Math.pow(state.silentMode ? 0.65 : 0.28, dt);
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
  state.jupiterBurstActive = state.time % 9 < 2.5;
  state.solarFlareActive = state.time % 8 < 2.4;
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
  }

  $('coverWarn').classList.toggle('hidden', !state.coverType);
  $('stormWarn').classList.toggle(
    'hidden',
    !state.inStorm && !(state.ringNoiseActive && !state.modules.has('filter'))
  );
}

function updateTutorialNav(dt) {
  if (state.tutorialDone || state.universe !== 'solar' || !PLUTO) return;
  checkTutorialExit(dt);
  const plp = getPos(PLUTO, state);
  const dx = plp.x - state.ship.x;
  const dy = plp.y - state.ship.y;
  $('navDist').textContent = `${(Math.hypot(dx, dy) / 360).toFixed(2)} AU`;
  $('navArrow').style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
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
    AudioSys.playEnvMorse('E', 880, 0.045, 0.055);
    state.dangerWarnCd = 1.65;
  }
}

export function update(dt) {
  state.time += dt;
  advanceOrbits(dt);
  if (state.gameState === 'menu') return;

  if (state.ship.scanCd > 0) state.ship.scanCd = Math.max(0, state.ship.scanCd - dt);
  if (state.decoyCd > 0) state.decoyCd = Math.max(0, state.decoyCd - dt);
  if (state.silentCd > 0) state.silentCd = Math.max(0, state.silentCd - dt);
  if (state.decoy) {
    state.decoy.life -= dt;
    if (state.decoy.life <= 0) state.decoy = null;
  }

  updateMovement(dt);
  updateEnvironment();
  updateHunter(dt);
  updateTutorialNav(dt);
  updateParticles(dt);
  updateSonarWaves(dt);
  updateKeyHoldUi();
  updateHighExposureWarning(dt);
  updateExposureUI();
}

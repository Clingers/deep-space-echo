// 暗影猎手 AI：巡逻、近距目视侦测、扫描波、追踪、诱饵与截断判定。
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import {
  EXPOSURE_HUNT,
  EXPOSURE_WARN,
  HUNTER_CAUTION_FACTOR,
  HUNTER_CATCH_DISTANCE,
  HUNTER_LOCK_TIME,
  HUNTER_PATROL_ANGULAR_SPEED,
  HUNTER_SIGHT_TRACK_FACTOR,
  HUNTER_SWEEP_MAX_RADIUS,
  HUNTER_SWEEP_REVEAL,
  HUNTER_SWEEP_SPEED,
  canHunterSpotShip,
  getHunterHuntSpeed,
  getHunterSightRadius,
  getHunterSweepInterval,
  isShipHiddenFromHunter,
} from '../core/rules.js';
import { AudioSys } from './audio.js';
import { vibrate } from '../ui/dom.js';
import { showToast } from '../ui/feedback.js';
import { triggerEmergencyJump } from './progression.js';

function enterHunt(h, toastText) {
  // 同一帧内巡逻目视与扫描波可能先后命中：只在首次进入追踪时弹提示，避免后者覆盖前者。
  const alreadyHunting = h.state === 'hunt';
  h.state = 'hunt';
  h.targetX = state.ship.x;
  h.targetY = state.ship.y;
  h.huntTimer = HUNTER_LOCK_TIME;
  AudioSys.hunterAlarm(true);
  if (!alreadyHunting) showToast(toastText);
}

export function updateHunter(dt) {
  state.hunterCaution = false;
  if (!state.hunter.active) return;
  const h = state.hunter;
  const universe = getUniverse(state.universe);
  const sightRadius = getHunterSightRadius(state, universe.hunterSightRadius);

  if (h.revealTimer > 0) h.revealTimer = Math.max(0, h.revealTimer - dt);

  h.sweepCd -= dt;
  if (h.sweepCd <= 0) {
    h.sweepCd = getHunterSweepInterval(state);
    h.revealTimer = HUNTER_SWEEP_REVEAL;
    h.sweeps.push({ x: h.x, y: h.y, r: 20, maxR: HUNTER_SWEEP_MAX_RADIUS, checked: false });
    AudioSys.playEnvMorse('D', 240, 0.07, 0.085);
    vibrate([30, 30, 30]);
    showToast('⚠ 猎手扫描波接近 [-··]');
  }

  if (h.state === 'hunt') {
    // 静默或进入掩护区会立即切断锁定（诱饵在场时猎手继续追诱饵）。
    if (!state.decoy && isShipHiddenFromHunter(state)) {
      h.state = 'patrol';
      h.huntTimer = 0;
      showToast('✦ 猎手丢失了你的信号，返回巡逻');
    } else {
      h.huntTimer -= dt;
      // 追踪目标：诱饵优先；否则暴露 ≥45（信号尾随）或猎手仍在 1.2×目视半径内保持目视时，
      // 实时更新飞船位置。被高速甩出目视范围且暴露不足时，猎手只能扑向最后目击点。
      if (state.decoy) {
        h.targetX = state.decoy.x;
        h.targetY = state.decoy.y;
      } else {
        const sightTrackRange = sightRadius * HUNTER_SIGHT_TRACK_FACTOR;
        const gapToShip = Math.hypot(state.ship.x - h.x, state.ship.y - h.y);
        if (state.exposure >= EXPOSURE_HUNT || gapToShip <= sightTrackRange) {
          h.targetX = state.ship.x;
          h.targetY = state.ship.y;
        }
      }
      const dx = h.targetX - h.x;
      const dy = h.targetY - h.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 12) {
        const speed = getHunterHuntSpeed(state);
        h.x += (dx / dist) * speed * dt;
        h.y += (dy / dist) * speed * dt;
      }
      if (h.huntTimer <= 0 || dist < 22) h.state = 'patrol';
      if (!state.decoy && Math.hypot(h.x - state.ship.x, h.y - state.ship.y) < HUNTER_CATCH_DISTANCE) {
        triggerEmergencyJump();
      }
    }
  } else {
    const orbit = universe.hunterOrbit;
    h.orbitAngle += HUNTER_PATROL_ANGULAR_SPEED * dt;
    const ease = Math.min(1, dt * 1.5);
    h.x += (Math.cos(h.orbitAngle) * orbit - h.x) * ease;
    h.y += (Math.sin(h.orbitAngle) * orbit - h.y) * ease;
    // 目视侦测：有效目视半径随暴露值缩放（0 暴露 0.85×，100 暴露 1.15×）。
    if (canHunterSpotShip(state, h, sightRadius)) {
      enterHunt(h, '⚠ 被猎手发现！快静默或躲入掩护区');
    } else if (!state.decoy && !isShipHiddenFromHunter(state)) {
      const gap = Math.hypot(state.ship.x - h.x, state.ship.y - h.y);
      if (gap < sightRadius * HUNTER_CAUTION_FACTOR) state.hunterCaution = true;
    }
  }

  for (let i = h.sweeps.length - 1; i >= 0; i--) {
    const sweep = h.sweeps[i];
    sweep.r += HUNTER_SWEEP_SPEED * dt;
    if (
      !sweep.checked &&
      Math.abs(Math.hypot(state.ship.x - sweep.x, state.ship.y - sweep.y) - sweep.r) < 28
    ) {
      sweep.checked = true;
      if (!isShipHiddenFromHunter(state) && state.exposure >= EXPOSURE_WARN) {
        enterHunt(h, '⚠ 被猎手扫描波锁定！快静默或躲入掩护区');
      } else {
        showToast('✦ 已安全规避猎手扫描波');
      }
    }
    if (sweep.r >= sweep.maxR) h.sweeps.splice(i, 1);
  }
}

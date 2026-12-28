// 暗影猎手 AI：巡逻、扫描波、追踪、诱饵与截断判定。
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import {
  EXPOSURE_HUNT,
  EXPOSURE_WARN,
  HUNTER_CATCH_DISTANCE,
  HUNTER_HUNT_SPEED,
  HUNTER_LOCK_TIME,
  HUNTER_SWEEP_INTERVAL,
  HUNTER_SWEEP_MAX_RADIUS,
  HUNTER_SWEEP_REVEAL,
  HUNTER_SWEEP_SPEED,
} from '../core/rules.js';
import { AudioSys } from './audio.js';
import { vibrate } from '../ui/dom.js';
import { showToast } from '../ui/feedback.js';
import { triggerEmergencyJump } from './progression.js';

export function updateHunter(dt) {
  if (!state.hunter.active) return;
  const h = state.hunter;

  if (h.revealTimer > 0) h.revealTimer = Math.max(0, h.revealTimer - dt);

  h.sweepCd -= dt;
  if (h.sweepCd <= 0) {
    h.sweepCd = HUNTER_SWEEP_INTERVAL;
    h.revealTimer = HUNTER_SWEEP_REVEAL;
    h.sweeps.push({ x: h.x, y: h.y, r: 20, maxR: HUNTER_SWEEP_MAX_RADIUS, checked: false });
    AudioSys.playEnvMorse('D', 220, 0.14, 0.085);
    vibrate([30, 30, 30]);
    showToast('⚠ 猎手扫描波接近 [-··]');
  }

  if (h.state === 'hunt') {
    h.huntTimer -= dt;
    if (state.decoy) {
      h.targetX = state.decoy.x;
      h.targetY = state.decoy.y;
    } else if (state.exposure >= EXPOSURE_HUNT && !state.coverType) {
      h.targetX = state.ship.x;
      h.targetY = state.ship.y;
    }
    const dx = h.targetX - h.x;
    const dy = h.targetY - h.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 12) {
      h.x += (dx / dist) * HUNTER_HUNT_SPEED * dt;
      h.y += (dy / dist) * HUNTER_HUNT_SPEED * dt;
    }
    if (h.huntTimer <= 0 || dist < 22) h.state = 'patrol';
    if (!state.decoy && Math.hypot(h.x - state.ship.x, h.y - state.ship.y) < HUNTER_CATCH_DISTANCE) {
      triggerEmergencyJump();
    }
  } else {
    h.orbitAngle += 0.16 * dt;
    const orbit = getUniverse(state.universe).hunterOrbit;
    const ease = Math.min(1, dt * 1.5);
    h.x += (Math.cos(h.orbitAngle) * orbit - h.x) * ease;
    h.y += (Math.sin(h.orbitAngle) * orbit - h.y) * ease;
  }

  for (let i = h.sweeps.length - 1; i >= 0; i--) {
    const sweep = h.sweeps[i];
    sweep.r += HUNTER_SWEEP_SPEED * dt;
    if (
      !sweep.checked &&
      Math.abs(Math.hypot(state.ship.x - sweep.x, state.ship.y - sweep.y) - sweep.r) < 28
    ) {
      sweep.checked = true;
      if (!state.coverType && state.exposure >= EXPOSURE_WARN) {
        h.state = 'hunt';
        h.targetX = state.ship.x;
        h.targetY = state.ship.y;
        h.huntTimer = HUNTER_LOCK_TIME;
        AudioSys.hunterAlarm(true);
        showToast('⚠ 被猎手扫描波锁定！快静默或躲入掩护区');
      } else {
        showToast('✦ 已安全规避猎手扫描波');
      }
    }
    if (sweep.r >= sweep.maxR) h.sweeps.splice(i, 1);
  }
}

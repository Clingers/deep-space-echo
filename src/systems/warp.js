// 跨星系虫洞跃迁（M31 / M51 / 返回太阳系）与太阳系内星际穿梭门。
import { $, vibrate } from '../ui/dom.js';
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import { WARP_ARRIVAL_DROP, WARP_GATE_EXPOSURE, addExposure, getHunterSweepInterval } from '../core/rules.js';
import { WARP_GATES } from '../data/index.js';
import { AudioSys } from './audio.js';
import { revealFogAt } from './fog.js';
import { addLog, showToast } from '../ui/feedback.js';
import { refreshUI } from '../ui/hud.js';
import { cancelPlayback } from '../ui/morse-playback.js';
import { clearPendingEnding } from '../ui/archive.js';
import { saveGame } from '../core/save.js';
import { resetPracticeUi } from '../ui/practice.js';

let arrivalTimer = null;
let fadeTimer = null;

function clearWarpTimers() {
  clearTimeout(arrivalTimer);
  clearTimeout(fadeTimer);
  arrivalTimer = null;
  fadeTimer = null;
}

export function warpToUniverse(targetUniv) {
  const cfg = getUniverse(targetUniv);
  if (cfg.id !== targetUniv || state.universe === targetUniv) return;

  clearWarpTimers();
  cancelPlayback();
  AudioSys.stopTx();
  // 中止可能仍在进行的通信（破译倒计时 / 自动切分 / 按住电键），避免跃迁后在隐藏面板里继续结算。
  clearTimeout(state.decodeTimer);
  clearTimeout(state.splitTimer);
  state.decodeTimer = null;
  state.splitTimer = null;
  state.activeObj = null;
  state.sessionBlind = false;
  state.keyDown = false;
  $('copperKey').classList.remove('pressed');
  $('commLed').classList.remove('amber');
  clearPendingEnding();
  resetPracticeUi();

  $('archiveModal').classList.add('hidden');
  $('commPanel').classList.add('hidden');
  $('drawer').classList.remove('open');

  const overlay = $('warpOverlay');
  overlay.textContent = cfg.warpOverlayText;
  overlay.classList.add('active');
  AudioSys.sonar();
  AudioSys.hunterAlarm(false);
  vibrate([40, 30, 60]);

  arrivalTimer = setTimeout(() => {
    arrivalTimer = null;
    state.universe = cfg.id;
    state.waypoint = null;
    state.sonarWaves = [];
    state.particles = [];
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.exposure = Math.max(0, state.exposure - WARP_ARRIVAL_DROP);

    const { x, y } = cfg.spawn;
    state.ship.x = x;
    state.ship.y = y;
    state.cam.x = x;
    state.cam.y = y;

    const h = state.hunter;
    h.x = cfg.hunterSpawn.x;
    h.y = cfg.hunterSpawn.y;
    h.orbitAngle = Math.atan2(cfg.hunterSpawn.y, cfg.hunterSpawn.x);
    h.state = 'patrol';
    h.huntTimer = 0;
    h.revealTimer = 0;
    h.sweeps = [];
    state.hunterCaution = false;
    state.stats.warp = (state.stats.warp || 0) + 1;

    if (cfg.remote) {
      h.active = true;
      // 猎手警戒等级会缩短到站后的首次扫描间隔。
      h.sweepCd = Math.min(cfg.arrivalSweepCd, getHunterSweepInterval(state));
      revealFogAt(cfg.id, x, y, 380);
      addLog(cfg.warpLog);
      showToast(cfg.warpToast);
    } else {
      showToast(cfg.warpToast);
    }

    state.gameState = 'explore';
    refreshUI();
    saveGame(state);
  }, 580);

  fadeTimer = setTimeout(() => {
    fadeTimer = null;
    overlay.classList.remove('active');
  }, 1250);
}

export function openGateModal() {
  if (!state.activeGate || state.gameState !== 'explore') return;
  $('gateTitle').textContent = `${state.activeGate.code} · ${state.activeGate.name}`;
  let html = '';
  WARP_GATES.forEach((gate) => {
    if (gate.id === state.activeGate.id) return;
    const known = state.discoveredGates.has(gate.id);
    html +=
      `<button type="button" class="btn gate-btn mono" data-gid="${gate.id}">` +
      `<span>${known ? `⇶ ${gate.name}` : `◎ 未知锚点 · ${gate.code}`}</span>` +
      `<span class="gate-state ${known ? 'is-known' : 'is-blind'}">${known ? '可直达' : '盲跃'}</span></button>`;
  });
  const list = $('gateList');
  list.innerHTML = html;
  list.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = WARP_GATES.find((gate) => gate.id === btn.getAttribute('data-gid'));
      if (target) executeWarp(target);
    });
  });
  $('gateModal').classList.remove('hidden');
}

export function executeWarp(targetGate) {
  $('gateModal').classList.add('hidden');
  const pos = getPos(targetGate, state);
  state.ship.x = pos.x;
  state.ship.y = pos.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.waypoint = null;
  state.discoveredGates.add(targetGate.id);
  // 立即把当前停靠锚点切到目标门，避免在下一帧 updateMovement 之前连按 G 仍按旧锚点列出列表。
  state.activeGate = targetGate;
  $('btnWarpGate').classList.remove('hidden');
  revealFogAt('solar', pos.x, pos.y, 440);
  addExposure(state, WARP_GATE_EXPOSURE);
  AudioSys.sonar();
  AudioSys.beep(720, 0.22, 0.18, 0, 3200);
  vibrate(35);
  showToast(`⇶ 跃迁完成：抵达 ${targetGate.code}`);
}

/** 重新启航时清理跃迁过场与弹窗。 */
export function resetWarpUi() {
  clearWarpTimers();
  $('warpOverlay').classList.remove('active');
  $('gateModal').classList.add('hidden');
}

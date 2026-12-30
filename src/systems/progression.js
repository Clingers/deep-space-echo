// 新手引导退出、校准区检查与猎手截断后的紧急跃迁。
import { $, vibrate } from '../ui/dom.js';
import { state } from '../core/store.js';
import { getUniverse } from '../core/chapters.js';
import { getPos } from '../core/geometry.js';
import {
  HUNTER_JUMP_EXPOSURE,
  TUTORIAL_CALIBRATION_RADIUS,
  TUTORIAL_WARN_RADIUS,
  chooseEmergencyJumpPoint,
  getHunterAlertLevel,
  getHunterSweepInterval,
} from '../core/rules.js';
import { BODIES } from '../data/index.js';
import { AudioSys } from './audio.js';
import { addLog, showToast } from '../ui/feedback.js';
import { applyTreeAssistVisibility, refreshUI, toggleSilentMode } from '../ui/hud.js';
import { updateJoystickVisibility } from '../ui/joystick.js';
import { cancelPlayback } from '../ui/morse-playback.js';

const PLUTO = BODIES.find((body) => body.id === 'pluto');

export function endTutorial(reasonText) {
  if (state.tutorialDone) return;
  state.tutorialDone = true;
  state.hunter.active = true;
  state.hunter.sweepCd = 11;
  if (!state.modules.has('chip')) state.treeVisible = false;
  refreshUI();
  applyTreeAssistVisibility();
  if (reasonText) {
    addLog(reasonText);
    showToast(reasonText);
  }
}

export function checkTutorialExit(dt) {
  if (state.tutorialDone || !PLUTO) return;
  const plutoPos = getPos(PLUTO, state);
  const distToPluto = Math.hypot(state.ship.x - plutoPos.x, state.ship.y - plutoPos.y);
  const distToSun = Math.hypot(state.ship.x, state.ship.y);
  if (state.edgeWarnCd > 0) state.edgeWarnCd -= dt;
  if (distToPluto > TUTORIAL_WARN_RADIUS && distToPluto <= TUTORIAL_CALIBRATION_RADIUS) {
    $('hudTip').textContent = '⚠ 正在离开校准区，猎手雷达即将上线';
    $('hudTip').style.color = '#fcd34d';
    if (state.edgeWarnCd <= 0) {
      showToast('正在离开校准区，猎手即将上线');
      state.edgeWarnCd = 3.5;
    }
  }
  if (distToPluto > TUTORIAL_CALIBRATION_RADIUS || distToSun < PLUTO.orbit - 120) {
    endTutorial('已离开校准区，暗影猎手已上线！');
    $('hudTip').style.color = '#9fc6c2';
  }
}

/**
 * 被猎手截断：强制跃迁逃生、暴露值回落并进入静默漂流。
 * 截断不是无代价的：曲率电容清空、猎手警戒升级（扫描间隔缩短、追踪速度提高）。
 */
export function triggerEmergencyJump() {
  cancelPlayback();
  AudioSys.stopTx();
  AudioSys.hunterAlarm(true);
  vibrate([80, 40, 80]);

  clearTimeout(state.decodeTimer);
  clearTimeout(state.splitTimer);
  state.decodeTimer = null;
  state.keyDown = false;
  $('copperKey').classList.remove('pressed');
  $('commLed').classList.remove('amber');

  $('commPanel').classList.add('hidden');
  state.activeObj = null;
  state.sessionBlind = false;
  state.gameState = 'explore';
  state.interceptCount += 1;
  const alertLevel = getHunterAlertLevel(state);
  state.exposure = HUNTER_JUMP_EXPOSURE;
  state.warpCap = 0;
  state.hunterCaution = false;

  const cfg = getUniverse(state.universe);
  // 猎手回到出生点重新巡逻并清空扫描波：不会继续贴脸追着刚跃迁的飞船。
  const h = state.hunter;
  h.x = cfg.hunterSpawn.x;
  h.y = cfg.hunterSpawn.y;
  h.orbitAngle = Math.atan2(cfg.hunterSpawn.y, cfg.hunterSpawn.x);
  h.state = 'patrol';
  h.huntTimer = 0;
  h.revealTimer = 0;
  h.sweeps = [];
  h.sweepCd = getHunterSweepInterval(state);

  // 落点：在紧急跃迁圆周上选离猎手出生点最远的候选角，保证不落在猎手巡逻轨道目视范围内。
  const jump = chooseEmergencyJumpPoint(state.ship, cfg.hunterSpawn, cfg.emergencyJumpRadius);
  state.ship.x = jump.x;
  state.ship.y = jump.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.waypoint = null;
  state.activeGate = null;
  toggleSilentMode(true, { forced: true });
  updateJoystickVisibility();
  const msg = `⚠ 遭猎手截断！已紧急跃迁逃生并强制静默（曲率电容清空 · 猎手警戒 Lv.${alertLevel}）`;
  addLog(msg);
  showToast(msg);
}

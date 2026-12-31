// 游戏生命周期：启动、重新启航、主循环与声纳触发。
import { $, vibrate, getDefaultZoom, isMobileView } from './ui/dom.js';
import { state } from './core/store.js';
import { resetGameState } from './core/state.js';
import { addExposure, getScanRadius } from './core/rules.js';
import { AudioSys } from './systems/audio.js';
import { revealFogAt, resetFog } from './systems/fog.js';
import { update } from './systems/update.js';
import { drawWorld } from './systems/render-world.js';
import { drawMinimap } from './systems/render-minimap.js';
import { drawScope } from './ui/scope.js';
import { resetWarpUi } from './systems/warp.js';
import { resetArchiveUi } from './ui/archive.js';
import { refreshUI, resetHudUiState, toggleSilentMode, updateExposureUI } from './ui/hud.js';
import { resetCommUiState } from './ui/comm.js';
import { updateJoystickVisibility } from './ui/joystick.js';
import { cancelPlayback } from './ui/morse-playback.js';
import { showToast } from './ui/feedback.js';
import { resetPracticeUi } from './ui/practice.js';
import { applySaveToState, clearSave, readSave } from './core/save.js';
import { getUniverse } from './core/chapters.js';

/** 三层视差星空（与太阳系 / 星系背景无关，只生成一次）。 */
export function buildStarfield() {
  state.starsFar = [];
  state.starsMid = [];
  state.starsNear = [];
  for (let i = 0; i < 160; i++) {
    state.starsFar.push({
      x: (Math.random() - 0.5) * 3200,
      y: (Math.random() - 0.5) * 2000,
      r: 0.7 + Math.random() * 1.1,
      a: 0.25 + Math.random() * 0.45,
    });
  }
  for (let i = 0; i < 100; i++) {
    state.starsMid.push({
      x: (Math.random() - 0.5) * 3200,
      y: (Math.random() - 0.5) * 2000,
      r: 1.0 + Math.random() * 1.3,
      a: 0.3 + Math.random() * 0.45,
    });
  }
  for (let i = 0; i < 65; i++) {
    state.starsNear.push({
      x: (Math.random() - 0.5) * 3200,
      y: (Math.random() - 0.5) * 2000,
      r: 1.3 + Math.random() * 1.6,
      a: 0.35 + Math.random() * 0.5,
    });
  }
}

export function triggerSonar() {
  if (state.gameState !== 'explore' || state.ship.scanCd > 0) return;
  if (state.silentMode) toggleSilentMode(false);
  const maxR = getScanRadius(state);
  state.ship.scanCd = state.ship.scanMax;
  state.sonarWaves.push({ x: state.ship.x, y: state.ship.y, r: 12, maxR, hit: false });
  revealFogAt(state.universe, state.ship.x, state.ship.y, maxR * 1.08);
  addExposure(state, state.modules.has('antenna') ? 13 : 18);
  state.stats.sonar = (state.stats.sonar || 0) + 1;
  vibrate(18);
  AudioSys.sonar();
}

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTs) / 1000));
  state.lastTs = now;
  update(dt);
  drawWorld();
  drawMinimap();
  if (!$('commPanel').classList.contains('hidden')) drawScope();
  state.rafId = requestAnimationFrame(loop);
}

function launchLoop() {
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.lastTs = performance.now();
  state.rafId = requestAnimationFrame(loop);
}

export function startGame() {
  $('startOverlay').style.display = 'none';
  state.gameState = 'explore';
  state.keys = {};
  state.autosaveCd = 5;
  clearSave();
  updateJoystickVisibility();
  showToast(isMobileView() ? '拖动摇杆靠近信标 · 点击声纳扫描' : '指引阶段：按空格扫描面前的未知信标');
  AudioSys.ensure();
  AudioSys.startAmbient();
  launchLoop();
}

/**
 * 读取本地存档继续航行：恢复进度 / 统计 / 成就 / 模块，飞船回到当前星系出生点，
 * 并重绘星空与迷雾（不恢复任何危险瞬态，如猎手位置或暴露值）。
 */
export function continueGame() {
  const data = readSave();
  if (!data) {
    showToast('未找到可读取的本地存档');
    return false;
  }
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = null;
  cancelPlayback();
  AudioSys.stopTx();
  clearTimeout(state.decodeTimer);
  clearTimeout(state.splitTimer);
  resetWarpUi();
  resetPracticeUi();

  applySaveToState(state, data);
  buildStarfield();
  resetFog();
  const cfg = getUniverse(state.universe);
  if (cfg.remote) {
    revealFogAt(cfg.id, state.ship.x, state.ship.y, getScanRadius(state));
  }
  resetArchiveUi();
  resetHudUiState();
  resetCommUiState();

  $('startOverlay').style.display = 'none';
  refreshUI();
  updateExposureUI();
  updateJoystickVisibility();
  showToast(`⇶ 已读取本地存档：${cfg.remote ? cfg.hud.mode : '太阳系'} · 继续航行`);
  AudioSys.ensure();
  AudioSys.startAmbient();
  launchLoop();
  return true;
}

/**
 * 重新启航：整份状态由 createInitialState 重建，并同步重置所有浮层 / 按钮 / 缓存的界面瞬态。
 * 这样新增状态字段时无需再维护一份手工重置清单。本地存档同时清空。
 */
export function restartGame() {
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = null;
  cancelPlayback();
  AudioSys.stopTx();
  clearTimeout(state.decodeTimer);
  clearTimeout(state.splitTimer);
  resetWarpUi();
  resetPracticeUi();
  clearSave();

  resetGameState(state, { zoom: getDefaultZoom() });
  // resetGameState 会把星空数组清空，这里重新生成三层视差星空（与首次启动一致）。
  buildStarfield();
  resetFog();
  resetArchiveUi();
  resetHudUiState();
  resetCommUiState();

  $('startOverlay').style.display = 'none';
  state.gameState = 'explore';
  state.autosaveCd = 5;
  refreshUI();
  updateExposureUI();
  updateJoystickVisibility();
  showToast('已重新启航，回到冥王星校准区');

  launchLoop();
}

// 应用入口：捕获全局错误 → 初始化画布 / 状态显示 → 绑定输入 →（开发模式）暴露调试钩子。
import './styles/index.css';
import { $ } from './ui/dom.js';
import { state } from './core/store.js';
import { findObject } from './data/index.js';
import { getPos } from './core/geometry.js';
import { buildStarfield, continueGame, restartGame, startGame, triggerSonar } from './game.js';
import { AudioSys } from './systems/audio.js';
import { hasSave, readSettings, saveGame } from './core/save.js';
import { initWorldRenderer, resizeWorldCanvas, drawWorld } from './systems/render-world.js';
import { initMinimapRenderer, drawMinimap } from './systems/render-minimap.js';
import { initScopeRenderer } from './ui/scope.js';
import { resetFog, revealFogAt } from './systems/fog.js';
import { bindInput } from './systems/input.js';
import { warpToUniverse } from './systems/warp.js';
import { openArchiveCard } from './ui/archive.js';
import { openComm } from './ui/comm.js';
import { refreshUI } from './ui/hud.js';
import { cancelPlayback, playObjectLoop, renderTree } from './ui/morse-playback.js';
import { getScanRadius } from './core/rules.js';

function reportError(text) {
  const el = $('errorStatus');
  if (!el) return;
  el.textContent = text;
  el.style.display = 'block';
}

window.addEventListener('error', (event) => {
  reportError(`ERR L${event.lineno || '?'}: ${String(event.message || 'Unknown error')}`);
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason && event.reason.message ? event.reason.message : String(event.reason);
  reportError(`ERR: ${reason}`);
});

function teleport(x, y) {
  state.ship.x = x;
  state.ship.y = y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.cam.x = x;
  state.cam.y = y;
  state.waypoint = null;
}

/** 仅开发 / 测试环境可用：E2E 用它在不修改生产代码的前提下直达深层章节场景。 */
function setupDevHook() {
  if (!import.meta.env.DEV) return;
  window.__game = {
    state,
    actions: {
      start: startGame,
      continue: continueGame,
      restart: restartGame,
      sonar: triggerSonar,
      warpToUniverse,
      openArchiveCard,
      openComm,
      openCommById(id) {
        const obj = findObject(id);
        if (!obj) return false;
        openComm(obj);
        return true;
      },
      refreshUI,
      // 以目标坐标为中心生成一圈声纳波（教学阶段用来验证“扫描到非冥王星目标”的退出分支）。
      spawnSonarAt(id) {
        const obj = findObject(id);
        if (!obj || state.gameState !== 'explore') return false;
        const pos = getPos(obj, state);
        state.sonarWaves.push({ x: pos.x, y: pos.y, r: 12, maxR: getScanRadius(state), hit: false });
        return true;
      },
      revealFogFor(id) {
        const obj = findObject(id);
        if (!obj) return false;
        const pos = getPos(obj, state);
        revealFogAt(state.universe, pos.x, pos.y, getScanRadius(state));
        return true;
      },
      teleport,
      teleportTo(id) {
        const obj = findObject(id);
        if (!obj) return false;
        const pos = getPos(obj, state);
        teleport(pos.x, pos.y);
        return true;
      },
    },
  };
}

/** 把本地保存的音量 / 静音设置同步到音频引擎与界面。 */
export function applySettingsToAudio() {
  const s = readSettings();
  state.settings = { ...state.settings, ...s };
  AudioSys.setVolume(state.settings.volume);
  AudioSys.setMuted(state.settings.muted);
  const muteBtn = $('btnMute');
  if (muteBtn) muteBtn.textContent = '音效: ' + (state.settings.muted ? '关' : '开');
  const range = $('volumeRange');
  if (range) range.value = String(Math.round(state.settings.volume * 100));
  const val = $('volumeVal');
  if (val) val.textContent = `${Math.round(state.settings.volume * 100)}%`;
}

/** 页面切到后台时暂停音频与电码播放，回到前台恢复（避免后台持续发声）。 */
function bindVisibilityAudio() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (state.gameState === 'explore' || state.gameState === 'decode' || state.gameState === 'reply') {
        saveGame(state);
      }
      cancelPlayback();
      AudioSys.pauseForBackground();
    } else {
      AudioSys.resumeFromBackground();
      if (state.activeObj && state.gameState === 'decode') playObjectLoop(state.activeObj);
    }
  });
}

function boot() {
  initWorldRenderer();
  initMinimapRenderer();
  initScopeRenderer();
  resizeWorldCanvas();
  buildStarfield();
  resetFog();
  renderTree('', false);
  applySettingsToAudio();
  refreshUI();
  drawWorld();
  drawMinimap();
  bindInput();
  setupDevHook();
  bindVisibilityAudio();
  // 有本地存档时在标题页显示「继续上次航行」。
  if (hasSave()) $('btnContinue')?.classList.remove('hidden');
}

boot();

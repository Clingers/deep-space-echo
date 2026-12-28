// 应用入口：捕获全局错误 → 初始化画布 / 状态显示 → 绑定输入 →（开发模式）暴露调试钩子。
import './styles/index.css';
import { $ } from './ui/dom.js';
import { state } from './core/store.js';
import { findObject } from './data/index.js';
import { getPos } from './core/geometry.js';
import { buildStarfield, restartGame, startGame, triggerSonar } from './game.js';
import { initWorldRenderer, resizeWorldCanvas, drawWorld } from './systems/render-world.js';
import { initMinimapRenderer, drawMinimap } from './systems/render-minimap.js';
import { initScopeRenderer } from './ui/scope.js';
import { resetFog, revealFogAt } from './systems/fog.js';
import { bindInput } from './systems/input.js';
import { warpToUniverse } from './systems/warp.js';
import { openArchiveCard } from './ui/archive.js';
import { openComm } from './ui/comm.js';
import { refreshUI } from './ui/hud.js';
import { renderTree } from './ui/morse-playback.js';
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
        revealFogAt(state.universe, pos.x, pos.y, 420);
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

function boot() {
  initWorldRenderer();
  initMinimapRenderer();
  initScopeRenderer();
  resizeWorldCanvas();
  buildStarfield();
  resetFog();
  renderTree('', false);
  refreshUI();
  drawWorld();
  drawMinimap();
  bindInput();
  setupDevHook();
}

boot();

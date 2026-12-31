// 顶层输入绑定：按钮、画布航点、小地图、虚拟摇杆、铜制电键与键盘。
// 所有入口只调用各模块导出的动作，不在这里堆放玩法逻辑。
import { $, vibrate } from '../ui/dom.js';
import { state } from '../core/store.js';
import { MINI_SIZE, getUniverse } from '../core/chapters.js';
import { canUseAssist } from '../core/rules.js';
import { MINIMAP_HIT_TOLERANCE_PX, getMinimapSnapCandidates, pickMinimapTarget } from '../core/nav.js';
import { showToast } from '../ui/feedback.js';
import { AudioSys } from './audio.js';
import { continueGame, startGame, restartGame, triggerSonar } from '../game.js';
import { writeSettings } from '../core/save.js';
import { deployDecoy, refreshUI, syncCommPanelBounds, toggleSilentMode } from '../ui/hud.js';
import {
  clearPracticeInput,
  closePractice,
  inputPracticeSymbol,
  openPractice,
  practiceKeyDown,
  practiceKeyUp,
  replayPracticeDemo,
  setPracticeLevel,
  setPracticeMode,
  skipPractice,
} from '../ui/practice.js';
import {
  autoFillTx,
  backspaceTx,
  checkDecode,
  clearTx,
  closeComm,
  fillTx,
  replayCommSignal,
  submitTx,
  toggleBlindMode,
  txDown,
  txUp,
} from '../ui/comm.js';
import { closeArchiveCard, openDrawer } from '../ui/archive.js';
import { openGateModal, warpToUniverse } from './warp.js';
import { resetJoystick, updateJoystickFromPoint, updateJoystickVisibility } from '../ui/joystick.js';
import { resizeWorldCanvas } from './render-world.js';

function on(id, event, handler, options) {
  const el = $(id);
  if (el) el.addEventListener(event, handler, options);
}

function toggleTreeAssist() {
  if (!canUseAssist(state)) return;
  state.treeVisible = !state.treeVisible;
  $('treeBox').classList.toggle('hidden', !state.treeVisible);
  $('btnToggleTree').textContent = state.treeVisible ? '隐藏辅助' : '显示二叉树';
}

function togglePinAt(wx, wy) {
  for (let i = 0; i < state.mapPins.length; i++) {
    if (Math.hypot(state.mapPins[i].x - wx, state.mapPins[i].y - wy) < 200) {
      state.mapPins.splice(i, 1);
      vibrate(20);
      showToast('已移除星图标记');
      return;
    }
  }
  if (state.mapPins.length >= 6) state.mapPins.shift();
  state.mapPins.push({ x: wx, y: wy });
  vibrate(25);
  showToast('已添加星图标记');
}

export function bindInput() {
  const miniCanvas = $('minimapCanvas');
  const joyWrap = $('joystickWrap');
  const canvas = $('gameCanvas');

  // ---- 按钮 ----
  on('btnStart', 'click', startGame);
  on('btnContinue', 'click', continueGame);
  on('btnSonar', 'click', triggerSonar);
  on('btnSilent', 'click', () => toggleSilentMode());
  on('btnCommSilent', 'click', () => toggleSilentMode());
  on('btnDecoy', 'click', deployDecoy);
  on('btnWarpGate', 'click', openGateModal);
  on('btnCloseGate', 'click', () => $('gateModal').classList.add('hidden'));
  on('btnSwitchUniverse', 'click', () => warpToUniverse('solar'));
  on('btnEnterM31FromCard', 'click', () => warpToUniverse('m31'));
  on('btnEnterM51FromCard', 'click', () => warpToUniverse('m51'));
  on('btnMute', 'click', () => {
    const muted = AudioSys.toggleMute();
    state.settings.muted = muted;
    $('btnMute').textContent = '音效: ' + (muted ? '关' : '开');
    writeSettings(state.settings);
  });
  on('volumeRange', 'input', (e) => {
    const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    state.settings.volume = pct / 100;
    AudioSys.setVolume(state.settings.volume);
    const val = $('volumeVal');
    if (val) val.textContent = `${pct}%`;
    writeSettings(state.settings);
  });
  on('btnDrawer', 'click', openDrawer);
  on('btnCloseDrawer', 'click', () => $('drawer').classList.remove('open'));
  on('btnKeepExplore', 'click', () => $('endingModal').classList.add('hidden'));
  on('btnRestart', 'click', restartGame);
  on('btnCloseArchive', 'click', closeArchiveCard);
  on('btnCloseComm', 'click', closeComm);

  // ---- 莫尔斯练习模式 ----
  on('btnPractice', 'click', openPractice);
  on('btnPracticeHud', 'click', openPractice);
  on('btnDrawerPractice', 'click', openPractice);
  on('btnClosePractice', 'click', closePractice);
  document.querySelectorAll('.practice-tab').forEach((tab) => {
    tab.addEventListener('click', () => setPracticeMode(tab.getAttribute('data-mode') || 'copy'));
  });
  on('practiceLevel', 'change', (e) => setPracticeLevel(e.target.value));
  on('btnPracticeReplay', 'click', replayPracticeDemo);
  on('btnPracticeSkip', 'click', skipPractice);
  on('btnPracticeDot', 'click', () => inputPracticeSymbol('.'));
  on('btnPracticeDash', 'click', () => inputPracticeSymbol('-'));
  on('btnPracticeClear', 'click', clearPracticeInput);
  on('practiceKey', 'pointerdown', (e) => {
    e.preventDefault();
    practiceKeyDown();
  });
  on('practiceKey', 'contextmenu', (e) => e.preventDefault());

  // ---- 通信面板：破译 ----
  on('btnBlindMode', 'click', () => toggleBlindMode());
  on('btnToggleTree', 'click', toggleTreeAssist);
  on('btnReplay', 'click', () => replayCommSignal());
  on('btnQuickDecode', 'click', () => {
    if (state.activeObj) checkDecode(state.activeObj.rx, { assist: true });
  });
  on('btnManualDecode', 'click', () => checkDecode($('manualDecodeInput').value));
  on('manualDecodeInput', 'keydown', (e) => {
    if (e.key === 'Enter') checkDecode($('manualDecodeInput').value);
  });

  // ---- 通信面板：发报 ----
  on('btnAutoFillTx', 'click', () => autoFillTx());
  on('btnFillHere', 'click', () => fillTx('HERE'));
  on('btnFillOff', 'click', () => fillTx('OFF'));
  on('btnSendTx', 'click', submitTx);
  on('btnBackTx', 'click', backspaceTx);
  on('btnClearTx', 'click', clearTx);
  on('copperKey', 'pointerdown', (e) => {
    e.preventDefault();
    txDown();
  });
  on('copperKey', 'contextmenu', (e) => e.preventDefault());

  window.addEventListener('pointerup', () => {
    if (state.gameState === 'practice') practiceKeyUp();
    if (state.keyDown) txUp();
  });
  window.addEventListener('pointercancel', () => {
    if (state.gameState === 'practice') practiceKeyUp();
    if (state.keyDown) txUp();
    resetJoystick();
  });

  // ---- 移动端虚拟摇杆 ----
  joyWrap.addEventListener('pointerdown', (e) => {
    if (state.gameState !== 'explore') return;
    e.preventDefault();
    if (state.silentMode) toggleSilentMode(false);
    state.joystick.active = true;
    state.joystick.pointerId = e.pointerId;
    if (joyWrap.setPointerCapture) {
      try {
        joyWrap.setPointerCapture(e.pointerId);
      } catch {
        /* 某些浏览器不支持捕获，忽略 */
      }
    }
    updateJoystickFromPoint(e.clientX, e.clientY);
  });
  joyWrap.addEventListener('pointermove', (e) => {
    if (!state.joystick.active || e.pointerId !== state.joystick.pointerId) return;
    e.preventDefault();
    updateJoystickFromPoint(e.clientX, e.clientY);
  });
  joyWrap.addEventListener('pointerup', (e) => {
    if (e.pointerId === state.joystick.pointerId) resetJoystick();
  });
  joyWrap.addEventListener('pointercancel', (e) => {
    if (e.pointerId === state.joystick.pointerId) resetJoystick();
  });

  // ---- 点击主画布设置航点 ----
  canvas.addEventListener('pointerdown', (e) => {
    if (state.gameState !== 'explore') return;
    if (state.silentMode) toggleSilentMode(false);
    state.waypoint = {
      x: (e.clientX - window.innerWidth / 2) / state.cam.zoom + state.cam.x,
      y: (e.clientY - window.innerHeight / 2) / state.cam.zoom + state.cam.y,
    };
  });

  // ---- 小地图：左键航点 / 长按与右键标记 ----
  let miniLongTimer = null;
  let miniLongTriggered = false;

  function getMiniWorldCoords(e) {
    const rect = miniCanvas.getBoundingClientRect();
    const mapRadius = getUniverse(state.universe).mapRadius;
    const scale = MINI_SIZE / (mapRadius * 2);
    return {
      x: ((e.clientX - rect.left) * (MINI_SIZE / rect.width) - MINI_SIZE / 2) / scale,
      y: ((e.clientY - rect.top) * (MINI_SIZE / rect.height) - MINI_SIZE / 2) / scale,
    };
  }

  miniCanvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || state.gameState !== 'explore') return;
    miniLongTriggered = false;
    const coords = getMiniWorldCoords(e);
    clearTimeout(miniLongTimer);
    miniLongTimer = setTimeout(() => {
      miniLongTriggered = true;
      togglePinAt(coords.x, coords.y);
    }, 420);
  });
  miniCanvas.addEventListener('pointerup', (e) => {
    clearTimeout(miniLongTimer);
    if (miniLongTriggered || e.button === 2 || state.gameState !== 'explore') return;
    if (state.silentMode) toggleSilentMode(false);
    const coords = getMiniWorldCoords(e);
    const universe = getUniverse(state.universe);
    // 优先吸附到已发现目标（8 个小地图像素内最近者）；否则设为自由航点。
    const hit = pickMinimapTarget(
      coords.x,
      coords.y,
      getMinimapSnapCandidates(state, universe),
      universe.mapRadius,
      { size: MINI_SIZE, tolerancePx: MINIMAP_HIT_TOLERANCE_PX }
    );
    if (hit) {
      state.waypoint = { x: hit.x, y: hit.y, targetId: hit.id };
      showToast(`◇ 已设为航点：${hit.name}`);
    } else {
      state.waypoint = { x: coords.x, y: coords.y, targetId: null };
      showToast('已设置自动导航航点');
    }
  });
  miniCanvas.addEventListener('pointercancel', () => clearTimeout(miniLongTimer));
  miniCanvas.addEventListener('pointerleave', () => clearTimeout(miniLongTimer));
  miniCanvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (state.gameState !== 'explore') return;
    const coords = getMiniWorldCoords(e);
    togglePinAt(coords.x, coords.y);
  });

  // ---- 键盘 ----
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    // 练习模式：空格 = 按住练习电键，Esc = 返回；不写入游戏按键状态，也不触发声纳 / 发报。
    if (state.gameState === 'practice') {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) practiceKeyDown();
      } else if (e.code === 'Escape' && !e.repeat) {
        closePractice();
      }
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    state.keys[e.code] = true;
    // 破译 / 发报面板打开时也允许 Q 静默：猎手巡逻经过时玩家必须能第一时间隐蔽。
    if (e.code === 'KeyQ' && state.gameState !== 'menu' && !e.repeat) {
      toggleSilentMode();
    } else if (e.code === 'KeyE' && state.gameState === 'explore' && !e.repeat) {
      deployDecoy();
    } else if (e.code === 'KeyG' && state.gameState === 'explore' && !e.repeat && state.activeGate) {
      openGateModal();
    } else if (e.code === 'Space') {
      if (state.gameState === 'reply') {
        e.preventDefault();
        if (!e.repeat) txDown();
      } else if (state.gameState === 'explore') {
        e.preventDefault();
        triggerSonar();
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && state.gameState === 'practice') {
      e.preventDefault();
      practiceKeyUp();
      return;
    }
    state.keys[e.code] = false;
    if (e.code === 'Space' && state.keyDown) {
      e.preventDefault();
      txUp();
    }
  });

  // 失焦时释放按键与电键，避免切走窗口后飞船一直漂移或电键卡在按下状态。
  window.addEventListener('blur', () => {
    state.keys = {};
    resetJoystick();
    if (state.gameState === 'practice') practiceKeyUp();
    if (state.keyDown) txUp();
  });

  window.addEventListener('resize', () => {
    resizeWorldCanvas();
    updateJoystickVisibility();
    if (!$('commPanel').classList.contains('hidden')) refreshUI();
    else syncCommPanelBounds();
  });
}

// 左上角 HUD、暴露值条、静默 / 诱饵按钮与通信面板的辅助显隐。
import { $, isMobileView, vibrate } from './dom.js';
import { state } from '../core/store.js';
import { getHudConfig, getProgress, getGalaxyProgress } from '../core/chapters.js';
import { getExposureLevel, canUseTreeAssist } from '../core/rules.js';
import { showToast } from './feedback.js';
import { AudioSys } from '../systems/audio.js';
import { updateJoystickVisibility } from './joystick.js';

/**
 * 让通信面板避开左上 HUD 与左下模块/导航栏。
 * 纯 CSS 兜底值已不重叠；这里按实际渲染高度再精确校正一次（HUD 换行、字体缩放时仍安全）。
 */
export function syncCommPanelBounds() {
  const panel = $('commPanel');
  const hud = $('hudLeft');
  if (!panel || !hud) return;
  // 竖屏与横屏手机使用各自的 CSS 贴边布局，这里不写内联变量。
  if (window.innerWidth <= 640 || window.innerHeight <= 500) {
    panel.style.removeProperty('--comm-top');
    panel.style.removeProperty('--comm-bottom');
    return;
  }
  const hudRect = hud.getBoundingClientRect();
  const stack = $('bottomLeftStack');
  const stackRect = stack ? stack.getBoundingClientRect() : null;
  let bottomClearance = 96;
  if (stackRect && stackRect.height > 0 && stackRect.top > 0) {
    bottomClearance = Math.max(bottomClearance, Math.ceil(window.innerHeight - stackRect.top + 8));
  }
  panel.style.setProperty('--comm-top', `${Math.max(120, Math.ceil(hudRect.bottom + 8))}px`);
  panel.style.setProperty('--comm-bottom', `${bottomClearance}px`);
}

/** 整块刷新 HUD 文案 / 徽章 / 按钮显隐（非每帧调用，只在状态切换时调用）。 */
export function refreshUI() {
  const progress = getProgress(state);
  const galaxy = getGalaxyProgress(state);
  $('hudProgress').textContent = `${progress.label} ${progress.done}/${progress.total}`;
  $('hudProbe').textContent = `模块 ${state.modules.size}/4`;
  $('hudGalaxy').textContent = `星系 ${galaxy.done}/${galaxy.total}`;

  // 仅在河外星系显示「返回太阳系」
  $('btnSwitchUniverse').classList.toggle('hidden', state.universe === 'solar');
  $('btnSwitchUniverse').textContent = '✦ 返回太阳系';

  const hud = getHudConfig(state.universe, {
    tutorialDone: state.tutorialDone,
    mobile: isMobileView(),
  });
  $('hudMode').textContent = hud.mode;
  $('hudMode').className = hud.modeClass;
  $('hudTargetName').textContent = hud.targetName;
  $('hudTip').textContent = hud.tip;
  $('hudTip').style.color = '';
  $('navIndicator').classList.toggle('hidden', !hud.showNav);
  $('hudHunterState').classList.toggle('hidden', !hud.showHunter);

  $('modAntenna').classList.toggle('active', state.modules.has('antenna'));
  $('modFilter').classList.toggle('active', state.modules.has('filter'));
  $('modChip').classList.toggle('active', state.modules.has('chip'));
  $('modWarp').classList.toggle('active', state.modules.has('warp'));
  $('warpCapWrap').classList.toggle('hidden', !state.modules.has('warp'));
  $('btnDecoy').classList.toggle('hidden', !state.modules.has('filter'));
  updateJoystickVisibility();
  syncCommPanelBounds();
}

// 诱饵按钮的文案只在冷却秒数变化时写 DOM，避免每帧重建 innerHTML。
let decoyButtonKey = '';

/** 每帧刷新暴露值条、猎手状态与诱饵冷却（轻量 DOM 写入）。 */
export function updateExposureUI() {
  const val = Math.round(state.exposure);
  $('expVal').textContent = val + '%';
  $('expFill').style.width = val + '%';
  const level = getExposureLevel(val);
  $('expFill').style.backgroundColor = level.color;
  $('expStatusText').textContent = state.silentMode ? '(静默冷却)' : level.label;
  $('expStatusText').style.color = state.silentMode ? '#38bdf8' : level.color;

  const hTag = $('hudHunterState');
  if (state.hunter.active) {
    if (state.hunter.state === 'hunt') {
      hTag.textContent = '猎手追踪中!';
      hTag.className = 'tag tag-red mono';
    } else {
      hTag.textContent = `猎手巡逻 (${Math.ceil(state.hunter.sweepCd)}s)`;
      hTag.className = 'tag tag-muted mono';
    }
  }
  $('vignette').classList.toggle('danger', state.hunter.state === 'hunt');
  $('hunterWarn').classList.toggle('hidden', state.hunter.state !== 'hunt');

  const cd = Math.ceil(state.decoyCd);
  const key = cd > 0 ? `cd:${cd}` : 'ready';
  if (key !== decoyButtonKey) {
    decoyButtonKey = key;
    const btn = $('btnDecoy');
    if (cd > 0) {
      btn.textContent = `◈ ${cd}s`;
      btn.disabled = true;
    } else {
      btn.innerHTML = '◈ 诱饵<span class="kb-hint"> (E)</span>';
      btn.disabled = false;
    }
  }
}

export function toggleSilentMode(forceVal) {
  state.silentMode = typeof forceVal === 'boolean' ? forceVal : !state.silentMode;
  const btn = $('btnSilent');
  if (state.silentMode) {
    state.waypoint = null;
    btn.classList.add('btn-silent-on');
    btn.innerHTML = '☾ 静默中<span class="kb-hint"> (Q解除)</span>';
    showToast('已进入静默漂流：暴露值快速降温');
  } else {
    btn.classList.remove('btn-silent-on');
    btn.innerHTML = '☾ 静默<span class="kb-hint"> (Q)</span>';
  }
}

export function deployDecoy() {
  if (!state.modules.has('filter') || state.decoyCd > 0 || state.gameState !== 'explore') return;
  state.decoy = { x: state.ship.x, y: state.ship.y, life: 12 };
  state.decoyCd = 18;
  vibrate(25);
  AudioSys.beep(780, 0.16, 0.18, 0, 2600);
  if (state.hunter.active) {
    state.hunter.state = 'hunt';
    state.hunter.targetX = state.decoy.x;
    state.hunter.targetY = state.decoy.y;
    state.hunter.huntTimer = 9;
  }
  showToast('◈ 已抛射假信标！猎手正转向诱饵坐标');
}

/** 通信面板里的莫尔斯二叉树辅助与"快捷填入"按钮的显隐规则。 */
export function applyTreeAssistVisibility() {
  const allowed = canUseTreeAssist(state);
  if (!allowed || state.blindMode) {
    state.treeVisible = false;
    $('treeBox').classList.add('hidden');
    $('treeLockedHint').classList.toggle('hidden', state.blindMode || allowed);
    $('btnToggleTree').classList.add('hidden');
    $('btnQuickDecode').classList.toggle('hidden', !allowed || state.blindMode);
    $('btnAutoFillTx').classList.add('hidden');
  } else {
    $('treeLockedHint').classList.add('hidden');
    $('btnToggleTree').classList.remove('hidden');
    $('treeBox').classList.toggle('hidden', !state.treeVisible);
    $('btnToggleTree').textContent = state.treeVisible ? '隐藏辅助' : '显示二叉树';
    $('btnQuickDecode').classList.remove('hidden');
    if (state.activeObj && !state.activeObj.isEnding) $('btnAutoFillTx').classList.remove('hidden');
  }
}

/** 重新启航时清空 HUD 的瞬态显示与按钮缓存（状态本身由 resetGameState 负责）。 */
export function resetHudUiState() {
  decoyButtonKey = '';
  const decoy = $('btnDecoy');
  decoy.disabled = false;
  decoy.innerHTML = '◈ 诱饵<span class="kb-hint"> (E)</span>';
  const hunterTag = $('hudHunterState');
  hunterTag.textContent = '猎手潜伏';
  hunterTag.className = 'tag tag-muted mono';
  toggleSilentMode(false);
  $('vignette').classList.remove('danger');
  $('hunterWarn').classList.add('hidden');
  $('coverWarn').classList.add('hidden');
  $('stormWarn').classList.add('hidden');
  $('hudTip').style.color = '';
  const warpFill = $('warpCapFill');
  const warpVal = $('warpCapVal');
  if (warpFill) warpFill.style.width = '100%';
  if (warpVal) warpVal.textContent = '100%';
}

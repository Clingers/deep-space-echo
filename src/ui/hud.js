// 左上角 HUD、暴露值条、静默 / 诱饵按钮与通信面板的辅助显隐。
import { $, isMobileView, vibrate } from './dom.js';
import { state } from '../core/store.js';
import { getHudConfig, getProgress, getGalaxyProgress } from '../core/chapters.js';
import {
  MODULE_TOTAL,
  canUseAssist,
  canUseTreeAssist,
  getExposureLevel,
  getHunterAlertLevel,
  getSilentCooldown,
  getSilentPowerDown,
} from '../core/rules.js';
import { evaluateAchievements } from '../core/achievements.js';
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
  $('hudProbe').textContent = `模块 ${state.modules.size}/${MODULE_TOTAL}`;
  $('hudGalaxy').textContent = `星系 ${galaxy.done}/${galaxy.total}`;
  evaluateAchievements(state);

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
  $('modPhase').classList.toggle('active', state.modules.has('phase'));
  $('warpCapWrap').classList.toggle('hidden', !state.modules.has('warp'));
  $('btnDecoy').classList.toggle('hidden', !state.modules.has('filter'));
  updateJoystickVisibility();
  syncCommPanelBounds();
}

// 诱饵 / 静默按钮的文案只在冷却秒数或状态变化时写 DOM，避免每帧重建 innerHTML。
let decoyButtonKey = '';
let silentButtonKey = '';

/**
 * 同步静默按钮（右下角底栏 + 通信面板头部）：静默断电中 / 静默中 / 冷却倒计时（禁用） / 可用。
 * 两个入口共用同一份状态与文案缓存，手机玩家在通信面板内也能直接静默。
 */
export function syncSilentButton() {
  const btn = $('btnSilent');
  const commBtn = $('btnCommSilent');
  if (!btn) return;
  const cd = Math.ceil(state.silentCd);
  const powerDown = state.silentMode && state.silentPowerDown > 0;
  const pdKey = powerDown ? Math.ceil(state.silentPowerDown * 10) / 10 : 0;
  const key = state.silentMode ? `silent:${pdKey}` : cd > 0 ? `cd:${cd}` : 'ready';
  if (key === silentButtonKey) return;
  silentButtonKey = key;

  let mainHtml;
  let commText;
  let commDisabled;
  if (powerDown) {
    mainHtml = `☾ 断电 ${pdKey.toFixed(1)}s<span class="kb-hint"> (Q取消)</span>`;
    commText = `☾ 断电 ${pdKey.toFixed(1)}s`;
    commDisabled = false;
  } else if (state.silentMode) {
    mainHtml = '☾ 静默中<span class="kb-hint"> (Q解除)</span>';
    commText = '☾ 静默中';
    commDisabled = false;
  } else if (cd > 0) {
    mainHtml = `☾ 冷却 ${cd}s`;
    commText = `☾ 冷却 ${cd}s`;
    commDisabled = true;
  } else {
    mainHtml = '☾ 静默<span class="kb-hint"> (Q)</span>';
    commText = '☾ 静默';
    commDisabled = false;
  }
  btn.classList.toggle('btn-silent-on', state.silentMode);
  btn.disabled = !state.silentMode && cd > 0;
  btn.innerHTML = mainHtml;
  if (commBtn) {
    commBtn.classList.toggle('btn-silent-on', state.silentMode);
    commBtn.disabled = commDisabled;
    commBtn.textContent = commText;
  }
}

let commThreatKey = '';

/** 通信面板头部的威胁信息：当前暴露值 + 猎手状态 / 倒计时。 */
export function syncCommThreat() {
  const el = $('commThreat');
  if (!el) return;
  const val = Math.round(state.exposure);
  const h = state.hunter;
  let text;
  let cls = 'comm-threat mono';
  if (!h.active) {
    text = `暴露 ${val}% · 猎手未上线`;
  } else if (h.state === 'hunt') {
    text = `⚠ 猎手追踪中 ${Math.max(0, h.huntTimer).toFixed(1)}s · 暴露 ${val}%`;
    cls += ' is-danger';
  } else {
    const alertLv = getHunterAlertLevel(state);
    text =
      `暴露 ${val}% · 猎手巡逻 ${Math.ceil(Math.max(0, h.sweepCd))}s` +
      (alertLv > 0 ? ` · 警戒Lv.${alertLv}` : '') +
      (state.hunterCaution ? ' · 正在逼近' : '');
    if (state.hunterCaution) cls += ' is-caution';
  }
  if (text === commThreatKey) return;
  commThreatKey = text;
  el.textContent = text;
  el.className = cls;
}

/** 同步 HUD 上的盲听常驻开关（只影响下一个信号，不改变已打开信号的模式）。 */
export function syncBlindButton() {
  const btn = $('btnBlindMode');
  if (!btn) return;
  btn.textContent = '🎧 盲听: ' + (state.blindMode ? '开' : '关');
  btn.classList.toggle('btn-blind-on', state.blindMode);
  btn.title = state.blindMode
    ? '盲听已开启：下一个信号将隐藏明文与选项，只能手动输入；成功清零暴露并获黄金印章'
    : '开启后，下一个信号将隐藏明文与选项，只能手动输入；盲听成功清零暴露并获黄金印章';
}

/** 每帧刷新暴露值条、猎手状态与诱饵冷却（轻量 DOM 写入）。 */
export function updateExposureUI() {
  const val = Math.round(state.exposure);
  $('expVal').textContent = val + '%';
  $('expFill').style.width = val + '%';
  const level = getExposureLevel(val);
  $('expFill').style.backgroundColor = level.color;
  const poweringDown = state.silentMode && state.silentPowerDown > 0;
  $('expStatusText').textContent = poweringDown ? '(断电中)' : state.silentMode ? '(静默冷却)' : level.label;
  $('expStatusText').style.color = poweringDown ? '#fcd34d' : state.silentMode ? '#38bdf8' : level.color;

  const hTag = $('hudHunterState');
  if (state.hunter.active) {
    if (state.hunter.state === 'hunt') {
      hTag.textContent = '猎手追踪中!';
      hTag.className = 'tag tag-red mono';
    } else {
      const alertLv = getHunterAlertLevel(state);
      hTag.textContent =
        `猎手巡逻 (${Math.ceil(state.hunter.sweepCd)}s)` + (alertLv > 0 ? ` · 警戒Lv.${alertLv}` : '');
      hTag.className = 'tag tag-muted mono';
    }
  }
  syncSilentButton();
  syncCommThreat();
  const hunting = state.hunter.active && state.hunter.state === 'hunt';
  const caution = state.hunter.active && !hunting && Boolean(state.hunterCaution);
  $('vignette').classList.toggle('danger', hunting);
  $('vignette').classList.toggle('caution', caution);
  $('hunterWarn').classList.toggle('hidden', !hunting);
  $('hunterNearWarn').classList.toggle('hidden', !caution);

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

/**
 * 切换静默模式。进入静默需要先经历传感器断电（SILENT_POWER_DOWN 秒，期间仍可能被目视 / 扫描波锁定，
 * 且只按闲置速率降温）；解除静默会进入冷却（SILENT_COOLDOWN 秒），期间无法再次静默。
 * 第五模块「潮汐谐振器」会把断电从 1.0 秒缩短到 0.4 秒、冷却从 6 秒缩短到 3 秒。
 * 猎手截断 / 盲听奖励等强制静默传 { forced: true } 跳过断电与冷却（但之后解除仍会重新进入冷却）。
 * 返回切换后的 silentMode。
 */
export function toggleSilentMode(forceVal, { forced = false } = {}) {
  const want = typeof forceVal === 'boolean' ? forceVal : !state.silentMode;
  if (want === state.silentMode) {
    syncSilentButton();
    return state.silentMode;
  }
  if (want) {
    if (!forced && state.silentCd > 0) {
      showToast(`☾ 传感器冷却中：还需 ${Math.ceil(state.silentCd)} 秒才能再次静默`);
      syncSilentButton();
      return false;
    }
    state.silentMode = true;
    state.waypoint = null;
    state.stats.silent = (state.stats.silent || 0) + 1;
    if (forced) {
      state.silentPowerDown = 0;
      showToast('已进入强制静默：暴露值快速降温');
    } else {
      state.silentPowerDown = getSilentPowerDown(state);
      showToast(`已启动静默：传感器断电 ${state.silentPowerDown.toFixed(1)} 秒（断电完成前仍可能被侦测）`);
    }
  } else {
    const cooldown = getSilentCooldown(state);
    state.silentMode = false;
    state.silentPowerDown = 0;
    state.silentCd = cooldown;
    showToast(`已解除静默：传感器冷却 ${cooldown} 秒`);
  }
  syncSilentButton();
  return state.silentMode;
}

export function deployDecoy() {
  if (!state.modules.has('filter') || state.decoyCd > 0 || state.gameState !== 'explore') return;
  state.decoy = { x: state.ship.x, y: state.ship.y, life: 12 };
  state.decoyCd = 18;
  state.stats.decoy = (state.stats.decoy || 0) + 1;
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

/**
 * 通信面板里的辅助（二叉树 / 快捷破译 / 快捷填入）显隐规则：
 * 需要树辅助权限（教学阶段或已回收芯片），且当前信号不是盲听锁定。
 * 盲听锁定期间隐藏全部辅助、不显示「需要芯片」提示（由盲听徽标说明原因）。
 */
export function applyTreeAssistVisibility() {
  const allowed = canUseAssist(state);
  if (!allowed) {
    $('treeBox').classList.add('hidden');
    $('treeLockedHint').classList.toggle('hidden', state.sessionBlind || canUseTreeAssist(state));
    $('btnToggleTree').classList.add('hidden');
    $('btnQuickDecode').classList.add('hidden');
    $('btnAutoFillTx').classList.add('hidden');
  } else {
    $('treeLockedHint').classList.add('hidden');
    $('btnToggleTree').classList.remove('hidden');
    $('treeBox').classList.toggle('hidden', !state.treeVisible);
    $('btnToggleTree').textContent = state.treeVisible ? '隐藏辅助' : '显示二叉树';
    $('btnQuickDecode').classList.remove('hidden');
    const showAutofill = Boolean(state.activeObj && !state.activeObj.isEnding && state.gameState === 'reply');
    $('btnAutoFillTx').classList.toggle('hidden', !showAutofill);
  }
}

/** 重新启航时清空 HUD 的瞬态显示与按钮缓存（状态本身由 resetGameState 负责）。 */
export function resetHudUiState() {
  decoyButtonKey = '';
  silentButtonKey = '';
  commThreatKey = '';
  const decoy = $('btnDecoy');
  decoy.disabled = false;
  decoy.innerHTML = '◈ 诱饵<span class="kb-hint"> (E)</span>';
  const hunterTag = $('hudHunterState');
  hunterTag.textContent = '猎手潜伏';
  hunterTag.className = 'tag tag-muted mono';
  toggleSilentMode(false);
  $('vignette').classList.remove('danger', 'caution');
  $('hunterWarn').classList.add('hidden');
  $('hunterNearWarn').classList.add('hidden');
  $('coverWarn').classList.add('hidden');
  $('stormWarn').classList.add('hidden');
  $('hudTip').style.color = '';
  syncSilentButton();
  const warpFill = $('warpCapFill');
  const warpVal = $('warpCapVal');
  if (warpFill) warpFill.style.width = '100%';
  if (warpVal) warpVal.textContent = '100%';
}

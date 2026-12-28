// 通信面板：听音破译、盲听、电键发报与回复结算。
import { $, vibrate } from './dom.js';
import { state } from '../core/store.js';
import { MORSE_MAP, decodeMorse, encodeWord, prettyMorse } from '../core/morse.js';
import {
  addExposure,
  applyDecodeSuccess,
  applyReplySuccess,
  canUseTreeAssist,
  getEndingCopy,
  isDecodeAccepted,
  isReplyAccepted,
  normalizeAnswer,
} from '../core/rules.js';
import { AudioSys } from '../systems/audio.js';
import { addLog, showToast } from './feedback.js';
import { applyTreeAssistVisibility, refreshUI, syncCommPanelBounds, toggleSilentMode } from './hud.js';
import { updateJoystickVisibility } from './joystick.js';
import { cancelPlayback, playObjectLoop, renderTree } from './morse-playback.js';
import { openArchiveCard } from './archive.js';
import { endTutorial } from '../systems/progression.js';

function setMessage(id, text, color) {
  const el = $(id);
  if (!el) return;
  el.style.color = color;
  el.textContent = text;
}

function renderRxStrip(obj) {
  const strip = $('rxMorseStrip');
  if (!obj || !strip) return;
  if (state.blindMode) {
    strip.classList.add('blind-hidden-box');
    strip.textContent = '🎧 盲听模式已开启 · 请纯靠听觉辨认';
  } else {
    strip.classList.remove('blind-hidden-box');
    strip.innerHTML = obj.rx
      .split('')
      .map(
        (ch) =>
          `<span class="rx-char">${obj.masked && ch === 'O' ? '[?]' : prettyMorse(MORSE_MAP[ch] || '')}</span>`
      )
      .join('');
  }
}

export function toggleBlindMode(forceVal) {
  state.blindMode = typeof forceVal === 'boolean' ? forceVal : !state.blindMode;
  const btn = $('btnBlindMode');
  btn.textContent = '🎧 盲听: ' + (state.blindMode ? '开' : '关');
  btn.classList.toggle('btn-blind-on', state.blindMode);
  applyTreeAssistVisibility();
  if (state.activeObj && state.gameState === 'decode') renderRxStrip(state.activeObj);
}

export function openComm(obj) {
  clearTimeout(state.decodeTimer);
  state.decodeTimer = null;
  state.activeObj = obj;
  state.gameState = 'decode';
  updateJoystickVisibility();
  $('commPanel').classList.remove('hidden');
  $('phaseDecode').classList.remove('hidden');
  $('phaseReply').classList.add('hidden');
  $('commLed').classList.remove('amber');
  $('copperKey').classList.remove('pressed');
  $('commTitle').textContent = obj.isGalaxy
    ? `河外星系 · ${obj.name}`
    : obj.isProbe
      ? `探测器 · ${obj.name}`
      : obj.label || obj.name;
  $('commMeta').textContent = `载波 ${obj.freq}Hz · ${obj.wpm} WPM`;
  $('commStory').textContent = obj.story;
  setMessage('decodeMsg', '', '');
  setMessage('replyMsg', '', '');
  $('manualDecodeInput').value = '';
  applyTreeAssistVisibility();
  if (obj.masked) {
    $('maskedHint').textContent = `残缺遗言提示：${obj.masked}`;
    $('maskedHint').classList.remove('hidden');
  } else {
    $('maskedHint').classList.add('hidden');
  }
  renderRxStrip(obj);
  $('choiceGrid').innerHTML = obj.choices
    .map((word) => `<button type="button" class="btn mono choice-btn" data-w="${word}">${word}</button>`)
    .join('');
  $('choiceGrid')
    .querySelectorAll('button')
    .forEach((btn) => {
      btn.addEventListener('click', () => checkDecode(btn.getAttribute('data-w')));
    });
  syncCommPanelBounds();
  playObjectLoop(obj);
}

export function checkDecode(raw) {
  const obj = state.activeObj;
  if (!obj) return;
  const answer = isDecodeAccepted(obj, raw);
  if (answer) {
    AudioSys.chord();
    vibrate([20, 30, 20]);
    const blindReward = applyDecodeSuccess(state, obj, answer);
    if (blindReward) {
      toggleSilentMode(true);
      showToast('★ 盲听破译成功！暴露值清零，收藏卡获黄金印章');
    }
    setMessage('decodeMsg', `✓ 破译成功：「${answer}」`, '#2dd4bf');
    clearTimeout(state.decodeTimer);
    state.decodeTimer = setTimeout(() => {
      state.decodeTimer = null;
      if (state.gameState === 'decode' && state.activeObj === obj) openReply(obj);
    }, 260);
  } else {
    vibrate(40);
    setMessage('decodeMsg', `× 「${normalizeAnswer(raw)}」不匹配，请仔细听辨节奏`, '#fcd34d');
  }
}

export function openReply(obj) {
  clearTimeout(state.decodeTimer);
  state.decodeTimer = null;
  cancelPlayback();
  state.gameState = 'reply';
  $('phaseDecode').classList.add('hidden');
  $('phaseReply').classList.remove('hidden');
  $('txTargetWord').textContent = obj.txDisplay;
  $('txTargetMorse').textContent = obj.txAccepted
    .map((word) => `${word}: ${prettyMorse(encodeWord(word))}`)
    .join(' | ');
  setMessage('replyMsg', '', '');
  clearTx();
  $('endingRow').classList.toggle('hidden', !obj.isEnding);
  // 与旧版一致：进入发报阶段后不再受盲听状态限制，只要二叉树辅助可用就提供快捷填入。
  $('btnAutoFillTx').classList.toggle('hidden', Boolean(obj.isEnding) || !canUseTreeAssist(state));
  syncCommPanelBounds();
}

export function updateTxUI() {
  const full = state.txLetters.concat(state.txCurr ? [state.txCurr] : []).join(' ');
  $('txBuffer').textContent = full ? prettyMorse(full) : '_';
  $('txDecoded').textContent = decodeMorse(full) || '---';
  if (state.gameState === 'reply' && canUseTreeAssist(state) && !state.blindMode) {
    renderTree(state.txCurr, false);
  }
}

export function clearTx() {
  clearTimeout(state.splitTimer);
  state.splitTimer = null;
  state.txCurr = '';
  state.txLetters = [];
  $('holdFill').style.width = '0%';
  $('holdFill').style.backgroundColor = '';
  $('holdMs').textContent = '0ms';
  updateTxUI();
}

function commitTxLetter() {
  if (state.txCurr) {
    state.txLetters.push(state.txCurr);
    state.txCurr = '';
    updateTxUI();
  }
}

export function fillTx(word) {
  clearTx();
  state.txLetters = String(word || '')
    .toUpperCase()
    .split('')
    .map((ch) => MORSE_MAP[ch] || '')
    .filter(Boolean);
  updateTxUI();
}

export function backspaceTx() {
  if (state.txCurr) state.txCurr = state.txCurr.slice(0, -1);
  else state.txLetters.pop();
  updateTxUI();
}

export function txDown() {
  if (state.gameState !== 'reply' || state.keyDown) return;
  state.keyDown = true;
  state.keyDownAt = performance.now();
  clearTimeout(state.splitTimer);
  state.splitTimer = null;
  if (state.silentMode) toggleSilentMode(false);
  addExposure(state, 6);
  vibrate(14);
  $('copperKey').classList.add('pressed');
  $('commLed').classList.add('amber');
  const panel = $('commPanel');
  panel.classList.remove('panel-shake');
  void panel.offsetWidth;
  panel.classList.add('panel-shake');
  state.signalPulse = 1;
  for (let i = 0; i < 8; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 45 + Math.random() * 95;
    state.particles.push({
      x: state.ship.x,
      y: state.ship.y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 0.45,
      max: 0.45,
      spark: true,
    });
  }
  AudioSys.startTx(state.activeObj ? state.activeObj.freq + 60 : 620);
}

export function txUp() {
  if (!state.keyDown) return;
  state.keyDown = false;
  const ms = Math.round(performance.now() - state.keyDownAt);
  $('copperKey').classList.remove('pressed');
  $('commLed').classList.remove('amber');
  state.signalPulse = 0;
  AudioSys.stopTx();
  state.txCurr += ms >= 210 ? '-' : '.';
  $('holdFill').style.width = '0%';
  $('holdFill').style.backgroundColor = '';
  $('holdMs').textContent = `${ms}ms`;
  updateTxUI();
  clearTimeout(state.splitTimer);
  state.splitTimer = setTimeout(commitTxLetter, 720);
}

export function submitTx() {
  const obj = state.activeObj;
  if (!obj) return;
  commitTxLetter();
  const decoded = decodeMorse(state.txLetters.join(' '));
  if (!decoded) {
    setMessage('replyMsg', '请先敲击电键输入信号', '#fcd34d');
    return;
  }
  addExposure(state, 10);
  if (!isReplyAccepted(obj, decoded)) {
    vibrate(40);
    setMessage('replyMsg', `当前识别为「${decoded}」，目标为 ${obj.txDisplay}`, '#fcd34d');
    return;
  }

  AudioSys.chord();
  vibrate([25, 30, 40]);
  const events = applyReplySuccess(state, obj);
  addLog(`已破译并回复【${obj.name}】→ ${decoded}`);

  if (events.tutorialFinished) {
    endTutorial('指引完成！暗影猎手已上线，请注意控制暴露值');
  }
  if (events.moduleGained) {
    showToast(`★ 获得模块：【${obj.moduleName}】 ${obj.moduleDesc}`);
    addLog(`回收模块：【${obj.moduleName}】`);
  }
  if (events.chapterUnlocked === 'm31') {
    showToast('✦ 已解锁第二章：可跃迁进入仙女座星系 (M31)');
  } else if (events.chapterUnlocked === 'm51') {
    showToast('✦ 已解锁第三章：可跃迁进入涡状星系 (M51)');
  }
  if (events.exposureCleared) {
    showToast('✦ 暗物质港湾掩护：信号暴露值已清零');
  }
  if (events.isReturnGate) {
    addLog('★ 达成跨星系成就：成功建立与太阳系的双向返航信标！');
  }

  refreshUI();
  $('commPanel').classList.add('hidden');
  state.gameState = 'explore';
  updateJoystickVisibility();

  const showEnding = obj.isEnding
    ? () => {
        const copy = getEndingCopy(decoded);
        $('endIcon').textContent = copy.icon;
        $('endTitle').textContent = copy.title;
        $('endStory').textContent = copy.story;
        $('endingModal').classList.remove('hidden');
      }
    : null;
  openArchiveCard(obj, showEnding);
}

/** 点击「返回航行」：中止播放与发报，收起通信面板。 */
export function closeComm() {
  cancelPlayback();
  AudioSys.stopTx();
  clearTimeout(state.decodeTimer);
  clearTimeout(state.splitTimer);
  state.decodeTimer = null;
  state.splitTimer = null;
  state.keyDown = false;
  state.activeObj = null;
  $('copperKey').classList.remove('pressed');
  $('commLed').classList.remove('amber');
  $('commPanel').classList.add('hidden');
  state.gameState = 'explore';
  updateJoystickVisibility();
}

/** 重新启航时把通信面板恢复到初始外观（在 resetGameState 之后调用）。 */
export function resetCommUiState() {
  cancelPlayback();
  clearTimeout(state.splitTimer);
  clearTimeout(state.decodeTimer);
  state.splitTimer = null;
  state.decodeTimer = null;
  state.keyDown = false;
  state.txCurr = '';
  state.txLetters = [];
  state.activeObj = null;
  state.treeVisible = true;

  $('commPanel').classList.add('hidden');
  $('phaseDecode').classList.remove('hidden');
  $('phaseReply').classList.add('hidden');
  $('endingRow').classList.add('hidden');
  $('maskedHint').classList.add('hidden');
  $('choiceGrid').innerHTML = '';
  $('rxMorseStrip').classList.remove('blind-hidden-box');
  $('rxMorseStrip').textContent = '';
  $('manualDecodeInput').value = '';
  $('commTitle').textContent = '天体';
  $('commMeta').textContent = '载波 520Hz';
  $('commStory').textContent = '';
  $('txTargetWord').textContent = 'E';
  $('txTargetMorse').textContent = '·';
  $('txBuffer').textContent = '_';
  $('txDecoded').textContent = '---';
  $('holdFill').style.width = '0%';
  $('holdFill').style.backgroundColor = '';
  $('holdMs').textContent = '0ms';
  $('copperKey').classList.remove('pressed');
  $('commLed').classList.remove('amber', 'cyan');
  setMessage('decodeMsg', '', '');
  setMessage('replyMsg', '', '');
  $('btnAutoFillTx').classList.add('hidden');

  toggleBlindMode(false);
  clearTx();
  updateJoystickVisibility();
}

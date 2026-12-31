// 通信面板：听音破译、盲听、电键发报与回复结算。
import { $, vibrate } from './dom.js';
import { state } from '../core/store.js';
import { MORSE_MAP, decodeMorse, encodeWord, prettyMorse } from '../core/morse.js';
import {
  DECODE_ASSIST_EXPOSURE,
  DECODE_NEWCOMER_PROTECT_CLEARED,
  TX_SUBMIT_EXPOSURE,
  addExposure,
  applyDecodeFailure,
  applyDecodeSuccess,
  applyReplySuccess,
  canAccessEnding,
  canUseAssist,
  getAutofillExposure,
  getDecodeFailExposure,
  getEndingCopy,
  isDecodeAccepted,
  isReplyAccepted,
  isSignalNoisy,
  normalizeAnswer,
  shuffleChoices,
} from '../core/rules.js';
import { evaluateAchievements } from '../core/achievements.js';
import { saveGame } from '../core/save.js';
import { buildVoyageSummary } from '../core/summary.js';
import { AudioSys } from '../systems/audio.js';
import { addLog, showToast } from './feedback.js';
import {
  applyTreeAssistVisibility,
  refreshUI,
  syncBlindButton,
  syncCommPanelBounds,
  syncCommThreat,
  toggleSilentMode,
} from './hud.js';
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

/**
 * 同步破译答题门：听完一遍信号前选项 / 手动输入 / 快捷破译全部禁用；
 * 猜错锁定后选项全锁（手动输入保留）；信号干扰期答题区锁定、须重播一遍，
 * 快捷破译仍可用作付费逃生口。已猜错的选项词保持禁用。
 */
function syncDecodeGate() {
  const session = state.decodeSession;
  const canAnswer = session.listened && !session.interference;
  $('choiceGrid')
    .querySelectorAll('button')
    .forEach((btn) => {
      btn.disabled =
        !canAnswer || session.choicesLocked || session.wrongWords.includes(btn.getAttribute('data-w'));
    });
  $('manualDecodeInput').disabled = !canAnswer;
  $('btnManualDecode').disabled = !canAnswer;
  $('btnQuickDecode').disabled = !(session.listened || session.interference);
  if (!state.sessionBlind) {
    $('choiceHint').textContent = session.interference
      ? '信号干扰中：完整重播一遍后可再作答（快捷破译仍可用）'
      : session.listened
        ? '可作答：选项仅作低难度辅助，不获得盲听印章；正式探索中选错会增加暴露值'
        : '信号接收中…听完一遍后可作答（选项不获得盲听印章）';
  }
}

/** 一遍信号播完：解锁答题并解除信号干扰（令牌已在播放层校验，这里再核对对象）。 */
function handlePlaybackComplete(obj) {
  const session = state.decodeSession;
  if (state.gameState !== 'decode' || !state.activeObj || state.activeObj.id !== obj.id) return;
  if (session.objId !== obj.id) return;
  if (session.listened && !session.interference) return;
  session.listened = true;
  session.interference = false;
  syncDecodeGate();
}

/** 重播当前信号（保留播完解锁回调；重播不重置已解锁状态）。 */
export function replayCommSignal() {
  const obj = state.activeObj;
  if (obj) playObjectLoop(obj, { onFirstComplete: () => handlePlaybackComplete(obj) });
}

/** 清空当前破译会话（猜错记录已单独持久化在 decodeAttempts，不受影响）。 */
function resetDecodeSession() {
  state.decodeSession = {
    objId: null,
    listened: false,
    attempts: 0,
    choicesLocked: false,
    interference: false,
    wrongWords: [],
  };
}

/** 把当前对象的猜错记录写入内存表，关面板重开不清零。 */
function persistDecodeAttempts() {
  const session = state.decodeSession;
  if (!session.objId) return;
  state.decodeAttempts[session.objId] = {
    attempts: session.attempts,
    choicesLocked: session.choicesLocked,
    wrongWords: [...session.wrongWords],
  };
}

export function renderRxStrip(obj) {
  const strip = $('rxMorseStrip');
  if (!obj || !strip) return;
  if (state.sessionBlind) {
    strip.classList.add('blind-hidden-box');
    strip.textContent = '🎧 盲听锁定 · 请纯靠听觉辨认';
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

/**
 * HUD 上的盲听常驻开关：只决定「下一个信号」是否盲听锁定。
 * 已经打开的信号在 openComm 时已锁定模式，切换开关不会改变当前信号，也不能事后补拿盲听印章。
 */
export function toggleBlindMode(forceVal) {
  const want = typeof forceVal === 'boolean' ? forceVal : !state.blindMode;
  if (want === state.blindMode) {
    syncBlindButton();
    return;
  }
  state.blindMode = want;
  syncBlindButton();
  const sessionOpen = Boolean(
    state.activeObj && (state.gameState === 'decode' || state.gameState === 'reply')
  );
  if (sessionOpen) {
    showToast(
      want
        ? '🎧 盲听只对下一个信号生效（当前信号已锁定模式）'
        : '盲听已关闭，只对下一个信号生效（当前信号保持锁定模式）'
    );
  } else if (want) {
    showToast('🎧 已开启盲听：下一个信号仅手动输入，破译成功清零暴露并获黄金印章');
  }
}

/** 通信面板内的噪声干扰提示（金星硫酸云 / 磁暴 / 小行星带，未装滤波模块时显示）。 */
function updateCommNoiseWarn(obj) {
  const warn = $('commNoiseWarn');
  if (!warn) return;
  if (isSignalNoisy(state, obj)) {
    warn.textContent = obj.hasThickClouds
      ? '⚠ 金星浓密硫酸云干扰：信号微弱且模糊。携带【滤波与声波诱饵】后才会恢复清晰。'
      : '⚠ 环境杂音干扰：磁暴 / 小行星带碎石正在削弱信号，【滤波与声波诱饵】可恢复清晰。';
    warn.classList.remove('hidden');
  } else {
    warn.textContent = '';
    warn.classList.add('hidden');
  }
}

export function openComm(obj) {
  // 终章前置：必须先完成 M31「双核灯塔」与 M51「潮汐引力桥观测站」，不能从教学结束直奔地球。
  if (obj.isEnding && !canAccessEnding(state)) {
    showToast('⚠ 终章尚未解锁：需先完成 M31「双核灯塔」与 M51「潮汐引力桥观测站」');
    return false;
  }
  clearTimeout(state.decodeTimer);
  state.decodeTimer = null;
  state.activeObj = obj;
  // 盲听在打开面板的一刻锁定整段信号：之后无法通过切换开关改变本信号的模式或补领奖励。
  state.sessionBlind = Boolean(state.blindMode);
  // 破译会话：恢复该对象此前的猜错记录（关面板不清零）；听完一遍才解锁答题，
  // 教学阶段与已破译对象重访豁免等待；此前连错两次以上的对象重开即处于信号干扰，须先听完一遍。
  const record = state.decodeAttempts[obj.id] || { attempts: 0, choicesLocked: false, wrongWords: [] };
  const listenExempt = !state.tutorialDone || state.cleared.has(obj.id);
  state.decodeSession = {
    objId: obj.id,
    listened: listenExempt,
    attempts: record.attempts,
    choicesLocked: record.choicesLocked,
    interference: !listenExempt && !state.sessionBlind && record.attempts >= 2,
    wrongWords: [...record.wrongWords],
  };
  state.txAutofilled = false;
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
  updateCommNoiseWarn(obj);
  setMessage('decodeMsg', '', '');
  setMessage('replyMsg', '', '');
  $('manualDecodeInput').value = '';
  $('blindBadge').classList.toggle('hidden', !state.sessionBlind);
  $('choiceGrid').classList.toggle('hidden', state.sessionBlind);
  $('choiceHint').classList.toggle('hidden', state.sessionBlind);
  applyTreeAssistVisibility();
  if (obj.masked) {
    $('maskedHint').textContent = `残缺遗言提示：${obj.masked}`;
    $('maskedHint').classList.remove('hidden');
  } else {
    $('maskedHint').classList.add('hidden');
  }
  renderRxStrip(obj);
  // 选项洗牌：数据层答案恒为第一项，靠渲染洗牌打散位置记忆；教学阶段保持可预期顺序。
  const choices = state.tutorialDone ? shuffleChoices(obj.choices) : obj.choices;
  $('choiceGrid').innerHTML = choices
    .map((word) => `<button type="button" class="btn mono choice-btn" data-w="${word}">${word}</button>`)
    .join('');
  $('choiceGrid')
    .querySelectorAll('button')
    .forEach((btn) => {
      btn.addEventListener('click', () => checkDecode(btn.getAttribute('data-w')));
    });
  syncDecodeGate();
  syncCommPanelBounds();
  syncCommThreat();
  playObjectLoop(obj, { onFirstComplete: () => handlePlaybackComplete(obj) });
  return true;
}

/**
 * 校验破译输入。
 * - 答题门：听完一遍信号前不接受作答（快捷破译同理）；信号干扰期只允许快捷破译逃生。
 * - 猜错：按次升级计费（选项与手动输入计入同一次数）；第一次锁选项，第二次起触发信号干扰须重播；
 *   盲听猜错维持平价、不锁，并永久取消该信号的盲听奖励资格；新手保护期第一次平价不锁。
 * - 快捷破译（assist=true）：直接视为正确答案，但额外增加 DECODE_ASSIST_EXPOSURE 暴露值且不授予盲听奖励。
 */
export function checkDecode(raw, { assist = false } = {}) {
  const obj = state.activeObj;
  if (!obj) return;
  if (assist && state.sessionBlind) {
    setMessage('decodeMsg', '🎧 盲听锁定期间无法使用快捷破译', '#fcd34d');
    return;
  }
  const session = state.decodeSession;
  if (!assist && (!session.listened || session.interference)) {
    setMessage(
      'decodeMsg',
      session.interference ? '信号干扰中：完整重播一遍后可再作答' : '信号接收中…听完一遍后可作答',
      '#fcd34d'
    );
    return;
  }
  if (assist && !session.listened && !session.interference) {
    setMessage('decodeMsg', '信号接收中…听完一遍后可作答', '#fcd34d');
    return;
  }
  const guess = normalizeAnswer(raw);
  if (!guess) {
    setMessage('decodeMsg', '请先输入破译单词', '#fcd34d');
    return;
  }
  const answer = isDecodeAccepted(obj, guess);
  if (answer) {
    delete state.decodeAttempts[obj.id];
    if (assist) addExposure(state, DECODE_ASSIST_EXPOSURE);
    AudioSys.chord();
    vibrate([20, 30, 20]);
    state.stats.decodeOk = (state.stats.decodeOk || 0) + 1;
    const blindReward = applyDecodeSuccess(state, obj, answer);
    if (blindReward) {
      state.stats.blindOk = (state.stats.blindOk || 0) + 1;
      toggleSilentMode(true, { forced: true });
      showToast('★ 盲听破译成功！暴露值清零，收藏卡获黄金印章');
    }
    setMessage(
      'decodeMsg',
      assist ? `✓ 辅助破译：「${answer}」（暴露 +${DECODE_ASSIST_EXPOSURE}%）` : `✓ 破译成功：「${answer}」`,
      '#2dd4bf'
    );
    clearTimeout(state.decodeTimer);
    state.decodeTimer = setTimeout(() => {
      state.decodeTimer = null;
      if (state.gameState === 'decode' && state.activeObj === obj) openReply(obj);
    }, 260);
  } else {
    vibrate(40);
    state.stats.decodeFail = (state.stats.decodeFail || 0) + 1;
    session.attempts += 1;
    if (obj.choices.includes(guess) && !session.wrongWords.includes(guess)) {
      session.wrongWords.push(guess);
    }
    const lostBlind = state.sessionBlind && !state.blindFailed.has(obj.id);
    const protectedFirst =
      !state.sessionBlind && session.attempts === 1 && state.cleared.size < DECODE_NEWCOMER_PROTECT_CLEARED;
    const penalty = getDecodeFailExposure(session.attempts, {
      blind: state.sessionBlind,
      protectedFirst,
    });
    applyDecodeFailure(state, {
      blind: state.sessionBlind,
      objId: obj.id,
      attempt: session.attempts,
      protectedFirst,
    });
    let lockNote = '';
    if (!state.sessionBlind && !protectedFirst) {
      if (session.attempts === 1) {
        session.choicesLocked = true;
        lockNote = '，选项已锁定，请手动输入';
      } else {
        // 第二次起：信号干扰，答题区锁定并从头重播，完整听完一遍才解锁。
        session.choicesLocked = true;
        session.interference = true;
        session.listened = false;
        lockNote = '，信号干扰：完整重播一遍后可再作答';
        playObjectLoop(obj, { onFirstComplete: () => handlePlaybackComplete(obj) });
      }
    }
    persistDecodeAttempts();
    syncDecodeGate();
    const blindNote = lostBlind ? '，盲听资格已取消' : state.sessionBlind ? '，盲听资格已失效' : '';
    const penaltyNote = state.tutorialDone ? `（暴露 +${penalty}%）` : '';
    setMessage(
      'decodeMsg',
      `× 「${guess}」不匹配${blindNote}${lockNote}，请仔细听辨节奏${penaltyNote}`,
      '#fcd34d'
    );
  }
}

export function openReply(obj) {
  clearTimeout(state.decodeTimer);
  state.decodeTimer = null;
  cancelPlayback();
  state.gameState = 'reply';
  state.txAutofilled = false;
  $('phaseDecode').classList.add('hidden');
  $('phaseReply').classList.remove('hidden');
  $('txTargetWord').textContent = obj.txDisplay;
  $('txTargetMorse').textContent = obj.txAccepted
    .map((word) => `${word}: ${prettyMorse(encodeWord(word))}`)
    .join(' | ');
  setMessage('replyMsg', '', '');
  clearTx();
  $('endingRow').classList.toggle('hidden', !obj.isEnding);
  // 快捷填入是辅助：仅在允许辅助且非盲听锁定、非终章时提供（盲听信号需要手动敲击电键）。
  applyTreeAssistVisibility();
  syncCommPanelBounds();
}

export function updateTxUI() {
  const full = state.txLetters.concat(state.txCurr ? [state.txCurr] : []).join(' ');
  $('txBuffer').textContent = full ? prettyMorse(full) : '_';
  $('txDecoded').textContent = decodeMorse(full) || '---';
  if (state.gameState === 'reply' && canUseAssist(state)) {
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

/**
 * 发报阶段的「快捷填入」辅助：填入可接受回复，并在本次发报阶段首次使用时按词长收取一次
 * 暴露代价（getAutofillExposure，重复点击不重复计费）。盲听锁定或终章不提供该辅助。
 */
export function autoFillTx() {
  const obj = state.activeObj;
  if (!obj || state.gameState !== 'reply' || !canUseAssist(state) || obj.isEnding) return;
  fillTx(obj.txAccepted[0]);
  if (!state.txAutofilled) {
    state.txAutofilled = true;
    const cost = getAutofillExposure(obj.txAccepted[0]);
    addExposure(state, cost);
    setMessage('replyMsg', `已用辅助填入（暴露 +${cost}%）`, '#fcd34d');
  }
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
  // 手动敲击电键本身不再逐键增加暴露值：只在「发送回音」结算时统一计费，
  // 避免认真手动发报反而比「快捷填入」辅助更容易暴露。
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
  if (obj.isEnding && !canAccessEnding(state)) {
    setMessage('replyMsg', '终章尚未解锁：需先完成 M31「双核灯塔」与 M51「潮汐引力桥观测站」', '#fcd34d');
    return;
  }
  commitTxLetter();
  const decoded = decodeMorse(state.txLetters.join(' '));
  if (!decoded) {
    setMessage('replyMsg', '请先敲击电键输入信号', '#fcd34d');
    return;
  }
  addExposure(state, TX_SUBMIT_EXPOSURE);
  if (!isReplyAccepted(obj, decoded)) {
    vibrate(40);
    setMessage(
      'replyMsg',
      `当前识别为「${decoded}」，目标为 ${obj.txDisplay}（暴露 +${TX_SUBMIT_EXPOSURE}%）`,
      '#fcd34d'
    );
    return;
  }

  AudioSys.chord();
  vibrate([25, 30, 40]);
  const events = applyReplySuccess(state, obj);
  state.stats.reply = (state.stats.reply || 0) + 1;
  addLog(`已破译并回复【${obj.name}】→ ${decoded}`);
  if (obj.isEnding) {
    state.endings.add(decoded);
    addLog(`★ 达成结局：${decoded === 'HERE' ? '点燃灯塔' : '沉默的守望者'}`);
  }

  if (events.tutorialFinished) {
    endTutorial('指引完成！暗影猎手已上线，请注意控制暴露值');
  }
  if (events.moduleGained) {
    showToast(`★ 获得模块：【${obj.moduleName}】 ${obj.moduleDesc}`, { unlock: true });
    addLog(`回收模块：【${obj.moduleName}】`);
  }
  if (events.chapterUnlocked === 'm31') {
    showToast('✦ 已解锁第二章：可跃迁进入仙女座星系 (M31)', { unlock: true });
  } else if (events.chapterUnlocked === 'm51') {
    showToast('✦ 已解锁第三章：可跃迁进入涡状星系 (M51)', { unlock: true });
  } else if (events.m51Locked) {
    showToast('✦ 已记录涡状星系坐标：需先在 M31 建立跨星系返航信标才能跃迁');
    addLog('涡状星系 (M51) 坐标已记录，等待 M31 返航信标校准。');
  }
  if (events.exposureCleared) {
    showToast('✦ 暗物质港湾掩护：信号暴露值已清零');
  }
  if (events.neptuneWarning) {
    // 海王星数据里承诺的警告：回复 OK 后猎手立刻截获并提前扫描。
    state.hunter.active = true;
    state.hunter.sweepCd = Math.min(state.hunter.sweepCd, 1.5);
    AudioSys.hunterAlarm(false);
    showToast(events.neptuneWarning);
    addLog(events.neptuneWarning);
  }
  if (events.isReturnGate) {
    addLog('★ 达成跨星系成就：成功建立与太阳系的双向返航信标！');
  }
  const newlyUnlocked = evaluateAchievements(state);
  for (const ach of newlyUnlocked) addLog(`🏆 成就解锁：【${ach.name}】${ach.desc}`);

  refreshUI();
  $('commPanel').classList.add('hidden');
  state.gameState = 'explore';
  state.activeObj = null;
  state.sessionBlind = false;
  resetDecodeSession();
  updateJoystickVisibility();
  $('commNoiseWarn').classList.add('hidden');

  const showEnding = obj.isEnding
    ? () => {
        const copy = getEndingCopy(decoded);
        $('endIcon').textContent = copy.icon;
        $('endTitle').textContent = copy.title;
        $('endStory').textContent = copy.story;
        $('endingSummary').innerHTML = buildVoyageSummary(state)
          .map(
            (item) =>
              `<div class="summary-item" data-summary="${item.id}"><span class="summary-label">${item.label}</span><span class="summary-val">${item.value}</span></div>`
          )
          .join('');
        $('endingModal').classList.remove('hidden');
      }
    : null;
  openArchiveCard(obj, showEnding);
  saveGame(state);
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
  state.sessionBlind = false;
  resetDecodeSession();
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
  state.txAutofilled = false;
  state.activeObj = null;
  state.sessionBlind = false;
  resetDecodeSession();
  state.treeVisible = true;

  $('commPanel').classList.add('hidden');
  $('phaseDecode').classList.remove('hidden');
  $('phaseReply').classList.add('hidden');
  $('endingRow').classList.add('hidden');
  $('maskedHint').classList.add('hidden');
  $('blindBadge').classList.add('hidden');
  $('choiceGrid').innerHTML = '';
  $('choiceGrid').classList.add('hidden');
  $('choiceHint').classList.add('hidden');
  $('rxMorseStrip').classList.remove('blind-hidden-box');
  $('rxMorseStrip').textContent = '';
  $('manualDecodeInput').value = '';
  $('manualDecodeInput').disabled = false;
  $('btnManualDecode').disabled = false;
  $('btnQuickDecode').disabled = false;
  $('commTitle').textContent = '天体';
  $('commMeta').textContent = '载波 520Hz';
  $('commStory').textContent = '';
  $('commNoiseWarn').textContent = '';
  $('commNoiseWarn').classList.add('hidden');
  $('commThreat').textContent = '猎手未上线';
  $('commThreat').className = 'comm-threat mono';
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

  toggleBlindMode(false);
  // 教学阶段默认展开辅助：把上一局盲听隐藏掉的二叉树 / 切换按钮恢复为初始外观。
  applyTreeAssistVisibility();
  clearTx();
  updateJoystickVisibility();
}

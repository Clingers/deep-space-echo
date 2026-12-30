// 莫尔斯练习模式界面：认字母跟敲 / 听音辨字 / 自由敲击。
// 练习期间 state.gameState = 'practice'，主循环暂停模拟（不增加暴露、不惊动猎手、不写存档）。
import { $, vibrate } from './dom.js';
import { state } from '../core/store.js';
import { MORSE_MAP, prettyMorse } from '../core/morse.js';
import {
  PRACTICE_DASH_MS,
  PRACTICE_LEVELS,
  PRACTICE_MODES,
  PRACTICE_SUBMIT_DELAY,
  advancePracticePrompt,
  createPracticeSession,
  getPracticeLetters,
  pushPracticeSymbol,
  submitPracticeLetter,
} from '../core/practice.js';
import { AudioSys } from '../systems/audio.js';
import { cancelPlayback } from './morse-playback.js';
import { closeComm } from './comm.js';

const PRACTICE_FREQ = 600;
const PRACTICE_TIMBRE = { wave: 'sine', harmonic: 0.2, detune: 0, tremolo: 0.04 };

let session = null;
let origin = 'menu';
let keyHolding = false;
let keyDownAt = 0;
let submitTimer = null;
let advanceTimer = null;
let audioTimers = [];

function clearAudioTimers() {
  for (const id of audioTimers) clearTimeout(id);
  audioTimers = [];
}

function clearPendingSubmit() {
  clearTimeout(submitTimer);
  submitTimer = null;
}

function clearPendingAdvance() {
  clearTimeout(advanceTimer);
  advanceTimer = null;
}

function symbolText(symbols) {
  if (!symbols || !symbols.length) return '_';
  return symbols.map((s) => (s === '-' ? '—' : '·')).join(' ');
}

/** 用当前信号音色播放某个字母的莫尔斯示范音。 */
function playLetterDemo(letter) {
  clearAudioTimers();
  const code = MORSE_MAP[String(letter || '').toUpperCase()];
  if (!code) return;
  try {
    AudioSys.ensure();
  } catch {
    /* 音频不可用时静默 */
  }
  const dot = 150;
  let t = 40;
  for (const sym of code) {
    const dur = sym === '-' ? dot * 3 : dot;
    audioTimers.push(
      setTimeout(() => {
        AudioSys.beep(PRACTICE_FREQ, dur / 1000, 0.2, 0, 2800, PRACTICE_TIMBRE);
      }, t)
    );
    t += dur + dot;
  }
}

function renderSheet() {
  const sheet = $('practiceSheet');
  if (!sheet || !session) return;
  const letters = getPracticeLetters(session.levelId);
  sheet.innerHTML = letters
    .map((ch) => {
      const code = MORSE_MAP[ch] || '';
      const hideCode = session.mode === 'listen' && !session.revealed && ch === session.current;
      return (
        `<div class="sheet-item" data-letter="${ch}"><span>${ch}</span>` +
        `<strong>${hideCode ? '· · ·' : prettyMorse(code)}</strong></div>`
      );
    })
    .join('');
}

function renderPractice() {
  if (!session) return;
  const mode = PRACTICE_MODES.find((m) => m.id === session.mode) || PRACTICE_MODES[0];
  $('practiceModeDesc').textContent = mode.desc;

  const prompt = $('practicePrompt');
  const codeEl = $('practicePromptCode');
  const feedback = $('practiceFeedback');
  const inputEl = $('practiceInput');
  const letters = getPracticeLetters(session.levelId);

  if (session.mode === 'free') {
    prompt.textContent = '自由敲击';
    codeEl.textContent = '敲出任意点划组合，松开后自动解码';
    inputEl.textContent = symbolText(session.input);
    feedback.classList.remove('is-wrong');
    feedback.textContent = session.freeHistory.length
      ? `最近解码：${session.freeHistory.join(' · ')}`
      : '试试：· = E ··· = S ——— = O';
    $('btnPracticeSkip').textContent = '清空输入';
    $('btnPracticeReplay').disabled = true;
  } else {
    const letter = session.current || '';
    const code = MORSE_MAP[letter] || '';
    const hidePrompt = session.mode === 'listen' && !session.revealed;
    prompt.textContent = hidePrompt ? '🎧 ？' : letter;
    codeEl.textContent = hidePrompt ? '听声音，敲出它的点划' : prettyMorse(code);
    inputEl.textContent = symbolText(session.input);
    $('btnPracticeSkip').textContent = '跳过本题';
    $('btnPracticeReplay').disabled = false;
    if (session.lastResult === 'correct') {
      feedback.classList.remove('is-wrong');
      feedback.textContent = `✓ 正确！${letter} = ${prettyMorse(code)}`;
    } else if (session.lastResult === 'wrong') {
      feedback.classList.add('is-wrong');
      feedback.textContent = `✗ 答错了：${letter} = ${prettyMorse(code)} · 即将进入下一题`;
    } else {
      feedback.classList.remove('is-wrong');
      feedback.textContent =
        session.mode === 'listen' ? '🎧 听示范音，然后敲出同样的点划' : '看提示，敲出与上方一致的点划';
    }
  }

  $('practiceStats').textContent =
    `正确 ${session.correct} · 错误 ${session.wrong} · 连对 ${session.streak} · 最佳 ${session.bestStreak}` +
    ` · 字母 ${Math.max(1, letters.indexOf(session.current) + 1)}/${letters.length}`;

  document.querySelectorAll('.practice-tab').forEach((tab) => {
    tab.classList.toggle('is-active', tab.getAttribute('data-mode') === session.mode);
  });
  renderSheet();
}

function startPromptTimer() {
  clearPendingAdvance();
  if (!session || session.mode === 'free') return;
  if (session.lastResult === 'correct' || session.lastResult === 'wrong') {
    const delay = session.lastResult === 'correct' ? 780 : 1350;
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      if (!session || state.gameState !== 'practice') return;
      advance();
    }, delay);
  }
}

function advance() {
  if (!session) return;
  clearPendingSubmit();
  clearPendingAdvance();
  if (session.mode === 'free') {
    session.input = [];
    session.freeDecoded = '';
    renderPractice();
    return;
  }
  advancePracticePrompt(session);
  renderPractice();
  if (session.mode === 'listen') playLetterDemo(session.current);
}

function refreshLevelOptions() {
  const sel = $('practiceLevel');
  if (!sel) return;
  sel.innerHTML = PRACTICE_LEVELS.map((lv) => `<option value="${lv.id}">${lv.name}</option>`).join('');
  if (session) sel.value = session.levelId;
}

export function setPracticeMode(mode) {
  if (!session) return;
  const levelId = session.levelId;
  session = createPracticeSession({ mode, levelId });
  clearPendingSubmit();
  clearPendingAdvance();
  renderPractice();
  if (mode === 'listen' && session.current) playLetterDemo(session.current);
  if (mode === 'copy' && session.current) playLetterDemo(session.current);
}

export function setPracticeLevel(levelId) {
  if (!session) return;
  const mode = session.mode;
  session = createPracticeSession({ mode, levelId });
  clearPendingSubmit();
  clearPendingAdvance();
  renderPractice();
  if (session.mode !== 'free' && session.current) playLetterDemo(session.current);
}

function scheduleSubmit() {
  clearPendingSubmit();
  if (!session) return;
  submitTimer = setTimeout(() => {
    submitTimer = null;
    if (session && state.gameState === 'practice') submitInput();
  }, PRACTICE_SUBMIT_DELAY);
}

function submitInput() {
  if (!session) return;
  if (!session.input.length) return;
  clearPendingAdvance();
  const symbols = session.input.slice();
  const result = submitPracticeLetter(session, symbols);
  if (result.status === 'correct') {
    AudioSys.beep(PRACTICE_FREQ, 0.16, 0.2, 0, 2800, {
      wave: 'sine',
      harmonic: 0.3,
      detune: 3,
      tremolo: 0.02,
    });
    vibrate(20);
  } else if (result.status === 'wrong') {
    AudioSys.beep(180, 0.22, 0.16, 0, 900, { wave: 'sawtooth' });
    vibrate(40);
  } else if (result.status === 'decoded') {
    AudioSys.beep(PRACTICE_FREQ + 80, 0.12, 0.16, 0, 2600, PRACTICE_TIMBRE);
  }
  renderPractice();
  if (session.mode !== 'free') startPromptTimer();
}

function appendSymbol(sym) {
  if (!session || state.gameState !== 'practice') return;
  if (session.lastResult === 'correct') return;
  if (session.lastResult === 'wrong' || session.revealed) {
    // 答错后已揭示答案：下一次输入直接进入下一题。
    advance();
    return;
  }
  clearPendingAdvance();
  pushPracticeSymbol(session, sym);
  renderPractice();
  scheduleSubmit();
}

/** 练习电键按下（鼠标 / 触屏 / 空格共用）。 */
export function practiceKeyDown() {
  if (!session || state.gameState !== 'practice' || keyHolding) return;
  if (session.mode !== 'free' && session.lastResult === 'correct') return;
  keyHolding = true;
  keyDownAt = performance.now();
  clearPendingSubmit();
  clearPendingAdvance();
  $('practiceKey').classList.add('pressed');
  AudioSys.startTx(PRACTICE_FREQ);
}

export function practiceKeyUp() {
  if (!keyHolding) return;
  keyHolding = false;
  const ms = Math.round(performance.now() - keyDownAt);
  $('practiceKey').classList.remove('pressed');
  AudioSys.stopTx();
  if (!session || state.gameState !== 'practice') return;
  if (session.mode !== 'free' && session.lastResult === 'correct') return;
  if (session.lastResult === 'wrong' || session.revealed) {
    advance();
    return;
  }
  pushPracticeSymbol(session, ms >= PRACTICE_DASH_MS ? '-' : '.');
  renderPractice();
  scheduleSubmit();
}

/** 点 / 划快捷按钮：直接追加一个符号并安排自动判定。 */
export function inputPracticeSymbol(sym) {
  appendSymbol(sym);
}

/** 清空当前输入（不切换题目）。 */
export function clearPracticeInput() {
  if (!session) return;
  clearPendingSubmit();
  clearPendingAdvance();
  session.input = [];
  session.lastResult = null;
  if (session.mode === 'free') session.freeDecoded = '';
  renderPractice();
}

/** 跳过当前题目（自由模式下等价于清空输入）。 */
export function skipPractice() {
  if (!session) return;
  if (session.mode === 'free') {
    clearPracticeInput();
  } else {
    advance();
  }
}

export function replayPracticeDemo() {
  if (!session || session.mode === 'free' || !session.current) return;
  // 听音模式下重播不揭示字母；跟敲模式本来就显示字母与点划。
  playLetterDemo(session.current);
}

export function isPracticeOpen() {
  return Boolean(session) && state.gameState === 'practice';
}

export function openPractice() {
  if (state.gameState === 'practice') return;
  origin = state.gameState === 'menu' ? 'menu' : 'explore';
  // 如果从通信面板 / 抽屉 / 弹窗打开，先正常收起通信并中止播放，练习期间不保留任何发报计时器或残余电键。
  const commOpen = $('commPanel') && !$('commPanel').classList.contains('hidden');
  if (commOpen || state.gameState === 'decode' || state.gameState === 'reply') closeComm();
  if ($('gateModal')) $('gateModal').classList.add('hidden');
  if ($('archiveModal')) $('archiveModal').classList.add('hidden');
  if ($('drawer')) $('drawer').classList.remove('open');
  cancelPlayback();
  state.keys = {};
  state.gameState = 'practice';
  keyHolding = false;
  clearAudioTimers();
  clearPendingSubmit();
  clearPendingAdvance();
  $('practiceKey').classList.remove('pressed');
  session = createPracticeSession({ mode: 'copy', levelId: 'starter' });
  refreshLevelOptions();
  $('practiceModal').classList.remove('hidden');
  renderPractice();
  try {
    AudioSys.ensure();
  } catch {
    /* ignore */
  }
  playLetterDemo(session.current);
}

export function closePractice() {
  if (!session) return;
  keyHolding = false;
  AudioSys.stopTx();
  clearAudioTimers();
  clearPendingSubmit();
  clearPendingAdvance();
  $('practiceKey').classList.remove('pressed');
  session = null;
  $('practiceModal').classList.add('hidden');
  state.gameState = origin === 'menu' ? 'menu' : 'explore';
  state.keys = {};
}

/** 重新启航 / 跃迁时强制收起练习（不恢复旧 gameState）。 */
export function resetPracticeUi() {
  keyHolding = false;
  AudioSys.stopTx();
  clearAudioTimers();
  clearPendingSubmit();
  clearPendingAdvance();
  session = null;
  if ($('practiceKey')) $('practiceKey').classList.remove('pressed');
  if ($('practiceModal')) $('practiceModal').classList.add('hidden');
}

export { PRACTICE_FREQ, PRACTICE_TIMBRE };

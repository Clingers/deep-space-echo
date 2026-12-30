// 莫尔斯练习模式的纯逻辑：分级字母表、出题、判定与自由敲击解码。
// 不碰 DOM / 计时器 / 音频，界面层（src/ui/practice.js）负责按键时长、播放与渲染。
import { MORSE_MAP, decodeMorse } from './morse.js';

export const PRACTICE_MODES = [
  { id: 'copy', name: '认字母跟敲', desc: '看字母与莫尔斯码，跟着敲出同样的节奏' },
  { id: 'listen', name: '听音辨字', desc: '只听声音，把听到的点划敲出来' },
  { id: 'free', name: '自由敲击', desc: '随意敲击，实时查看点划对应的字母' },
];

/** 分级字母表：从最基础的 6 个字母开始，逐步扩展到常用字母与完整 26 字母。 */
export const PRACTICE_LEVELS = [
  { id: 'starter', name: '入门 · E T I A N M', letters: ['E', 'T', 'I', 'A', 'N', 'M'] },
  {
    id: 'common',
    name: '常用 · 12 字母',
    letters: ['E', 'T', 'I', 'A', 'N', 'M', 'S', 'O', 'R', 'H', 'D', 'L'],
  },
  { id: 'full', name: '完整 · 26 字母', letters: Object.keys(MORSE_MAP) },
];

/** 练习时短按 / 长按的分界（毫秒），与正式电键发报保持一致。 */
export const PRACTICE_DASH_MS = 210;
/** 松开后多少毫秒自动提交当前输入。 */
export const PRACTICE_SUBMIT_DELAY = 900;

export function getPracticeLetters(levelId) {
  const level = PRACTICE_LEVELS.find((l) => l.id === levelId) || PRACTICE_LEVELS[0];
  return level.letters.slice();
}

function shuffle(list, rng) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 新建一次练习会话。rng 可注入以便测试出题顺序。 */
export function createPracticeSession({ mode = 'copy', levelId = 'starter', rng = Math.random } = {}) {
  const validMode = PRACTICE_MODES.some((m) => m.id === mode) ? mode : 'copy';
  const level = PRACTICE_LEVELS.find((l) => l.id === levelId) || PRACTICE_LEVELS[0];
  const letters = level.letters.slice();
  const queue = shuffle(letters, rng);
  return {
    mode: validMode,
    levelId: level.id,
    letters,
    queue,
    queueIndex: 0,
    current: validMode === 'free' ? null : queue[0],
    input: [],
    correct: 0,
    wrong: 0,
    streak: 0,
    bestStreak: 0,
    revealed: false, // 听音辨字：答错 / 放弃后才揭示字母
    lastResult: null, // 'correct' | 'wrong' | null
    freeDecoded: '',
    freeHistory: [],
  };
}

/** 切换到下一题（避免连续出现同一个字母）。返回新题目字母。 */
export function advancePracticePrompt(session, rng = Math.random) {
  if (session.mode === 'free' || !session.queue.length) return null;
  const prev = session.current;
  let next = null;
  for (let tries = 0; tries < session.queue.length; tries++) {
    session.queueIndex = (session.queueIndex + 1) % session.queue.length;
    if (session.queueIndex === 0) session.queue = shuffle(session.queue, rng);
    next = session.queue[session.queueIndex];
    if (next !== prev || session.queue.length === 1) break;
  }
  session.current = next;
  session.input = [];
  session.revealed = false;
  session.lastResult = null;
  return next;
}

/** 输入一个点划符号（'.' 或 '-'），返回当前已输入的符号数组（副本）。 */
export function pushPracticeSymbol(session, symbol) {
  if (symbol !== '.' && symbol !== '-') return session.input.slice();
  if (session.input.length < 5) session.input.push(symbol);
  return session.input.slice();
}

/**
 * 判定当前输入（纯函数，会更新统计字段并返回结果）：
 * - 自由模式：把点划解码成字母并记入历史，不计对错。
 * - 跟敲 / 听音：与当前题目的莫尔斯码比较，记录正确 / 错误与连对。
 */
export function submitPracticeLetter(session, symbols = session.input) {
  const got = symbols.join('');
  if (session.mode === 'free') {
    const raw = decodeMorse(got);
    // 自由敲击一次只解码一个字母：超过 5 个符号或非法组合不计入历史。
    const decoded = raw && !raw.includes('?') ? raw : '';
    session.freeDecoded = decoded;
    if (decoded) {
      session.freeHistory.push(decoded);
      if (session.freeHistory.length > 24) session.freeHistory.shift();
    }
    session.input = [];
    session.lastResult = null;
    return { status: decoded ? 'decoded' : 'invalid', got, decoded };
  }
  const letter = session.current;
  const expected = MORSE_MAP[letter] || '';
  if (!got) return { status: 'empty', letter, expected, got };
  session.input = [];
  if (got === expected) {
    session.correct += 1;
    session.streak += 1;
    session.bestStreak = Math.max(session.bestStreak, session.streak);
    session.lastResult = 'correct';
    session.revealed = true;
    return { status: 'correct', letter, expected, got };
  }
  session.wrong += 1;
  session.streak = 0;
  session.lastResult = 'wrong';
  session.revealed = true;
  return { status: 'wrong', letter, expected, got };
}

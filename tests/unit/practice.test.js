import { describe, expect, it } from 'vitest';
import { MORSE_MAP } from '../../src/core/morse.js';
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
} from '../../src/core/practice.js';

/** 固定序列的伪随机数，让出题顺序可预测。 */
function seeded(seed = 1) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

describe('莫尔斯练习模式（纯逻辑）', () => {
  it('提供三种模式与三个难度档，字母表逐级扩展', () => {
    expect(PRACTICE_MODES.map((m) => m.id)).toEqual(['copy', 'listen', 'free']);
    expect(PRACTICE_LEVELS.map((l) => l.id)).toEqual(['starter', 'common', 'full']);
    expect(getPracticeLetters('starter')).toEqual(['E', 'T', 'I', 'A', 'N', 'M']);
    expect(getPracticeLetters('common')).toHaveLength(12);
    expect(getPracticeLetters('full')).toHaveLength(26);
    expect(getPracticeLetters('nope')).toEqual(getPracticeLetters('starter'));
    expect(PRACTICE_DASH_MS).toBe(210);
    expect(PRACTICE_SUBMIT_DELAY).toBe(900);
  });

  it('新建会话：随机抽题且字母集合与难度一致；非法模式 / 难度回退默认值', () => {
    const s = createPracticeSession({ mode: 'copy', levelId: 'starter', rng: seeded(7) });
    expect(s.current).toBeTruthy();
    expect(getPracticeLetters('starter')).toContain(s.current);
    expect(new Set(s.queue).size).toBe(6);
    expect(s).toMatchObject({
      correct: 0,
      wrong: 0,
      streak: 0,
      bestStreak: 0,
      lastResult: null,
      revealed: false,
    });

    const fallback = createPracticeSession({ mode: 'unknown', levelId: 'unknown', rng: seeded(1) });
    expect(fallback.mode).toBe('copy');
    expect(fallback.levelId).toBe('starter');

    const free = createPracticeSession({ mode: 'free', levelId: 'full', rng: seeded(1) });
    expect(free.current).toBeNull();
    expect(free.letters).toHaveLength(26);
  });

  it('答对：记录正确 / 连对 / 最佳连对；答错：清零连对并揭示答案', () => {
    const s = createPracticeSession({ mode: 'copy', levelId: 'starter', rng: seeded(3) });
    const letter = s.current;
    const expected = MORSE_MAP[letter];
    // 先故意答错
    const wrong = submitPracticeLetter(s, [expected === '.' ? '-' : '.']);
    expect(wrong).toMatchObject({ status: 'wrong', letter, expected });
    expect(s).toMatchObject({ correct: 0, wrong: 1, streak: 0, revealed: true, lastResult: 'wrong' });
    expect(s.input).toEqual([]);

    // 连续答对两题
    for (let i = 0; i < 2; i++) {
      const syms = [...MORSE_MAP[s.current]];
      const res = submitPracticeLetter(s, syms);
      expect(res.status).toBe('correct');
      expect(s.revealed).toBe(true);
    }
    expect(s.correct).toBe(2);
    expect(s.streak).toBe(2);
    expect(s.bestStreak).toBe(2);

    // 再答错一次：连对清零，最佳保留
    submitPracticeLetter(s, ['.']);
    expect(s.wrong).toBe(2);
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(2);
  });

  it('空输入不判错；advancePracticePrompt 清空输入并避免连续重复同一字母', () => {
    const s = createPracticeSession({ mode: 'copy', levelId: 'starter', rng: seeded(11) });
    const empty = submitPracticeLetter(s, []);
    expect(empty.status).toBe('empty');
    expect(s.wrong).toBe(0);

    s.revealed = true;
    s.lastResult = 'wrong';
    s.input = ['.', '-'];
    const prev = s.current;
    const next = advancePracticePrompt(s, seeded(5));
    expect(next).not.toBe(prev);
    expect(s.current).toBe(next);
    expect(s).toMatchObject({ input: [], revealed: false, lastResult: null });

    // 自由模式没有题目可推进
    const free = createPracticeSession({ mode: 'free', levelId: 'starter', rng: seeded(1) });
    expect(advancePracticePrompt(free)).toBeNull();
  });

  it('pushPracticeSymbol 只接受点 / 划并最多保留 5 个符号', () => {
    const s = createPracticeSession({ mode: 'copy', levelId: 'starter', rng: seeded(1) });
    pushPracticeSymbol(s, '.');
    pushPracticeSymbol(s, '-');
    pushPracticeSymbol(s, 'x');
    expect(s.input).toEqual(['.', '-']);
    for (let i = 0; i < 10; i++) pushPracticeSymbol(s, '-');
    expect(s.input).toHaveLength(5);
  });

  it('自由敲击：解码任意点划组合并记入最近历史，非法组合不计入', () => {
    const s = createPracticeSession({ mode: 'free', levelId: 'full', rng: seeded(1) });
    const tooLong = submitPracticeLetter(s, ['.', '.', '.', '-', '-', '-']);
    // 一次只解码单个字母：'...---' 不是合法字母 → invalid
    expect(tooLong.status).toBe('invalid');
    expect(s.freeHistory).toEqual([]);
    // 长度合法但码表里不存在的组合同样 invalid
    expect(submitPracticeLetter(s, ['.', '.', '.', '.', '.']).status).toBe('invalid');
    expect(s.freeHistory).toEqual([]);

    const e = submitPracticeLetter(s, ['.']);
    expect(e).toMatchObject({ status: 'decoded', decoded: 'E' });
    expect(s.input).toEqual([]);
    const t = submitPracticeLetter(s, ['-']);
    expect(t).toMatchObject({ status: 'decoded', decoded: 'T' });
    const o = submitPracticeLetter(s, ['-', '-', '-']);
    expect(o).toMatchObject({ status: 'decoded', decoded: 'O' });
    expect(s.freeHistory).toEqual(['E', 'T', 'O']);
  });
});

import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/core/state.js';
import { ACHIEVEMENTS, evaluateAchievements, getAchievementList } from '../../src/core/achievements.js';

describe('成就系统', () => {
  it('初始状态没有任何成就解锁', () => {
    const s = createInitialState();
    expect(evaluateAchievements(s)).toEqual([]);
    expect(s.achievements.size).toBe(0);
    const list = getAchievementList(s);
    expect(list).toHaveLength(ACHIEVEMENTS.length);
    expect(list.every((a) => a.unlocked === false)).toBe(true);
    // 成就条件函数不随列表暴露给界面
    expect(list[0].test).toBeUndefined();
  });

  it('完成冥王星引导解锁「初次聆听」，重复判定不重复发放', () => {
    const s = createInitialState();
    s.tutorialDone = true;
    const first = evaluateAchievements(s);
    expect(first.map((a) => a.id)).toEqual(['first_signal']);
    expect(evaluateAchievements(s)).toEqual([]);
    expect(s.achievements.has('first_signal')).toBe(true);
  });

  it('模块 / 盲听 / 返航信标 / 截断 / 结局成就按条件逐项解锁', () => {
    const s = createInitialState();
    s.modules = new Set(['antenna', 'filter', 'chip', 'warp', 'phase']);
    expect(evaluateAchievements(s).map((a) => a.id)).toEqual(['all_modules']);

    s.endings = new Set(['HERE']);
    expect(evaluateAchievements(s).map((a) => a.id)).toEqual(['ending_here']);
    s.endings.add('OFF');
    expect(evaluateAchievements(s).map((a) => a.id)).toEqual(['ending_off', 'all_endings']);

    s.cleared.add('m31_solgate');
    s.cleared.add('m51_solgate');
    s.interceptCount = 4;
    s.blindCleared = new Set(['a', 'b', 'c']);
    s.discovered.add('venus');
    s.modules.delete('filter');
    const ids = evaluateAchievements(s).map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining(['m31_gate', 'm51_gate', 'alert_max', 'blind_3', 'filter_master'])
    );
  });

  it('成就 id 唯一，且每个成就都带名称与说明', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.name).toBeTruthy();
      expect(a.desc).toBeTruthy();
      expect(typeof a.test).toBe('function');
    }
  });
});

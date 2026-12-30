import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/core/state.js';
import { buildStatsSummary, buildVoyageSummary, formatVoyageDuration } from '../../src/core/summary.js';
import { MODULE_TOTAL } from '../../src/core/rules.js';

describe('航行总结与统计', () => {
  it('航行时长格式化：秒 / 分秒 / 时分', () => {
    expect(formatVoyageDuration(0)).toBe('0 秒');
    expect(formatVoyageDuration(45.9)).toBe('45 秒');
    expect(formatVoyageDuration(125)).toBe('2 分 05 秒');
    expect(formatVoyageDuration(3725)).toBe('1 小时 2 分');
    expect(formatVoyageDuration(-10)).toBe('0 秒');
    expect(formatVoyageDuration('bad')).toBe('0 秒');
  });

  it('结局航行总结覆盖时长、收集、盲听、模块、截断、声纳与结局', () => {
    const s = createInitialState();
    s.stats.playTime = 605;
    s.stats.sonar = 12;
    s.stats.decodeFail = 2;
    s.discovered.add('earth');
    s.cleared.add('earth');
    s.cleared.add('m31_core');
    s.blindCleared.add('earth');
    s.modules.add('antenna');
    s.modules.add('phase');
    s.interceptCount = 3;
    s.endings.add('HERE');

    const summary = buildVoyageSummary(s);
    const byId = Object.fromEntries(summary.map((item) => [item.id, item.value]));
    expect(byId.time).toBe('10 分 05 秒');
    expect(byId.discovered).toBe('1/28');
    expect(byId.cleared).toBe('2 个');
    expect(byId.blind).toBe('1 次');
    expect(byId.modules).toBe(`2/${MODULE_TOTAL}`);
    expect(byId.intercepts).toBe('3 次');
    expect(byId.alert).toBe('Lv.3');
    expect(byId.sonar).toBe('12 次');
    expect(byId.decodeFail).toBe('2 次');
    expect(byId.endings).toBe('点燃灯塔');
    for (const item of summary) {
      expect(item.label).toBeTruthy();
      expect(String(item.value)).toBeTruthy();
    }
  });

  it('多种结局按达成顺序拼接展示；未达成时显示占位符', () => {
    const s = createInitialState();
    expect(buildVoyageSummary(s).find((i) => i.id === 'endings').value).toBe('—');
    s.endings = new Set(['HERE', 'OFF']);
    expect(buildVoyageSummary(s).find((i) => i.id === 'endings').value).toBe('点燃灯塔 / 沉默的守望者');
  });

  it('抽屉统计与结局总结共用同一份 state 数据', () => {
    const s = createInitialState();
    s.stats.sonar = 4;
    s.stats.decodeOk = 5;
    s.stats.decodeFail = 1;
    s.stats.reply = 2;
    const stats = buildStatsSummary(s);
    const byId = Object.fromEntries(stats.map((item) => [item.id, item.value]));
    expect(byId.sonar).toBe('4 次');
    expect(byId.decode).toBe('5 / 1');
    expect(byId.replies).toBe('2 次');
    expect(byId.modules).toBe(`0/${MODULE_TOTAL}`);
  });
});

// 成就定义与判定（纯函数）：条件直接读取 state 的长期进度，新增成就只需在列表追加一项。
import { MODULE_TOTAL } from './rules.js';

export const ACHIEVEMENTS = [
  {
    id: 'first_signal',
    name: '初次聆听',
    desc: '完成冥王星新手引导，正式进入黑暗森林',
    test: (s) => Boolean(s.tutorialDone),
  },
  {
    id: 'm31_gate',
    name: '仙女座归航',
    desc: '在 M31 建立跨星系返航信标',
    test: (s) => s.cleared.has('m31_solgate'),
  },
  {
    id: 'm51_gate',
    name: '涡状回响',
    desc: '在 M51 建立跨星系返航信标',
    test: (s) => s.cleared.has('m51_solgate'),
  },
  {
    id: 'blind_3',
    name: '暗夜听者',
    desc: '累计完成 3 次盲听破译',
    test: (s) => s.blindCleared.size >= 3,
  },
  {
    id: 'all_modules',
    name: '满载而归',
    desc: `集齐全部 ${MODULE_TOTAL} 个飞船模块`,
    test: (s) => s.modules.size >= MODULE_TOTAL,
  },
  {
    id: 'filter_master',
    name: '云层穿透者',
    desc: '在未携带滤波模块时听清金星的警告',
    test: (s) => s.discovered.has('venus') && !s.modules.has('filter'),
  },
  {
    id: 'alert_max',
    name: '猎手之影',
    desc: '被猎手截断 4 次，警戒等级达到 Lv.4',
    test: (s) => (s.interceptCount || 0) >= 4,
  },
  {
    id: 'ending_here',
    name: '点燃灯塔',
    desc: '达成 HERE 结局',
    test: (s) => Boolean(s.endings && s.endings.has('HERE')),
  },
  {
    id: 'ending_off',
    name: '沉默的守望者',
    desc: '达成 OFF 结局',
    test: (s) => Boolean(s.endings && s.endings.has('OFF')),
  },
  {
    id: 'all_endings',
    name: '双面终章',
    desc: '在同一存档中达成 HERE 与 OFF 两种结局',
    test: (s) => Boolean(s.endings && s.endings.has('HERE') && s.endings.has('OFF')),
  },
];

/** 检查并写入新解锁的成就，返回本次新解锁的成就定义数组。 */
export function evaluateAchievements(state) {
  if (!state.achievements) state.achievements = new Set();
  const newly = [];
  for (const ach of ACHIEVEMENTS) {
    if (!state.achievements.has(ach.id) && ach.test(state)) {
      state.achievements.add(ach.id);
      newly.push(ach);
    }
  }
  return newly;
}

/** 给抽屉展示用：每项附带 unlocked 标记。 */
export function getAchievementList(state) {
  const unlocked = state.achievements || new Set();
  return ACHIEVEMENTS.map(({ id, name, desc }) => ({ id, name, desc, unlocked: unlocked.has(id) }));
}

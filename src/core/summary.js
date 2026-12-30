// 结局「航行总结」与成就/统计展示的纯数据构建（供 UI 渲染与单元测试）。
import { ALL_OBJECTS } from '../data/index.js';
import { getHunterAlertLevel, MODULE_TOTAL } from './rules.js';

const ENDING_NAMES = { HERE: '点燃灯塔', OFF: '沉默的守望者' };

export function formatVoyageDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} 小时 ${m} 分`;
  if (m > 0) return `${m} 分 ${String(s).padStart(2, '0')} 秒`;
  return `${s} 秒`;
}

/** 终章结局后展示的航行总结（label / value 列表）。 */
export function buildVoyageSummary(state) {
  const stats = state.stats || {};
  const endings = state.endings ? [...state.endings] : [];
  return [
    { id: 'time', label: '航行时长', value: formatVoyageDuration(stats.playTime || 0) },
    {
      id: 'discovered',
      label: '已揭晓目标',
      value: `${state.discovered.size}/${ALL_OBJECTS.length}`,
    },
    { id: 'cleared', label: '已破译回复', value: `${state.cleared.size} 个` },
    { id: 'blind', label: '盲听破译', value: `${state.blindCleared.size} 次` },
    { id: 'modules', label: '回收模块', value: `${state.modules.size}/${MODULE_TOTAL}` },
    { id: 'intercepts', label: '被猎手截断', value: `${state.interceptCount || 0} 次` },
    { id: 'alert', label: '猎手最高警戒', value: `Lv.${getHunterAlertLevel(state)}` },
    { id: 'sonar', label: '声纳扫描', value: `${stats.sonar || 0} 次` },
    { id: 'decodeFail', label: '破译失误', value: `${stats.decodeFail || 0} 次` },
    {
      id: 'endings',
      label: '已达成结局',
      value: endings.length ? endings.map((e) => ENDING_NAMES[e] || e).join(' / ') : '—',
    },
  ];
}

/** 抽屉里的「航行统计」区块（与结局总结共用同一份 state 数据）。 */
export function buildStatsSummary(state) {
  const stats = state.stats || {};
  return [
    { id: 'time', label: '航行时长', value: formatVoyageDuration(stats.playTime || 0) },
    { id: 'sonar', label: '声纳扫描', value: `${stats.sonar || 0} 次` },
    { id: 'decode', label: '破译成功 / 失误', value: `${stats.decodeOk || 0} / ${stats.decodeFail || 0}` },
    { id: 'blind', label: '盲听破译', value: `${state.blindCleared.size} 次` },
    { id: 'replies', label: '发送回音', value: `${stats.reply || 0} 次` },
    { id: 'intercepts', label: '被猎手截断', value: `${state.interceptCount || 0} 次` },
    { id: 'alert', label: '猎手最高警戒', value: `Lv.${getHunterAlertLevel(state)}` },
    { id: 'modules', label: '回收模块', value: `${state.modules.size}/${MODULE_TOTAL}` },
  ];
}

// 内容数据统一出口：章节配置、界面与测试都从这里读取。
// 所有数据对象在模块初始化时被深度冻结，任何运行时修改都会在严格模式下抛错，
// 从机制上杜绝\"更新主循环时顺手改数据常量\"的问题。
import { BODIES } from './bodies.js';
import { PROBES } from './probes.js';
import { GALAXIES } from './galaxies.js';
import { M31_BODIES } from './m31.js';
import { M51_BODIES } from './m51.js';
import { WARP_GATES } from './warp-gates.js';
import { ARCHIVE_META } from './archive-meta.js';

export { BODIES, PROBES, GALAXIES, M31_BODIES, M51_BODIES, WARP_GATES, ARCHIVE_META };
export { MODULES } from './probes.js';
export { buildPosterSVG } from './posters.js';

/** 太阳系内可被声纳发现的全部目标（天体 + 探测器 + 河外星系）。 */
export const SOLAR_TARGETS = [...BODIES, ...PROBES, ...GALAXIES];

/** 全部观测对象（28 个）。 */
export const ALL_OBJECTS = [...SOLAR_TARGETS, ...M31_BODIES, ...M51_BODIES];

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return value;
}

for (const obj of ALL_OBJECTS) deepFreeze(obj);
for (const gate of WARP_GATES) deepFreeze(gate);
deepFreeze(ARCHIVE_META);
Object.freeze(SOLAR_TARGETS);
Object.freeze(ALL_OBJECTS);

const BY_ID = new Map(ALL_OBJECTS.map((obj) => [obj.id, obj]));

export function findObject(id) {
  return BY_ID.get(id) || null;
}

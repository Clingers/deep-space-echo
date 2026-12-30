// 章节（星系）配置：把原先散落在 refreshUI / drawWorld / drawMinimap / warpToUniverse 里的
// "m31 或 m51" 分支与魔法数字统一收口到一处；新增第四章只需在此追加一段配置。
import { BODIES, PROBES, GALAXIES, M31_BODIES, M51_BODIES, SOLAR_TARGETS } from '../data/index.js';

/** 小地图画布边长（CSS 尺寸与世界坐标的换算基准）。 */
export const MINI_SIZE = 164;

export const UNIVERSES = {
  solar: {
    id: 'solar',
    remote: false,
    targets: SOLAR_TARGETS,
    mapRadius: 2900,
    shipMaxRadius: 2900,
    spawn: { x: 0, y: 1720 },
    hunterSpawn: { x: -1150, y: -900 },
    hunterOrbit: 1180,
    // 巡逻猎手的目视侦测半径（世界单位）：小于冥王星出生点到巡逻轨道的最近距离 540，出生点不会被立刻发现。
    // 紧急跃迁半径 1720：与巡逻轨道 1180 保持 540 的安全间隔（大于暴露 100 时的最大有效目视半径 529）。
    hunterSightRadius: 460,
    emergencyJumpRadius: 1720,
    belt: { inner: 540, outer: 620 },
    covers: [],
    background: '#04070f',
    fogColor: '#02060e',
    minimapBackground: '#071426',
    minimapCenter: { color: '#fde68a', radius: 3.6 },
    progressLabel: '已揭晓',
    warpOverlayText: '正在跃迁返回太阳系 · 银河母港...',
    warpLog: null,
    warpToast: '◎ 已安全返回太阳系',
    tutorialHud: {
      mode: '指引阶段',
      modeClass: 'tag mono',
      targetName: '未知信标 · 引导中',
      tip: {
        mobile: '拖动摇杆靠近信标 · 点击声纳扫描',
        desktop: 'WASD 靠近前方的信标 · 按空格发射声纳扫描',
      },
      showNav: true,
      showHunter: false,
    },
    hud: {
      mode: '正式探索',
      modeClass: 'tag tag-amber mono',
      targetName: '黑暗森林潜行中',
      tip: {
        mobile: '长按小地图打标记 · 点击静默降温',
        desktop: '按 Q 静默降温 · 右键星图打标记 · 穿梭门按 G',
      },
      showNav: false,
      showHunter: true,
    },
  },

  m31: {
    id: 'm31',
    remote: true,
    targets: M31_BODIES,
    mapRadius: 1400,
    shipMaxRadius: 1320,
    // 出生点 1120 / 紧急跃迁 1180 与巡逻轨道 760 的间隔为 360 / 420，均大于最大有效目视半径 345。
    spawn: { x: 0, y: 1120 },
    hunterSpawn: { x: -760, y: -480 },
    hunterOrbit: 760,
    // 河外星系的可活动范围约为太阳系一半，目视半径按比例收窄。
    hunterSightRadius: 300,
    emergencyJumpRadius: 1180,
    arrivalSweepCd: 13,
    mechanic: 'gravityWell',
    gravityWells: [
      { x: -520, y: -300, r: 300, pull: 170 },
      { x: 520, y: 300, r: 300, pull: 170 },
    ],
    // M31 专属掩护区：三片圆形暗物质晕，进入后屏蔽猎手并让暴露增长减半。
    covers: [
      { type: 'halo', x: -620, y: -420, r: 175, label: '暗物质晕 A' },
      { type: 'halo', x: 600, y: 430, r: 175, label: '暗物质晕 B' },
      { type: 'halo', x: -420, y: 720, r: 150, label: '暗物质晕 C' },
    ],
    background: '#070414',
    fogColor: '#050412',
    minimapBackground: '#0f0a24',
    minimapCenter: { color: '#e9d5ff', radius: 4 },
    progressLabel: 'M31遗迹',
    warpOverlayText: '正在跃迁至仙女座星系 (M31) · 第二章...',
    warpLog: '✦ 跨星系跃迁成功：抵达第二章【仙女座星系 M31】！',
    warpToast: '✦ 欢迎来到第二章：仙女座星系 (M31)',
    hud: {
      mode: '第二章 · M31',
      modeClass: 'tag tag-violet mono',
      targetName: '仙女座星系（蓝紫双核星域）',
      tip: '双核引力井会牵引飞船（Shift 可挣脱）· 躲进暗物质晕可屏蔽猎手',
      showNav: false,
      showHunter: true,
    },
    art: {
      gradient: [
        [0, 'rgba(192,132,252,0.28)'],
        [0.32, 'rgba(56,189,248,0.12)'],
        [0.7, 'rgba(49,46,129,0.08)'],
        [1, 'transparent'],
      ],
      cores: [
        { x: -28, y: 0, r: 26, color: '#e9d5ff' },
        { x: 32, y: 0, r: 18, color: '#bae6fd' },
      ],
      orbitStroke: 'rgba(167,139,250,0.16)',
      unknownColor: '#312e81',
      knownTextColor: '#f3e8ff',
      unknownTextColor: '#818cf8',
      unknownLabel: '◎ M31 未知信号',
    },
  },

  m51: {
    id: 'm51',
    remote: true,
    targets: M51_BODIES,
    mapRadius: 1400,
    shipMaxRadius: 1320,
    spawn: { x: 0, y: 1120 },
    hunterSpawn: { x: -760, y: -480 },
    hunterOrbit: 760,
    hunterSightRadius: 300,
    emergencyJumpRadius: 1180,
    arrivalSweepCd: 13,
    mechanic: 'tidalStream',
    // M51 专属机制：潮汐桥走廊内的引力流会持续推动飞船。
    tidal: { from: { x: 0, y: 0 }, to: { x: 480, y: -260 }, corridor: 240, strength: 150 },
    // M51 专属掩护区：潮汐桥与旋臂上的尘埃带。
    covers: [
      { type: 'tidal', x: 170, y: -70, r: 125, label: '潮汐尘埃带' },
      { type: 'tidal', x: 350, y: -175, r: 130, label: '潮汐尘埃带' },
      { type: 'tidal', x: 500, y: -270, r: 115, label: '潮汐尘埃带' },
      { type: 'tidal', x: -560, y: 140, r: 150, label: '旋臂尘埃带' },
      { type: 'tidal', x: 560, y: 560, r: 150, label: '旋臂尘埃带' },
    ],
    background: '#120311',
    fogColor: '#140413',
    minimapBackground: '#1f061b',
    minimapCenter: { color: '#fbcfe8', radius: 4 },
    progressLabel: 'M51遗迹',
    warpOverlayText: '正在跃迁至涡状星系 (M51) · 第三章...',
    warpLog: '✦ 跨星系跃迁成功：抵达第三章【涡状星系 M51】！',
    warpToast: '✦ 欢迎来到第三章：涡状星系 (M51)',
    hud: {
      mode: '第三章 · M51',
      modeClass: 'tag tag-red mono',
      targetName: '涡状星系（玫瑰粉旋臂星域）',
      tip: '潮汐引力桥会推动飞船 · 躲进潮汐尘埃带可屏蔽猎手 · 通关潮汐观测站可回收第五模块',
      showNav: false,
      showHunter: true,
    },
    art: {
      gradient: [
        [0, 'rgba(244,114,182,0.28)'],
        [0.35, 'rgba(232,121,249,0.14)'],
        [0.7, 'rgba(131,24,67,0.08)'],
        [1, 'transparent'],
      ],
      bridge: true,
      bridgeStroke: 'rgba(244,114,182,0.32)',
      cores: [
        { x: 0, y: 0, r: 28, color: '#fdf4ff' },
        { x: 480, y: -260, r: 22, color: '#fda4af' },
      ],
      orbitStroke: 'rgba(244,114,182,0.2)',
      unknownColor: '#831843',
      knownTextColor: '#fce7f3',
      unknownTextColor: '#f472b6',
      unknownLabel: '◎ M51 未知信号',
    },
  },
};

export function getUniverse(id) {
  return UNIVERSES[id] || UNIVERSES.solar;
}

export function isRemoteUniverse(id) {
  return Boolean(UNIVERSES[id] && UNIVERSES[id].remote);
}

/** 当前星系的 HUD 文案模型（按 星系 / 教学阶段 / 是否移动端 选择）。 */
export function getHudConfig(universeId, { tutorialDone, mobile }) {
  const u = getUniverse(universeId);
  const hud = u.remote ? u.hud : tutorialDone ? u.hud : u.tutorialHud;
  const tip = typeof hud.tip === 'string' ? hud.tip : mobile ? hud.tip.mobile : hud.tip.desktop;
  return {
    mode: hud.mode,
    modeClass: hud.modeClass,
    targetName: hud.targetName,
    tip,
    showNav: hud.showNav,
    showHunter: hud.showHunter,
  };
}

/** HUD 左上角进度徽章：太阳系按已揭晓天体数，M31/M51 按已清除遗迹数。 */
export function getProgress(state) {
  if (state.universe === 'm51') {
    return {
      label: 'M51遗迹',
      done: M51_BODIES.filter((m) => state.cleared.has(m.id)).length,
      total: M51_BODIES.length,
    };
  }
  if (state.universe === 'm31') {
    return {
      label: 'M31遗迹',
      done: M31_BODIES.filter((m) => state.cleared.has(m.id)).length,
      total: M31_BODIES.length,
    };
  }
  return {
    label: '已揭晓',
    done: BODIES.filter((b) => state.discovered.has(b.id)).length,
    total: BODIES.length,
  };
}

export function getGalaxyProgress(state) {
  return {
    done: GALAXIES.filter((g) => state.discovered.has(g.id)).length,
    total: GALAXIES.length,
  };
}

export { BODIES, PROBES, GALAXIES, M31_BODIES, M51_BODIES };

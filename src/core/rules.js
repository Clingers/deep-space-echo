// 玩法规则（纯函数 / 只读写传入的 state，不碰 DOM、Canvas、Audio）。
// 界面层负责 toast、音效、弹窗等表现；这里负责"算得对"，并由 tests/unit/rules.test.js 守住。
import { MORSE_MAP } from './morse.js';
import { clamp } from './geometry.js';

/** 信号暴露值档位与阈值（%）。 */
export const EXPOSURE_WARN = 35; // 猎手扫描波可锁定
export const EXPOSURE_HUNT = 45; // 猎手追踪中持续尾随
export const EXPOSURE_DANGER = 70; // HUD 高危
export const EXPOSURE_HIGH_WARN = 80; // 高频警报音
export const HUNTER_JUMP_EXPOSURE = 15; // 紧急跃迁后暴露值
export const WARP_GATE_EXPOSURE = 12; // 穿梭门跃迁脉冲
export const WARP_ARRIVAL_DROP = 30; // 跨星系跃迁后暴露值下降

/**
 * 飞船推进 / 加速 / 超曲率推力与每秒阻尼（与 updateMovement 的逐帧阻尼模型配合）。
 * 终端速度 ≈ 推力 × 0.777（见 getTerminalSpeed）：240 → 约 187，440 → 约 342，1020 → 约 793。
 * 地图尺度重调后（第 37 条）横穿太阳系直径 5800：巡航约 31 秒、加速约 17 秒、超曲率约 7.3 秒。
 */
export const SHIP_THRUST = 240;
export const SHIP_BOOST_THRUST = 440;
export const SHIP_HYPER_THRUST = 1020;
export const SHIP_DAMP = 0.28;

/** 超曲率电容：满槽 100，推进中每秒消耗 36（约 2.8 秒），停靠无输入时每秒回充 22（约 4.5 秒）。 */
export const WARP_CAP_MAX = 100;
export const WARP_CAP_DRAIN = 36;
export const WARP_CAP_RECHARGE = 22;

/** 与 updateMovement 一致的终端速度（世界单位 / 秒）：v ← (v + 推力 × dt) × 阻尼^dt。 */
export function getTerminalSpeed(thrust, damp = SHIP_DAMP, dt = 1 / 60) {
  const k = Math.pow(damp, dt);
  return (thrust * dt * k) / (1 - k);
}

/**
 * 暴露值变化速率（%/s）：推进 / 加速 / 超曲率增加，闲置 / 静默衰减。
 * 第 38 条随地图减速下调移动速率 4.5 / 14 / 22 → 3.5 / 10.5 / 18，使每单位距离的暴露代价回到减速前水平
 * （终端速度约 187 / 342 / 793，每 1000 单位约 18.8 / 30.7 / 22.7 暴露，旧版约 18.1 / 31.1 / 22.5）；
 * 满槽超曲率（100 电容 ÷ 36/s ≈ 2.78 秒）的代价约 50 暴露（此前 61）。
 */
export const EXPOSURE_DECAY_IDLE = 2.5;
export const EXPOSURE_DECAY_SILENT = 9;
export const EXPOSURE_THRUST_RATE = 3.5;
export const EXPOSURE_BOOST_RATE = 10.5;
export const EXPOSURE_HYPER_RATE = 18;

/**
 * 破译与发报的暴露代价（%）。辅助功能不是免费午餐：快捷操作比手动操作更容易暴露。
 * 猜错按次升级（堵三选一纯猜）：第一次 +12 并锁定选项，第二次起 +20 并触发信号干扰；
 * 盲听猜错与新手保护期（已破译 < 3 个对象时的第一次猜错）维持平价 +8、不锁选项。
 */
export const DECODE_FAIL_EXPOSURE = 8;
export const DECODE_FAIL_FIRST_EXPOSURE = 12;
export const DECODE_FAIL_REPEAT_EXPOSURE = 20;
export const DECODE_NEWCOMER_PROTECT_CLEARED = 3;
export const DECODE_ASSIST_EXPOSURE = 18;
export const TX_SUBMIT_EXPOSURE = 10;

/** 第 attempt 次（从 1 起）猜错的暴露代价。 */
export function getDecodeFailExposure(attempt, { blind = false, protectedFirst = false } = {}) {
  if (blind || (protectedFirst && attempt <= 1)) return DECODE_FAIL_EXPOSURE;
  return attempt <= 1 ? DECODE_FAIL_FIRST_EXPOSURE : DECODE_FAIL_REPEAT_EXPOSURE;
}

/** 快捷填入回复的暴露代价：按词长计费（4 + 3 × 词长），手动敲电键仍为 0。 */
export function getAutofillExposure(word) {
  return 4 + 3 * normalizeAnswer(word).length;
}

/** 洗牌破译选项（Fisher–Yates），避免数据层「答案恒为第一项」被位置记忆绕过。 */
export function shuffleChoices(choices, rng = Math.random) {
  const arr = [...choices];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 闲置暴露衰减速率（%/s）：静默完成断电后 9；通信面板（decode/reply）内闲置为 0，
 * 猜错代价不能坐在面板里等掉（静默的断电 / 冷却成本仍是真实约束，故静默衰减保留）。
 */
export function getDecayRate(state) {
  if (isSilentHidden(state)) return EXPOSURE_DECAY_SILENT;
  if (state.gameState === 'decode' || state.gameState === 'reply') return 0;
  return EXPOSURE_DECAY_IDLE;
}

/** 静默退出后的传感器冷却（秒）：期间无法再次进入静默，避免把静默当成零成本开关。 */
export const SILENT_COOLDOWN = 6;

/** 静默启动时的传感器断电时间（秒）：断电完成前飞船仍会被目视 / 扫描波锁定，且只按闲置速率降温。 */
export const SILENT_POWER_DOWN = 1.0;

/** 第五模块「潮汐谐振器」：缩短静默断电与冷却时间。 */
export const PHASE_SILENT_COOLDOWN = 3;
export const PHASE_POWER_DOWN = 0.4;

export function getSilentCooldown(state) {
  return state.modules && state.modules.has('phase') ? PHASE_SILENT_COOLDOWN : SILENT_COOLDOWN;
}

export function getSilentPowerDown(state) {
  return state.modules && state.modules.has('phase') ? PHASE_POWER_DOWN : SILENT_POWER_DOWN;
}

/** 静默是否已经完成断电（只有完成断电才真正屏蔽猎手）。 */
export function isSilentHidden(state) {
  return Boolean(state.silentMode && !(state.silentPowerDown > 0));
}

/** 全部可回收模块数量（4 个太阳系探测器 + 1 个 M51 遗迹）。 */
export const MODULE_TOTAL = 5;

/** 猎手基础参数。 */
export const HUNTER_SWEEP_INTERVAL = 14;
export const HUNTER_SWEEP_REVEAL = 2.8;
export const HUNTER_SWEEP_SPEED = 520;
export const HUNTER_SWEEP_MAX_RADIUS = 3200;
export const HUNTER_HUNT_SPEED = 230; // 略快于普通巡航（终端约 187），慢于加速（约 342）与超曲率（约 793）
/** 猎手巡逻角速度（rad/s）：一圈约 52.4 秒；太阳系轨道 1180 处线速度约 142，低于飞船普通巡航。 */
export const HUNTER_PATROL_ANGULAR_SPEED = 0.12;
export const HUNTER_LOCK_TIME = 11;
export const HUNTER_DECOY_TIME = 9;
export const HUNTER_CATCH_DISTANCE = 38;
/** 目视追踪时，猎手在 1.2 × 目视半径内可持续更新目标位置（超出后只在暴露 ≥45 时尾随）。 */
export const HUNTER_SIGHT_TRACK_FACTOR = 1.2;

/** 猎手警戒等级：每次被截断升 1 级（上限 4 级），扫描波更密、追踪更快。 */
export const HUNTER_ALERT_MAX = 4;
export const HUNTER_ALERT_SPEED_STEP = 10;
export const HUNTER_ALERT_SWEEP_STEP = 1.2;
export const HUNTER_SWEEP_MIN_INTERVAL = 9;

export function getHunterAlertLevel(state) {
  return Math.min(HUNTER_ALERT_MAX, Math.max(0, state.interceptCount || 0));
}

export function getHunterSweepInterval(state) {
  return Math.max(
    HUNTER_SWEEP_MIN_INTERVAL,
    HUNTER_SWEEP_INTERVAL - HUNTER_ALERT_SWEEP_STEP * getHunterAlertLevel(state)
  );
}

export function getHunterHuntSpeed(state) {
  return HUNTER_HUNT_SPEED + HUNTER_ALERT_SPEED_STEP * getHunterAlertLevel(state);
}

/** 静默（完成断电后）或掩护区会屏蔽猎手：扫描波不锁定、追踪被切断。 */
export function isShipHiddenFromHunter(state) {
  return Boolean(isSilentHidden(state) || state.coverType);
}

/**
 * 猎手有效目视半径：随暴露值连续变化（暴露 0 时 0.85×，暴露 100 时 1.15×）。
 * 不再是「进环带就被发现、出环带就绝对安全」的二元判定。
 */
export const HUNTER_SIGHT_EXPOSURE_MIN = 0.85;
export const HUNTER_SIGHT_EXPOSURE_MAX = 1.15;

export function getHunterSightRadius(state, baseRadius) {
  const exposure = clamp(Number(state.exposure) || 0, 0, 100);
  const factor = HUNTER_SIGHT_EXPOSURE_MIN + 0.3 * (exposure / 100);
  return baseRadius * factor;
}

/** 猎手「逼近警告」环系数：进入 有效目视半径 × 1.3 时提示玩家但仍未被发现。 */
export const HUNTER_CAUTION_FACTOR = 1.3;

/** 探索提示：未知目标在距离内的信号强弱（强 / 中 / 弱 / null），随声纳半径与地图尺度同步放宽。 */
export function getSignalHint(distance) {
  if (distance <= 400) return '强';
  if (distance <= 800) return '中';
  if (distance <= 1300) return '弱';
  return null;
}

/** 已发现目标的标签显示半径（超出后只留图标，避免全图标签拥挤）。 */
export const LABEL_RADIUS = 680;

/** 太阳系周期掩体：木星磁暴 9 秒周期（爆发 2.5 秒）、水星耀斑 8 秒周期（爆发 2.4 秒）。 */
export const JUPITER_STORM_PERIOD = 9;
export const JUPITER_STORM_DURATION = 2.5;
export const MERCURY_FLARE_PERIOD = 8;
export const MERCURY_FLARE_DURATION = 2.4;

/**
 * 巡逻猎手的目视侦测：飞船未静默、不在掩护区、没有诱饵干扰，且进入目视半径即被发现。
 * 传入的 sightRadius 已按暴露值缩放（见 getHunterSightRadius）：只要没有静默 / 掩护 / 诱饵，
 * 进入当前有效目视半径就会被巡逻猎手注意到。
 */
export function canHunterSpotShip(state, hunter, sightRadius) {
  if (state.decoy || isShipHiddenFromHunter(state)) return false;
  return Math.hypot(hunter.x - state.ship.x, hunter.y - state.ship.y) < sightRadius;
}

/** 新手校准区（冥王星周围）半径。 */
export const TUTORIAL_CALIBRATION_RADIUS = 280;
export const TUTORIAL_WARN_RADIUS = 220;

/** 声纳波速度（世界单位/秒）与命中判定附加量。 */
export const SONAR_WAVE_SPEED = 340;
export const SONAR_HIT_PADDING = 30;

/** 声纳 / 驱雾半径：基础 420（太阳系可活动面积覆盖约 2.1%），装备监听天线后 560（约 3.7%）。 */
export const SONAR_RADIUS = 420;
export const SONAR_RADIUS_ANTENNA = 560;

/**
 * 该信号当前是否处于强噪声干扰：
 * - 太阳系磁暴 / 小行星带杂音（未装滤波模块）
 * - 金星浓密硫酸云（hasThickClouds，未装滤波模块）
 */
export function isSignalNoisy(state, obj) {
  if (state.modules && state.modules.has('filter')) return false;
  if (state.inStorm || state.ringNoiseActive) return true;
  return Boolean(obj && obj.hasThickClouds);
}

const COVER_TYPES = new Set(['asteroid', 'storm', 'halo', 'tidal']);

/** 掩护区（小行星带 / 磁暴 / 暗物质晕 / 潮汐尘埃带）内暴露值增长减半。 */
export function exposureMultiplier(state) {
  return COVER_TYPES.has(state.coverType) ? 0.5 : 1.0;
}

/**
 * 增加暴露值（就地修改 state.exposure 并返回新值）。
 * 教学阶段（tutorialDone=false）不累计暴露。
 */
export function addExposure(state, amount) {
  if (!state.tutorialDone) return state.exposure;
  state.exposure = clamp(state.exposure + amount * exposureMultiplier(state), 0, 100);
  return state.exposure;
}

export function normalizeAnswer(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase();
}

/** 接收破译可接受的答案列表（默认只有 rx 本身）。 */
export function acceptedDecodeWords(obj) {
  return obj.rxAccepted || [obj.rx];
}

/** 返回规范化后的正确答案；不匹配返回 null。 */
export function isDecodeAccepted(obj, raw) {
  const answer = normalizeAnswer(raw);
  return acceptedDecodeWords(obj).includes(answer) ? answer : null;
}

/**
 * 本次破译是否还能获得盲听奖励：整段信号在打开面板时就必须是盲听锁定（sessionBlind），
 * 并且没有在盲听中猜错过（blindFailed）。
 */
export function canEarnBlindReward(state, obj) {
  return Boolean(state.sessionBlind && obj && !state.blindFailed.has(obj.id));
}

/**
 * 破译猜错的代价：按次计费增加暴露值（见 getDecodeFailExposure）；
 * 盲听中猜错还会永久取消该信号的盲听奖励资格。教学阶段由 addExposure 自身豁免暴露惩罚。
 */
export function applyDecodeFailure(
  state,
  { blind = false, objId = null, attempt = 1, protectedFirst = false } = {}
) {
  if (blind && objId) state.blindFailed.add(objId);
  return addExposure(state, getDecodeFailExposure(attempt, { blind, protectedFirst }));
}

/**
 * 破译成功后的进度结算：记录已掌握字母；只有满足盲听奖励条件时，才额外记录盲听字母、
 * 清零暴露并标记黄金印章。返回是否触发了盲听奖励（界面据此播放提示）。
 */
export function applyDecodeSuccess(state, obj, answer) {
  const reward = canEarnBlindReward(state, obj);
  for (const ch of answer) {
    if (MORSE_MAP[ch]) {
      state.masteredLetters.add(ch);
      if (reward) state.blindLetters.add(ch);
    }
  }
  if (reward) {
    state.blindCleared.add(obj.id);
    state.exposure = 0;
    return true;
  }
  return false;
}

export function isReplyAccepted(obj, decoded) {
  return obj.txAccepted.includes(decoded);
}

/** 第三章 M51 的前置：必须先在 M31 建成跨星系返航信标（m31_solgate）。 */
export function canUnlockM51(state) {
  return state.cleared.has('m31_solgate');
}

/** 终章前置：完成 M31「双核灯塔」与 M51「潮汐引力桥观测站」。 */
export function getEndingPrerequisites(state) {
  const m31Core = state.cleared.has('m31_core');
  const m51Bridge = state.cleared.has('m51_bridge');
  return { m31Core, m51Bridge, ready: m31Core && m51Bridge };
}

export function canAccessEnding(state) {
  return getEndingPrerequisites(state).ready;
}

/**
 * 发报成功后的进度结算（就地修改 state）：
 * 标记已破译/已揭晓、发放模块、按前置条件解锁第二/三章、暗物质港湾清零暴露、记录返航信标与海王星警告。
 * 返回本次结算产生的事件，界面据此逐条提示。
 */
export function applyReplySuccess(state, obj) {
  state.cleared.add(obj.id);
  state.discovered.add(obj.id);

  const events = {
    tutorialFinished: false,
    moduleGained: null,
    chapterUnlocked: null,
    m51Locked: false,
    exposureCleared: false,
    neptuneWarning: null,
    isReturnGate: Boolean(obj.isReturnGate),
  };

  if (obj.id === 'pluto' && !state.tutorialDone) events.tutorialFinished = true;

  if (obj.moduleId && !state.modules.has(obj.moduleId)) {
    state.modules.add(obj.moduleId);
    events.moduleGained = obj.moduleId;
  }
  if (obj.id === 'm31') {
    state.m31Unlocked = true;
    events.chapterUnlocked = 'm31';
  }
  if (obj.id === 'm51') {
    if (canUnlockM51(state)) {
      state.m51Unlocked = true;
      events.chapterUnlocked = 'm51';
    } else {
      events.m51Locked = true;
    }
  }
  // 先扫到 M51 但未解锁的玩家：之后在 M31 建成返航信标时补发第三章解锁。
  if (obj.id === 'm31_solgate' && state.cleared.has('m51') && !state.m51Unlocked) {
    state.m51Unlocked = true;
    events.chapterUnlocked = 'm51';
  }
  if (obj.id === 'm31_halo') {
    state.exposure = 0;
    events.exposureCleared = true;
  }
  if (obj.warningAfter) events.neptuneWarning = obj.warningAfter;
  return events;
}

/** 终章两个结局的文案。 */
export function getEndingCopy(decoded) {
  if (decoded === 'HERE') {
    return {
      icon: '✦',
      title: '结局一：《点燃灯塔的旅人》',
      story:
        '你敲下了 HERE。一束青绿色脉冲穿透大气层，全球寂静了 47 年的灯塔同时亮起微光：“收到你的回声了。原来宇宙里还有人在找我们。”',
    };
  }
  return {
    icon: '◎',
    title: '结局二：《沉默的守望者》',
    story:
      '你敲下了 OFF。飞船的引擎与发射器缓缓熄灭，所有星球波形拉成平静直线。“谢谢你。守住秘密，文明才能走得更远。”',
  };
}

/** 声纳 / 驱雾半径：装备监听天线后 420 → 560（约 +33%）。 */
export function getScanRadius(state) {
  return state.modules.has('antenna') ? SONAR_RADIUS_ANTENNA : SONAR_RADIUS;
}

/** 正式探索默认关闭二叉树辅助，除非已回收自动解码芯片。 */
export function canUseTreeAssist(state) {
  return !state.tutorialDone || state.modules.has('chip');
}

/** 二叉树 / 快捷填入 / 快捷破译等辅助是否可用：需要树辅助权限，且当前信号不是盲听锁定。 */
export function canUseAssist(state) {
  return canUseTreeAssist(state) && !state.sessionBlind;
}

/** HUD 暴露值档位（颜色 + 文案）。 */
export function getExposureLevel(value) {
  if (value >= EXPOSURE_DANGER) return { color: '#ef4444', label: '(高危)' };
  if (value >= EXPOSURE_WARN) return { color: '#fcd34d', label: '(易暴露)' };
  return { color: '#2dd4bf', label: '(安全)' };
}

/**
 * 紧急跃迁落点：在半径 radius 的圆周上挑选离猎手出生点（重置后的位置）最远的候选点。
 * 候选偏移按「离原方向的夹角」从小到大排序，距离相同则优先保持 +0.65 的传统手感。
 */
const JUMP_ANGLE_OFFSETS = [
  0.65, -0.65, 1.3, -1.3, 1.95, -1.95, 2.6, -2.6, 3.14, 0, 0.33, -0.33, 0.98, -0.98, 2.28, -2.28,
];

export function chooseEmergencyJumpPoint(ship, hunterPos, radius) {
  const base = Math.atan2(ship.y, ship.x);
  let best = null;
  for (const offset of JUMP_ANGLE_OFFSETS) {
    const ang = base + offset;
    const x = Math.cos(ang) * radius;
    const y = Math.sin(ang) * radius;
    const dist = Math.hypot(x - hunterPos.x, y - hunterPos.y);
    if (!best || dist > best.distance + 1e-6) {
      best = { x, y, angle: ang, distance: dist };
    }
  }
  return best;
}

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

/** 暴露值每分钟变化速率（%/s）：推进 / 加速 / 超曲率增加，闲置 / 静默衰减。 */
export const EXPOSURE_DECAY_IDLE = 2.5;
export const EXPOSURE_DECAY_SILENT = 9;
export const EXPOSURE_THRUST_RATE = 4.5;
export const EXPOSURE_BOOST_RATE = 14;
export const EXPOSURE_HYPER_RATE = 22;

/** 破译与发报的暴露代价（%）。辅助功能不是免费午餐：快捷操作比手动操作更容易暴露。 */
export const DECODE_FAIL_EXPOSURE = 8;
export const DECODE_ASSIST_EXPOSURE = 10;
export const TX_SUBMIT_EXPOSURE = 10;
export const TX_AUTOFILL_EXPOSURE = 8;

/** 静默退出后的传感器冷却（秒）：期间无法再次进入静默，避免把静默当成零成本开关。 */
export const SILENT_COOLDOWN = 6;

/** 猎手基础参数。 */
export const HUNTER_SWEEP_INTERVAL = 14;
export const HUNTER_SWEEP_REVEAL = 2.8;
export const HUNTER_SWEEP_SPEED = 520;
export const HUNTER_SWEEP_MAX_RADIUS = 3200;
export const HUNTER_HUNT_SPEED = 280; // 略快于普通巡航（终端约 249），慢于加速（约 451）与超曲率（约 979）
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

/** 静默或掩护区会屏蔽猎手：扫描波不锁定、追踪被切断。 */
export function isShipHiddenFromHunter(state) {
  return Boolean(state.silentMode || state.coverType);
}

/**
 * 巡逻猎手的目视侦测：飞船未静默、不在掩护区、没有诱饵干扰，且进入目视半径即被发现。
 * 与暴露值无关——只要没有静默又和猎手处在同一片空域，巡逻猎手就会注意到你。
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

/** 掩护区（小行星带 / 磁暴 / 耀斑）内暴露值增长减半。 */
export function exposureMultiplier(state) {
  return state.coverType === 'asteroid' || state.coverType === 'storm' ? 0.5 : 1.0;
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
 * 破译猜错的代价：增加暴露值；盲听中猜错还会永久取消该信号的盲听奖励资格。
 * 教学阶段由 addExposure 自身豁免暴露惩罚。
 */
export function applyDecodeFailure(state, { blind = false, objId = null } = {}) {
  if (blind && objId) state.blindFailed.add(objId);
  return addExposure(state, DECODE_FAIL_EXPOSURE);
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

/**
 * 发报成功后的进度结算（就地修改 state）：
 * 标记已破译/已揭晓、发放探测器模块、解锁第二/三章、暗物质港湾清零暴露、记录返航信标。
 * 返回本次结算产生的事件，界面据此逐条提示。
 */
export function applyReplySuccess(state, obj) {
  state.cleared.add(obj.id);
  state.discovered.add(obj.id);

  const events = {
    tutorialFinished: false,
    moduleGained: null,
    chapterUnlocked: null,
    exposureCleared: false,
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
    state.m51Unlocked = true;
    events.chapterUnlocked = 'm51';
  }
  if (obj.id === 'm31_halo') {
    state.exposure = 0;
    events.exposureCleared = true;
  }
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

/** 声纳 / 驱雾半径：装备监听天线后 +35%。 */
export function getScanRadius(state) {
  return state.modules.has('antenna') ? 460 : 340;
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

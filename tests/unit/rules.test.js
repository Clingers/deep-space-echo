import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/core/state.js';
import { UNIVERSES } from '../../src/core/chapters.js';
import { findObject } from '../../src/data/index.js';
import {
  DECODE_ASSIST_EXPOSURE,
  DECODE_FAIL_EXPOSURE,
  DECODE_FAIL_FIRST_EXPOSURE,
  DECODE_FAIL_REPEAT_EXPOSURE,
  DECODE_NEWCOMER_PROTECT_CLEARED,
  EXPOSURE_DANGER,
  EXPOSURE_BOOST_RATE,
  EXPOSURE_DECAY_IDLE,
  EXPOSURE_DECAY_SILENT,
  EXPOSURE_HYPER_RATE,
  EXPOSURE_THRUST_RATE,
  EXPOSURE_HUNT,
  EXPOSURE_WARN,
  HUNTER_ALERT_MAX,
  HUNTER_CAUTION_FACTOR,
  HUNTER_HUNT_SPEED,
  HUNTER_JUMP_EXPOSURE,
  HUNTER_PATROL_ANGULAR_SPEED,
  HUNTER_SIGHT_TRACK_FACTOR,
  HUNTER_SWEEP_MAX_RADIUS,
  LABEL_RADIUS,
  MODULE_TOTAL,
  PHASE_POWER_DOWN,
  PHASE_SILENT_COOLDOWN,
  SHIP_BOOST_THRUST,
  SHIP_DAMP,
  SHIP_HYPER_THRUST,
  SHIP_THRUST,
  SILENT_COOLDOWN,
  SILENT_POWER_DOWN,
  SONAR_RADIUS,
  SONAR_RADIUS_ANTENNA,
  TUTORIAL_CALIBRATION_RADIUS,
  WARP_CAP_DRAIN,
  WARP_CAP_MAX,
  WARP_CAP_RECHARGE,
  TX_SUBMIT_EXPOSURE,
  WARP_ARRIVAL_DROP,
  WARP_GATE_EXPOSURE,
  acceptedDecodeWords,
  addExposure,
  applyDecodeFailure,
  applyDecodeSuccess,
  applyReplySuccess,
  canAccessEnding,
  canEarnBlindReward,
  canHunterSpotShip,
  canUnlockM51,
  canUseAssist,
  canUseTreeAssist,
  chooseEmergencyJumpPoint,
  exposureMultiplier,
  getEndingCopy,
  getAutofillExposure,
  getDecodeFailExposure,
  getDecayRate,
  getEndingPrerequisites,
  getExposureLevel,
  getHunterAlertLevel,
  getHunterHuntSpeed,
  getHunterSightRadius,
  getHunterSweepInterval,
  getScanRadius,
  getSignalHint,
  getSilentCooldown,
  getSilentPowerDown,
  getTerminalSpeed,
  isDecodeAccepted,
  isReplyAccepted,
  isShipHiddenFromHunter,
  isSignalNoisy,
  isSilentHidden,
  normalizeAnswer,
  shuffleChoices,
} from '../../src/core/rules.js';

function fresh(overrides = {}) {
  return Object.assign(createInitialState(), overrides);
}

describe('暴露值规则', () => {
  it('阈值常量与旧版数值一致', () => {
    expect(EXPOSURE_WARN).toBe(35);
    expect(EXPOSURE_HUNT).toBe(45);
    expect(EXPOSURE_DANGER).toBe(70);
    expect(HUNTER_JUMP_EXPOSURE).toBe(15);
    expect(WARP_GATE_EXPOSURE).toBe(12);
    expect(WARP_ARRIVAL_DROP).toBe(30);
    expect(TUTORIAL_CALIBRATION_RADIUS).toBe(280);
    expect(HUNTER_SWEEP_MAX_RADIUS).toBe(3200);
  });

  it('P0 平衡数值：低衰减、辅助与猜错有代价、静默有冷却、猎手提速', () => {
    expect(EXPOSURE_DECAY_IDLE).toBe(2.5);
    expect(EXPOSURE_DECAY_SILENT).toBe(9);
    expect(EXPOSURE_THRUST_RATE).toBe(3.5);
    expect(EXPOSURE_BOOST_RATE).toBe(10.5);
    expect(EXPOSURE_HYPER_RATE).toBe(18);
    expect(DECODE_FAIL_EXPOSURE).toBe(8);
    expect(DECODE_FAIL_FIRST_EXPOSURE).toBe(12);
    expect(DECODE_FAIL_REPEAT_EXPOSURE).toBe(20);
    expect(DECODE_NEWCOMER_PROTECT_CLEARED).toBe(3);
    expect(DECODE_ASSIST_EXPOSURE).toBe(18);
    expect(TX_SUBMIT_EXPOSURE).toBe(10);
    expect(SILENT_COOLDOWN).toBe(6);
    expect(SILENT_POWER_DOWN).toBe(1.0);
    expect(PHASE_SILENT_COOLDOWN).toBe(3);
    expect(PHASE_POWER_DOWN).toBe(0.4);
    expect(HUNTER_HUNT_SPEED).toBe(230);
    expect(HUNTER_PATROL_ANGULAR_SPEED).toBe(0.12);
    expect(HUNTER_ALERT_MAX).toBe(4);
    expect(HUNTER_SIGHT_TRACK_FACTOR).toBe(1.2);
    expect(MODULE_TOTAL).toBe(5);
  });

  it('静默断电窗口：未完成断电时不算隐蔽，第五模块「潮汐谐振器」缩短断电与冷却', () => {
    const s = fresh({ tutorialDone: true });
    expect(getSilentCooldown(s)).toBe(SILENT_COOLDOWN);
    expect(getSilentPowerDown(s)).toBe(SILENT_POWER_DOWN);
    s.modules.add('phase');
    expect(getSilentCooldown(s)).toBe(PHASE_SILENT_COOLDOWN);
    expect(getSilentPowerDown(s)).toBe(PHASE_POWER_DOWN);

    s.silentMode = true;
    s.silentPowerDown = 0.5;
    expect(isSilentHidden(s)).toBe(false);
    expect(isShipHiddenFromHunter(s)).toBe(false);
    const nearHunter = { x: s.ship.x + 80, y: s.ship.y - 40 };
    expect(canHunterSpotShip(s, nearHunter, 460)).toBe(true);
    s.silentPowerDown = 0;
    expect(isSilentHidden(s)).toBe(true);
    expect(isShipHiddenFromHunter(s)).toBe(true);
    expect(canHunterSpotShip(s, nearHunter, 460)).toBe(false);
  });

  it('信号噪声判定：磁暴 / 小行星带 / 金星硫酸云在未装滤波模块时生效', () => {
    const s = fresh({ tutorialDone: true });
    const mars = findObject('mars');
    const venus = findObject('venus');
    expect(isSignalNoisy(s, mars)).toBe(false);
    s.inStorm = true;
    expect(isSignalNoisy(s, mars)).toBe(true);
    s.inStorm = false;
    s.ringNoiseActive = true;
    expect(isSignalNoisy(s, mars)).toBe(true);
    s.ringNoiseActive = false;
    expect(isSignalNoisy(s, venus)).toBe(true);
    expect(isSignalNoisy(s, findObject('earth'))).toBe(false);
    s.modules.add('filter');
    s.inStorm = true;
    s.ringNoiseActive = true;
    expect(isSignalNoisy(s, mars)).toBe(false);
    expect(isSignalNoisy(s, venus)).toBe(false);
  });

  it('河外星系掩护区（暗物质晕 / 潮汐尘埃带）同样让暴露增长减半', () => {
    const s = fresh({ tutorialDone: true });
    for (const cover of ['halo', 'tidal']) {
      s.coverType = cover;
      expect(exposureMultiplier(s)).toBe(0.5);
      expect(isShipHiddenFromHunter(s)).toBe(true);
    }
    s.coverType = 'unknown';
    expect(exposureMultiplier(s)).toBe(1);
  });

  it('暴露值连续缩放猎手目视半径：0 暴露 0.85×，50 暴露 1.0×，100 暴露 1.15×', () => {
    const s = fresh({ tutorialDone: true });
    expect(getHunterSightRadius(s, 460)).toBeCloseTo(460 * 0.85, 6);
    s.exposure = 50;
    expect(getHunterSightRadius(s, 460)).toBeCloseTo(460, 6);
    s.exposure = 100;
    expect(getHunterSightRadius(s, 460)).toBeCloseTo(460 * 1.15, 6);
    s.exposure = 999;
    expect(getHunterSightRadius(s, 300)).toBeCloseTo(300 * 1.15, 6);
    s.exposure = -50;
    expect(getHunterSightRadius(s, 300)).toBeCloseTo(300 * 0.85, 6);
    expect(HUNTER_CAUTION_FACTOR).toBe(1.3);
    expect(LABEL_RADIUS).toBe(680);
  });

  it('未知目标接近提示按距离分级：≤400 强 / ≤800 中 / ≤1300 弱 / 更远无提示', () => {
    expect(getSignalHint(0)).toBe('强');
    expect(getSignalHint(400)).toBe('强');
    expect(getSignalHint(401)).toBe('中');
    expect(getSignalHint(800)).toBe('中');
    expect(getSignalHint(801)).toBe('弱');
    expect(getSignalHint(1300)).toBe('弱');
    expect(getSignalHint(1301)).toBeNull();
  });

  it('教学阶段（tutorialDone=false）不累计暴露值', () => {
    const s = fresh();
    addExposure(s, 50);
    expect(s.exposure).toBe(0);
  });

  it('正式探索按掩护类型倍率累计：小行星带 / 磁暴减半，其余原倍', () => {
    const s = fresh({ tutorialDone: true });
    expect(exposureMultiplier(s)).toBe(1);
    s.coverType = 'storm';
    expect(exposureMultiplier(s)).toBe(0.5);
    s.coverType = 'asteroid';
    expect(exposureMultiplier(s)).toBe(0.5);
    addExposure(s, 20);
    expect(s.exposure).toBe(10);
    s.coverType = '';
    addExposure(s, 20);
    expect(s.exposure).toBe(30);
  });

  it('暴露值始终夹在 0..100 之间', () => {
    const s = fresh({ tutorialDone: true, exposure: 95 });
    addExposure(s, 30);
    expect(s.exposure).toBe(100);
    addExposure(s, -200);
    expect(s.exposure).toBe(0);
  });

  it('HUD 档位：<35 安全，35..69 易暴露，≥70 高危', () => {
    expect(getExposureLevel(0)).toMatchObject({ color: '#2dd4bf', label: '(安全)' });
    expect(getExposureLevel(34.9)).toMatchObject({ label: '(安全)' });
    expect(getExposureLevel(35)).toMatchObject({ color: '#fcd34d', label: '(易暴露)' });
    expect(getExposureLevel(69)).toMatchObject({ label: '(易暴露)' });
    expect(getExposureLevel(70)).toMatchObject({ color: '#ef4444', label: '(高危)' });
    expect(getExposureLevel(100)).toMatchObject({ label: '(高危)' });
  });
});

describe('猎手侦测规则', () => {
  it('目视侦测：未静默、不在掩护区、无诱饵且严格进入半径才成立（与暴露值无关）', () => {
    const s = fresh({ tutorialDone: true, exposure: 0 });
    s.ship.x = 0;
    s.ship.y = 0;
    const hunter = { x: 100, y: 0 };

    expect(canHunterSpotShip(s, hunter, 460)).toBe(true);
    expect(canHunterSpotShip(s, { x: 460, y: 0 }, 460)).toBe(false);
    expect(canHunterSpotShip(s, { x: 459, y: 0 }, 460)).toBe(true);

    s.silentMode = true;
    expect(canHunterSpotShip(s, hunter, 460)).toBe(false);
    s.silentMode = false;
    s.coverType = 'asteroid';
    expect(canHunterSpotShip(s, hunter, 460)).toBe(false);
    s.coverType = '';
    s.decoy = { x: 0, y: 0, life: 5 };
    expect(canHunterSpotShip(s, hunter, 460)).toBe(false);
  });

  it('静默或掩护区视为隐蔽：屏蔽扫描波锁定并切断猎手追踪', () => {
    const s = fresh({ tutorialDone: true });
    expect(isShipHiddenFromHunter(s)).toBe(false);
    s.silentMode = true;
    expect(isShipHiddenFromHunter(s)).toBe(true);
    s.silentMode = false;
    s.coverType = 'storm';
    expect(isShipHiddenFromHunter(s)).toBe(true);
  });

  it('猎手基础追踪速度高于普通推进终端速度、低于加速终端速度', () => {
    // 与 updateMovement 一致的阻尼模型：v_term = thrust * dt * k / (1 - k)，dt = 1/60，每秒阻尼 0.28。
    const cruise = getTerminalSpeed(SHIP_THRUST);
    const boost = getTerminalSpeed(SHIP_BOOST_THRUST);
    const hyper = getTerminalSpeed(SHIP_HYPER_THRUST);
    expect(SHIP_DAMP).toBe(0.28);
    expect(cruise).toBeCloseTo(186.5, 1);
    expect(boost).toBeCloseTo(342.0, 1);
    expect(hyper).toBeCloseTo(792.8, 1);
    expect(HUNTER_HUNT_SPEED).toBeGreaterThan(cruise);
    expect(HUNTER_HUNT_SPEED).toBeLessThan(boost);
    // 超曲率至少是加速的 2 倍，保留「长距离高速跃迁」的定位。
    expect(hyper).toBeGreaterThan(boost * 2);
    // 即使警戒拉满，追踪速度仍慢于加速巡航，玩家始终可以通过加速甩开。
    const maxAlert = fresh({ interceptCount: 99 });
    expect(getHunterAlertLevel(maxAlert)).toBe(HUNTER_ALERT_MAX);
    expect(getHunterHuntSpeed(maxAlert)).toBeLessThan(boost);
    // 巡逻线速度同样低于普通巡航：太阳系轨道 1180 × 0.12 ≈ 142，一圈约 52.4 秒。
    expect(UNIVERSES.solar.hunterOrbit * HUNTER_PATROL_ANGULAR_SPEED).toBeLessThan(cruise);
    expect((Math.PI * 2) / HUNTER_PATROL_ANGULAR_SPEED).toBeGreaterThan(50);
  });

  it('地图尺度与曲率电容：声纳覆盖提升、单次满槽超曲率也飞不出太阳系半径', () => {
    // 满槽 100：消耗 36/s ≈ 2.78 秒，回充 22/s ≈ 4.55 秒。
    expect(WARP_CAP_MAX / WARP_CAP_DRAIN).toBeCloseTo(2.78, 2);
    expect(WARP_CAP_MAX / WARP_CAP_RECHARGE).toBeCloseTo(4.55, 2);
    const solar = UNIVERSES.solar;
    const baseCoverage = (getScanRadius(fresh()) / solar.mapRadius) ** 2;
    const antennaState = fresh();
    antennaState.modules.add('antenna');
    const antennaCoverage = (getScanRadius(antennaState) / solar.mapRadius) ** 2;
    expect(baseCoverage).toBeGreaterThan(0.02);
    expect(antennaCoverage).toBeGreaterThan(0.035);
    // 以终端速度飞完整个电容（未计起步加速与追踪消耗）也覆盖不了太阳系半径 2900。
    const capBurst = getTerminalSpeed(SHIP_HYPER_THRUST) * (WARP_CAP_MAX / WARP_CAP_DRAIN);
    expect(capBurst).toBeLessThan(solar.mapRadius);
    // 太阳系直径 5800：加速巡航约 17 秒、超曲率约 7.3 秒。
    expect((solar.mapRadius * 2) / getTerminalSpeed(SHIP_BOOST_THRUST)).toBeGreaterThan(15);
    expect((solar.mapRadius * 2) / getTerminalSpeed(SHIP_HYPER_THRUST)).toBeGreaterThan(6.5);
    // 移动暴露下调后，每 1000 单位的暴露代价回到地图减速前水平（±6% 以内）。
    const perDistance = (rate, thrust) => (rate / getTerminalSpeed(thrust)) * 1000;
    const oldPerDistance = [
      (4.5 / getTerminalSpeed(320)) * 1000,
      (14 / getTerminalSpeed(580)) * 1000,
      (22 / getTerminalSpeed(1260)) * 1000,
    ];
    const newPerDistance = [
      perDistance(EXPOSURE_THRUST_RATE, SHIP_THRUST),
      perDistance(EXPOSURE_BOOST_RATE, SHIP_BOOST_THRUST),
      perDistance(EXPOSURE_HYPER_RATE, SHIP_HYPER_THRUST),
    ];
    for (let i = 0; i < 3; i++) {
      expect(newPerDistance[i] / oldPerDistance[i]).toBeGreaterThan(0.94);
      expect(newPerDistance[i] / oldPerDistance[i]).toBeLessThan(1.06);
    }
    // 满槽超曲率（约 2.78 秒）约 +50 暴露（旧版 61），比第 37 条时的 22/s 低约 18%。
    expect((EXPOSURE_HYPER_RATE * WARP_CAP_MAX) / WARP_CAP_DRAIN).toBeCloseTo(50, 6);
  });

  it('猎手警戒等级：每次截断 +1（上限 4），追踪更快、扫描间隔更短', () => {
    const calm = fresh();
    expect(getHunterAlertLevel(calm)).toBe(0);
    expect(getHunterHuntSpeed(calm)).toBe(230);
    expect(getHunterSweepInterval(calm)).toBe(14);

    const once = fresh({ interceptCount: 1 });
    expect(getHunterHuntSpeed(once)).toBe(240);
    expect(getHunterSweepInterval(once)).toBeCloseTo(12.8, 5);

    const capped = fresh({ interceptCount: HUNTER_ALERT_MAX + 10 });
    expect(getHunterHuntSpeed(capped)).toBe(230 + 10 * HUNTER_ALERT_MAX);
    expect(getHunterSweepInterval(capped)).toBeCloseTo(9.2, 5);
    // 负数或缺失按 0 级处理
    expect(getHunterAlertLevel({ interceptCount: -3 })).toBe(0);
    expect(getHunterAlertLevel({})).toBe(0);
  });
});

describe('接收破译', () => {
  it('normalizeAnswer 去首尾空白并转大写', () => {
    expect(normalizeAnswer('  echo ')).toBe('ECHO');
    expect(normalizeAnswer(null)).toBe('');
    expect(normalizeAnswer(undefined)).toBe('');
  });

  it('默认只接受 rx；有 rxAccepted 时按列表接受', () => {
    const mars = findObject('mars');
    expect(acceptedDecodeWords(mars)).toEqual(['DONT']);
    expect(isDecodeAccepted(mars, ' dont ')).toBe('DONT');
    expect(isDecodeAccepted(mars, 'HOME')).toBeNull();

    const custom = { id: 'x', rx: 'FOX', rxAccepted: ['FOX', 'BOX'] };
    expect(isDecodeAccepted(custom, 'box')).toBe('BOX');
    expect(isDecodeAccepted(custom, 'FOX')).toBe('FOX');
    expect(isDecodeAccepted(custom, 'NOPE')).toBeNull();
  });

  it('全部数据对象用 rx 本身都能通过破译校验', () => {
    const ids = [
      'mercury',
      'venus',
      'earth',
      'mars',
      'ceres',
      'jupiter',
      'saturn',
      'uranus',
      'neptune',
      'pluto',
      'voyager',
      'm31',
      'm51',
      'm31_core',
      'm51_bridge',
    ];
    for (const id of ids) {
      const obj = findObject(id);
      expect(isDecodeAccepted(obj, obj.rx), id).toBe(obj.rx);
    }
  });

  it('破译成功记录已掌握字母；非盲听不动暴露值', () => {
    const s = fresh({ tutorialDone: true, exposure: 40 });
    const obj = { id: 'm31', rx: 'ECHO' };
    const reward = applyDecodeSuccess(s, obj, 'ECHO');
    expect(reward).toBe(false);
    expect([...s.masteredLetters].sort()).toEqual(['C', 'E', 'H', 'O']);
    expect(s.blindLetters.size).toBe(0);
    expect(s.blindCleared.size).toBe(0);
    expect(s.exposure).toBe(40);
  });

  it('盲听破译：会话锁定为盲听且未猜错时，额外记录金徽字母、清零暴露值并触发奖励标记', () => {
    const s = fresh({ tutorialDone: true, exposure: 62, sessionBlind: true });
    const obj = { id: 'mars', rx: 'DONT' };
    expect(canEarnBlindReward(s, obj)).toBe(true);
    const reward = applyDecodeSuccess(s, obj, 'DONT');
    expect(reward).toBe(true);
    expect([...s.masteredLetters].sort()).toEqual(['D', 'N', 'O', 'T']);
    expect([...s.blindLetters].sort()).toEqual(['D', 'N', 'O', 'T']);
    expect(s.blindCleared.has('mars')).toBe(true);
    expect(s.exposure).toBe(0);
  });

  it('仅打开盲听开关（非会话锁定）或盲听中猜错过，都不授予盲听奖励', () => {
    const obj = { id: 'mars', rx: 'DONT' };
    const s1 = fresh({ tutorialDone: true, exposure: 40, blindMode: true });
    expect(canEarnBlindReward(s1, obj)).toBe(false);
    expect(applyDecodeSuccess(s1, obj, 'DONT')).toBe(false);
    expect(s1.blindCleared.size).toBe(0);
    expect(s1.blindLetters.size).toBe(0);
    expect(s1.exposure).toBe(40);
    expect([...s1.masteredLetters].sort()).toEqual(['D', 'N', 'O', 'T']);

    const s2 = fresh({ tutorialDone: true, exposure: 40, sessionBlind: true });
    applyDecodeFailure(s2, { blind: true, objId: 'mars' });
    expect(s2.exposure).toBe(48);
    expect(s2.blindFailed.has('mars')).toBe(true);
    expect(canEarnBlindReward(s2, obj)).toBe(false);
    expect(applyDecodeSuccess(s2, obj, 'DONT')).toBe(false);
    expect(s2.blindCleared.size).toBe(0);
    expect(s2.blindLetters.size).toBe(0);
    expect(s2.exposure).toBe(48);
    // 只取消猜错信号的资格，其他信号仍可正常盲听
    expect(canEarnBlindReward(s2, { id: 'venus', rx: 'ACID' })).toBe(true);
  });

  it('破译失败代价：盲听 +8、非盲听第一次 +12（掩护减半），教学阶段豁免；猜错会取消该信号的盲听资格', () => {
    const s = fresh({ tutorialDone: true, exposure: 10 });
    expect(applyDecodeFailure(s, { blind: true, objId: 'mars' })).toBe(18);
    expect(s.blindFailed.has('mars')).toBe(true);
    s.coverType = 'asteroid';
    expect(applyDecodeFailure(s)).toBe(24); // 非盲听第一次 +12，掩护减半 +6

    // 教学阶段：暴露值不变，但盲听资格仍会被取消
    const t = fresh({ exposure: 10, sessionBlind: true });
    expect(applyDecodeFailure(t, { blind: true, objId: 'mars' })).toBe(10);
    expect(t.blindFailed.has('mars')).toBe(true);
  });
});

describe('堵猜测绕过（最小版）', () => {
  it('shuffleChoices：注入固定 rng 顺序变化，且不修改原数组', () => {
    const choices = ['DONT', 'HOME', 'DENT'];
    const seq = [0, 0];
    const shuffled = shuffleChoices(choices, () => seq.shift());
    expect(shuffled).toEqual(['HOME', 'DENT', 'DONT']);
    expect(choices).toEqual(['DONT', 'HOME', 'DENT']);
    expect([...shuffled].sort()).toEqual([...choices].sort());
  });

  it('shuffleChoices：1000 次洗牌答案位置三档分布均 >25%（防洗牌实现写歪）', () => {
    const counts = [0, 0, 0];
    for (let i = 0; i < 1000; i++) {
      counts[shuffleChoices(['ANSWER', 'B', 'C']).indexOf('ANSWER')] += 1;
    }
    for (const c of counts) expect(c).toBeGreaterThan(250);
  });

  it('getDecodeFailExposure：第 1/2/3 次为 12/20/20，新手保护第一次与盲听恒为 8', () => {
    expect(getDecodeFailExposure(1)).toBe(12);
    expect(getDecodeFailExposure(2)).toBe(20);
    expect(getDecodeFailExposure(3)).toBe(20);
    expect(getDecodeFailExposure(1, { protectedFirst: true })).toBe(8);
    expect(getDecodeFailExposure(2, { protectedFirst: true })).toBe(20);
    expect(getDecodeFailExposure(1, { blind: true })).toBe(8);
    expect(getDecodeFailExposure(3, { blind: true })).toBe(8);
  });

  it('getAutofillExposure：词长 1/2/3/4 → 7/10/13/16', () => {
    expect(getAutofillExposure('E')).toBe(7);
    expect(getAutofillExposure('OK')).toBe(10);
    expect(getAutofillExposure('VGR')).toBe(13);
    expect(getAutofillExposure('HEAR')).toBe(16);
  });

  it('getDecayRate：面板内闲置为 0，探索为 2.5，静默完成断电为 9（面板内保留）', () => {
    expect(getDecayRate(fresh({ gameState: 'decode' }))).toBe(0);
    expect(getDecayRate(fresh({ gameState: 'reply' }))).toBe(0);
    expect(getDecayRate(fresh({ gameState: 'explore' }))).toBe(2.5);
    expect(getDecayRate(fresh({ gameState: 'decode', silentMode: true, silentPowerDown: 0 }))).toBe(9);
    expect(getDecayRate(fresh({ gameState: 'explore', silentMode: true, silentPowerDown: 0 }))).toBe(9);
    // 静默断电未完成：面板内按闲置口径为 0，探索中为 2.5
    expect(getDecayRate(fresh({ gameState: 'decode', silentMode: true, silentPowerDown: 0.5 }))).toBe(0);
    expect(getDecayRate(fresh({ gameState: 'explore', silentMode: true, silentPowerDown: 0.5 }))).toBe(2.5);
  });
});

describe('发报回复结算', () => {
  it('isReplyAccepted 只在 txAccepted 列表内通过', () => {
    const voyager = findObject('voyager');
    expect(isReplyAccepted(voyager, 'VGR')).toBe(true);
    expect(isReplyAccepted(voyager, 'OK')).toBe(true);
    expect(isReplyAccepted(voyager, 'HI')).toBe(false);
  });

  it('普通目标：标记 cleared/discovered，并发放唯一模块', () => {
    const s = fresh({ tutorialDone: true });
    const probe = findObject('voyager');
    const events = applyReplySuccess(s, probe);
    expect(s.cleared.has('voyager')).toBe(true);
    expect(s.discovered.has('voyager')).toBe(true);
    expect(s.modules.has('antenna')).toBe(true);
    expect(events).toMatchObject({
      tutorialFinished: false,
      moduleGained: 'antenna',
      chapterUnlocked: null,
      exposureCleared: false,
      isReturnGate: false,
    });

    // 重复结算不会重复发模块
    const again = applyReplySuccess(s, probe);
    expect(again.moduleGained).toBeNull();
    expect(s.modules.size).toBe(1);
  });

  it('冥王星：仅在尚未结束教学时触发 tutorialFinished', () => {
    const pluto = findObject('pluto');
    const s1 = fresh();
    expect(applyReplySuccess(s1, pluto).tutorialFinished).toBe(true);

    const s2 = fresh({ tutorialDone: true });
    expect(applyReplySuccess(s2, pluto).tutorialFinished).toBe(false);
    expect(s2.cleared.has('pluto')).toBe(true);
  });

  it('M31 / M51 星系解锁对应章节；m31_halo 清零暴露值', () => {
    const s = fresh({ tutorialDone: true, exposure: 55 });
    expect(applyReplySuccess(s, findObject('m31')).chapterUnlocked).toBe('m31');
    expect(s.m31Unlocked).toBe(true);
    expect(s.m51Unlocked).toBe(false);

    // M51 需要先在 M31 建成返航信标（m31_solgate）。
    expect(canUnlockM51(s)).toBe(false);
    const locked = applyReplySuccess(s, findObject('m51'));
    expect(locked.chapterUnlocked).toBeNull();
    expect(locked.m51Locked).toBe(true);
    expect(s.m51Unlocked).toBe(false);
    expect(s.cleared.has('m51')).toBe(true);

    // 之后再建成 m31_solgate 会补发第三章解锁。
    const gate = applyReplySuccess(s, findObject('m31_solgate'));
    expect(gate.chapterUnlocked).toBe('m51');
    expect(s.m51Unlocked).toBe(true);

    const haloEvents = applyReplySuccess(s, findObject('m31_halo'));
    expect(haloEvents.exposureCleared).toBe(true);
    expect(s.exposure).toBe(0);
  });

  it('M31 返航信标已建成时，扫描 M51 立即解锁第三章', () => {
    const s = fresh({ tutorialDone: true });
    s.cleared.add('m31_solgate');
    expect(canUnlockM51(s)).toBe(true);
    const ev = applyReplySuccess(s, findObject('m51'));
    expect(ev.chapterUnlocked).toBe('m51');
    expect(ev.m51Locked).toBe(false);
    expect(s.m51Unlocked).toBe(true);
  });

  it('海王星 warningAfter：回复成功时返回猎手警告事件，其余目标为 null', () => {
    const s = fresh({ tutorialDone: true });
    const neptune = findObject('neptune');
    const ev = applyReplySuccess(s, neptune);
    expect(ev.neptuneWarning).toBe(neptune.warningAfter);
    expect(ev.neptuneWarning).toContain('猎手');
    expect(applyReplySuccess(s, findObject('mars')).neptuneWarning).toBeNull();
  });

  it('终章前置：必须同时清除 m31_core 与 m51_bridge', () => {
    const s = fresh({ tutorialDone: true });
    expect(getEndingPrerequisites(s)).toEqual({ m31Core: false, m51Bridge: false, ready: false });
    expect(canAccessEnding(s)).toBe(false);
    s.cleared.add('m31_core');
    expect(getEndingPrerequisites(s)).toEqual({ m31Core: true, m51Bridge: false, ready: false });
    expect(canAccessEnding(s)).toBe(false);
    s.cleared.add('m51_bridge');
    expect(getEndingPrerequisites(s)).toEqual({ m31Core: true, m51Bridge: true, ready: true });
    expect(canAccessEnding(s)).toBe(true);
  });

  it('返航信标标记 isReturnGate 事件', () => {
    const s = fresh({ tutorialDone: true });
    for (const id of ['m31_solgate', 'm51_solgate', 'm31_solgate']) {
      const ev = applyReplySuccess(s, findObject(id));
      expect(ev.isReturnGate, id).toBe(true);
    }
    expect(applyReplySuccess(s, findObject('m31_core')).isReturnGate).toBe(false);
  });
});

describe('终章、声纳与辅助规则', () => {
  it('HERE / OFF 返回两套不同结局文案', () => {
    const here = getEndingCopy('HERE');
    const off = getEndingCopy('OFF');
    expect(here.title).toBe('结局一：《点燃灯塔的旅人》');
    expect(here.story).toContain('HERE');
    expect(here.icon).toBe('✦');
    expect(off.title).toBe('结局二：《沉默的守望者》');
    expect(off.story).toContain('OFF');
    expect(off.icon).toBe('◎');
    expect(getEndingCopy('任意其他值').title).toBe(off.title);
  });

  it('声纳 / 驱雾半径：监听天线 560，否则 420', () => {
    const s = fresh();
    expect(SONAR_RADIUS).toBe(420);
    expect(SONAR_RADIUS_ANTENNA).toBe(560);
    expect(getScanRadius(s)).toBe(420);
    s.modules.add('antenna');
    expect(getScanRadius(s)).toBe(560);
  });

  it('二叉树辅助：教学阶段可用；正式探索默认关闭，回收芯片后恢复', () => {
    const s = fresh();
    expect(canUseTreeAssist(s)).toBe(true);
    s.tutorialDone = true;
    expect(canUseTreeAssist(s)).toBe(false);
    s.modules.add('chip');
    expect(canUseTreeAssist(s)).toBe(true);
  });

  it('紧急跃迁落点：在圆周候选点中选离猎手出生点最远的一个', () => {
    const hunter = { x: -1150, y: -900 };
    const hunterDist = Math.hypot(hunter.x, hunter.y);
    // 无论被截断时飞船在哪个方位，落点都应远离重置后的猎手出生点（接近「圆半径 + 猎手到日距离」的理论最大值）。
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ship = { x: Math.cos(a) * 900, y: Math.sin(a) * 900 };
      const jump = chooseEmergencyJumpPoint(ship, hunter, 1720);
      expect(Math.hypot(jump.x, jump.y)).toBeCloseTo(1720, 6);
      expect(jump.distance).toBeGreaterThan(1720 + hunterDist - 320);
      // 落点必须远在猎手最大有效目视半径（460 × 1.15 = 529）之外。
      expect(jump.distance).toBeGreaterThan(460 * 1.15 + 1000);
    }

    const m31Hunter = { x: -760, y: -480 };
    const remote = chooseEmergencyJumpPoint({ x: 300, y: -500 }, m31Hunter, 1180);
    expect(Math.hypot(remote.x, remote.y)).toBeCloseTo(1180, 6);
    expect(remote.distance).toBeGreaterThan(1180 + 760 - 200);
    expect(remote.distance).toBeGreaterThan(300 * 1.15 + 1000);
    // 候选取自固定偏移集合：任意落点与猎手出生点的距离都不小于「离原方向 ±0.65」的历史落点。
    const fromSpawn = chooseEmergencyJumpPoint({ x: 0, y: 1120 }, m31Hunter, 1180);
    const legacyAngle = Math.atan2(1120, 0) + 0.65;
    const legacy = Math.hypot(
      Math.cos(legacyAngle) * 1180 - m31Hunter.x,
      Math.sin(legacyAngle) * 1180 - m31Hunter.y
    );
    expect(fromSpawn.distance).toBeGreaterThanOrEqual(legacy - 1e-6);
  });

  it('辅助闸门：教学 / 芯片提供树辅助，但盲听锁定的会话一律禁用快捷破译与快捷填入', () => {
    const s = fresh();
    expect(canUseAssist(s)).toBe(true);
    s.sessionBlind = true;
    expect(canUseTreeAssist(s)).toBe(true);
    expect(canUseAssist(s)).toBe(false);
    s.sessionBlind = false;
    s.tutorialDone = true;
    expect(canUseAssist(s)).toBe(false);
    s.modules.add('chip');
    expect(canUseAssist(s)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/core/state.js';
import { findObject } from '../../src/data/index.js';
import {
  EXPOSURE_DANGER,
  EXPOSURE_HUNT,
  EXPOSURE_WARN,
  HUNTER_JUMP_EXPOSURE,
  HUNTER_SWEEP_MAX_RADIUS,
  TUTORIAL_CALIBRATION_RADIUS,
  WARP_ARRIVAL_DROP,
  WARP_GATE_EXPOSURE,
  acceptedDecodeWords,
  addExposure,
  applyDecodeSuccess,
  applyReplySuccess,
  canHunterSpotShip,
  canUseTreeAssist,
  exposureMultiplier,
  getEndingCopy,
  getExposureLevel,
  getScanRadius,
  isDecodeAccepted,
  isReplyAccepted,
  isShipHiddenFromHunter,
  normalizeAnswer,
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

  it('盲听破译：额外记录金徽字母、清零暴露值并触发奖励标记', () => {
    const s = fresh({ tutorialDone: true, exposure: 62, blindMode: true });
    const obj = { id: 'mars', rx: 'DONT' };
    const reward = applyDecodeSuccess(s, obj, 'DONT');
    expect(reward).toBe(true);
    expect([...s.masteredLetters].sort()).toEqual(['D', 'N', 'O', 'T']);
    expect([...s.blindLetters].sort()).toEqual(['D', 'N', 'O', 'T']);
    expect(s.blindCleared.has('mars')).toBe(true);
    expect(s.exposure).toBe(0);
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

    expect(applyReplySuccess(s, findObject('m51')).chapterUnlocked).toBe('m51');
    expect(s.m51Unlocked).toBe(true);

    const haloEvents = applyReplySuccess(s, findObject('m31_halo'));
    expect(haloEvents.exposureCleared).toBe(true);
    expect(s.exposure).toBe(0);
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

  it('声纳 / 驱雾半径：监听天线 460，否则 340', () => {
    const s = fresh();
    expect(getScanRadius(s)).toBe(340);
    s.modules.add('antenna');
    expect(getScanRadius(s)).toBe(460);
  });

  it('二叉树辅助：教学阶段可用；正式探索默认关闭，回收芯片后恢复', () => {
    const s = fresh();
    expect(canUseTreeAssist(s)).toBe(true);
    s.tutorialDone = true;
    expect(canUseTreeAssist(s)).toBe(false);
    s.modules.add('chip');
    expect(canUseTreeAssist(s)).toBe(true);
  });
});

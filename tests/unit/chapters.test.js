import { describe, expect, it } from 'vitest';
import {
  BODIES,
  GALAXIES,
  M31_BODIES,
  M51_BODIES,
  MINI_SIZE,
  UNIVERSES,
  getGalaxyProgress,
  getHudConfig,
  getProgress,
  getUniverse,
  isRemoteUniverse,
} from '../../src/core/chapters.js';
import { createInitialState } from '../../src/core/state.js';

describe('章节（星系）配置', () => {
  it('包含太阳系 / M31 / M51 三套配置，字段完整', () => {
    expect(Object.keys(UNIVERSES).sort()).toEqual(['m31', 'm51', 'solar']);
    expect(MINI_SIZE).toBe(164);
    for (const [id, u] of Object.entries(UNIVERSES)) {
      expect(u.id).toBe(id);
      expect(u.targets.length).toBeGreaterThan(0);
      expect(u.mapRadius).toBeGreaterThan(0);
      expect(u.shipMaxRadius).toBeGreaterThan(0);
      expect(u.emergencyJumpRadius).toBeGreaterThan(0);
      expect(u.spawn.x).toBe(0);
      expect(u.spawn.y).toBeGreaterThan(0);
      expect(u.hunterSpawn).toBeTruthy();
      expect(u.hunterOrbit).toBeGreaterThan(0);
      expect(u.hunterSightRadius).toBeGreaterThan(0);
      expect(u.hunterSightRadius).toBeLessThan(u.hunterOrbit);
      expect(u.warpOverlayText).toBeTruthy();
      expect(u.warpToast).toBeTruthy();
      expect(u.progressLabel).toBeTruthy();
      expect(u.minimapBackground).toMatch(/^#/);
      expect(u.fogColor).toMatch(/^#/);
      expect(u.background).toMatch(/^#/);
      expect(u.hud.mode).toBeTruthy();
      expect(u.hud.targetName).toBeTruthy();
      expect(u.hud.tip).toBeTruthy();
    }
  });

  it('河外星系配置了渲染 art；太阳系配置了教学 HUD 与小行星带', () => {
    for (const id of ['m31', 'm51']) {
      const u = UNIVERSES[id];
      expect(u.remote).toBe(true);
      expect(isRemoteUniverse(id)).toBe(true);
      expect(u.targets).toBe(id === 'm31' ? M31_BODIES : M51_BODIES);
      expect(u.arrivalSweepCd).toBe(13);
      expect(u.warpLog).toBeTruthy();
      expect(u.art.gradient.length).toBeGreaterThanOrEqual(3);
      expect(u.art.cores.length).toBeGreaterThanOrEqual(1);
      expect(u.art.orbitStroke).toBeTruthy();
      expect(u.art.unknownColor).toBeTruthy();
      expect(u.art.unknownLabel).toContain(id.toUpperCase());
    }
    expect(UNIVERSES.m51.art.bridge).toBe(true);
    expect(UNIVERSES.solar.remote).toBe(false);
    expect(isRemoteUniverse('solar')).toBe(false);
    expect(UNIVERSES.solar.tutorialHud).toBeTruthy();
    expect(UNIVERSES.solar.belt).toEqual({ inner: 540, outer: 620 });
    expect(UNIVERSES.solar.targets).toHaveLength(20);
    expect(UNIVERSES.solar.mapRadius).toBe(2900);
    expect(UNIVERSES.m31.emergencyJumpRadius).toBe(1020);
    expect(UNIVERSES.m51.spawn).toEqual({ x: 0, y: 920 });
  });

  it('猎手目视半径：太阳系 460（小于出生点到巡逻轨道的 540），河外星系 300', () => {
    expect(UNIVERSES.solar.hunterSightRadius).toBe(460);
    expect(UNIVERSES.solar.spawn.y - UNIVERSES.solar.hunterOrbit).toBe(540);
    expect(UNIVERSES.solar.hunterSightRadius).toBeLessThan(540);
    expect(UNIVERSES.m31.hunterSightRadius).toBe(300);
    expect(UNIVERSES.m51.hunterSightRadius).toBe(300);
  });

  it('getUniverse 对未知 id 回退到太阳系', () => {
    expect(getUniverse('m31')).toBe(UNIVERSES.m31);
    expect(getUniverse('nope')).toBe(UNIVERSES.solar);
    expect(getUniverse(undefined)).toBe(UNIVERSES.solar);
  });

  it('HUD 文案随章节 / 教学阶段 / 是否移动端变化', () => {
    const tutDesktop = getHudConfig('solar', { tutorialDone: false, mobile: false });
    const tutMobile = getHudConfig('solar', { tutorialDone: false, mobile: true });
    expect(tutDesktop).toMatchObject({
      mode: '指引阶段',
      modeClass: 'tag mono',
      targetName: '未知信标 · 引导中',
      showNav: true,
      showHunter: false,
    });
    expect(tutDesktop.tip).toContain('WASD');
    expect(tutMobile.tip).toContain('摇杆');

    const formal = getHudConfig('solar', { tutorialDone: true, mobile: false });
    expect(formal).toMatchObject({
      mode: '正式探索',
      modeClass: 'tag tag-amber mono',
      targetName: '黑暗森林潜行中',
      showNav: false,
      showHunter: true,
    });
    expect(formal.tip).toContain('静默');
    expect(getHudConfig('solar', { tutorialDone: true, mobile: true }).tip).toContain('长按小地图');

    const m31 = getHudConfig('m31', { tutorialDone: false, mobile: false });
    expect(m31).toMatchObject({
      mode: '第二章 · M31',
      modeClass: 'tag tag-violet mono',
      showNav: false,
      showHunter: true,
    });
    expect(m31.tip).toContain('双核灯塔');

    const m51 = getHudConfig('m51', { tutorialDone: true, mobile: true });
    expect(m51).toMatchObject({
      mode: '第三章 · M51',
      modeClass: 'tag tag-red mono',
      showNav: false,
      showHunter: true,
    });
    expect(m51.tip).toContain('潮汐引力桥');
  });

  it('HUD 进度：太阳系按已发现天体，M31/M51 按已清除遗迹', () => {
    const s = createInitialState();
    expect(getProgress(s)).toEqual({ label: '已揭晓', done: 0, total: 10 });
    s.discovered.add('pluto');
    s.discovered.add('mars');
    s.discovered.add('m31_core'); // 不计入太阳系进度
    expect(getProgress(s)).toEqual({ label: '已揭晓', done: 2, total: 10 });

    s.universe = 'm31';
    expect(getProgress(s)).toEqual({ label: 'M31遗迹', done: 0, total: 4 });
    s.discovered.add('m31_halo');
    expect(getProgress(s).done).toBe(0); // 需要 cleared 才算遗迹完成
    s.cleared.add('m31_halo');
    expect(getProgress(s)).toEqual({ label: 'M31遗迹', done: 1, total: 4 });

    s.universe = 'm51';
    s.cleared.add('m51_bridge');
    expect(getProgress(s)).toEqual({ label: 'M51遗迹', done: 1, total: 4 });
  });

  it('星系进度按已发现的河外星系数统计', () => {
    const s = createInitialState();
    expect(getGalaxyProgress(s)).toEqual({ done: 0, total: GALAXIES.length });
    s.discovered.add('m31');
    s.discovered.add('m51');
    s.discovered.add('pluto'); // 天体不计入
    expect(getGalaxyProgress(s)).toEqual({ done: 2, total: 6 });
  });

  it('太阳系配置目标数 = 10 天体 + 4 探测器 + 6 星系', () => {
    expect(UNIVERSES.solar.targets).toHaveLength(BODIES.length + 4 + GALAXIES.length);
  });
});

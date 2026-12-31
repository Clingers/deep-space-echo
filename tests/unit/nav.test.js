import { describe, expect, it } from 'vitest';
import { MINI_SIZE, getUniverse } from '../../src/core/chapters.js';
import {
  JUPITER_STORM_DURATION,
  JUPITER_STORM_PERIOD,
  MERCURY_FLARE_DURATION,
  MERCURY_FLARE_PERIOD,
  SHIP_THRUST,
  getTerminalSpeed,
} from '../../src/core/rules.js';
import {
  AU_UNITS,
  MINIMAP_HIT_TOLERANCE_PX,
  WAYPOINT_ARRIVE_SPEED,
  WAYPOINT_BRAKE_DISTANCE,
  WAYPOINT_CLEAR_RADIUS,
  WAYPOINT_CRUISE_SPEED,
  WAYPOINT_TARGET_CLEAR_RADIUS,
  formatEta,
  getHazardCycle,
  getMinimapSnapCandidates,
  getMinimapViewportRect,
  getWaypointDrive,
  getWaypointEta,
  getWaypointPosition,
  pickMinimapTarget,
} from '../../src/core/nav.js';
import { createInitialState } from '../../src/core/state.js';

describe('探索导航纯函数（小地图 / 航点 / 掩体周期）', () => {
  it('小地图视口矩形：按相机与缩放换算，并裁剪到画布内', () => {
    const scale = MINI_SIZE / (2900 * 2);
    const vp = getMinimapViewportRect({
      camX: 0,
      camY: 0,
      zoom: 1,
      viewW: 800,
      viewH: 600,
      mapRadius: 2900,
    });
    expect(vp.w).toBeCloseTo(800 * scale, 5);
    expect(vp.h).toBeCloseTo(600 * scale, 5);
    expect(vp.x).toBeCloseTo(MINI_SIZE / 2 - (800 * scale) / 2, 5);
    expect(vp.y).toBeCloseTo(MINI_SIZE / 2 - (600 * scale) / 2, 5);

    // 相机在右侧边缘：矩形被裁剪到画布右边界。
    const edge = getMinimapViewportRect({
      camX: 2900,
      camY: 0,
      zoom: 1,
      viewW: 800,
      viewH: 600,
      mapRadius: 2900,
    });
    expect(edge.x + edge.w).toBeCloseTo(MINI_SIZE, 5);

    // 视口完全在地图外：宽高为 0。
    const outside = getMinimapViewportRect({
      camX: 9000,
      camY: 9000,
      zoom: 1,
      viewW: 800,
      viewH: 600,
      mapRadius: 2900,
    });
    expect(outside.w).toBe(0);
    expect(outside.h).toBe(0);

    // 视口远大于地图：裁剪为整张地图。
    const full = getMinimapViewportRect({
      camX: 0,
      camY: 0,
      zoom: 0.5,
      viewW: 20000,
      viewH: 20000,
      mapRadius: 2900,
    });
    expect(full).toEqual({ x: 0, y: 0, w: MINI_SIZE, h: MINI_SIZE });

    // M31 地图半径 1400：同样的世界视口占小地图比例更大。
    const m31 = getMinimapViewportRect({
      camX: 0,
      camY: 0,
      zoom: 1,
      viewW: 800,
      viewH: 600,
      mapRadius: 1400,
    });
    expect(m31.w).toBeCloseTo(800 * (MINI_SIZE / 2800), 5);
  });

  it('小地图点击吸附：命中 8px 内最近目标，超出容差或无候选返回 null', () => {
    const candidates = [
      { id: 'sun', name: '太阳', x: 0, y: 0 },
      { id: 'mars', name: '火星', x: 600, y: 0 },
      { id: 'far', name: '远目标', x: 0, y: 2500 },
    ];
    const mapRadius = 2900;
    const scale = MINI_SIZE / (mapRadius * 2);
    expect(MINIMAP_HIT_TOLERANCE_PX).toBe(8);
    // 距离火星约 100 单位（≈2.8px）→ 吸附火星。
    expect(pickMinimapTarget(500, 0, candidates, mapRadius).id).toBe('mars');
    // 距离太阳约 141 单位（≈4px）→ 吸附太阳。
    expect(pickMinimapTarget(100, 100, candidates, mapRadius).id).toBe('sun');
    // 距离火星 1000 单位（≈28px）且离太阳 700 单位（≈19.8px）→ 未命中。
    expect(pickMinimapTarget(1600, 0, candidates, mapRadius)).toBeNull();
    // 容差边界：刚好 400 单位 ≈ 11.3px，默认 8px 不命中，放宽到 12px 命中。
    const dx = 7.9 / scale;
    expect(pickMinimapTarget(dx, 0, [{ id: 'only', x: 0, y: 0 }], mapRadius).id).toBe('only');
    const dxOut = 8.1 / scale;
    expect(pickMinimapTarget(dxOut, 0, [{ id: 'only', x: 0, y: 0 }], mapRadius)).toBeNull();
    expect(pickMinimapTarget(0, 0, [], mapRadius)).toBeNull();
  });

  it('航点 ETA：按巡航终端速度估算，支持秒 / 分秒格式化与边界值', () => {
    expect(WAYPOINT_CRUISE_SPEED).toBeCloseTo(getTerminalSpeed(SHIP_THRUST), 5);
    expect(WAYPOINT_CRUISE_SPEED).toBeGreaterThan(180);
    expect(WAYPOINT_CRUISE_SPEED).toBeLessThan(195);
    expect(AU_UNITS).toBe(360);
    expect(getWaypointEta(360)).toBeCloseTo(360 / WAYPOINT_CRUISE_SPEED, 5);
    expect(getWaypointEta(0)).toBe(0);
    expect(getWaypointEta(-100)).toBe(0);
    expect(getWaypointEta(500, 0)).toBe(0);
    expect(formatEta(0)).toBe('0s');
    expect(formatEta(1.2)).toBe('2s');
    expect(formatEta(58.2)).toBe('59s');
    expect(formatEta(60)).toBe('1m00s');
    expect(formatEta(125)).toBe('2m05s');
    expect(formatEta(Number.NaN)).toBe('0s');
  });

  it('自动导航控制：远距巡航、90 单位内制动、到站半径与速度双条件才停稳', () => {
    expect(WAYPOINT_BRAKE_DISTANCE).toBe(90);
    expect(WAYPOINT_CLEAR_RADIUS).toBe(24);
    expect(WAYPOINT_TARGET_CLEAR_RADIUS).toBe(40);
    expect(WAYPOINT_ARRIVE_SPEED).toBe(25);

    const cruise = getWaypointDrive({ dx: 500, dy: 0, vx: 0, vy: 30 });
    expect(cruise.mode).toBe('cruise');
    expect(cruise.done).toBe(false);
    expect(cruise.ax).toBe(1);
    expect(cruise.ay).toBe(0);

    const cruiseDiag = getWaypointDrive({ dx: 0, dy: 300 });
    expect(cruiseDiag.ay).toBe(1);
    expect(cruiseDiag.ax).toBe(0);

    // 距自由航点 10 且速度 20 → 停稳并清除。
    const done = getWaypointDrive({ dx: 10, dy: 0, vx: 20, vy: 0 });
    expect(done.done).toBe(true);
    expect(done.ax).toBe(0);
    expect(done.ay).toBe(0);

    // 目标航点判定半径 40：35 距离 + 低速可以停稳；自由航点半径 24 则不行。
    expect(getWaypointDrive({ dx: 35, dy: 0, vx: 10, arriveRadius: 40 }).done).toBe(true);
    expect(getWaypointDrive({ dx: 35, dy: 0, vx: 10, arriveRadius: 24 }).done).toBe(false);

    // 刹车区：60 距离处仍以 180 冲向目标 → 反向制动。
    const brake = getWaypointDrive({ dx: 60, dy: 0, vx: 180, vy: 0 });
    expect(brake.mode).toBe('brake');
    expect(brake.done).toBe(false);
    expect(brake.ax).toBeLessThan(-0.9);
    expect(Math.abs(brake.ay)).toBeLessThan(0.2);

    // 已进入判定半径但速度过高 → 不判定到站，继续反向制动。
    const fast = getWaypointDrive({ dx: 10, dy: 0, vx: 100, vy: 0 });
    expect(fast.mode).toBe('arrive');
    expect(fast.done).toBe(false);
    expect(fast.ax).toBeLessThan(-0.9);

    // 恰好停稳在判定边界：速度等于到站速度仍可完成。
    expect(getWaypointDrive({ dx: 24, dy: 0, vx: 25, vy: 0 }).done).toBe(true);
  });

  it('掩体周期相位：木星磁暴 9s / 2.5s、水星耀斑 8s / 2.4s', () => {
    expect(JUPITER_STORM_PERIOD).toBe(9);
    expect(JUPITER_STORM_DURATION).toBe(2.5);
    expect(MERCURY_FLARE_PERIOD).toBe(8);
    expect(MERCURY_FLARE_DURATION).toBe(2.4);

    expect(getHazardCycle(0, 9, 2.5)).toMatchObject({ active: true, remaining: 2.5, progress: 0 });
    expect(getHazardCycle(1, 9, 2.5)).toMatchObject({ active: true, remaining: 1.5 });
    expect(getHazardCycle(2.5, 9, 2.5)).toMatchObject({ active: false, remaining: 6.5 });
    expect(getHazardCycle(3, 9, 2.5).active).toBe(false);
    expect(getHazardCycle(3, 9, 2.5).remaining).toBeCloseTo(6, 5);
    expect(getHazardCycle(3, 9, 2.5).progress).toBeCloseTo(1 / 3, 5);
    expect(getHazardCycle(9, 9, 2.5).active).toBe(true);
    expect(getHazardCycle(8.5, 8, 2.4).active).toBe(true);
    expect(getHazardCycle(8.5, 8, 2.4).remaining).toBeCloseTo(1.9, 5);
    expect(getHazardCycle(10.5, 8, 2.4)).toMatchObject({ active: false });
    expect(getHazardCycle(10.5, 8, 2.4).remaining).toBeCloseTo(5.5, 5);
    // 负时间按模运算回绕。
    expect(getHazardCycle(-1, 9, 2.5).active).toBe(false);
    expect(getHazardCycle(-1, 9, 2.5).phase).toBeCloseTo(8, 5);
    expect(getHazardCycle(-1, 9, 2.5).remaining).toBeCloseTo(1, 5);
  });

  it('小地图可吸附候选只含已发现目标，航点位置跟随目标轨道角', () => {
    const state = createInitialState();
    const solar = getUniverse('solar');
    expect(getMinimapSnapCandidates(state, solar)).toEqual([]);

    state.discovered.add('mars');
    state.discovered.add('cassini');
    state.discoveredGates.add('inner');
    const candidates = getMinimapSnapCandidates(state, solar);
    expect(candidates.map((c) => c.id).sort()).toEqual(['cassini', 'inner', 'mars']);
    expect(candidates.find((c) => c.id === 'mars').kind).toBe('body');
    expect(candidates.find((c) => c.id === 'cassini').kind).toBe('probe');
    expect(candidates.find((c) => c.id === 'inner').kind).toBe('gate');
    const mars = candidates.find((c) => c.id === 'mars');
    expect(Math.hypot(mars.x, mars.y)).toBeCloseTo(440, 5);

    const m31 = getUniverse('m31');
    expect(getMinimapSnapCandidates(state, m31)).toEqual([]);
    state.discovered.add(m31.targets[0].id);
    expect(getMinimapSnapCandidates(state, m31).map((c) => c.id)).toEqual([m31.targets[0].id]);

    // 自由航点保持坐标；未知 targetId 退化为自由坐标；已知目标按当前角度取位置。
    expect(getWaypointPosition({ x: 12, y: -34, targetId: null }, state)).toEqual({ x: 12, y: -34 });
    expect(getWaypointPosition({ x: 5, y: 6, targetId: 'no-such-target' }, state)).toEqual({ x: 5, y: 6 });
    state.angles.mars = Math.PI / 2;
    const pos = getWaypointPosition({ x: 0, y: 0, targetId: 'mars' }, state);
    expect(pos.x).toBeCloseTo(0, 6);
    expect(pos.y).toBeCloseTo(440, 6);
    expect(getWaypointPosition(null, state)).toBeNull();
  });
});

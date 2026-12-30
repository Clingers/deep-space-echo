import { describe, expect, it } from 'vitest';
import { createInitialAngles, createInitialState, resetGameState } from '../../src/core/state.js';
import { ALL_OBJECTS, WARP_GATES, BODIES } from '../../src/data/index.js';

/** 旧版单文件 STATE 的全部字段（回归清单：重构后一个都不能少）。 */
const HUNTER_ORBIT_ANGLE = Math.atan2(-900, -1150);

const LEGACY_STATE_KEYS = [
  'gameState',
  'universe',
  'm31Unlocked',
  'm51Unlocked',
  'tutorialDone',
  'discovered',
  'cleared',
  'blindCleared',
  'masteredLetters',
  'blindLetters',
  'modules',
  'discoveredGates',
  'warpCap',
  'logs',
  'ship',
  'cam',
  'keys',
  'joystick',
  'waypoint',
  'mapPins',
  'beltDiscovered',
  'sonarWaves',
  'particles',
  'starsFar',
  'starsMid',
  'starsNear',
  'activeObj',
  'blindMode',
  'treeVisible',
  'inStorm',
  'jupiterBurstActive',
  'ringNoiseActive',
  'signalPulse',
  'beaconTimer',
  'dangerWarnCd',
  'playbackToken',
  'timers',
  'keyDown',
  'keyDownAt',
  'txCurr',
  'txLetters',
  'splitTimer',
  'rafId',
  'lastTs',
  'time',
  'edgeWarnCd',
  'exposure',
  'silentMode',
  'coverType',
  'interceptCount',
  'decoy',
  'decoyCd',
  'hunter',
];

describe('createInitialState', () => {
  it('包含旧版 STATE 的全部字段，以及重构新增的运行时字段', () => {
    const s = createInitialState();
    for (const key of LEGACY_STATE_KEYS) {
      expect(s, `缺少字段 ${key}`).toHaveProperty(key);
    }
    for (const key of [
      'angles',
      'asteroids',
      'solarFlareActive',
      'activeGate',
      'decodeTimer',
      'blindFailed',
      'sessionBlind',
      'txAutofilled',
      'silentCd',
      'silentPowerDown',
      'hunterCaution',
      'stats',
      'settings',
      'endings',
      'achievements',
      'flash',
      'autosaveCd',
    ]) {
      expect(s, `缺少字段 ${key}`).toHaveProperty(key);
    }
  });

  it('初始数值与旧版开局一致', () => {
    const s = createInitialState();
    expect(s.gameState).toBe('menu');
    expect(s.universe).toBe('solar');
    expect(s.tutorialDone).toBe(false);
    expect(s.m31Unlocked).toBe(false);
    expect(s.m51Unlocked).toBe(false);
    expect(s.warpCap).toBe(100);
    expect(s.exposure).toBe(0);
    expect(s.silentMode).toBe(false);
    expect(s.treeVisible).toBe(true);
    expect(s.blindMode).toBe(false);
    expect(s.sessionBlind).toBe(false);
    expect(s.blindFailed.size).toBe(0);
    expect(s.txAutofilled).toBe(false);
    expect(s.silentCd).toBe(0);
    expect(s.silentPowerDown).toBe(0);
    expect(s.hunterCaution).toBe(false);
    expect(s.interceptCount).toBe(0);
    expect(s.endings.size).toBe(0);
    expect(s.achievements.size).toBe(0);
    expect(s.stats).toMatchObject({
      sonar: 0,
      decodeOk: 0,
      decodeFail: 0,
      blindOk: 0,
      reply: 0,
      playTime: 0,
    });
    expect(s.settings).toEqual({ muted: false, volume: 0.8 });
    expect(s.flash).toBeNull();
    expect(s.autosaveCd).toBe(5);
    expect(s.ship).toMatchObject({ x: 0, y: 1720, vx: 0, vy: 0, scanCd: 0, scanMax: 1.1 });
    expect(s.cam).toMatchObject({ x: 0, y: 1720, zoom: 1 });
    expect(s.hunter).toMatchObject({
      active: false,
      x: -1150,
      y: -900,
      orbitAngle: HUNTER_ORBIT_ANGLE,
      state: 'patrol',
      huntTimer: 0,
      sweepCd: 11,
      sweeps: [],
    });
    // 猎手初始巡逻角对准出生点方向（第 3 象限），不再从内太阳系横穿。
    expect(Math.cos(s.hunter.orbitAngle)).toBeCloseTo(-1150 / Math.hypot(1150, 900), 6);
    expect(Math.sin(s.hunter.orbitAngle)).toBeCloseTo(-900 / Math.hypot(1150, 900), 6);
    expect(s.asteroids).toHaveLength(120);
    expect(s.starsFar).toEqual([]);
    expect(s.keys).toEqual({});
  });

  it('每次调用都是全新引用，互不共享可变容器', () => {
    const a = createInitialState();
    const b = createInitialState();
    expect(a).not.toBe(b);
    expect(a.discovered).not.toBe(b.discovered);
    expect(a.blindFailed).not.toBe(b.blindFailed);
    expect(a.ship).not.toBe(b.ship);
    expect(a.hunter).not.toBe(b.hunter);
    expect(a.hunter.sweeps).not.toBe(b.hunter.sweeps);
    expect(a.asteroids).not.toBe(b.asteroids);
    expect(a.angles).not.toBe(b.angles);

    a.discovered.add('pluto');
    a.ship.x = 999;
    a.hunter.active = true;
    a.asteroids.pop();
    expect(b.discovered.size).toBe(0);
    expect(b.ship.x).toBe(0);
    expect(b.hunter.active).toBe(false);
    expect(b.asteroids).toHaveLength(120);
  });

  it('自定义 zoom 会写入相机状态，供重新启航沿用默认缩放', () => {
    const s = createInitialState({ zoom: 0.82 });
    expect(s.cam.zoom).toBe(0.82);
  });

  it('angles 为全部天体、探测器、星系、穿梭门记录初始轨道角', () => {
    const angles = createInitialAngles();
    expect(Object.keys(angles)).toHaveLength(ALL_OBJECTS.length + WARP_GATES.length);
    for (const obj of [...ALL_OBJECTS, ...WARP_GATES]) {
      expect(angles[obj.id]).toBe(obj.angle);
    }
  });
});

describe('resetGameState（重新启航回归测试）', () => {
  /** 把一局游戏中途能改动的状态几乎全部弄脏。 */
  function dirtyState(s) {
    s.gameState = 'decode';
    s.universe = 'm51';
    s.m31Unlocked = true;
    s.m51Unlocked = true;
    s.tutorialDone = true;
    s.discovered.add('pluto');
    s.cleared.add('pluto');
    s.blindCleared.add('pluto');
    s.blindFailed.add('mars');
    s.sessionBlind = true;
    s.masteredLetters.add('E');
    s.blindLetters.add('E');
    s.modules.add('filter');
    s.discoveredGates.add('belt');
    s.warpCap = 12;
    s.logs.push({ t: '00:00:00', text: '旧日志' });
    s.ship.x = 1234;
    s.ship.vx = 88;
    s.cam.zoom = 2;
    s.keys.KeyW = true;
    s.joystick.active = true;
    s.joystick.dx = 0.8;
    s.waypoint = { x: 1, y: 2 };
    s.mapPins.push({ x: 5, y: 6 });
    s.beltDiscovered = true;
    s.sonarWaves.push({ x: 0, y: 0, r: 50, maxR: 340, hit: false });
    s.particles.push({ x: 0, y: 0, vx: 1, vy: 1, life: 1, max: 1 });
    s.starsNear.push({ x: 0, y: 0, r: 1, a: 1 });
    s.activeObj = BODIES[0];
    s.blindMode = true;
    s.treeVisible = false;
    s.inStorm = true;
    s.jupiterBurstActive = true;
    s.ringNoiseActive = true;
    s.signalPulse = 1;
    s.beaconTimer = 9;
    s.dangerWarnCd = 1.2;
    s.playbackToken = 7;
    s.timers.push(1);
    s.keyDown = true;
    s.keyDownAt = 500;
    s.txCurr = '.-';
    s.txLetters = ['.', '-'];
    s.txAutofilled = true;
    s.splitTimer = 42;
    s.rafId = 99;
    s.lastTs = 123456;
    s.time = 321;
    s.edgeWarnCd = 2;
    s.exposure = 77;
    s.silentMode = true;
    s.silentCd = 4.5;
    s.silentPowerDown = 0.6;
    s.hunterCaution = true;
    s.endings.add('HERE');
    s.achievements.add('first_signal');
    s.stats.sonar = 9;
    s.stats.playTime = 123;
    s.flash = { x: 1, y: 2, life: 0.3, max: 0.5, color: '#fff' };
    s.autosaveCd = 1;
    s.coverType = 'storm';
    s.interceptCount = 3;
    s.decoy = { x: 10, y: 20, life: 8 };
    s.decoyCd = 11;
    s.activeGate = WARP_GATES[0];
    s.decodeTimer = 7;
    s.solarFlareActive = true;
    s.hunter.active = true;
    s.hunter.state = 'hunt';
    s.hunter.x = 300;
    s.hunter.sweeps.push({ x: 0, y: 0, r: 60, maxR: 3200, checked: false });
    s.angles.pluto += 4.2;
    s.asteroids[0].angle += 1.1;
  }

  it('原地重置并保持 state 引用不变', () => {
    const s = createInitialState();
    const ref = s;
    dirtyState(s);
    const returned = resetGameState(s, { zoom: 0.82 });
    expect(returned).toBe(ref);
    expect(s).toBe(ref);
  });

  it('所有被弄脏的字段都恢复到初始值（旧版 restartGame 的漏项全部覆盖）', () => {
    const s = createInitialState();
    dirtyState(s);
    resetGameState(s, { zoom: 0.82 });

    expect(s.gameState).toBe('menu');
    expect(s.universe).toBe('solar');
    expect(s.m31Unlocked).toBe(false);
    expect(s.m51Unlocked).toBe(false);
    expect(s.tutorialDone).toBe(false);

    expect(s.discovered.size).toBe(0);
    expect(s.cleared.size).toBe(0);
    expect(s.blindCleared.size).toBe(0);
    expect(s.blindFailed.size).toBe(0);
    expect(s.masteredLetters.size).toBe(0);
    expect(s.blindLetters.size).toBe(0);
    expect(s.modules.size).toBe(0);
    expect(s.discoveredGates.size).toBe(0);
    expect(s.warpCap).toBe(100);
    expect(s.logs).toEqual([]);

    expect(s.ship).toMatchObject({ x: 0, y: 1720, vx: 0, vy: 0, scanCd: 0, scanMax: 1.1 });
    expect(s.cam).toMatchObject({ x: 0, y: 1720, zoom: 0.82 });
    expect(s.keys).toEqual({});
    expect(s.joystick).toEqual({ active: false, pointerId: null, dx: 0, dy: 0, boost: false });
    expect(s.waypoint).toBeNull();
    expect(s.mapPins).toEqual([]);

    expect(s.beltDiscovered).toBe(false);
    expect(s.sonarWaves).toEqual([]);
    expect(s.particles).toEqual([]);
    expect(s.starsFar).toEqual([]);
    expect(s.starsMid).toEqual([]);
    expect(s.starsNear).toEqual([]);
    expect(s.activeObj).toBeNull();
    expect(s.blindMode).toBe(false);
    expect(s.sessionBlind).toBe(false);
    expect(s.treeVisible).toBe(true);
    expect(s.inStorm).toBe(false);
    expect(s.jupiterBurstActive).toBe(false);
    expect(s.ringNoiseActive).toBe(false);
    expect(s.solarFlareActive).toBe(false);
    expect(s.signalPulse).toBe(0);
    expect(s.beaconTimer).toBe(0);
    expect(s.dangerWarnCd).toBe(0);
    expect(s.playbackToken).toBe(0);
    expect(s.timers).toEqual([]);
    expect(s.keyDown).toBe(false);
    expect(s.keyDownAt).toBe(0);
    expect(s.txCurr).toBe('');
    expect(s.txLetters).toEqual([]);
    expect(s.txAutofilled).toBe(false);
    expect(s.splitTimer).toBeNull();
    expect(s.decodeTimer).toBeNull();
    expect(s.rafId).toBeNull();
    expect(s.lastTs).toBe(0);
    expect(s.time).toBe(0);
    expect(s.edgeWarnCd).toBe(0);
    expect(s.exposure).toBe(0);
    expect(s.silentMode).toBe(false);
    expect(s.silentCd).toBe(0);
    expect(s.silentPowerDown).toBe(0);
    expect(s.hunterCaution).toBe(false);
    expect(s.endings.size).toBe(0);
    expect(s.achievements.size).toBe(0);
    expect(s.stats).toMatchObject({ sonar: 0, playTime: 0 });
    expect(s.flash).toBeNull();
    expect(s.autosaveCd).toBe(5);
    expect(s.coverType).toBe('');
    expect(s.interceptCount).toBe(0);
    expect(s.decoy).toBeNull();
    expect(s.decoyCd).toBe(0);
    expect(s.activeGate).toBeNull();

    expect(s.hunter).toMatchObject({
      active: false,
      x: -1150,
      y: -900,
      orbitAngle: HUNTER_ORBIT_ANGLE,
      state: 'patrol',
      targetX: 0,
      targetY: 0,
      huntTimer: 0,
      sweepCd: 11,
      revealTimer: 0,
      sweeps: [],
    });
  });

  it('轨道角恢复初始值，小行星带重新生成', () => {
    const s = createInitialState();
    const oldAngles = { ...s.angles };
    const oldAsteroids = s.asteroids;
    dirtyState(s);
    resetGameState(s);
    expect(s.angles).toEqual(oldAngles);
    expect(s.angles).not.toBe(oldAngles);
    expect([...ALL_OBJECTS, ...WARP_GATES].every((o) => s.angles[o.id] === o.angle)).toBe(true);
    expect(s.asteroids).not.toBe(oldAsteroids);
    expect(s.asteroids).toHaveLength(120);
  });

  it('resetGameState 保留玩家的音量 / 静音偏好设置（偏好与单局进度分离）', () => {
    const s = createInitialState();
    s.settings.muted = true;
    s.settings.volume = 0.35;
    resetGameState(s);
    expect(s.settings).toEqual({ muted: true, volume: 0.35 });
    expect(s.settings).not.toBe(createInitialState().settings);
    s.settings.muted = false;
    // 重置出的新 settings 与新一局默认对象不共享引用
    expect(createInitialState().settings.muted).toBe(false);
  });

  it('连续重置两次结果一致，且不与上一次的容器共享引用', () => {
    const s = createInitialState();
    resetGameState(s);
    const firstAngles = s.angles;
    const firstHunter = s.hunter;
    s.discovered.add('mars');
    resetGameState(s);
    expect(s.angles).not.toBe(firstAngles);
    expect(s.hunter).not.toBe(firstHunter);
    expect(s.discovered.size).toBe(0);
  });
});

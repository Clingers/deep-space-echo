import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/core/state.js';
import {
  SAVE_KEY,
  SAVE_VERSION,
  SETTINGS_KEY,
  applySaveToState,
  clearSave,
  hasSave,
  parseSave,
  readSave,
  readSettings,
  serializeSave,
  serializeSettings,
  writeSave,
  writeSettings,
} from '../../src/core/save.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

/** 构造一份玩了很久的存档状态。 */
function progressedState() {
  const s = createInitialState();
  s.universe = 'm31';
  s.tutorialDone = true;
  s.m31Unlocked = true;
  s.m51Unlocked = true;
  s.discovered.add('pluto');
  s.discovered.add('mars');
  s.discovered.add('m31_solgate');
  s.cleared.add('pluto');
  s.cleared.add('m31_solgate');
  s.blindCleared.add('mars');
  s.blindFailed.add('venus');
  s.masteredLetters.add('M');
  s.masteredLetters.add('A');
  s.blindLetters.add('M');
  s.modules.add('antenna');
  s.modules.add('phase');
  s.discoveredGates.add('sol_m31');
  s.endings.add('HERE');
  s.achievements.add('first_signal');
  s.warpCap = 42;
  s.interceptCount = 2;
  s.blindMode = true;
  s.logs.push({ t: '12:00', text: '测试日志' });
  s.stats.sonar = 7;
  s.stats.decodeOk = 3;
  s.stats.playTime = 321;
  return s;
}

describe('本地存档', () => {
  it('序列化 → JSON → 解析保留全部长期进度字段', () => {
    const s = progressedState();
    const data = serializeSave(s);
    expect(data.version).toBe(SAVE_VERSION);
    expect(data.universe).toBe('m31');
    const parsed = parseSave(JSON.stringify(data));
    expect(parsed).toMatchObject({
      version: SAVE_VERSION,
      universe: 'm31',
      m31Unlocked: true,
      m51Unlocked: true,
      tutorialDone: true,
      warpCap: 42,
      interceptCount: 2,
      blindMode: true,
    });
    expect(parsed.discovered).toEqual(['pluto', 'mars', 'm31_solgate']);
    expect(parsed.cleared).toEqual(['pluto', 'm31_solgate']);
    expect(parsed.modules.sort()).toEqual(['antenna', 'phase']);
    expect(parsed.endings).toEqual(['HERE']);
    expect(parsed.achievements).toEqual(['first_signal']);
    expect(parsed.stats).toMatchObject({ sonar: 7, decodeOk: 3, playTime: 321 });
    expect(parsed.logs).toHaveLength(1);
  });

  it('parseSave 拒绝缺失字段、版本不符、未知星系与坏 JSON', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('')).toBeNull();
    expect(parseSave('{broken')).toBeNull();
    expect(
      parseSave(JSON.stringify({ version: 2, universe: 'solar', discovered: [], cleared: [] }))
    ).toBeNull();
    expect(
      parseSave(JSON.stringify({ version: 1, universe: 'andromeda', discovered: [], cleared: [] }))
    ).toBeNull();
    expect(parseSave(JSON.stringify({ version: 1, universe: 'solar', discovered: [] }))).toBeNull();
    const minimal = { version: 1, universe: 'solar', discovered: [], cleared: [] };
    expect(parseSave(minimal)).toEqual(minimal);
  });

  it('readSave / hasSave / writeSave / clearSave 走同一份存储 key', () => {
    const storage = memoryStorage();
    expect(hasSave(storage)).toBe(false);
    expect(readSave(storage)).toBeNull();
    expect(writeSave(progressedState(), storage)).toBe(true);
    expect(storage.getItem(SAVE_KEY)).toContain('"universe":"m31"');
    expect(hasSave(storage)).toBe(true);
    expect(readSave(storage).stats.sonar).toBe(7);
    clearSave(storage);
    expect(hasSave(storage)).toBe(false);
  });

  it('存储抛错时静默降级，不影响游戏运行', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readSave(broken)).toBeNull();
    expect(writeSave(progressedState(), broken)).toBe(false);
    expect(() => clearSave(broken)).not.toThrow();
    expect(readSettings(broken)).toEqual({ muted: false, volume: 0.8 });
  });

  it('applySaveToState 恢复进度与统计，但飞船回到当前星系出生点、猎手与危险瞬态全部重置', () => {
    const data = serializeSave(progressedState());
    const s = createInitialState();
    s.settings = { muted: true, volume: 0.3 };
    // 继续前处于危险瞬态
    s.gameState = 'decode';
    s.exposure = 88;
    s.silentMode = true;
    s.hunter.x = 123;
    s.hunter.y = 456;
    s.hunter.state = 'hunt';
    s.sonarWaves.push({ x: 0, y: 0, r: 1, maxR: 10, hit: false });

    expect(applySaveToState(s, data)).toBe(true);
    expect(s.universe).toBe('m31');
    expect(s.tutorialDone).toBe(true);
    expect(s.m31Unlocked).toBe(true);
    expect(s.m51Unlocked).toBe(true);
    expect(s.discovered.has('m31_solgate')).toBe(true);
    expect(s.cleared.has('m31_solgate')).toBe(true);
    expect(s.blindCleared.has('mars')).toBe(true);
    expect(s.blindFailed.has('venus')).toBe(true);
    expect(s.masteredLetters.has('M')).toBe(true);
    expect(s.blindLetters.has('M')).toBe(true);
    expect(s.modules.has('phase')).toBe(true);
    expect(s.endings.has('HERE')).toBe(true);
    expect(s.achievements.has('first_signal')).toBe(true);
    expect(s.warpCap).toBe(42);
    expect(s.interceptCount).toBe(2);
    expect(s.stats).toMatchObject({ sonar: 7, decodeOk: 3, playTime: 321 });

    // 出生点与猎手重置
    expect(s.ship.x).toBe(0);
    expect(s.ship.y).toBe(1120);
    expect(s.ship.vx).toBe(0);
    expect(s.hunter.x).toBe(-760);
    expect(s.hunter.y).toBe(-480);
    expect(s.hunter.state).toBe('patrol');
    expect(s.hunter.active).toBe(true);
    expect(s.hunter.orbitAngle).toBeCloseTo(Math.atan2(-480, -760), 6);
    expect(s.gameState).toBe('explore');

    // 危险瞬态不恢复
    expect(s.exposure).toBe(0);
    expect(s.silentMode).toBe(false);
    expect(s.silentPowerDown).toBe(0);
    expect(s.sonarWaves).toHaveLength(0);
    // 个人偏好独立于存档保留
    expect(s.settings).toEqual({ muted: true, volume: 0.3 });
  });

  it('applySaveToState 对损坏 / 旧版本存档返回 false 且不改动当前状态', () => {
    const s = progressedState();
    const before = s.universe;
    expect(applySaveToState(s, { version: 99 })).toBe(false);
    expect(s.universe).toBe(before);
    expect(s.ship.y).toBe(1720);
  });

  it('教学未完成时继续游戏猎手保持未激活；存档浅字段缺失时用默认值兜底', () => {
    const s = createInitialState();
    const save = { version: 1, universe: 'solar', discovered: ['pluto'], cleared: [] };
    expect(applySaveToState(s, save)).toBe(true);
    expect(s.tutorialDone).toBe(false);
    expect(s.hunter.active).toBe(false);
    expect(s.stats.sonar).toBe(0);
    expect(s.modules.size).toBe(0);
    expect(s.logs).toEqual([]);
  });
});

describe('偏好设置（静音 / 音量）', () => {
  it('序列化时对音量做 0..1 夹取，并对非法值回退默认值', () => {
    expect(serializeSettings({ muted: true, volume: 1.7 })).toEqual({ version: 1, muted: true, volume: 1 });
    expect(serializeSettings({ muted: false, volume: -3 })).toEqual({ version: 1, muted: false, volume: 0 });
    expect(serializeSettings(null)).toEqual({ version: 1, muted: false, volume: 0.8 });
    expect(serializeSettings({ muted: 'yes', volume: 'x' })).toEqual({
      version: 1,
      muted: true,
      volume: 0.8,
    });
  });

  it('writeSettings / readSettings 往返，损坏数据回退默认设置', () => {
    const storage = memoryStorage();
    expect(readSettings(storage)).toEqual({ muted: false, volume: 0.8 });
    writeSettings({ muted: true, volume: 0.42 }, storage);
    expect(JSON.parse(storage.getItem(SETTINGS_KEY)).volume).toBe(0.42);
    expect(readSettings(storage)).toEqual({ muted: true, volume: 0.42 });

    storage.setItem(SETTINGS_KEY, '{oops');
    expect(readSettings(storage)).toEqual({ muted: false, volume: 0.8 });
    storage.setItem(SETTINGS_KEY, JSON.stringify({ muted: 1, volume: 5 }));
    expect(readSettings(storage)).toEqual({ muted: true, volume: 1 });
    storage.setItem(SETTINGS_KEY, JSON.stringify({ muted: false, volume: 0 }));
    expect(readSettings(storage)).toEqual({ muted: false, volume: 0 });
  });
});

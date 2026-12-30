// 本地存档与偏好设置（localStorage）。纯数据转换函数可注入 storage，方便单元测试。
// 存档只保存「长期进度」：星系/章节解锁、已发现/已破译、盲听、模块、结局、统计与日志；
// 飞船位置在继续游戏时统一回到当前星系出生点，避免恢复到一个已被猎手贴脸的危险位置。
import { clamp } from './geometry.js';
import { UNIVERSES, getUniverse } from './chapters.js';
import { createHunterState, createSettings, createStats, resetGameState } from './state.js';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'deep-space-echo:save:v1';
export const SETTINGS_KEY = 'deep-space-echo:settings:v1';

function defaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** 把当前局序列化为可 JSON 化的进度对象（Set → 数组）。 */
export function serializeSave(state) {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    universe: state.universe,
    m31Unlocked: Boolean(state.m31Unlocked),
    m51Unlocked: Boolean(state.m51Unlocked),
    tutorialDone: Boolean(state.tutorialDone),
    discovered: [...state.discovered],
    cleared: [...state.cleared],
    blindCleared: [...state.blindCleared],
    blindFailed: [...state.blindFailed],
    masteredLetters: [...state.masteredLetters],
    blindLetters: [...state.blindLetters],
    modules: [...state.modules],
    discoveredGates: [...state.discoveredGates],
    endings: [...(state.endings || [])],
    achievements: [...(state.achievements || [])],
    warpCap: state.warpCap,
    interceptCount: state.interceptCount,
    blindMode: Boolean(state.blindMode),
    logs: (state.logs || []).slice(-40),
    stats: { ...createStats(), ...(state.stats || {}) },
  };
}

/** 校验并规范化存档对象；版本不符 / 字段缺失返回 null。 */
export function parseSave(raw) {
  if (!raw) return null;
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return null;
    if (!data.universe || !UNIVERSES[data.universe]) return null;
    if (!Array.isArray(data.discovered) || !Array.isArray(data.cleared)) return null;
    return data;
  } catch {
    return null;
  }
}

export function readSave(storage = defaultStorage()) {
  if (!storage) return null;
  try {
    return parseSave(storage.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}

export function hasSave(storage = defaultStorage()) {
  return Boolean(readSave(storage));
}

export function writeSave(state, storage = defaultStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(serializeSave(state)));
    return true;
  } catch {
    return false;
  }
}

export const saveGame = writeSave;

export function clearSave(storage = defaultStorage()) {
  if (!storage) return;
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* 存储不可用时忽略 */
  }
}

/** 把存档恢复到 state（原地修改并保持引用）。 */
export function applySaveToState(state, data) {
  const parsed = parseSave(data);
  if (!parsed) return false;
  const zoom = state.cam && state.cam.zoom ? state.cam.zoom : 1;
  const settings = state.settings ? { ...state.settings } : createSettings();
  resetGameState(state, { zoom });
  state.settings = settings;

  const toSet = (arr) => new Set(Array.isArray(arr) ? arr : []);
  state.discovered = toSet(parsed.discovered);
  state.cleared = toSet(parsed.cleared);
  state.blindCleared = toSet(parsed.blindCleared);
  state.blindFailed = toSet(parsed.blindFailed);
  state.masteredLetters = toSet(parsed.masteredLetters);
  state.blindLetters = toSet(parsed.blindLetters);
  state.modules = toSet(parsed.modules);
  state.discoveredGates = toSet(parsed.discoveredGates);
  state.endings = toSet(parsed.endings);
  state.achievements = toSet(parsed.achievements);

  state.universe = parsed.universe;
  state.m31Unlocked = Boolean(parsed.m31Unlocked);
  state.m51Unlocked = Boolean(parsed.m51Unlocked);
  state.tutorialDone = Boolean(parsed.tutorialDone);
  state.warpCap = clamp(Number(parsed.warpCap) || 100, 0, 100);
  state.interceptCount = Math.max(0, Math.floor(Number(parsed.interceptCount) || 0));
  state.blindMode = Boolean(parsed.blindMode);
  state.logs = Array.isArray(parsed.logs) ? parsed.logs.slice(-40) : [];
  state.stats = { ...createStats(), ...(parsed.stats || {}) };

  const cfg = getUniverse(state.universe);
  state.ship.x = cfg.spawn.x;
  state.ship.y = cfg.spawn.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.cam.x = cfg.spawn.x;
  state.cam.y = cfg.spawn.y;
  state.hunter = createHunterState({
    active: state.tutorialDone,
    x: cfg.hunterSpawn.x,
    y: cfg.hunterSpawn.y,
    orbitAngle: Math.atan2(cfg.hunterSpawn.y, cfg.hunterSpawn.x),
    sweepCd: 11,
  });
  state.gameState = 'explore';
  return true;
}

/* ---------------- 偏好设置（静音 / 音量），独立于存档 ---------------- */

export function serializeSettings(settings) {
  const base = createSettings();
  const hasVolume =
    settings && settings.volume !== undefined && settings.volume !== null && settings.volume !== '';
  const numeric = hasVolume ? Number(settings.volume) : NaN;
  return {
    version: 1,
    muted: settings && settings.muted !== undefined ? Boolean(settings.muted) : base.muted,
    volume: Number.isFinite(numeric) ? clamp(numeric, 0, 1) : base.volume,
  };
}

export function readSettings(storage = defaultStorage()) {
  if (!storage) return createSettings();
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return createSettings();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return createSettings();
    const { muted, volume } = serializeSettings(data);
    return { muted, volume };
  } catch {
    return createSettings();
  }
}

export function writeSettings(settings, storage = defaultStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(serializeSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

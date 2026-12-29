// 游戏状态的唯一工厂。开局、重新启航都从 createInitialState 取一份全新状态，
// 避免"手写重置清单漏字段"这一类回归（旧版 restartGame 曾漏掉盲听/日志/诱饵等十余个字段）。
//
// 内容数据（src/data/*）是只读的；天体的运行时轨道角存放在 state.angles，
// 小行星实例存放在 state.asteroids，因此重新启航不需要回写任何数据模块。
import { ALL_OBJECTS, WARP_GATES } from '../data/index.js';
import { createAsteroids } from '../data/asteroids.js';

/** 所有带轨道角的数据对象的初始角度快照（含星际穿梭门）。 */
export function createInitialAngles() {
  const angles = {};
  for (const obj of [...ALL_OBJECTS, ...WARP_GATES]) {
    angles[obj.id] = obj.angle;
  }
  return angles;
}

export function createShipState(x = 0, y = 1720) {
  return { x, y, vx: 0, vy: 0, angle: -Math.PI / 2, scanCd: 0, scanMax: 1.1 };
}

export function createCameraState(x = 0, y = 1720, zoom = 1) {
  return { x, y, zoom };
}

export function createJoystickState() {
  return { active: false, pointerId: null, dx: 0, dy: 0, boost: false };
}

export function createHunterState(overrides = {}) {
  return {
    active: false,
    x: -1150,
    y: -900,
    orbitAngle: 2.6,
    state: 'patrol',
    targetX: 0,
    targetY: 0,
    huntTimer: 0,
    sweepCd: 11,
    revealTimer: 0,
    sweeps: [],
    ...overrides,
  };
}

/** 返回一份全新的初始游戏状态（所有 Set / 数组 / 嵌套对象都是新引用）。 */
export function createInitialState({ zoom = 1 } = {}) {
  return {
    gameState: 'menu',
    universe: 'solar',
    m31Unlocked: false,
    m51Unlocked: false,
    tutorialDone: false,

    // 探索进度
    discovered: new Set(),
    cleared: new Set(),
    blindCleared: new Set(),
    blindFailed: new Set(), // 盲听中猜错过的信号 id：本局不再授予盲听印章
    masteredLetters: new Set(),
    blindLetters: new Set(),
    modules: new Set(),
    discoveredGates: new Set(),
    activeGate: null,
    warpCap: 100,
    solarFlareActive: false,
    logs: [],

    // 世界与飞船
    angles: createInitialAngles(),
    asteroids: createAsteroids(),
    ship: createShipState(),
    cam: createCameraState(0, 1720, zoom),
    keys: {},
    joystick: createJoystickState(),
    waypoint: null,
    mapPins: [],

    // 运行时瞬态
    sonarWaves: [],
    particles: [],
    starsFar: [],
    starsMid: [],
    starsNear: [],
    activeObj: null,
    blindMode: false, // 常驻设置：下一条信号是否盲听锁定
    sessionBlind: false, // 当前通信会话在打开面板时锁定的盲听状态
    treeVisible: true,
    inStorm: false,
    jupiterBurstActive: false,
    ringNoiseActive: false,
    beltDiscovered: false,
    signalPulse: 0,
    beaconTimer: 0,
    dangerWarnCd: 0,
    playbackToken: 0,
    timers: [],
    decodeTimer: null,
    keyDown: false,
    keyDownAt: 0,
    txCurr: '',
    txLetters: [],
    txAutofilled: false, // 本次发报阶段是否已收取过辅助填入的暴露代价
    splitTimer: null,
    rafId: null,
    lastTs: 0,
    time: 0,
    edgeWarnCd: 0,
    exposure: 0,
    silentMode: false,
    silentCd: 0, // 解除静默后的传感器冷却（秒）
    coverType: '',
    interceptCount: 0,
    decoy: null,
    decoyCd: 0,
    hunter: createHunterState(),
  };
}

/**
 * 原地重置为初始状态（保持 state 对象引用不变，供已导入它的模块继续使用）。
 * 重新启航与测试共用此函数。
 */
export function resetGameState(state, { zoom = 1 } = {}) {
  Object.assign(state, createInitialState({ zoom }));
  return state;
}

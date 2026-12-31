// 探索导航（小地图 / 航点 / 掩体周期）的纯函数与常量，不碰 DOM、Canvas 与音频。
import { MINI_SIZE } from './chapters.js';
import { getPos } from './geometry.js';
import { SHIP_THRUST, getTerminalSpeed } from './rules.js';
import { BODIES, PROBES, GALAXIES, WARP_GATES, findObject } from '../data/index.js';

/** 自动导航与航点停稳参数（世界单位 / 速度）。 */
export const WAYPOINT_BRAKE_DISTANCE = 90;
export const WAYPOINT_CLEAR_RADIUS = 24;
export const WAYPOINT_TARGET_CLEAR_RADIUS = 40;
export const WAYPOINT_ARRIVE_SPEED = 25;
/** 按巡航终端速度（约 186.5 单位/秒）估算 ETA。 */
export const WAYPOINT_CRUISE_SPEED = getTerminalSpeed(SHIP_THRUST);
/** 与指引导航 HUD 一致的 AU 换算：360 世界单位 = 1 AU。 */
export const AU_UNITS = 360;
/** 小地图点击吸附已发现目标的容差（小地图像素）。 */
export const MINIMAP_HIT_TOLERANCE_PX = 8;

/**
 * 当前视口在小地图上的矩形（小地图像素坐标，已裁剪到画布内）。
 * 相机位置 / 缩放与窗口尺寸直接取自主循环，不依赖任何 DOM 读取，便于单测。
 */
export function getMinimapViewportRect({
  camX = 0,
  camY = 0,
  zoom = 1,
  viewW = 0,
  viewH = 0,
  mapRadius,
  size = MINI_SIZE,
}) {
  const z = zoom > 0 ? zoom : 1;
  const scale = size / (mapRadius * 2);
  const halfW = Math.max(0, viewW) / (2 * z);
  const halfH = Math.max(0, viewH) / (2 * z);
  const half = size / 2;
  const clampPx = (v) => Math.max(0, Math.min(size, v));
  const x0 = clampPx(half + (camX - halfW) * scale);
  const x1 = clampPx(half + (camX + halfW) * scale);
  const y0 = clampPx(half + (camY - halfH) * scale);
  const y1 = clampPx(half + (camY + halfH) * scale);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/**
 * 在小地图候选目标中挑选离点击世界坐标最近的一个（按小地图像素距离判断是否在容差内）。
 * candidates: [{ id, x, y, ... }]，返回命中的候选副本并附带 pixelDistance；未命中返回 null。
 */
export function pickMinimapTarget(
  wx,
  wy,
  candidates,
  mapRadius,
  { size = MINI_SIZE, tolerancePx = MINIMAP_HIT_TOLERANCE_PX } = {}
) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const scale = size / (mapRadius * 2);
  let best = null;
  let bestDist = Infinity;
  for (const candidate of candidates) {
    const dist = Math.hypot((candidate.x - wx) * scale, (candidate.y - wy) * scale);
    if (dist <= tolerancePx && dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best ? { ...best, pixelDistance: bestDist } : null;
}

/** 航点预计到达时间（秒）：按巡航终端速度线性估算。 */
export function getWaypointEta(dist, cruiseSpeed = WAYPOINT_CRUISE_SPEED) {
  if (!(dist > 0) || !(cruiseSpeed > 0)) return 0;
  return dist / cruiseSpeed;
}

/** 将 ETA 秒数格式化为 HUD 文案片段（59s 内显示秒，超过显示 XmYYs）。 */
export function formatEta(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return '0s';
  const total = Math.ceil(s);
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m${String(total % 60).padStart(2, '0')}s`;
}

/**
 * 自动导航（航点）每帧的推进控制：
 * - 距离大于刹车距离：朝目标全速巡航（ax,ay = 单位方向）；
 * - 进入刹车距离：用速度匹配（期望速度随距离线性降至 0）反向制动；
 * - 进入判定半径且速度不高于到站速度：done = true，调用方清除航点并停稳。
 * 返回的 ax,ay 已归一化，可直接乘推力；mode 便于表现与测试断言。
 */
export function getWaypointDrive({
  dx,
  dy,
  vx = 0,
  vy = 0,
  arriveRadius = WAYPOINT_CLEAR_RADIUS,
  cruiseSpeed = WAYPOINT_CRUISE_SPEED,
  brakeDistance = WAYPOINT_BRAKE_DISTANCE,
  arriveSpeed = WAYPOINT_ARRIVE_SPEED,
}) {
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(vx, vy);
  if (dist <= arriveRadius && speed <= arriveSpeed) {
    return { ax: 0, ay: 0, mode: 'arrive', done: true, dist, speed };
  }
  const nx = dist > 1e-6 ? dx / dist : 0;
  const ny = dist > 1e-6 ? dy / dist : 0;
  if (dist > brakeDistance) {
    return { ax: nx, ay: ny, mode: 'cruise', done: false, dist, speed };
  }
  const desiredSpeed = dist <= arriveRadius ? 0 : cruiseSpeed * (dist / brakeDistance);
  const dvx = nx * desiredSpeed - vx;
  const dvy = ny * desiredSpeed - vy;
  const dvLen = Math.hypot(dvx, dvy);
  if (dvLen <= 2) {
    return { ax: 0, ay: 0, mode: 'coast', done: false, dist, speed };
  }
  return {
    ax: dvx / dvLen,
    ay: dvy / dvLen,
    mode: dist <= arriveRadius ? 'arrive' : 'brake',
    done: false,
    dist,
    speed,
  };
}

/** 小地图上可吸附为航点的已发现目标（天体 / 探测器 / 星系 / 已知穿梭门 / 河外遗迹）。 */
export function getMinimapSnapCandidates(state, universe) {
  const candidates = [];
  const pushObj = (obj, kind) => {
    if (!state.discovered.has(obj.id)) return;
    const pos = getPos(obj, state);
    candidates.push({ id: obj.id, name: obj.name || obj.id, kind, x: pos.x, y: pos.y });
  };
  if (universe.remote) {
    for (const target of universe.targets) pushObj(target, 'target');
    return candidates;
  }
  for (const body of BODIES) pushObj(body, 'body');
  for (const probe of PROBES) pushObj(probe, 'probe');
  for (const galaxy of GALAXIES) pushObj(galaxy, 'galaxy');
  for (const gate of WARP_GATES) {
    if (!state.discoveredGates.has(gate.id)) continue;
    const pos = getPos(gate, state);
    candidates.push({ id: gate.id, name: gate.name, kind: 'gate', x: pos.x, y: pos.y });
  }
  return candidates;
}

/** 航点当前位置：吸附目标时跟随其轨道实时位置（x/y 每帧由调用方刷新或直接读取）。 */
export function getWaypointPosition(waypoint, state = null) {
  if (!waypoint) return null;
  if (waypoint.targetId) {
    const obj = findObject(waypoint.targetId) || WARP_GATES.find((gate) => gate.id === waypoint.targetId);
    if (obj) return getPos(obj, state);
  }
  return { x: waypoint.x, y: waypoint.y };
}

/**
 * 掩体周期相位（木星磁暴 / 水星耀斑）：
 * 返回当前周期内的 phase（秒）、是否处于爆发（active）、剩余时间（爆发剩余或距下次爆发）与 0–1 进度。
 */
export function getHazardCycle(time, period, duration) {
  const p = period > 0 ? period : 1;
  const d = Math.max(0, Math.min(duration, p));
  const phase = (((Number(time) || 0) % p) + p) % p;
  const active = phase < d;
  return {
    phase,
    active,
    remaining: active ? d - phase : p - phase,
    progress: phase / p,
  };
}

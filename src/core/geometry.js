export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * 由轨道参数求当前世界坐标。
 * 运行时轨道角保存在 state.angles[id]（数据对象本身不再被修改）；
 * 不传 state 时退回数据里的初始角，便于纯函数测试。
 */
export function getPos(obj, state = null) {
  const runtimeAngle = state && state.angles ? state.angles[obj.id] : undefined;
  const angle = typeof runtimeAngle === 'number' ? runtimeAngle : obj.angle;
  return { x: Math.cos(angle) * obj.orbit, y: Math.sin(angle) * obj.orbit };
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

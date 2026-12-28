// 小行星带（视觉 + 掩护区判定用，太阳系专属）。
// 每次调用生成一组独立实例，供 state.asteroids 持有；数据模块不保存可变实例。
export function createAsteroids(count = 120, rng = Math.random) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      orbit: 540 + rng() * 80,
      angle: rng() * Math.PI * 2,
      speed: 0.007 + rng() * 0.007,
      r: 1.8 + rng() * 3.4,
      tint: i % 2 === 0 ? '#64748b' : '#94a3b8',
    });
  }
  return list;
}

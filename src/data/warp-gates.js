// 太阳系内的 4 座星际穿梭门（跃迁锚点）。
export const WARP_GATES = [
  {
    id: 'inner',
    code: 'INNER-GATE',
    name: '内环锚点（水/金/地附近）',
    orbit: 365,
    angle: 2.6,
    speed: 0.0012,
  },
  { id: 'belt', code: 'BELT-GATE', name: '小行星带外缘锚点', orbit: 675, angle: -0.9, speed: 0.0009 },
  { id: 'outer', code: 'OUTER-GATE', name: '木土巨星带锚点', orbit: 1350, angle: 0.45, speed: 0.0006 },
  { id: 'deep', code: 'DEEP-GATE', name: '深空外环星系门', orbit: 1990, angle: -1.45, speed: 0.0004 },
];

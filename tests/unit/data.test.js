import { describe, expect, it } from 'vitest';
import {
  ALL_OBJECTS,
  ARCHIVE_META,
  BODIES,
  GALAXIES,
  M31_BODIES,
  M51_BODIES,
  MODULES,
  PROBES,
  SOLAR_TARGETS,
  WARP_GATES,
  buildPosterSVG,
  findObject,
} from '../../src/data/index.js';
import { MORSE_MAP } from '../../src/core/morse.js';

const LETTER_WORD = /^[A-Z]+$/;

function isMorseWord(word) {
  return typeof word === 'string' && word.length > 0 && [...word].every((ch) => MORSE_MAP[ch]);
}

describe('内容数据不变量', () => {
  it('共 28 个观测对象：10 天体 + 4 探测器 + 6 星系 + 4 M31 + 4 M51', () => {
    expect(BODIES).toHaveLength(10);
    expect(PROBES).toHaveLength(4);
    expect(GALAXIES).toHaveLength(6);
    expect(M31_BODIES).toHaveLength(4);
    expect(M51_BODIES).toHaveLength(4);
    expect(SOLAR_TARGETS).toHaveLength(20);
    expect(ALL_OBJECTS).toHaveLength(28);
  });

  it('所有 id 全局唯一', () => {
    const ids = ALL_OBJECTS.map((obj) => obj.id);
    expect(new Set(ids).size).toBe(ids.length);
    const gateIds = WARP_GATES.map((g) => g.id);
    expect(new Set(gateIds).size).toBe(WARP_GATES.length);
    expect(gateIds).toHaveLength(4);
  });

  it('每个观测对象都有可玩的信号：rx/choices/txAccepted/txDisplay 自洽', () => {
    for (const obj of ALL_OBJECTS) {
      expect(obj.name, `${obj.id}.name`).toBeTruthy();
      expect(obj.story, `${obj.id}.story`).toBeTruthy();
      expect(obj.trivia, `${obj.id}.trivia`).toBeTruthy();
      expect(obj.freq, `${obj.id}.freq`).toBeGreaterThan(0);
      expect(obj.wpm, `${obj.id}.wpm`).toBeGreaterThan(0);
      expect(obj.orbit, `${obj.id}.orbit`).toBeGreaterThan(0);
      expect(obj.speed, `${obj.id}.speed`).toBeGreaterThan(0);
      // 探测器在旧版数据里就没有 radius（声纳命中判定回退到 14），其余对象必须显式声明。
      if (obj.isProbe) expect(obj.radius ?? 14).toBeGreaterThan(0);
      else expect(obj.radius, `${obj.id}.radius`).toBeGreaterThan(0);
      expect(obj.color, `${obj.id}.color`).toMatch(/^#[0-9a-f]{6}$/i);

      // 接收词必须能用莫尔斯码完整编码
      expect(obj.rx, `${obj.id}.rx`).toMatch(LETTER_WORD);
      expect(isMorseWord(obj.rx), `${obj.id}.rx 含无法编码字符`).toBe(true);
      if (obj.rxAccepted) {
        expect(obj.rxAccepted).toContain(obj.rx);
        obj.rxAccepted.forEach((w) => expect(isMorseWord(w)).toBe(true));
      }

      // 选项 3 个、互不重复，并且一定包含正确接收词（否则只能手输）
      expect(obj.choices, `${obj.id}.choices`).toHaveLength(3);
      expect(new Set(obj.choices).size).toBe(3);
      expect(obj.choices, `${obj.id}.choices 应含 rx`).toContain(obj.rx);

      // 回复词：全部可编码，且每个可接受回复都写在界面提示 txDisplay 中
      expect(obj.txAccepted.length, `${obj.id}.txAccepted`).toBeGreaterThan(0);
      for (const word of obj.txAccepted) {
        expect(isMorseWord(word), `${obj.id}.txAccepted ${word}`).toBe(true);
        expect(obj.txDisplay, `${obj.id}.txDisplay 应提示 ${word}`).toContain(word);
      }
    }
  });

  it('太阳系天体按 order 0..9 唯一编号且都带 label', () => {
    const orders = BODIES.map((b) => b.order).sort((a, b) => a - b);
    expect(orders).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const body of BODIES) {
      expect(body.label, `${body.id}.label`).toBeTruthy();
      expect(body.label).toContain(body.name);
    }
  });

  it('探测器模块与 MODULES 表一一对应，第五模块由 M51 遗迹发放', () => {
    expect(Object.keys(MODULES)).toEqual(['antenna', 'filter', 'chip', 'warp', 'phase']);
    const seen = new Set();
    for (const probe of PROBES) {
      expect(probe.isProbe).toBe(true);
      expect(probe.codeLabel).toMatch(/^(UNKNOWN|WARP)-/);
      const mod = MODULES[probe.moduleId];
      expect(mod, `${probe.id}.moduleId=${probe.moduleId}`).toBeTruthy();
      expect(probe.moduleName).toBe(mod.name);
      expect(seen.has(probe.moduleId)).toBe(false);
      seen.add(probe.moduleId);
    }
    // 第五模块「潮汐谐振器」不在太阳系探测器里，而是 M51 潮汐引力桥观测站的奖励。
    expect(seen.size).toBe(4);
    const bridge = M51_BODIES.find((m) => m.id === 'm51_bridge');
    expect(bridge.moduleId).toBe('phase');
    expect(MODULES.phase).toMatchObject({ id: 'phase', name: bridge.moduleName });
    expect(MODULES.phase.name).toContain('潮汐谐振器');
    expect(MODULES.phase.desc).toContain('静默断电');
  });

  it('星系 / 遗迹的分章标记正确', () => {
    for (const g of GALAXIES) expect(g.isGalaxy, g.id).toBe(true);
    for (const m of M31_BODIES) {
      expect(m.isM31, m.id).toBe(true);
      expect(m.isM51).toBeUndefined();
      expect(m.label).toBeTruthy();
    }
    for (const m of M51_BODIES) {
      expect(m.isM51, m.id).toBe(true);
      expect(m.isM31).toBeUndefined();
    }
    expect(M31_BODIES.filter((m) => m.isReturnGate)).toHaveLength(1);
    expect(M51_BODIES.filter((m) => m.isReturnGate)).toHaveLength(1);
    expect(BODIES.filter((b) => b.isEnding).map((b) => b.id)).toEqual(['earth']);
  });

  it('星际穿梭门字段完整', () => {
    for (const gate of WARP_GATES) {
      expect(gate.code).toBeTruthy();
      expect(gate.name).toBeTruthy();
      expect(gate.orbit).toBeGreaterThan(0);
      expect(gate.speed).toBeGreaterThan(0);
      expect(Number.isFinite(gate.angle)).toBe(true);
    }
  });

  it('ARCHIVE_META 覆盖全部 28 个对象，且每个都有 4 条规格', () => {
    const metaIds = Object.keys(ARCHIVE_META).sort();
    const objIds = ALL_OBJECTS.map((o) => o.id).sort();
    expect(metaIds).toEqual(objIds);
    for (const obj of ALL_OBJECTS) {
      const meta = ARCHIVE_META[obj.id];
      expect(meta.code, `${obj.id}.code`).toBeTruthy();
      expect(meta.stamp, `${obj.id}.stamp`).toBeTruthy();
      expect(meta.cap, `${obj.id}.cap`).toBeTruthy();
      expect(meta.note, `${obj.id}.note`).toBeTruthy();
      expect(meta.specs, `${obj.id}.specs`).toHaveLength(4);
      for (const [label, value] of meta.specs) {
        expect(label).toBeTruthy();
        expect(value).toBeTruthy();
      }
    }
  });

  it('每个对象都能生成 SVG 收藏海报；未知 id 返回兜底图', () => {
    for (const obj of ALL_OBJECTS) {
      const svg = buildPosterSVG(obj.id);
      expect(svg, obj.id).toMatch(/^<svg [^>]*viewBox="0 0 320 200"/);
      expect(svg.endsWith('</svg>')).toBe(true);
    }
    const fallback = buildPosterSVG('no-such-object');
    expect(fallback).toContain('<svg');
    // 不同的对象应产出不同的画面（至少不是所有对象共用一张图）
    const unique = new Set(ALL_OBJECTS.map((o) => buildPosterSVG(o.id)));
    expect(unique.size).toBe(ALL_OBJECTS.length);
  });

  it('findObject 可按 id 查找全部对象', () => {
    for (const obj of ALL_OBJECTS) expect(findObject(obj.id)).toBe(obj);
    expect(findObject('unknown')).toBeNull();
    expect(findObject('')).toBeNull();
  });

  it('数据模块在初始化时被冻结，运行时无法被意外改写', () => {
    expect(Object.isFrozen(ALL_OBJECTS)).toBe(true);
    expect(Object.isFrozen(SOLAR_TARGETS)).toBe(true);
    for (const obj of ALL_OBJECTS) {
      expect(Object.isFrozen(obj)).toBe(true);
      expect(Object.isFrozen(obj.choices)).toBe(true);
      expect(Object.isFrozen(obj.txAccepted)).toBe(true);
    }
    for (const gate of WARP_GATES) expect(Object.isFrozen(gate)).toBe(true);
    expect(() => {
      BODIES[0].angle = 0;
    }).toThrow(TypeError);
  });
});

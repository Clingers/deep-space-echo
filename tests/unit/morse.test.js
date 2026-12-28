import { describe, expect, it } from 'vitest';
import {
  MORSE_MAP,
  REV_MAP,
  TREE_MAP,
  TREE_NODES,
  decodeMorse,
  encodeWord,
  prettyMorse,
} from '../../src/core/morse.js';
import { ALL_OBJECTS, PROBES } from '../../src/data/index.js';

describe('莫尔斯码表与编解码', () => {
  it('码表包含 26 个字母，点划码唯一且前缀无冲突（适合二叉树）', () => {
    const keys = Object.keys(MORSE_MAP);
    expect(keys).toHaveLength(26);
    const codes = Object.values(MORSE_MAP);
    expect(new Set(codes).size).toBe(26);
    expect(REV_MAP['.']).toBe('E');
    expect(REV_MAP['-']).toBe('T');
    expect(REV_MAP['...']).toBe('S');
    expect(REV_MAP['---']).toBe('O');
    for (const code of codes) {
      expect(code).toMatch(/^[.-]+$/);
    }
  });

  it('encodeWord / decodeMorse 对所有数据词可无损往返', () => {
    const words = new Set();
    for (const obj of ALL_OBJECTS) {
      words.add(obj.rx);
      obj.txAccepted.forEach((w) => words.add(w));
      obj.choices.forEach((w) => words.add(w));
      if (obj.rxAccepted) obj.rxAccepted.forEach((w) => words.add(w));
    }
    for (const probe of PROBES) {
      // 探测器的 moduleName 是中文，不参与编码；这里确保英文词全部覆盖
      expect(probe.rx).toMatch(/^[A-Z]+$/);
    }
    for (const word of words) {
      const encoded = encodeWord(word);
      expect(encoded.length, word).toBeGreaterThan(0);
      expect(encoded).toMatch(/^[.-]+( [.-]+)*$/);
      expect(decodeMorse(encoded), word).toBe(word);
    }
  });

  it('小写 / 含未知字符 / 空值的处理与旧版一致', () => {
    expect(encodeWord('here')).toBe('.... . .-. .');
    expect(encodeWord('A B')).toBe('.- -...');
    expect(encodeWord('A1B')).toBe('.- -...');
    expect(encodeWord('')).toBe('');
    expect(encodeWord(null)).toBe('');
    expect(decodeMorse('')).toBe('');
    expect(decodeMorse('   ')).toBe('');
    expect(decodeMorse('... --- ...')).toBe('SOS');
    expect(decodeMorse('...  ---')).toBe('SO');
    expect(decodeMorse('.-.-.-')).toBe('?');
  });

  it('prettyMorse 只替换显示字符', () => {
    expect(prettyMorse('.- -...')).toBe('·— —···');
    expect(prettyMorse(encodeWord('OFF'))).toBe('——— ··—· ··—·');
  });
});

describe('4 层莫尔斯二叉树', () => {
  it('共 31 个节点：深度 0..4 分别为 1/2/4/8/16 个', () => {
    expect(TREE_NODES).toHaveLength(31);
    const byDepth = [0, 1, 2, 3, 4].map((d) => TREE_NODES.filter((n) => n.depth === d).length);
    expect(byDepth).toEqual([1, 2, 4, 8, 16]);
    expect(TREE_NODES[0].id).toBe('');
    expect(TREE_NODES[0].parent).toBeNull();
    expect(TREE_NODES[0].label).toBe('起');
  });

  it('每个字母都落在树上且 exists=true，is 前缀路径上的节点存在', () => {
    for (const [letter, code] of Object.entries(MORSE_MAP)) {
      const node = TREE_MAP[code];
      expect(node, `${letter}=${code}`).toBeTruthy();
      expect(node.exists).toBe(true);
      expect(node.label).toBe(letter);
      expect(node.depth).toBe(code.length);
    }
    const existsCount = TREE_NODES.filter((n) => n.exists).length;
    expect(existsCount).toBe(27); // 26 个字母 + 起点
  });

  it('子节点 parent 指向其去掉最后一位后的父节点', () => {
    for (const node of TREE_NODES) {
      if (node.id === '') continue;
      const parent = TREE_MAP[node.parent];
      expect(parent, node.id).toBeTruthy();
      expect(node.id.startsWith(parent.id)).toBe(true);
      expect(node.id.length).toBe(parent.id.length + 1);
      expect(node.depth).toBe(parent.depth + 1);
    }
  });

  it('不存在的深层节点 label 退回占位符 ·，exists=false', () => {
    const dead = TREE_NODES.filter((n) => !n.exists);
    expect(dead.length).toBe(4);
    for (const node of dead) expect(node.label).toBe('·');
  });
});

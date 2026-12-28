// 单源摩尔斯码表与 4 层二叉树。纯函数，无任何 DOM 依赖。
export const MORSE_MAP = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
};

export const REV_MAP = Object.fromEntries(Object.entries(MORSE_MAP).map(([letter, code]) => [code, letter]));

/** 把单词编码为以空格分隔的摩尔斯码；未知字符被忽略。 */
export function encodeWord(word) {
  return String(word || '')
    .toUpperCase()
    .split('')
    .map((ch) => MORSE_MAP[ch] || '')
    .filter(Boolean)
    .join(' ');
}

/** 把以空格分隔的摩尔斯码解码为字母串；无法识别的码记为 ?。 */
export function decodeMorse(morse) {
  const text = String(morse || '').trim();
  if (!text) return '';
  return text
    .split(/\s+/)
    .map((part) => REV_MAP[part] || '?')
    .join('');
}

/** 展示用：点划转为 · 与 —。 */
export function prettyMorse(morse) {
  return String(morse || '')
    .replace(/\./g, '·')
    .replace(/-/g, '—');
}

/** 4 层满二叉树（深度 0..4，共 31 个节点）的布局与存在性标记。 */
function buildTree() {
  const nodes = [];
  const map = {};
  const rowY = [16, 48, 82, 114, 144];

  const walk = (code, depth, idx) => {
    const count = 2 ** depth;
    const x = 16 + ((idx + 0.5) / count) * 388;
    const y = rowY[depth];
    const node = {
      id: code,
      depth,
      x,
      y,
      parent: code.length === 0 ? null : code.slice(0, -1),
      label: code === '' ? '起' : REV_MAP[code] || '·',
      exists: code === '' || Boolean(REV_MAP[code]),
    };
    nodes.push(node);
    map[code] = node;
    if (depth < 4) {
      walk(code + '.', depth + 1, idx * 2);
      walk(code + '-', depth + 1, idx * 2 + 1);
    }
  };

  walk('', 0, 0);
  return { nodes, map };
}

export const TREE = buildTree();
export const TREE_NODES = TREE.nodes;
export const TREE_MAP = TREE.map;

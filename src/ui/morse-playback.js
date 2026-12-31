// 莫尔斯信号播放与 SVG 二叉树渲染（单源同步：声音、接收条高亮、二叉树路径同一份定时序列）。
import { $ } from './dom.js';
import { state } from '../core/store.js';
import { MORSE_MAP, REV_MAP, TREE_NODES, TREE_MAP } from '../core/morse.js';
import { isSignalNoisy } from '../core/rules.js';
import { AudioSys, getSignalTimbre } from '../systems/audio.js';

/** 中止当前播放：令牌自增让所有已排队的回调失效，并清空定时器。 */
export function cancelPlayback() {
  state.playbackToken += 1;
  for (let i = 0; i < state.timers.length; i++) clearTimeout(state.timers[i]);
  state.timers = [];
  state.signalPulse = 0;
  renderTree('', false);
}

/** 在通信面板中渲染 4 层二叉树，并高亮 activeCode 对应的路径 / 节点。 */
export function renderTree(activeCode, flash) {
  const svg = $('morseTreeSvg');
  const box = $('treeBox');
  if (!svg || !box) return;
  if (flash) {
    box.classList.add('reset-flash');
    setTimeout(() => box.classList.remove('reset-flash'), 160);
  }
  let lines = '';
  let nodes = '';
  for (let i = 0; i < TREE_NODES.length; i++) {
    const n = TREE_NODES[i];
    if (n.parent !== null) {
      const p = TREE_MAP[n.parent];
      const onPath = activeCode.length > 0 && activeCode.indexOf(n.id) === 0;
      lines +=
        '<line x1="' +
        p.x +
        '" y1="' +
        p.y +
        '" x2="' +
        n.x +
        '" y2="' +
        n.y +
        '" stroke="' +
        (onPath ? '#fcd34d' : n.exists ? 'rgba(45,212,191,0.28)' : 'rgba(126,163,170,0.14)') +
        '" stroke-width="' +
        (onPath ? 2.6 : 1.1) +
        '" />';
    }
  }
  for (let j = 0; j < TREE_NODES.length; j++) {
    const nd = TREE_NODES[j];
    const isTarget = activeCode === nd.id;
    const onPath = activeCode.length > 0 && activeCode.indexOf(nd.id) === 0;
    const r = nd.id === '' ? 10 : nd.depth <= 2 ? 10 : nd.depth === 3 ? 9 : 8;
    const fill = isTarget
      ? nd.id === ''
        ? '#2dd4bf'
        : '#fcd34d'
      : onPath
        ? 'rgba(252,211,77,0.34)'
        : nd.exists
          ? '#081526'
          : '#050c17';
    const stroke =
      isTarget || onPath
        ? nd.id === '' && isTarget
          ? '#2dd4bf'
          : '#fcd34d'
        : nd.exists
          ? 'rgba(45,212,191,0.5)'
          : 'rgba(126,163,170,0.24)';
    const txtC = isTarget ? '#141005' : nd.exists ? '#e6f7f4' : '#4b686e';
    nodes +=
      '<g class="tree-node" data-code="' +
      nd.id +
      '"><circle cx="' +
      nd.x +
      '" cy="' +
      nd.y +
      '" r="' +
      r +
      '" fill="' +
      fill +
      '" stroke="' +
      stroke +
      '" stroke-width="' +
      (isTarget ? 2 : 1.2) +
      '"/><text x="' +
      nd.x +
      '" y="' +
      (nd.y + 3) +
      '" text-anchor="middle" font-size="' +
      (nd.depth === 4 ? 7.6 : 9) +
      '" font-weight="700" fill="' +
      txtC +
      '" font-family="monospace">' +
      nd.label +
      '</text></g>';
  }
  svg.innerHTML = lines + nodes;
  const ch = activeCode ? REV_MAP[activeCode] : null;
  $('treePathText').textContent = activeCode
    ? '起点 → ' +
      activeCode
        .split('')
        .map((c) => (c === '-' ? '—' : '·'))
        .join(' → ') +
      (ch ? ' = ' + ch : '')
    : '起点';
  $('treeMatchText').textContent = ch ? '当前：' + ch : activeCode ? '寻路中' : '当前：起点';
  svg.querySelectorAll('.tree-node').forEach((el) => {
    el.addEventListener('click', () => auditionCode(el.getAttribute('data-code') || ''));
  });
}

/** 点击二叉树节点试听该节点对应字母 / 码。 */
export function auditionCode(code) {
  cancelPlayback();
  if (!code) return;
  const token = state.playbackToken;
  const freq = state.activeObj ? state.activeObj.freq : 560;
  let t = 40;
  let prefix = '';
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    prefix += ch;
    const dur = ch === '-' ? 300 : 100;
    const snap = prefix;
    state.timers.push(
      setTimeout(() => {
        if (state.playbackToken !== token) return;
        AudioSys.beep(freq, dur / 1000, 0.18, 0, 2800);
        state.signalPulse = 1;
        renderTree(snap, false);
      }, t)
    );
    state.timers.push(
      setTimeout(() => {
        if (state.playbackToken !== token) return;
        state.signalPulse = 0;
      }, t + dur)
    );
    t += dur + 100;
  }
}

/** 高亮接收码条中的第 idx 个字母（-1 取消高亮）。 */
export function highlightRx(idx) {
  $('rxMorseStrip')
    .querySelectorAll('span')
    .forEach((s, i) => {
      s.style.color = i === idx ? '#fff' : '#2dd4bf';
      s.style.background = i === idx ? 'rgba(45,212,191,0.28)' : 'transparent';
    });
}

/**
 * 循环播放观测对象的接收信号（声音 + 接收条高亮 + 二叉树 + 示波器脉冲）。
 * onFirstComplete 在每一遍播完时回调（通信面板据此解锁答题 / 解除信号干扰）。
 */
export function playObjectLoop(obj, { onFirstComplete = null } = {}) {
  cancelPlayback();
  const token = state.playbackToken;
  const letters = obj.rx.toUpperCase().split('');
  const dot = Math.round(1200 / (obj.wpm || 12));
  const dash = dot * 3;
  // 噪声干扰：太阳系磁暴 / 小行星带杂音、金星浓密硫酸云（未装滤波模块时生效）。
  const noisy = isSignalNoisy(state, obj);
  const timbre = getSignalTimbre(obj);
  const volBase = noisy ? 0.08 : 0.19;
  let t = 160;

  letters.forEach((ch, idx) => {
    const code = MORSE_MAP[ch] || '';
    state.timers.push(
      setTimeout(() => {
        if (state.playbackToken !== token) return;
        highlightRx(idx);
        renderTree('', true);
      }, t)
    );
    t += 140;
    let prefix = '';
    for (let i = 0; i < code.length; i++) {
      const sym = code[i];
      prefix += sym;
      const dur = sym === '-' ? dash : dot;
      const snap = prefix;
      state.timers.push(
        setTimeout(() => {
          if (state.playbackToken !== token) return;
          AudioSys.beep(obj.freq, dur / 1000, volBase, 0, noisy ? 900 : 2600, timbre);
          state.signalPulse = 1;
          $('commLed').classList.add('cyan');
          renderTree(snap, false);
        }, t)
      );
      state.timers.push(
        setTimeout(() => {
          if (state.playbackToken !== token) return;
          state.signalPulse = 0;
          $('commLed').classList.remove('cyan');
        }, t + dur)
      );
      t += dur + dot;
    }
    t += dot * 3;
  });

  state.timers.push(
    setTimeout(() => {
      if (state.playbackToken !== token) return;
      highlightRx(-1);
      renderTree('', false);
      if (onFirstComplete) onFirstComplete();
    }, t)
  );
  state.timers.push(
    setTimeout(() => {
      if (state.playbackToken !== token) return;
      if (state.gameState === 'decode' && state.activeObj && state.activeObj.id === obj.id) {
        playObjectLoop(obj, { onFirstComplete });
      }
    }, t + 1200)
  );
}

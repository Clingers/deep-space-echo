// 轻量反馈：日志条目 + 底部 toast。
import { $ } from './dom.js';
import { state } from '../core/store.js';

const MAX_LOGS = 30;

export function addLog(text) {
  state.logs.unshift({ t: new Date().toLocaleTimeString(), text });
  if (state.logs.length > MAX_LOGS) state.logs.pop();
}

let toastTimer = null;
let toastClassTimer = null;

/** 底部 toast；opts.unlock=true 时附带章节解锁 / 成就的金色高亮动画。 */
export function showToast(msg, opts = {}) {
  if (!msg) return;
  const el = $('toast');
  if (!el || !el.firstElementChild) return;
  el.firstElementChild.textContent = msg;
  el.classList.add('show');
  el.classList.toggle('unlock', Boolean(opts.unlock));
  clearTimeout(toastTimer);
  clearTimeout(toastClassTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  if (opts.unlock) toastClassTimer = setTimeout(() => el.classList.remove('unlock'), 1200);
}

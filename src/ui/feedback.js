// 轻量反馈：日志条目 + 底部 toast。
import { $ } from './dom.js';
import { state } from '../core/store.js';

const MAX_LOGS = 30;

export function addLog(text) {
  state.logs.unshift({ t: new Date().toLocaleTimeString(), text });
  if (state.logs.length > MAX_LOGS) state.logs.pop();
}

let toastTimer = null;

export function showToast(msg) {
  if (!msg) return;
  const el = $('toast');
  if (!el || !el.firstElementChild) return;
  el.firstElementChild.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

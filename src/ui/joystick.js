// 移动端虚拟摇杆：状态读写与显隐（指针事件绑定见 game/input.js）。
import { $, isMobileView } from './dom.js';
import { state } from '../core/store.js';

export function resetJoystick() {
  state.joystick.active = false;
  state.joystick.pointerId = null;
  state.joystick.dx = 0;
  state.joystick.dy = 0;
  state.joystick.boost = false;
  const knob = $('joystickKnob');
  const wrap = $('joystickWrap');
  if (knob) knob.style.transform = 'translate(0px, 0px)';
  if (wrap) wrap.classList.remove('boost');
}

export function updateJoystickVisibility() {
  const wrap = $('joystickWrap');
  if (!wrap) return;
  const show = isMobileView() && state.gameState === 'explore';
  wrap.style.display = show ? 'flex' : 'none';
  if (!show) resetJoystick();
}

export function updateJoystickFromPoint(clientX, clientY) {
  const wrap = $('joystickWrap');
  const knob = $('joystickKnob');
  if (!wrap || !knob) return;
  const rect = wrap.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.4;
  const rx = clientX - cx;
  const ry = clientY - cy;
  const dist = Math.hypot(rx, ry);
  const clamped = Math.min(dist, maxR);
  const ang = Math.atan2(ry, rx);
  const ox = dist > 0 ? Math.cos(ang) * clamped : 0;
  const oy = dist > 0 ? Math.sin(ang) * clamped : 0;
  knob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
  state.joystick.dx = dist > 4 ? ox / maxR : 0;
  state.joystick.dy = dist > 4 ? oy / maxR : 0;
  state.joystick.boost = clamped / maxR > 0.82;
  wrap.classList.toggle('boost', state.joystick.boost);
}

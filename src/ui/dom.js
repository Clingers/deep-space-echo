// 通用 DOM / 设备工具。
export function $(id) {
  return document.getElementById(id);
}

export function vibrate(pattern) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* 部分浏览器在无用户手势时抛错，忽略 */
  }
}

export function isMobileView() {
  return (
    window.innerWidth <= 640 ||
    window.innerHeight <= 500 ||
    ('ontouchstart' in window && window.innerWidth <= 920)
  );
}

export function getDefaultZoom() {
  return window.innerWidth <= 640 ? 0.82 : 1.0;
}

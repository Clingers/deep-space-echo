// 天文档案收藏卡、图鉴抽屉与终章回调。
import { $ } from './dom.js';
import { state } from '../core/store.js';
import { MORSE_MAP } from '../core/morse.js';
import { MODULE_TOTAL } from '../core/rules.js';
import { buildStatsSummary } from '../core/summary.js';
import { getAchievementList } from '../core/achievements.js';
import {
  ARCHIVE_META,
  buildPosterSVG,
  BODIES,
  PROBES,
  GALAXIES,
  M31_BODIES,
  M51_BODIES,
  findObject,
} from '../data/index.js';

let pendingEndingCallback = null;

function getArchiveBadge(obj) {
  if (obj.isM51) return '第三章遗迹';
  if (obj.isM31) return '第二章遗迹';
  if (obj.isGalaxy) return '深空星系';
  if (obj.isProbe) return '模块已回收';
  return '档案已收录';
}

export function openArchiveCard(obj, onCloseCb) {
  if (!obj) return;
  pendingEndingCallback = typeof onCloseCb === 'function' ? onCloseCb : null;
  const meta = ARCHIVE_META[obj.id] || {
    code: 'ARCHIVE',
    stamp: 'ECHO-04',
    cap: obj.name,
    specs: [],
    note: obj.story || '',
  };
  $('acCode').textContent = `${meta.code} · NASA / ECHO-04`;
  $('acTitle').textContent = obj.name || obj.label;
  $('acBadge').textContent = getArchiveBadge(obj);
  $('acBlindStamp').classList.toggle('hidden', !state.blindCleared.has(obj.id));
  $('acPhotoWrap').innerHTML =
    buildPosterSVG(obj.id) +
    `<div class="archive-photo-stamp mono"><span>${meta.cap}</span><span>${meta.stamp}</span></div>`;
  $('acSpecs').innerHTML = meta.specs
    .map(
      (spec) =>
        `<div class="spec-item"><div class="spec-label">${spec[0]}</div><div class="spec-val">${spec[1]}</div></div>`
    )
    .join('');
  $('acHistory').innerHTML = `<strong class="archive-history-label">天文历史档案：</strong>${obj.trivia}`;
  $('acEchoNote').textContent = `[ECHO-04 备注] ${meta.note}`;

  // 解锁章节后，可从未处于该星系的档案卡直接发起跃迁。
  $('btnEnterM31FromCard').classList.toggle(
    'hidden',
    !(obj.id === 'm31' && state.m31Unlocked && state.universe !== 'm31')
  );
  $('btnEnterM51FromCard').classList.toggle(
    'hidden',
    !(obj.id === 'm51' && state.m51Unlocked && state.universe !== 'm51')
  );
  $('btnCloseArchive').textContent = pendingEndingCallback ? '查看终章结局 ✦' : '收入星际图鉴并继续';
  $('archiveModal').classList.remove('hidden');
}

export function closeArchiveCard() {
  $('archiveModal').classList.add('hidden');
  if (pendingEndingCallback) {
    const callback = pendingEndingCallback;
    pendingEndingCallback = null;
    callback();
  }
}

/** 跃迁时丢弃尚未触发的终章回调，避免旧档案卡的收尾逻辑在跃迁后误弹窗。 */
export function clearPendingEnding() {
  pendingEndingCallback = null;
}

function codexSlot(id, poster, nameHtml, subHtml) {
  return `<button type="button" class="codex-slot" data-cid="${id}"><span class="codex-thumb">${poster}</span><span class="codex-info"><strong class="codex-name ${nameHtml.cls}">${nameHtml.text}</strong><span class="codex-sub mono ${subHtml.cls}">${subHtml.text}</span></span></button>`;
}

export function openDrawer() {
  let html =
    '<div class="mastery-panel"><div class="mastery-head mono"><span class="mastery-title">已掌握字母</span>' +
    `<span class="mastery-count">${state.masteredLetters.size}/${Object.keys(MORSE_MAP).length} (金徽=盲听)</span></div>` +
    '<div class="mastery-grid mono">' +
    Object.keys(MORSE_MAP)
      .map((ch) => {
        const cls = state.blindLetters.has(ch)
          ? 'letter-badge blind'
          : state.masteredLetters.has(ch)
            ? 'letter-badge mastered'
            : 'letter-badge';
        return `<span class="${cls}">${ch}</span>`;
      })
      .join('') +
    '</div></div>';

  // 航行统计（与终章总结共用 summary.js 数据）。
  html +=
    '<div class="mastery-panel drawer-extra-panel"><div class="mastery-head mono"><span class="mastery-title">航行统计</span>' +
    '<span class="drawer-extra-meta">ECHO-04</span></div><div class="stats-grid">' +
    buildStatsSummary(state)
      .map(
        (item) =>
          `<div class="summary-item" data-stat="${item.id}"><span class="summary-label">${item.label}</span><span class="summary-val">${item.value}</span></div>`
      )
      .join('') +
    '</div></div>';

  // 成就列表（已解锁金色高亮）。
  const achievements = getAchievementList(state);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  html +=
    '<div class="mastery-panel drawer-extra-panel"><div class="mastery-head mono"><span class="mastery-title">成就</span>' +
    `<span class="drawer-extra-meta">${unlockedCount}/${achievements.length}</span></div><div class="ach-list">` +
    achievements
      .map(
        (ach) =>
          `<div class="ach-item${ach.unlocked ? ' unlocked' : ''}" data-ach="${ach.id}"><span class="ach-name">${ach.unlocked ? '🏆' : '🔒'} ${ach.name}</span><span class="ach-desc">${ach.desc}</span></div>`
      )
      .join('') +
    '</div></div>';

  html += '<div class="codex-section-title mono is-amber">— 太阳系图鉴 (10) —</div>';
  BODIES.slice()
    .sort((a, b) => a.order - b.order)
    .forEach((body) => {
      if (state.discovered.has(body.id)) {
        const stamp = state.blindCleared.has(body.id) ? ' <span class="blind-stamp mono">★ BLIND</span>' : '';
        html += codexSlot(
          body.id,
          buildPosterSVG(body.id),
          { cls: 'is-teal', text: body.label + stamp },
          { cls: 'is-amber', text: ARCHIVE_META[body.id].code }
        );
      } else {
        html += '<div class="card locked mono">UNKNOWN · 尚未声纳扫描</div>';
      }
    });

  html += `<div class="codex-section-title mono is-violet">— 飞船模块 (${state.modules.size}/${MODULE_TOTAL}) —</div>`;
  PROBES.forEach((probe) => {
    if (state.discovered.has(probe.id) || state.modules.has(probe.moduleId)) {
      html += codexSlot(
        probe.id,
        buildPosterSVG(probe.id),
        { cls: 'is-amber', text: probe.name },
        { cls: 'is-violet', text: `[${probe.moduleName}]` }
      );
    } else {
      html += `<div class="card locked mono">${probe.codeLabel} · 尚未发现</div>`;
    }
  });

  const galaxyCount = GALAXIES.filter((g) => state.discovered.has(g.id)).length;
  html += `<div class="codex-section-title mono is-violet-light">— 河外已知星系 (${galaxyCount}/6) —</div>`;
  GALAXIES.forEach((galaxy) => {
    if (state.discovered.has(galaxy.id)) {
      html += codexSlot(
        galaxy.id,
        buildPosterSVG(galaxy.id),
        { cls: 'is-violet', text: `✦ ${galaxy.name}` },
        { cls: 'is-amber', text: ARCHIVE_META[galaxy.id].code }
      );
    } else {
      html += `<div class="card locked mono">${galaxy.codeLabel} · 深空未知星系</div>`;
    }
  });

  html += '<div class="codex-section-title mono is-purple">— 第二章 · 仙女座星系 (M31) 遗迹 —</div>';
  M31_BODIES.forEach((target) => {
    if (state.discovered.has(target.id)) {
      html += codexSlot(
        target.id,
        buildPosterSVG(target.id),
        { cls: 'is-purple', text: target.label },
        { cls: 'is-amber', text: ARCHIVE_META[target.id].code }
      );
    } else {
      html += `<div class="card locked mono">${target.label} · 尚未扫描</div>`;
    }
  });

  html += '<div class="codex-section-title mono is-pink">— 第三章 · 涡状星系 (M51) 遗迹 —</div>';
  if (state.modules.has('phase')) {
    html +=
      '<div class="card mono" data-module="phase">✦ 已回收模块：潮汐谐振器（M51 潮汐观测站）· 静默断电与冷却缩短</div>';
  }
  M51_BODIES.forEach((target) => {
    if (state.discovered.has(target.id)) {
      html += codexSlot(
        target.id,
        buildPosterSVG(target.id),
        { cls: 'is-pink', text: target.label },
        { cls: 'is-amber', text: ARCHIVE_META[target.id].code }
      );
    } else {
      html += `<div class="card locked mono">${target.label} · 尚未扫描</div>`;
    }
  });

  const body = $('drawerBody');
  body.innerHTML = html;
  body.querySelectorAll('.codex-slot').forEach((slot) => {
    slot.addEventListener('click', () => {
      const target = findObject(slot.getAttribute('data-cid'));
      if (target) openArchiveCard(target, null);
    });
  });
  // 同步抽屉顶部的主音量滑条读数。
  const vol = Math.round((state.settings.volume ?? 0.8) * 100);
  const range = $('volumeRange');
  if (range) range.value = String(vol);
  const volVal = $('volumeVal');
  if (volVal) volVal.textContent = `${vol}%`;
  $('drawer').classList.add('open');
}

/** 重新启航时收起档案相关浮层并清空待执行的终章回调。 */
export function resetArchiveUi() {
  pendingEndingCallback = null;
  $('archiveModal').classList.add('hidden');
  $('drawer').classList.remove('open');
  $('endingModal').classList.add('hidden');
}

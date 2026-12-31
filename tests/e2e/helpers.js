import { expect } from '@playwright/test';
import { MORSE_MAP } from '../../src/core/morse.js';

/** 收集页面运行期间的 console.error 与未捕获异常；断言结束前应为空数组。 */
export function attachErrorCollector(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  return errors;
}

export async function startGame(page) {
  await page.goto('/');
  await expect(page.locator('#startOverlay')).toBeVisible();
  await expect(page.locator('#errorStatus')).toBeHidden();
  await page.click('#btnStart');
  await expect(page.locator('#startOverlay')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__game?.state?.gameState)).toBe('explore');
}

/** 把飞船传送到目标附近并发射声纳，等待通信面板进入破译阶段。 */
export async function openCommBySonarAt(page, objectId) {
  const moved = await page.evaluate((id) => window.__game.actions.teleportTo(id), objectId);
  expect(moved, `teleportTo(${objectId})`).toBe(true);
  await page.keyboard.press('Space');
  await expect(page.locator('#commPanel')).toBeVisible();
  await expect(page.locator('#phaseDecode')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('decode');
}

/** 通过调试钩子直接打开某个观测对象的通信面板（跳过飞行与声纳波飞行时间）。 */
export async function openCommById(page, objectId) {
  const opened = await page.evaluate((id) => window.__game.actions.openCommById(id), objectId);
  expect(opened, `openCommById(${objectId})`).toBe(true);
  await expect(page.locator('#commPanel')).toBeVisible();
  await expect(page.locator('#phaseDecode')).toBeVisible();
}

/** 等待听完一遍信号、答题门解锁（教学 / 已破译重访立即解锁；最长信号约 6 秒）。 */
export async function waitDecodeUnlocked(page) {
  await expect(page.locator('#manualDecodeInput')).toBeEnabled({ timeout: 15_000 });
}

/** 点击破译选项，并等待 260ms 后自动切到发报阶段。 */
export async function decodeByChoice(page, word) {
  await waitDecodeUnlocked(page);
  await expect(page.locator(`#choiceGrid button[data-w="${word}"]`)).toBeEnabled({ timeout: 15_000 });
  await page.click(`#choiceGrid button[data-w="${word}"]`);
  await expect(page.locator('#phaseReply')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('reply');
}

/** 在发报阶段用「快捷填入」并发送，等待档案卡弹出。 */
export async function replyWithAutofill(page) {
  await page.click('#btnAutoFillTx');
  await page.click('#btnSendTx');
  await expect(page.locator('#archiveModal')).toBeVisible();
}

/**
 * 用调试钩子直接打开目标通信面板，并走完整套「选项破译 → 快捷填入 → 发送 → 档案卡」流程。
 * 需要当前可用的二叉树辅助（教学阶段，或已回收自动解码芯片）。
 * 注意：快捷填入属于辅助，正式探索中会额外增加暴露值（教学阶段豁免）。
 */
export async function solveWithAutofill(page, { id, title, rx, badge, tx, beforeSend }) {
  await openCommById(page, id);
  if (title) await expect(page.locator('#commTitle')).toHaveText(title);
  await decodeByChoice(page, rx);
  await expect(page.locator('#btnAutoFillTx')).toBeVisible();
  if (tx) await expect(page.locator('#txTargetWord')).toHaveText(tx);
  await page.click('#btnAutoFillTx');
  if (beforeSend) await beforeSend();
  await page.click('#btnSendTx');
  await expect(page.locator('#archiveModal')).toBeVisible();
  if (badge) await expect(page.locator('#acBadge')).toHaveText(badge);
}

/** 关闭档案卡并回到探索状态。 */
export async function closeArchive(page) {
  await page.click('#btnCloseArchive');
  await expect(page.locator('#archiveModal')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
}

/** 用真实 UI 流程完成冥王星新手引导（声纳 → 破译 E → 快捷填入 → 发送 → 关闭档案卡）。 */
export async function completeTutorial(page) {
  await openCommBySonarAt(page, 'pluto');
  await decodeByChoice(page, 'E');
  await expect(page.locator('#txTargetWord')).toHaveText('E');
  await replyWithAutofill(page);
  await expect(page.locator('#acTitle')).toHaveText('冥王星');
  await closeArchive(page);
  await expect.poll(() => page.evaluate(() => window.__game.state.tutorialDone)).toBe(true);
}

/** 通过调试钩子给飞船发模块并刷新 HUD。 */
export async function grantModule(page, moduleId) {
  await page.evaluate((id) => {
    window.__game.state.modules.add(id);
    window.__game.actions.refreshUI();
  }, moduleId);
}

/**
 * 直接写入终章前置（M31「双核灯塔」+ M51「潮汐引力桥观测站」），
 * 供不关心前置流程的终章 / 布局用例跳过两章完整流程。
 */
export async function unlockEndingPrereqs(page) {
  await page.evaluate(() => {
    const s = window.__game.state;
    s.cleared.add('m31_core');
    s.cleared.add('m51_bridge');
    window.__game.actions.refreshUI();
  });
}

/** 读取当前写入 localStorage 的存档 / 设置（便于断言持久化）。 */
export async function readStored(page, key) {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }, key);
}

/** 按住铜制电键 ms 毫秒后松开（真实鼠标指针事件）。 */
export async function holdCopperKey(page, ms) {
  const key = page.locator('#copperKey');
  await key.scrollIntoViewIfNeeded();
  const box = await key.boundingBox();
  expect(box, '铜制电键应可见').not.toBeNull();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

/**
 * 在发报阶段用空格键敲出指定单词（与按住铜制电键等价，不经过「快捷填入」辅助）。
 * 短按 <210ms 为点，长按 ≥210ms 为划；每个字母后等待 780ms 让 720ms 自动切分生效。
 * 盲听锁定的信号不提供快捷填入，E2E 用这个辅助走真实手动发报。
 */
export async function typeReplyByMorse(page, word) {
  // 先移除焦点，避免焦点停在按钮上时空格键触发按钮点击。
  await page.evaluate(() => document.activeElement?.blur?.());
  const text = String(word || '')
    .trim()
    .toUpperCase();
  for (const ch of text) {
    const code = MORSE_MAP[ch];
    expect(code, `未知莫尔斯字母 ${ch}`).toBeTruthy();
    for (const sym of code) {
      await page.keyboard.down('Space');
      await page.waitForTimeout(sym === '-' ? 280 : 60);
      await page.keyboard.up('Space');
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(780);
  }
  await expect(page.locator('#txDecoded')).toHaveText(text);
}

/** 读取元素包围盒（相对视口）。 */
export async function rectOf(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      width: r.width,
      height: r.height,
    };
  }, selector);
}

export function rectsOverlap(a, b, tolerance = 0.5) {
  if (!a || !b) return false;
  if (a.width === 0 || a.height === 0 || b.width === 0 || b.height === 0) return false;
  return (
    a.left < b.right - tolerance &&
    b.left < a.right - tolerance &&
    a.top < b.bottom - tolerance &&
    b.top < a.bottom - tolerance
  );
}

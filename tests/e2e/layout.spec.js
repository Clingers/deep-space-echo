import { test, expect } from '@playwright/test';
import {
  attachErrorCollector,
  closeArchive,
  completeTutorial,
  openCommById,
  rectOf,
  rectsOverlap,
  startGame,
  unlockEndingPrereqs,
  waitDecodeUnlocked,
} from './helpers.js';

async function boxesOf(page, selectors) {
  return page.evaluate((sels) => {
    const out = {};
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) {
        out[sel] = null;
        continue;
      }
      const r = el.getBoundingClientRect();
      out[sel] = {
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        width: r.width,
        height: r.height,
      };
    }
    return out;
  }, selectors);
}

function expectInsideViewport(rect, width, height, label) {
  expect(rect, `${label} 应存在`).not.toBeNull();
  expect(rect.left, `${label}.left`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.top, `${label}.top`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.right, `${label}.right`).toBeLessThanOrEqual(width + 0.5);
  expect(rect.bottom, `${label}.bottom`).toBeLessThanOrEqual(height + 0.5);
}

test.describe('界面布局与可访问性', () => {
  test('1440×900：启动卡片完整可见；破译 / 发报两阶段通信面板都不与 HUD、底栏、小地图重叠', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await page.goto('/');
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#errorStatus')).toBeHidden();

    // 启动卡片与按钮在视口内
    const startCard = await rectOf(page, '.start-card');
    const startBtn = await rectOf(page, '#btnStart');
    expectInsideViewport(startCard, 1440, 900, '.start-card');
    expectInsideViewport(startBtn, 1440, 900, '#btnStart');
    expect(startBtn.top).toBeGreaterThanOrEqual(startCard.top);
    expect(startBtn.bottom).toBeLessThanOrEqual(startCard.bottom + 0.5);

    await page.click('#btnStart');
    await expect.poll(() => page.evaluate(() => window.__game?.state?.gameState)).toBe('explore');

    // 破译阶段
    await openCommById(page, 'mars');
    await expect(page.locator('#phaseDecode')).toBeVisible();
    const selectors = ['#commPanel', '#hudLeft', '#bottomLeftStack', '#actionBtns', '#minimapWrap'];
    let boxes = await boxesOf(page, selectors);
    expectInsideViewport(boxes['#commPanel'], 1440, 900, 'commPanel(decode)');
    expectInsideViewport(boxes['#hudLeft'], 1440, 900, 'hudLeft');
    expectInsideViewport(boxes['#bottomLeftStack'], 1440, 900, 'bottomLeftStack');
    expectInsideViewport(boxes['#actionBtns'], 1440, 900, 'actionBtns');
    expectInsideViewport(boxes['#minimapWrap'], 1440, 900, 'minimapWrap');
    for (const other of ['#hudLeft', '#bottomLeftStack', '#actionBtns', '#minimapWrap']) {
      expect(rectsOverlap(boxes['#commPanel'], boxes[other]), `commPanel(decode) 不应与 ${other} 重叠`).toBe(
        false
      );
    }
    expect(boxes['#commPanel'].top).toBeGreaterThanOrEqual(boxes['#hudLeft'].bottom - 0.5);
    expect(boxes['#commPanel'].bottom).toBeLessThanOrEqual(boxes['#bottomLeftStack'].top + 0.5);
    expect(boxes['#hudLeft'].right).toBeLessThanOrEqual(boxes['#minimapWrap'].left + 0.5);
    expect(rectsOverlap(boxes['#hudLeft'], boxes['#minimapWrap'])).toBe(false);

    // 发报阶段：内容变高/变矮后仍不重叠
    await waitDecodeUnlocked(page);
    await page.click('#choiceGrid button[data-w="DONT"]');
    await expect(page.locator('#phaseReply')).toBeVisible();
    boxes = await boxesOf(page, selectors);
    expectInsideViewport(boxes['#commPanel'], 1440, 900, 'commPanel(reply)');
    for (const other of ['#hudLeft', '#bottomLeftStack', '#actionBtns', '#minimapWrap']) {
      expect(rectsOverlap(boxes['#commPanel'], boxes[other]), `commPanel(reply) 不应与 ${other} 重叠`).toBe(
        false
      );
    }
    expect(boxes['#commPanel'].top).toBeGreaterThanOrEqual(boxes['#hudLeft'].bottom - 0.5);
    expect(boxes['#commPanel'].bottom).toBeLessThanOrEqual(boxes['#bottomLeftStack'].top + 0.5);

    // 长文案目标（地球终章）也不溢出；先写入终章前置（M31 双核灯塔 + M51 潮汐观测站）
    await unlockEndingPrereqs(page);
    await openCommById(page, 'earth');
    await expect(page.locator('#phaseDecode')).toBeVisible();
    boxes = await boxesOf(page, selectors);
    expectInsideViewport(boxes['#commPanel'], 1440, 900, 'commPanel(earth)');
    expect(boxes['#commPanel'].bottom).toBeLessThanOrEqual(boxes['#bottomLeftStack'].top + 0.5);

    // 页面不允许出现滚动条（固定视口全屏游戏）
    const scroll = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      iw: window.innerWidth,
      ih: window.innerHeight,
    }));
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    expect(scroll.sh).toBeLessThanOrEqual(scroll.ih);

    await page.click('#btnCloseComm');
    await expect(page.locator('#commPanel')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('1280×720 / 1024×768 / 900×600：通信面板随 HUD 与底栏实际高度自适应避让', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await openCommById(page, 'mars');
    await expect(page.locator('#phaseDecode')).toBeVisible();

    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
      { width: 900, height: 600 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(180); // 等 resize 处理与重排完成
      const boxes = await boxesOf(page, [
        '#commPanel',
        '#hudLeft',
        '#bottomLeftStack',
        '#actionBtns',
        '#minimapWrap',
      ]);
      const tag = `${vp.width}×${vp.height}`;
      expectInsideViewport(boxes['#commPanel'], vp.width, vp.height, `${tag} commPanel`);
      expectInsideViewport(boxes['#hudLeft'], vp.width, vp.height, `${tag} hudLeft`);
      expectInsideViewport(boxes['#bottomLeftStack'], vp.width, vp.height, `${tag} bottomLeftStack`);
      expect(boxes['#commPanel'].top, `${tag}: 通信面板顶边应让开 HUD 底边`).toBeGreaterThanOrEqual(
        boxes['#hudLeft'].bottom - 0.5
      );
      expect(boxes['#commPanel'].bottom, `${tag}: 通信面板底边应让开左下模块栏`).toBeLessThanOrEqual(
        boxes['#bottomLeftStack'].top + 0.5
      );
      for (const other of ['#hudLeft', '#bottomLeftStack', '#actionBtns', '#minimapWrap']) {
        expect(
          rectsOverlap(boxes['#commPanel'], boxes[other]),
          `${tag}: commPanel 不应与 ${other} 重叠`
        ).toBe(false);
      }
    }
    expect(errors).toEqual([]);
  });

  test('手机竖屏 390×844 与横屏 900×480：通信面板贴边显示、覆盖在 HUD 下方且不超出视口', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await startGame(page);
    await openCommById(page, 'mars');
    await expect(page.locator('#phaseDecode')).toBeVisible();

    // 竖屏：底部抽屉式面板
    let boxes = await boxesOf(page, ['#commPanel', '#hudLeft', '#minimapWrap', '#minimapBox', '#bottomBar']);
    expectInsideViewport(boxes['#commPanel'], 390, 844, '竖屏 commPanel');
    expectInsideViewport(boxes['#hudLeft'], 390, 844, '竖屏 hudLeft');
    expect(boxes['#commPanel'].top).toBeGreaterThanOrEqual(boxes['#hudLeft'].bottom - 0.5);
    expect(boxes['#commPanel'].height).toBeGreaterThan(480); // 68dvh ≈ 574
    expect(boxes['#commPanel'].width).toBeGreaterThan(360);
    // 左上 HUD 与右上小地图不应互相压住
    expect(boxes['#hudLeft'].right, '竖屏 HUD 右边缘不应压住小地图').toBeLessThanOrEqual(
      boxes['#minimapWrap'].left + 0.5
    );
    expect(rectsOverlap(boxes['#hudLeft'], boxes['#minimapWrap'])).toBe(false);
    // 移动端隐藏键盘提示与左下模块栏
    await expect(page.locator('#btnSonar .kb-hint')).toBeHidden();
    await expect(page.locator('#bottomLeftStack')).toBeHidden();
    await expect(page.locator('.minimap-hint')).toBeHidden();

    // 横屏矮屏：右侧面板
    await page.setViewportSize({ width: 900, height: 480 });
    await page.waitForTimeout(180);
    boxes = await boxesOf(page, ['#commPanel', '#hudLeft', '#minimapWrap', '#bottomBar']);
    expectInsideViewport(boxes['#commPanel'], 900, 480, '横屏 commPanel');
    expectInsideViewport(boxes['#hudLeft'], 900, 480, '横屏 hudLeft');
    expect(boxes['#commPanel'].left).toBeGreaterThanOrEqual(boxes['#hudLeft'].right - 0.5);
    expect(rectsOverlap(boxes['#commPanel'], boxes['#hudLeft'])).toBe(false);
    expect(boxes['#commPanel'].right).toBeGreaterThanOrEqual(900 - 12);
    expect(boxes['#commPanel'].width).toBeLessThanOrEqual(421);
    await expect(page.locator('#hudTip')).toBeHidden();
    await expect(page.locator('#moduleStrip')).toBeHidden();
    await expect(page.locator('#btnSonar .kb-hint')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('无障碍与语义标记：视口允许缩放、输入框有标签、画布有名称、交互控件均为 button', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await page.goto('/');
    await expect(page.locator('#startOverlay')).toBeVisible();

    const a11y = await page.evaluate(() => {
      const meta = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
      const startOverlay = document.getElementById('startOverlay');
      const inputsWithoutLabel = [...document.querySelectorAll('input, textarea, select')].filter((el) => {
        if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
        if (el.id && document.querySelector(`label[for="${el.id}"]`)) return false;
        return !el.closest('label');
      }).length;
      const buttonsWithoutType = [...document.querySelectorAll('button')]
        .filter((b) => b.getAttribute('type') !== 'button')
        .map((b) => b.id || b.className);
      return {
        lang: document.documentElement.lang,
        meta,
        startRole: startOverlay.getAttribute('role'),
        startModal: startOverlay.getAttribute('aria-modal'),
        inputsWithoutLabel,
        buttonsWithoutType,
        canvasLabels: ['gameCanvas', 'minimapCanvas', 'scopeCanvas', 'morseTreeSvg'].map(
          (id) => document.getElementById(id)?.getAttribute('aria-label') || ''
        ),
        liveRegions: [...document.querySelectorAll('[aria-live]')].length,
      };
    });
    expect(a11y.lang).toBe('zh-CN');
    expect(a11y.meta).not.toContain('user-scalable=no');
    expect(a11y.meta).not.toContain('maximum-scale');
    expect(a11y.startRole).toBe('dialog');
    expect(a11y.startModal).toBe('true');
    expect(a11y.inputsWithoutLabel).toBe(0);
    expect(a11y.buttonsWithoutType).toEqual([]);
    expect(a11y.canvasLabels.every((l) => l.length > 0)).toBe(true);
    expect(a11y.liveRegions).toBeGreaterThanOrEqual(3);

    // 手动输入框可通过可读标签定位
    await expect(page.getByLabel('手动输入破译单词')).toHaveCount(1);

    // 图鉴槽位是真正的按钮（键盘可达）
    await page.click('#btnStart');
    await completeTutorial(page);
    await page.click('#btnDrawer');
    await expect(page.locator('#drawer')).toHaveClass(/open/);
    const slots = page.locator('.codex-slot');
    await expect(slots).toHaveCount(1);
    expect(await slots.first().evaluate((el) => el.tagName)).toBe('BUTTON');
    await slots.first().click();
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('冥王星');
    await closeArchive(page);
    await page.click('#btnCloseDrawer');

    // 底部操作按钮均为原生 button 且可聚焦
    const actionTags = await page
      .locator('#actionBtns button')
      .evaluateAll((els) => els.map((el) => el.tagName));
    expect(actionTags.every((t) => t === 'BUTTON')).toBe(true);
    await page.locator('#btnSonar').focus();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('btnSonar');

    expect(errors).toEqual([]);
  });
});

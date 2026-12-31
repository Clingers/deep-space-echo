import { test, expect } from '@playwright/test';
import {
  attachErrorCollector,
  closeArchive,
  completeTutorial,
  grantModule,
  solveWithAutofill,
  startGame,
  waitDecodeUnlocked,
} from './helpers.js';

test.describe('多星系跃迁：M31 第二章与 M51 第三章', () => {
  test('太阳系解锁 M31 → 跃迁 → 清理遗迹并建立返航信标 → 返回太阳系 → 解锁并进入 M51 → 返回', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'chip'); // 正式探索中走「快捷填入」需要芯片

    // ---------- 太阳系：破译 M51 之前只能解锁 M31 ----------
    await expect(page.locator('#hudGalaxy')).toHaveText('星系 0/6');
    await solveWithAutofill(page, {
      id: 'm31',
      title: '河外星系 · 仙女座星系 (M31)',
      rx: 'ECHO',
      tx: 'FAR',
      badge: '深空星系',
    });
    await expect(page.locator('#acTitle')).toHaveText('仙女座星系 (M31)');
    await expect(page.locator('#toast .inner')).toHaveText('✦ 已解锁第二章：可跃迁进入仙女座星系 (M31)');
    await expect(page.locator('#btnEnterM31FromCard')).toBeVisible();
    await expect(page.locator('#btnCloseArchive')).toHaveText('收入星际图鉴并继续');

    // 调高暴露值，验证跨星系跃迁到站后扣除 30 点
    const exposureBeforeWarp = await page.evaluate(() => {
      window.__game.state.exposure = 80;
      return window.__game.state.exposure;
    });
    await page.click('#btnEnterM31FromCard');
    await expect(page.locator('#archiveModal')).toBeHidden();
    await expect(page.locator('#warpOverlay')).toHaveClass(/active/);
    await expect(page.locator('#warpOverlay')).toHaveText('正在跃迁至仙女座星系 (M31) · 第二章...');

    // ---------- 抵达第二章 M31 ----------
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('m31');
    const arrival = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        x: s.ship.x,
        y: s.ship.y,
        hunterActive: s.hunter.active,
        hunterRadius: Math.hypot(s.hunter.x, s.hunter.y),
        hunterState: s.hunter.state,
        sweepCd: s.hunter.sweepCd,
        exposure: s.exposure,
        logs: s.logs.map((l) => l.text),
        hudMode: document.getElementById('hudMode').textContent,
        hudModeClass: document.getElementById('hudMode').className,
        hudTarget: document.getElementById('hudTargetName').textContent,
        hudProgress: document.getElementById('hudProgress').textContent,
        switchHidden: document.getElementById('btnSwitchUniverse').classList.contains('hidden'),
        switchText: document.getElementById('btnSwitchUniverse').textContent,
        archiveHidden: document.getElementById('archiveModal').classList.contains('hidden'),
        toast: document.querySelector('#toast .inner').textContent,
      };
    });
    expect(arrival.gameState).toBe('explore');
    expect(arrival.x).toBe(0);
    // 出生点距猎手巡逻轨道 760 保持 360 安全间隔；猎手从出生点 (-760, -480) 缓动回轨道
    expect(Math.abs(arrival.y - 1120)).toBeLessThan(1);
    expect(arrival.hunterActive).toBe(true);
    // 到站后猎手立即进入巡逻，并在 M31 的 760 半径巡逻轨道附近（出生点半径约 898，会缓动回轨道）
    expect(arrival.hunterState).toBe('patrol');
    expect(arrival.hunterRadius).toBeGreaterThan(600);
    expect(arrival.hunterRadius).toBeLessThan(1000);
    expect(arrival.sweepCd).toBeGreaterThan(11);
    expect(arrival.exposure).toBeLessThanOrEqual(exposureBeforeWarp - 30);
    expect(arrival.exposure).toBeGreaterThanOrEqual(exposureBeforeWarp - 42);
    expect(arrival.logs.some((t) => t.includes('跨星系跃迁成功：抵达第二章【仙女座星系 M31】'))).toBe(true);
    expect(arrival.hudMode).toBe('第二章 · M31');
    expect(arrival.hudModeClass).toContain('tag-violet');
    expect(arrival.hudTarget).toBe('仙女座星系（蓝紫双核星域）');
    expect(arrival.hudProgress).toBe('M31遗迹 0/4');
    expect(arrival.switchHidden).toBe(false);
    expect(arrival.switchText).toBe('✦ 返回太阳系');
    expect(arrival.archiveHidden).toBe(true);
    expect(arrival.toast).toBe('✦ 欢迎来到第二章：仙女座星系 (M31)');
    await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/);

    // 蓝巨星遗迹
    await solveWithAutofill(page, {
      id: 'm31_alpha',
      title: 'ALPHA-31 蓝巨星遗迹',
      rx: 'ECHO',
      tx: 'HEAR',
      badge: '第二章遗迹',
    });
    await expect(page.locator('#acTitle')).toHaveText('蓝巨星遗迹');
    await expect(page.locator('#btnEnterM31FromCard')).toBeHidden();
    await expect(page.locator('#btnEnterM51FromCard')).toBeHidden();
    await closeArchive(page);
    await expect(page.locator('#hudProgress')).toHaveText('M31遗迹 1/4');

    // 暗物质港湾：回复 SAFE 后暴露值清零
    await solveWithAutofill(page, {
      id: 'm31_halo',
      title: 'HALO-07 暗物质港湾',
      rx: 'DARK',
      tx: 'SAFE',
      badge: '第二章遗迹',
      beforeSend: async () => {
        await page.evaluate(() => {
          window.__game.state.exposure = 60;
        });
      },
    });
    await expect(page.locator('#acTitle')).toHaveText('暗物质港湾');
    await expect(page.locator('#toast .inner')).toHaveText('✦ 暗物质港湾掩护：信号暴露值已清零');
    await expect.poll(() => page.evaluate(() => window.__game.state.exposure)).toBe(0);
    await closeArchive(page);
    await expect(page.locator('#hudProgress')).toHaveText('M31遗迹 2/4');

    // 跨星系返航信标
    await solveWithAutofill(page, {
      id: 'm31_solgate',
      title: 'SOL-GATE 返航信标',
      rx: 'HOME',
      tx: 'BACK',
      badge: '第二章遗迹',
    });
    await expect(page.locator('#acTitle')).toHaveText('跨星系返航信标');
    const m31Logs = await page.evaluate(() => window.__game.state.logs.map((l) => l.text));
    expect(m31Logs.some((t) => t.includes('已破译并回复【跨星系返航信标】→ BACK'))).toBe(true);
    expect(m31Logs.some((t) => t.includes('双向返航信标'))).toBe(true);
    await closeArchive(page);
    await expect(page.locator('#hudProgress')).toHaveText('M31遗迹 3/4');
    await expect(page.locator('#hudGalaxy')).toHaveText('星系 1/6');

    // ---------- 返回太阳系 ----------
    await page.click('#btnSwitchUniverse');
    await expect(page.locator('#warpOverlay')).toHaveClass(/active/);
    await expect(page.locator('#warpOverlay')).toHaveText('正在跃迁返回太阳系 · 银河母港...');
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('solar');
    await expect(page.locator('#btnSwitchUniverse')).toBeHidden();
    await expect(page.locator('#hudMode')).toHaveText('正式探索');
    // 「已揭晓 x/10」只统计太阳系 10 大天体（冥王星）；星系进度单独由「星系 x/6」统计
    await expect(page.locator('#hudProgress')).toHaveText('已揭晓 1/10');
    await expect(page.locator('#hudGalaxy')).toHaveText('星系 1/6');
    await expect(page.locator('#toast .inner')).toHaveText('◎ 已安全返回太阳系');
    const backHome = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        x: Math.round(s.ship.x),
        y: Math.round(s.ship.y),
        hunterState: s.hunter.state,
        hunterActive: s.hunter.active,
      };
    });
    expect(backHome).toEqual({ x: 0, y: 1720, hunterState: 'patrol', hunterActive: true });

    // ---------- 太阳系：解锁并进入 M51 ----------
    await solveWithAutofill(page, {
      id: 'm51',
      title: '河外星系 · 涡状星系 (M51)',
      rx: 'RING',
      tx: 'CORE',
      badge: '深空星系',
    });
    await expect(page.locator('#acTitle')).toHaveText('涡状星系 (M51)');
    await expect(page.locator('#toast .inner')).toHaveText('✦ 已解锁第三章：可跃迁进入涡状星系 (M51)');
    await expect(page.locator('#btnEnterM51FromCard')).toBeVisible();
    await expect(page.locator('#btnEnterM31FromCard')).toBeHidden();

    await page.click('#btnEnterM51FromCard');
    await expect(page.locator('#warpOverlay')).toHaveText('正在跃迁至涡状星系 (M51) · 第三章...');
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('m51');
    await expect(page.locator('#hudMode')).toHaveText('第三章 · M51');
    await expect(page.locator('#hudMode')).toHaveClass(/tag-red/);
    await expect(page.locator('#hudTargetName')).toHaveText('涡状星系（玫瑰粉旋臂星域）');
    await expect(page.locator('#hudProgress')).toHaveText('M51遗迹 0/4');
    await expect(page.locator('#btnSwitchUniverse')).toBeVisible();
    await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/);

    // 潮汐引力桥观测站
    await solveWithAutofill(page, {
      id: 'm51_bridge',
      title: 'M51-BRIDGE 观测站',
      rx: 'TIDE',
      tx: 'WAVE',
      badge: '第三章遗迹',
    });
    await expect(page.locator('#acTitle')).toHaveText('潮汐引力桥观测站');
    await expect(page.locator('#toast .inner')).toContainText('获得模块：【潮汐谐振器】');
    await closeArchive(page);
    await expect(page.locator('#hudProgress')).toHaveText('M51遗迹 1/4');
    // 第五模块「潮汐谐振器」由 M51 观测站发放：HUD 模块数 2/5（芯片 + 谐振器）
    await expect(page.locator('#modPhase')).toHaveClass(/active/);
    await expect(page.locator('#hudProbe')).toHaveText('模块 2/5');

    // 涡状返航信标
    await solveWithAutofill(page, {
      id: 'm51_solgate',
      title: 'SOL-51 返航信标',
      rx: 'BACK',
      tx: 'HOME',
      badge: '第三章遗迹',
    });
    await expect(page.locator('#acTitle')).toHaveText('涡状返航信标');
    await closeArchive(page);
    await expect(page.locator('#hudProgress')).toHaveText('M51遗迹 2/4');
    expect(
      await page.evaluate(() =>
        window.__game.state.logs.some((l) => l.text.includes('已破译并回复【涡状返航信标】→ HOME'))
      )
    ).toBe(true);

    // 再回到太阳系：章节与进度切回
    await page.click('#btnSwitchUniverse');
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('solar');
    await expect(page.locator('#hudMode')).toHaveText('正式探索');
    await expect(page.locator('#hudProgress')).toHaveText('已揭晓 1/10');
    await expect(page.locator('#hudGalaxy')).toHaveText('星系 2/6'); // M31 + M51
    await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/);

    // 档案卡与图鉴里保留所有已发现的章节对象
    await page.click('#btnDrawer');
    await expect(page.locator('.codex-slot[data-cid="m31"]')).toBeVisible();
    await expect(page.locator('.codex-slot[data-cid="m51"]')).toBeVisible();
    await expect(page.locator('.codex-slot[data-cid="m31_alpha"]')).toBeVisible();
    await expect(page.locator('.codex-slot[data-cid="m51_bridge"]')).toBeVisible();
    await expect(page.locator('.codex-slot[data-cid="m51_solgate"]')).toBeVisible();
    await expect(page.locator('.codex-slot[data-cid="m31_core"]')).toHaveCount(0);
    await page.click('#btnCloseDrawer');

    expect(errors).toEqual([]);
  });

  test('M31 内先扫到 M51 只记录坐标；建成返航信标后补发解锁，跃迁进入 M51 后不会解除当前星系限制', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'chip');

    // 通过「M31 卡片 → 进入 M31」的真实路径抵达第二章
    await solveWithAutofill(page, {
      id: 'm31',
      title: '河外星系 · 仙女座星系 (M31)',
      rx: 'ECHO',
      tx: 'FAR',
      badge: '深空星系',
    });
    await page.click('#btnEnterM31FromCard');
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('m31');
    await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/);

    // 尚未在 M31 建成返航信标：M51 卡片只记录坐标，不授予第三章解锁，也不出现跃迁按钮
    await solveWithAutofill(page, {
      id: 'm51',
      title: '河外星系 · 涡状星系 (M51)',
      rx: 'RING',
      tx: 'CORE',
      badge: '深空星系',
    });
    await expect(page.locator('#acTitle')).toHaveText('涡状星系 (M51)');
    await expect(page.locator('#toast .inner')).toContainText('需先在 M31 建立跨星系返航信标');
    await expect(page.locator('#btnEnterM51FromCard')).toBeHidden();
    await expect(page.locator('#btnEnterM31FromCard')).toBeHidden();
    expect(
      await page.evaluate(() => ({
        unlocked: window.__game.state.m51Unlocked,
        cleared: window.__game.state.cleared.has('m51'),
      }))
    ).toEqual({ unlocked: false, cleared: true });
    await closeArchive(page);

    // 建成 M31 返航信标 → 先前扫到的 M51 坐标立即补发第三章解锁
    await solveWithAutofill(page, {
      id: 'm31_solgate',
      title: 'SOL-GATE 返航信标',
      rx: 'HOME',
      tx: 'BACK',
      badge: '第二章遗迹',
    });
    await expect(page.locator('#toast .inner')).toHaveText('✦ 已解锁第三章：可跃迁进入涡状星系 (M51)');
    await closeArchive(page);
    expect(await page.evaluate(() => window.__game.state.m51Unlocked)).toBe(true);
    await expect(page.locator('#hudGalaxy')).toHaveText('星系 2/6'); // M31 + M51 两张星系卡片均已发现

    // 从图鉴里点开 M51 档案卡：此时才显示「跃迁进入 M51」
    await page.click('#btnDrawer');
    await expect(page.locator('#drawer')).toHaveClass(/open/);
    await page.click('.codex-slot[data-cid="m51"]');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#btnEnterM51FromCard')).toBeVisible();
    await expect(page.locator('#btnEnterM31FromCard')).toBeHidden();

    // 从 M31 直接跃迁到 M51（第三章）
    await page.click('#btnEnterM51FromCard');
    await expect(page.locator('#warpOverlay')).toHaveText('正在跃迁至涡状星系 (M51) · 第三章...');
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('m51');
    await expect(page.locator('#hudMode')).toHaveText('第三章 · M51');

    // 在 M51 内再次打开 M51 卡片时不应再显示「跃迁进入 M51」
    await page.evaluate(() => window.__game.actions.openCommById('m51'));
    await waitDecodeUnlocked(page);
    await page.click('#choiceGrid button[data-w="RING"]');
    await expect(page.locator('#phaseReply')).toBeVisible();
    await page.click('#btnAutoFillTx');
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#btnEnterM51FromCard')).toBeHidden();
    await closeArchive(page);
    await expect(page.locator('#hudProgress')).toHaveText('M51遗迹 0/4'); // 重复回复不会重复计数

    expect(errors).toEqual([]);
  });

  test('跃迁会中止正在进行的通信：破译倒计时与面板都不残留', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    await page.evaluate(() => window.__game.actions.openCommById('mars'));
    await expect(page.locator('#phaseDecode')).toBeVisible();
    await expect(page.locator('#commTitle')).toHaveText('06 火星');

    // 破译成功后 260ms 才会自动切到发报阶段；在倒计时内立刻触发跨星系跃迁
    await waitDecodeUnlocked(page);
    await page.click('#choiceGrid button[data-w="DONT"]');
    await expect(page.locator('#decodeMsg')).toContainText('破译成功');
    await page.evaluate(() => window.__game.actions.warpToUniverse('m31'));

    await expect(page.locator('#commPanel')).toBeHidden();
    await expect(page.locator('#archiveModal')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('m31');

    // 等过原来的 260ms 自动切换窗口：不应再跳到发报阶段，也不应弹出档案卡
    await page.waitForTimeout(450);
    const state = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        decodeTimer: s.decodeTimer,
        activeObj: s.activeObj,
        phaseDecodeHidden: document.getElementById('phaseDecode').classList.contains('hidden'),
        phaseReplyHidden: document.getElementById('phaseReply').classList.contains('hidden'),
        commHidden: document.getElementById('commPanel').classList.contains('hidden'),
        archiveHidden: document.getElementById('archiveModal').classList.contains('hidden'),
      };
    });
    expect(state).toEqual({
      gameState: 'explore',
      decodeTimer: null,
      activeObj: null,
      phaseDecodeHidden: false,
      phaseReplyHidden: true,
      commHidden: true,
      archiveHidden: true,
    });

    // 到达 M31 后仍然可以正常扫描新目标
    await page.evaluate(() => window.__game.actions.openCommById('m31_core'));
    await expect(page.locator('#commPanel')).toBeVisible();
    await expect(page.locator('#commTitle')).toHaveText('M31-CORE 双核灯塔');
    await expect(page.locator('#phaseDecode')).toBeVisible();

    expect(errors).toEqual([]);
  });
});

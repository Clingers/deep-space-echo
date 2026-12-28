import { test, expect } from '@playwright/test';
import { attachErrorCollector, completeTutorial, grantModule, startGame } from './helpers.js';

/**
 * 在飞船当前位置放一圈刚出发的猎手扫描波。
 * 扫描波每帧前进 520*dt（约 9~26），r=0 起步可保证下一帧就落在 ±28 的判定带内。
 */
async function pushSweepAtShip(page) {
  await page.evaluate(() => {
    const s = window.__game.state;
    s.hunter.sweeps.push({ x: s.ship.x, y: s.ship.y, r: 0, maxR: 3200, checked: false });
  });
}

test.describe('暗影猎手：扫描波、掩护区、诱饵与紧急跃迁', () => {
  test('暴露值 ≥35 时被扫描波锁定 → 猎手追踪 → 被截断后紧急跃迁', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 1) 周期性扫描波：sweepCd 归零后生成最大半径 3200 的扫描波并播报摩尔斯警报
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 0;
      s.hunter.sweepCd = 0.05;
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.sweeps.length)).toBe(1);
    await expect(page.locator('#toast .inner')).toHaveText('⚠ 猎手扫描波接近 [-··]');
    const sweep = await page.evaluate(() => {
      const s = window.__game.state;
      return { ...s.hunter.sweeps[0], sweepCd: s.hunter.sweepCd };
    });
    expect(sweep.maxR).toBe(3200);
    expect(sweep.checked).toBe(false);
    expect(sweep.sweepCd).toBeGreaterThan(13.5);
    await page.evaluate(() => {
      window.__game.state.hunter.sweeps = [];
    });

    // 2) 暴露值 ≥35 且没有掩护：被扫描波扫到即进入追踪
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 40;
      s.hunter.state = 'patrol';
      s.hunter.huntTimer = 0;
    });
    await pushSweepAtShip(page);
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.state)).toBe('hunt');
    await expect(page.locator('#toast .inner')).toHaveText('⚠ 被猎手扫描波锁定！快静默或躲入掩护区');
    await expect(page.locator('#hudHunterState')).toHaveText('猎手追踪中!');
    await expect(page.locator('#hudHunterState')).toHaveClass(/tag-red/);
    await expect(page.locator('#hunterWarn')).toBeVisible();
    const locked = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        sweepChecked: s.hunter.sweeps[0]?.checked,
        huntTimer: s.hunter.huntTimer,
        targetX: s.hunter.targetX,
        shipX: s.ship.x,
      };
    });
    expect(locked.sweepChecked).toBe(true);
    expect(locked.huntTimer).toBeGreaterThan(9);
    expect(locked.targetX).toBe(locked.shipX);

    // 3) 让猎手贴近到 30（< 38 截断距离）→ 触发紧急跃迁
    await page.evaluate(() => {
      const s = window.__game.state;
      s.hunter.x = s.ship.x + 30;
      s.hunter.y = s.ship.y;
      s.hunter.targetX = s.ship.x;
      s.hunter.targetY = s.ship.y;
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.interceptCount)).toBe(1);

    const after = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        silentMode: s.silentMode,
        hunterState: s.hunter.state,
        huntTimer: s.hunter.huntTimer,
        sweepCd: s.hunter.sweepCd,
        radius: Math.hypot(s.ship.x, s.ship.y),
        angle: Math.atan2(s.ship.y, s.ship.x),
        vx: s.ship.vx,
        vy: s.ship.vy,
        exposure: s.exposure,
        commHidden: document.getElementById('commPanel').classList.contains('hidden'),
        toast: document.querySelector('#toast .inner').textContent,
        silentBtnOn: document.getElementById('btnSilent').classList.contains('btn-silent-on'),
        logs: s.logs.length,
      };
    });
    expect(after.gameState).toBe('explore');
    expect(after.silentMode).toBe(true);
    expect(after.silentBtnOn).toBe(true);
    expect(after.hunterState).toBe('patrol');
    expect(after.huntTimer).toBe(0);
    expect(after.sweepCd).toBeGreaterThan(13); // 重置为 14 秒扫描间隔
    // 紧急跃迁把飞船抛到 1580 半径外（太阳系），方向为原方位角 + 0.65
    expect(after.radius).toBeGreaterThan(1578);
    expect(after.radius).toBeLessThan(1582);
    const expectedAngle = Math.PI / 2 + 0.65;
    expect(Math.cos(after.angle - expectedAngle)).toBeGreaterThan(0.999);
    expect(after.vx).toBe(0);
    expect(after.vy).toBe(0);
    expect(after.exposure).toBeGreaterThan(10);
    expect(after.exposure).toBeLessThanOrEqual(15);
    expect(after.commHidden).toBe(true);
    expect(after.toast).toBe('⚠ 遭猎手截断！已紧急跃迁逃逸并强制静默');
    await expect(page.locator('#hunterWarn')).toBeHidden();
    await expect(page.locator('#expStatusText')).toHaveText('(静默冷却)');

    expect(errors).toEqual([]);
  });

  test('掩护区（小行星带 / 木星磁暴）内暴露值 50 也不会被扫描波锁定', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 1) 小行星带：540 < dSun < 620
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 50;
      window.__game.actions.teleport(580, 0);
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.coverType)).toBe('asteroid');
    await expect(page.locator('#coverWarn')).toBeVisible();
    await expect(page.locator('#coverWarn')).toContainText('掩护中');
    await pushSweepAtShip(page);
    await expect
      .poll(() => page.evaluate(() => window.__game.state.hunter.sweeps[0]?.checked ?? null))
      .toBe(true);
    await expect(page.locator('#toast .inner')).toHaveText('✦ 已安全规避猎手扫描波');
    expect(await page.evaluate(() => window.__game.state.hunter.state)).toBe('patrol');
    await expect(page.locator('#hunterWarn')).toBeHidden();

    // 2) 木星磁暴：time % 9 < 2.5 且靠近木星
    await page.evaluate(() => {
      const s = window.__game.state;
      s.hunter.sweeps = [];
      s.time = 0;
      window.__game.actions.teleportTo('jupiter');
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.coverType)).toBe('storm');
    await expect(page.locator('#stormWarn')).toBeVisible();
    await expect(page.locator('#coverWarn')).toBeVisible();
    await page.evaluate(() => {
      window.__game.state.exposure = 50;
    });
    await pushSweepAtShip(page);
    await expect
      .poll(() => page.evaluate(() => window.__game.state.hunter.sweeps[0]?.checked ?? null))
      .toBe(true);
    await expect(page.locator('#toast .inner')).toHaveText('✦ 已安全规避猎手扫描波');
    expect(await page.evaluate(() => window.__game.state.hunter.state)).toBe('patrol');

    // 3) 离开掩护区后，同样暴露值会被锁定
    await page.evaluate(() => {
      const s = window.__game.state;
      s.hunter.sweeps = [];
      s.time = 3;
      s.exposure = 50;
      window.__game.actions.teleport(0, 1500);
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.coverType)).toBe('');
    await pushSweepAtShip(page);
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.state)).toBe('hunt');
    await expect(page.locator('#toast .inner')).toHaveText('⚠ 被猎手扫描波锁定！快静默或躲入掩护区');
    await expect(page.locator('#hunterWarn')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('滤波模块诱饵：E 抛射假信标后追踪中的猎手转向诱饵，不触发紧急跃迁', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'filter');

    // 让猎手在飞船右侧 600 处追踪（暴露值保持 0，诱饵到期后不会重新锁定飞船）
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 0;
      s.hunter.state = 'hunt';
      s.hunter.huntTimer = 9;
      s.hunter.targetX = s.ship.x;
      s.hunter.targetY = s.ship.y;
      s.hunter.x = s.ship.x + 600;
      s.hunter.y = s.ship.y;
    });

    // 页面内每 16ms 记录一次「猎手到诱饵的最近距离」，以及刚回到巡逻那一刻的最近距离
    // （回到巡逻后猎手会立刻开始向轨道点缓动，从外部轮询再测距离会有延迟误差）。
    await page.evaluate(() => {
      window.__decoyWatch = { minDist: Infinity, distAtPatrol: null };
      const timer = setInterval(() => {
        const s = window.__game.state;
        if (!s.decoy) return;
        const d = Math.hypot(s.hunter.x - s.decoy.x, s.hunter.y - s.decoy.y);
        window.__decoyWatch.minDist = Math.min(window.__decoyWatch.minDist, d);
        if (s.hunter.state === 'patrol') {
          window.__decoyWatch.distAtPatrol = window.__decoyWatch.minDist;
          clearInterval(timer);
        }
      }, 16);
    });

    await page.keyboard.press('e');
    await expect(page.locator('#toast .inner')).toHaveText('◈ 已抛射假信标！猎手正转向诱饵坐标');
    const decoy = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        decoy: { ...s.decoy },
        targetX: s.hunter.targetX,
        targetY: s.hunter.targetY,
        shipX: s.ship.x,
        shipY: s.ship.y,
      };
    });
    expect(decoy.decoy.x).toBe(decoy.shipX);
    expect(decoy.decoy.y).toBe(decoy.shipY);
    expect(decoy.targetX).toBe(decoy.shipX);
    expect(decoy.targetY).toBe(decoy.shipY);

    // 猎手 235/s 飞过 600 距离约 2.5 秒后抵达诱饵（dist < 22）→ 回到巡逻
    await expect
      .poll(() => page.evaluate(() => window.__decoyWatch.distAtPatrol), { timeout: 6000 })
      .not.toBeNull();
    const result = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        interceptCount: s.interceptCount,
        decoyAlive: Boolean(s.decoy),
        watch: window.__decoyWatch,
        hunterState: s.hunter.state,
        exposure: s.exposure,
      };
    });
    expect(result.interceptCount).toBe(0);
    expect(result.decoyAlive).toBe(true);
    expect(result.hunterState).toBe('patrol');
    expect(result.watch.distAtPatrol).toBeLessThan(30); // 猎手确实飞到了诱饵位置才结束追踪

    // 诱饵到期后自动清除
    await page.evaluate(() => {
      window.__game.state.decoy.life = 0.05;
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.decoy)).toBeNull();

    expect(errors).toEqual([]);
  });
});

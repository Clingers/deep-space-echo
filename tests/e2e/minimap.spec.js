import { test, expect } from '@playwright/test';
import { attachErrorCollector, completeTutorial, startGame } from './helpers.js';

/** 世界坐标 → 小地图像素点击坐标（当前星系地图半径 2900 / 1400，画布 164）。 */
async function minimapPointForWorld(page, wx, wy) {
  return page.evaluate(
    ({ wx, wy }) => {
      const canvas = document.getElementById('minimapCanvas');
      const rect = canvas.getBoundingClientRect();
      const mapRadius = window.__game.state.universe === 'solar' ? 2900 : 1400;
      const size = 164;
      const scale = size / (mapRadius * 2);
      const cx = size / 2 + wx * scale;
      const cy = size / 2 + wy * scale;
      return {
        x: rect.left + (cx * rect.width) / size,
        y: rect.top + (cy * rect.height) / size,
      };
    },
    { wx, wy }
  );
}

test.describe('小地图战术面板与航点自动停稳', () => {
  test('点击小地图已发现目标吸附航点：HUD 显示距离 / ETA，飞抵后自动停稳', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await expect(page.locator('#navIndicator')).toBeHidden();

    // 发现火星并固定在 (0, 440)，把飞船传送到它右侧 260 单位处（内太阳系，远离猎手巡逻环）。
    const target = await page.evaluate(() => {
      const s = window.__game.state;
      s.discovered.add('mars');
      s.angles.mars = Math.PI / 2;
      const x = Math.cos(s.angles.mars) * 440;
      const y = Math.sin(s.angles.mars) * 440;
      window.__game.actions.teleport(x + 260, y);
      return { x, y };
    });

    const point = await minimapPointForWorld(page, target.x, target.y);
    await page.mouse.click(point.x, point.y);

    await expect.poll(() => page.evaluate(() => window.__game.state.waypoint?.targetId)).toBe('mars');
    await expect(page.locator('#toast .inner')).toContainText('已设为航点：火星');
    await expect(page.locator('#navIndicator')).toBeVisible();
    await expect(page.locator('#navDist')).toHaveText(/^\d+\.\d{2} AU$/);
    await expect(page.locator('#navHint')).toContainText('航点导航 · ETA');
    await expect(page.locator('#navHint')).toHaveText(/ETA \d+s$/);

    // 不按方向键，让自动导航自行减速、停稳并清除航点。
    await expect
      .poll(() => page.evaluate(() => window.__game.state.waypoint === null), { timeout: 15_000 })
      .toBe(true);
    const arrived = await page.evaluate(() => {
      const s = window.__game.state;
      const mx = Math.cos(s.angles.mars) * 440;
      const my = Math.sin(s.angles.mars) * 440;
      return {
        dist: Math.hypot(s.ship.x - mx, s.ship.y - my),
        speed: Math.hypot(s.ship.vx, s.ship.vy),
        toast: document.querySelector('#toast .inner')?.textContent || '',
      };
    });
    expect(arrived.dist).toBeLessThanOrEqual(60); // 目标判定半径 40 + 火星轨道微移
    expect(arrived.speed).toBeLessThan(1); // 停稳后速度归零
    expect(arrived.toast).toContain('已抵达航点并自动停稳');
    await expect(page.locator('#navIndicator')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('小地图自由航点：不吸附目标，按方向键立即取消，静默也会清除', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // (600, 0) 附近没有已发现目标（初始只发现并破译冥王星，轨道 1720）。
    const freePoint = await minimapPointForWorld(page, 600, 0);
    await page.mouse.click(freePoint.x, freePoint.y);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const s = window.__game.state;
          return s.waypoint ? { targetId: s.waypoint.targetId, x: s.waypoint.x, y: s.waypoint.y } : null;
        })
      )
      .not.toBeNull();
    const wp = await page.evaluate(() => window.__game.state.waypoint);
    expect(wp.targetId).toBeNull();
    expect(wp.x).toBeGreaterThan(500);
    expect(wp.x).toBeLessThan(700);
    expect(Math.abs(wp.y)).toBeLessThan(80);
    await expect(page.locator('#toast .inner')).toHaveText('已设置自动导航航点');
    await expect(page.locator('#navIndicator')).toBeVisible();
    await expect(page.locator('#navHint')).toContainText('航点导航 · ETA');

    // 手动按方向键：立即取消航点并隐藏航点导航。
    await page.keyboard.down('d');
    await page.waitForTimeout(120);
    await page.keyboard.up('d');
    await expect.poll(() => page.evaluate(() => window.__game.state.waypoint)).toBeNull();
    await expect(page.locator('#navIndicator')).toBeHidden();

    // 再次设置自由航点后按 Q 静默：航点被清除（与主画布航点一致）。
    await page.mouse.click(freePoint.x, freePoint.y);
    await expect.poll(() => page.evaluate(() => Boolean(window.__game.state.waypoint))).toBe(true);
    await page.keyboard.press('q');
    await expect.poll(() => page.evaluate(() => window.__game.state.silentMode)).toBe(true);
    expect(await page.evaluate(() => window.__game.state.waypoint)).toBeNull();
    await expect(page.locator('#navIndicator')).toBeHidden();

    expect(errors).toEqual([]);
  });
});

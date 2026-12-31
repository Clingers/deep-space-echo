import { test, expect } from '@playwright/test';
import { attachErrorCollector, completeTutorial, grantModule, startGame } from './helpers.js';
import { chooseEmergencyJumpPoint } from '../../src/core/rules.js';
import { getUniverse } from '../../src/core/chapters.js';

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

    // 3) 让猎手贴近到 30（< 38 截断距离）→ 触发紧急跃迁；故意保留冷却计时验证强制静默可绕过冷却
    const shipBeforeJump = await page.evaluate(() => {
      const s = window.__game.state;
      s.silentCd = 5;
      s.hunter.x = s.ship.x + 30;
      s.hunter.y = s.ship.y;
      s.hunter.targetX = s.ship.x;
      s.hunter.targetY = s.ship.y;
      return { x: s.ship.x, y: s.ship.y };
    });
    // 落点由纯函数 chooseEmergencyJumpPoint 在 1720 圆周上挑离猎手出生点最远的候选角
    const jumpCfg = getUniverse('solar');
    const expectedJump = chooseEmergencyJumpPoint(
      shipBeforeJump,
      jumpCfg.hunterSpawn,
      jumpCfg.emergencyJumpRadius
    );
    await expect.poll(() => page.evaluate(() => window.__game.state.interceptCount)).toBe(1);

    const after = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        silentMode: s.silentMode,
        silentPowerDown: s.silentPowerDown,
        silentCd: s.silentCd,
        hunterActive: s.hunter.active,
        hunterState: s.hunter.state,
        huntTimer: s.hunter.huntTimer,
        hunterX: s.hunter.x,
        hunterY: s.hunter.y,
        hunterOrbitAngle: s.hunter.orbitAngle,
        hunterSweeps: s.hunter.sweeps.length,
        sweepCd: s.hunter.sweepCd,
        warpCap: s.warpCap,
        shipX: s.ship.x,
        shipY: s.ship.y,
        radius: Math.hypot(s.ship.x, s.ship.y),
        shipToHunter: Math.hypot(s.hunter.x - s.ship.x, s.hunter.y - s.ship.y),
        vx: s.ship.vx,
        vy: s.ship.vy,
        exposure: s.exposure,
        commHidden: document.getElementById('commPanel').classList.contains('hidden'),
        toast: document.querySelector('#toast .inner').textContent,
        silentBtnOn: document.getElementById('btnSilent').classList.contains('btn-silent-on'),
        logs: s.logs.map((l) => l.text),
      };
    });
    expect(after.gameState).toBe('explore');
    expect(after.silentMode).toBe(true); // 截断强制静默可绕过传感器冷却
    expect(after.silentPowerDown).toBe(0); // 强制静默跳过 1 秒断电，立即生效
    expect(after.silentCd).toBeGreaterThan(0);
    expect(after.silentBtnOn).toBe(true);
    // 猎手重置回出生点重新巡逻，旧扫描波全部清空——不会继续贴脸追着刚跃迁的飞船
    // （读取时游戏循环已继续跑了若干帧，猎手正从出生点沿原方向缓动回巡逻轨道）
    const spawnAngle = Math.atan2(jumpCfg.hunterSpawn.y, jumpCfg.hunterSpawn.x);
    expect(after.hunterState).toBe('patrol');
    expect(after.huntTimer).toBe(0);
    expect(after.hunterActive).toBe(true);
    expect(
      Math.hypot(after.hunterX - jumpCfg.hunterSpawn.x, after.hunterY - jumpCfg.hunterSpawn.y)
    ).toBeLessThan(120);
    expect(Math.abs(after.hunterOrbitAngle - spawnAngle)).toBeLessThan(0.2);
    expect(after.hunterSweeps).toBe(0);
    // 截断后警戒升到 Lv.1：扫描间隔从 14s 缩短为 14 - 1.2 = 12.8s
    expect(after.sweepCd).toBeGreaterThan(12.3);
    expect(after.sweepCd).toBeLessThanOrEqual(12.8);
    // 紧急跃迁的代价：曲率电容被清空（之后停靠会缓慢回充，因此只断言远低于 100）
    expect(after.warpCap).toBeLessThan(10);
    // 落点位于 1720 半径圆周、远离猎手出生点，且与猎手出生点的距离等于纯函数给出的最大距离
    expect(after.radius).toBeGreaterThan(jumpCfg.emergencyJumpRadius - 1.5);
    expect(after.radius).toBeLessThan(jumpCfg.emergencyJumpRadius + 1.5);
    expect(after.shipX).toBeCloseTo(expectedJump.x, 0);
    expect(after.shipY).toBeCloseTo(expectedJump.y, 0);
    expect(after.shipToHunter).toBeGreaterThan(2500);
    expect(after.shipToHunter).toBeGreaterThan(jumpCfg.emergencyJumpRadius); // 不会落在猎手脸上
    expect(after.vx).toBe(0);
    expect(after.vy).toBe(0);
    expect(after.exposure).toBeGreaterThan(10);
    expect(after.exposure).toBeLessThanOrEqual(15);
    expect(after.commHidden).toBe(true);
    expect(after.toast).toBe('⚠ 遭猎手截断！已紧急跃迁逃生并强制静默（曲率电容清空 · 猎手警戒 Lv.1）');
    expect(after.logs.some((t) => t.includes('猎手警戒 Lv.1'))).toBe(true);
    await expect(page.locator('#hunterWarn')).toBeHidden();
    await expect(page.locator('#hunterNearWarn')).toBeHidden();
    await expect(page.locator('#expStatusText')).toHaveText('(静默冷却)');
    await expect(page.locator('#hudHunterState')).toContainText('警戒Lv.1');

    // 重生后 0.4 秒：猎手仍在出生点附近缓动回轨道，飞船仍远离猎手目视范围，不会被再次锁定/截断
    await page.waitForTimeout(400);
    const respawn = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        hunterState: s.hunter.state,
        interceptCount: s.interceptCount,
        gap: Math.hypot(s.hunter.x - s.ship.x, s.hunter.y - s.ship.y),
        silentMode: s.silentMode,
        silentPowerDown: s.silentPowerDown,
      };
    });
    expect(respawn).toMatchObject({
      hunterState: 'patrol',
      interceptCount: 1,
      silentMode: true,
      silentPowerDown: 0,
    });
    // 猎手在 0.4 秒内至多移动约 150 单位，与飞船的间隔仍远大于最大有效目视半径 529
    expect(respawn.gap).toBeGreaterThan(after.shipToHunter - 250);
    expect(respawn.gap).toBeGreaterThan(2500);

    expect(errors).toEqual([]);
  });

  test('猎手警戒升级：截断提升警戒等级、缩短扫描间隔并显示在 HUD；追踪中在目视范围内实时更新目标', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 平静状态：无警戒标记
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 0;
      s.hunter.state = 'patrol';
      s.hunter.huntTimer = 0;
      s.hunter.sweeps = [];
      s.hunter.sweepCd = 999;
      window.__game.actions.teleport(0, 1500);
    });
    await expect(page.locator('#hudHunterState')).toContainText('猎手巡逻');
    await expect(page.locator('#hudHunterState')).not.toContainText('警戒');

    // 被截断 2 次后：警戒 Lv.2 → 下一次扫描间隔 14 - 2*1.2 = 11.6s
    await page.evaluate(() => {
      const s = window.__game.state;
      s.interceptCount = 2;
      s.hunter.sweepCd = 0.05;
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.sweeps.length)).toBe(1);
    const lv2 = await page.evaluate(() => window.__game.state.hunter.sweepCd);
    expect(lv2).toBeGreaterThan(11.4);
    expect(lv2).toBeLessThanOrEqual(11.6);
    await expect(page.locator('#hudHunterState')).toContainText('警戒Lv.2');

    // 警戒等级上限为 4：截断次数再多，间隔停在 14 - 4*1.2 = 9.2s（不会跌破 9s）
    await page.evaluate(() => {
      const s = window.__game.state;
      s.interceptCount = 99;
      s.hunter.sweeps = [];
      s.hunter.sweepCd = 0.05;
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.sweeps.length)).toBe(1);
    const lvMax = await page.evaluate(() => window.__game.state.hunter.sweepCd);
    expect(lvMax).toBeGreaterThan(9.0);
    expect(lvMax).toBeLessThanOrEqual(9.2);
    await expect(page.locator('#hudHunterState')).toContainText('警戒Lv.4');

    // 追踪目标：暴露为 0 时有效目视半径 = 460 × 0.85 = 391，猎手在 1.2×（469.2）内仍实时跟踪飞船
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 0;
      s.hunter.state = 'hunt';
      s.hunter.huntTimer = 9;
      s.hunter.x = s.ship.x + 440;
      s.hunter.y = s.ship.y;
      s.hunter.targetX = s.ship.x + 5000;
      s.hunter.targetY = s.ship.y;
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const s = window.__game.state;
          return s.hunter.targetX === s.ship.x && s.hunter.targetY === s.ship.y;
        })
      )
      .toBe(true);

    // 拉到 1.2×有效目视半径之外（600 > 469.2）且暴露为 0：只扑向最后目击点，不再实时更新目标
    const sentinel = await page.evaluate(() => {
      const s = window.__game.state;
      s.hunter.x = s.ship.x + 600;
      s.hunter.y = s.ship.y;
      s.hunter.targetX = s.ship.x + 5000;
      s.hunter.targetY = s.ship.y;
      return s.ship.x + 5000;
    });
    await page.waitForTimeout(150);
    const stale = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        targetX: s.hunter.targetX,
        gap: Math.hypot(s.hunter.x - s.ship.x, s.hunter.y - s.ship.y),
        hunt: s.hunter.state,
      };
    });
    expect(stale.targetX).toBe(sentinel);
    expect(stale.gap).toBeGreaterThan(600); // 0.15s 只飞了约 35，仍在目视追踪范围外
    expect(stale.hunt).toBe('hunt');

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

    // 猎手 230/s 飞过 600 距离约 2.6 秒后抵达诱饵（dist < 22）→ 回到巡逻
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

  test('巡逻猎手目视发现未静默飞船：暴露值 0 也会被发现，静默 / 掩护可切断追踪', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 把猎手放在太阳系巡逻轨道的 0 弧度处 (1180, 0)，关掉扫描波干扰，飞船停在目视半径外 700 处
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 0;
      s.hunter.state = 'patrol';
      s.hunter.huntTimer = 0;
      s.hunter.sweeps = [];
      s.hunter.sweepCd = 999;
      s.hunter.orbitAngle = 0;
      s.hunter.x = 1180;
      s.hunter.y = 0;
      window.__game.actions.teleport(1880, 0);
    });
    // 700 > 460 基础目视半径（暴露 0 时有效半径仅 391）；随着猎手沿轨道前进，它与 (1880, 0) 的距离只会更大
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.__game.state.hunter.state)).toBe('patrol');

    // 先按 Q 进入静默断电（1 秒），再立刻进入目视半径（360 < 391）：
    // 断电完成前仍会被猎手发现——静默不是瞬间生效的零成本隐身。
    await page.keyboard.press('q');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const s = window.__game.state;
          return { silent: s.silentMode, poweringDown: s.silentPowerDown > 0 };
        })
      )
      .toEqual({ silent: true, poweringDown: true });
    await expect(page.locator('#btnSilent')).toContainText('断电');
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 0;
      s.hunter.x = 1180;
      s.hunter.y = 0;
      s.hunter.orbitAngle = 0;
      s.hunter.state = 'patrol';
      s.hunter.huntTimer = 0;
      window.__game.actions.teleport(1540, 0);
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.state)).toBe('hunt');
    await expect(page.locator('#toast .inner')).toHaveText('⚠ 被猎手发现！快静默或躲入掩护区');
    await expect(page.locator('#hudHunterState')).toHaveText('猎手追踪中!');
    await expect(page.locator('#hunterWarn')).toBeVisible();
    const sighted = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        huntTimer: s.hunter.huntTimer,
        targetX: s.hunter.targetX,
        targetY: s.hunter.targetY,
        shipX: s.ship.x,
        shipY: s.ship.y,
        silentMode: s.silentMode,
        poweringDown: s.silentPowerDown > 0,
      };
    });
    expect(sighted.silentMode).toBe(true);
    expect(sighted.poweringDown).toBe(true); // 1 秒断电尚未完成，仍会被发现
    expect(sighted.huntTimer).toBeGreaterThan(9);
    expect(sighted.targetX).toBe(sighted.shipX);
    expect(sighted.targetY).toBe(sighted.shipY);

    // 断电完成（1 秒）后静默生效：立即切断追踪，猎手回到巡逻；原地不动也不会被截断
    await expect(page.locator('#toast .inner')).toHaveText('✦ 猎手丢失了你的信号，返回巡逻', {
      timeout: 4000,
    });
    await expect(page.locator('#hunterWarn')).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const s = window.__game.state;
          return { silent: s.silentMode, powerDown: s.silentPowerDown, state: s.hunter.state };
        })
      )
      .toEqual({ silent: true, powerDown: 0, state: 'patrol' });
    await page.waitForTimeout(300);
    const afterSilent = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        hunterState: s.hunter.state,
        huntTimer: s.hunter.huntTimer,
        interceptCount: s.interceptCount,
        shipX: s.ship.x,
      };
    });
    expect(afterSilent).toMatchObject({ hunterState: 'patrol', huntTimer: 0, interceptCount: 0 });
    expect(Math.abs(afterSilent.shipX - 1540)).toBeLessThan(1); // 没有被紧急跃迁抛走

    // 猎手重新巡逻到目视半径内；按 Q 解除静默后立刻再次被发现，同时进入 6 秒传感器冷却
    await page.evaluate(() => {
      const s = window.__game.state;
      s.hunter.x = 1180;
      s.hunter.y = 0;
      s.hunter.orbitAngle = 0;
    });
    await page.keyboard.press('q');
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.state)).toBe('hunt');
    const afterExit = await page.evaluate(() => {
      const s = window.__game.state;
      return { silentMode: s.silentMode, silentCd: s.silentCd };
    });
    expect(afterExit.silentMode).toBe(false);
    expect(afterExit.silentCd).toBeGreaterThan(5);
    await expect(page.locator('#btnSilent')).toBeDisabled();
    await expect(page.locator('#btnSilent')).toContainText('冷却');
    // 冷却期间再按 Q 无法重新静默
    await page.keyboard.press('q');
    await expect(page.locator('#toast .inner')).toContainText('传感器冷却中');
    expect(await page.evaluate(() => window.__game.state.silentMode)).toBe(false);

    // 掩护区同样切断追踪：追踪中直接跃入小行星带（540 < dSun < 620）
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 50;
      window.__game.actions.teleport(580, 0);
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.coverType)).toBe('asteroid');
    await expect.poll(() => page.evaluate(() => window.__game.state.hunter.state)).toBe('patrol');
    await expect(page.locator('#toast .inner')).toHaveText('✦ 猎手丢失了你的信号，返回巡逻');
    await expect(page.locator('#hunterWarn')).toBeHidden();
    expect(await page.evaluate(() => window.__game.state.interceptCount)).toBe(0);

    // 静默状态下暴露值 60 被扫描波扫到也不会被锁定（先清掉冷却计时，避免真实等待 6 秒）
    await page.evaluate(() => {
      window.__game.state.silentCd = 0;
    });
    await page.keyboard.press('q');
    await expect.poll(() => page.evaluate(() => window.__game.state.silentMode)).toBe(true);
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 60;
      s.hunter.sweeps = [];
      window.__game.actions.teleport(0, 1500);
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.coverType)).toBe('');
    // 等 1 秒断电完成、真正隐身之后，扫描波才无法锁定
    await expect
      .poll(() => page.evaluate(() => window.__game.state.silentPowerDown), { timeout: 3000 })
      .toBe(0);
    await pushSweepAtShip(page);
    await expect(page.locator('#toast .inner')).toHaveText('✦ 已安全规避猎手扫描波');
    expect(await page.evaluate(() => window.__game.state.hunter.state)).toBe('patrol');
    expect(await page.evaluate(() => window.__game.state.interceptCount)).toBe(0);

    expect(errors).toEqual([]);
  });

  test('M31 / M51 内被截断后的紧急跃迁：落点远离猎手出生点，猎手重置回出生点巡逻（不会每次重生在猎手面前）', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);

    for (const target of ['m31', 'm51']) {
      const cfg = getUniverse(target);
      // 解锁并跃迁进入目标河外星系（解锁条件由章节用例覆盖，这里只验证重生几何）
      await page.evaluate((id) => {
        const s = window.__game.state;
        s.m31Unlocked = true;
        s.m51Unlocked = true;
        window.__game.actions.refreshUI();
        window.__game.actions.warpToUniverse(id);
      }, target);
      await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe(target);

      // 到站正常先验证一次：飞船在出生点、猎手在猎手出生点巡逻，两者相距遥远
      const arrived = await page.evaluate(() => {
        const s = window.__game.state;
        return {
          shipX: s.ship.x,
          shipY: s.ship.y,
          hunterX: s.hunter.x,
          hunterY: s.hunter.y,
          hunterOrbitAngle: s.hunter.orbitAngle,
          hunterState: s.hunter.state,
          hunterActive: s.hunter.active,
          hunterSweepCd: s.hunter.sweepCd,
          hunterSweeps: s.hunter.sweeps.length,
          interceptCount: s.interceptCount,
          gap: Math.hypot(s.hunter.x - s.ship.x, s.hunter.y - s.ship.y),
        };
      });
      expect({ x: arrived.shipX, y: arrived.shipY }).toEqual(cfg.spawn);
      expect(arrived.hunterActive).toBe(true);
      expect(arrived.hunterState).toBe('patrol');
      expect(arrived.hunterSweeps).toBe(0);
      expect(
        Math.hypot(arrived.hunterX - cfg.hunterSpawn.x, arrived.hunterY - cfg.hunterSpawn.y)
      ).toBeLessThan(120);
      expect(
        Math.abs(arrived.hunterOrbitAngle - Math.atan2(cfg.hunterSpawn.y, cfg.hunterSpawn.x))
      ).toBeLessThan(0.2);
      // 到站后的首次扫描间隔 = min(arrivalSweepCd, 当前警戒等级对应的扫描间隔)，并随帧递减
      const alertLevel = Math.min(4, arrived.interceptCount);
      const firstSweep = Math.min(cfg.arrivalSweepCd, Math.max(9, 14 - 1.2 * alertLevel));
      expect(arrived.hunterSweepCd).toBeGreaterThan(firstSweep - 1.2);
      expect(arrived.hunterSweepCd).toBeLessThanOrEqual(firstSweep);
      // 到站即安全：猎手与飞船的间距远大于最大有效目视半径（300 × 1.15 = 345）
      expect(arrived.gap).toBeGreaterThan(1500);
      await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/, { timeout: 4000 });

      // 把猎手贴到飞船身边触发截断；飞船此时不在星系出生点（模拟玩家飞远后被追上）
      const before = await page.evaluate(() => {
        const s = window.__game.state;
        s.exposure = 50;
        s.silentMode = false;
        s.silentCd = 0;
        s.silentPowerDown = 0;
        s.hunter.sweeps = [];
        s.hunter.sweepCd = 999;
        s.hunter.state = 'hunt';
        s.hunter.huntTimer = 9;
        s.hunter.x = s.ship.x + 20;
        s.hunter.y = s.ship.y;
        s.hunter.targetX = s.ship.x;
        s.hunter.targetY = s.ship.y;
        return { x: s.ship.x, y: s.ship.y };
      });
      const expected = chooseEmergencyJumpPoint(before, cfg.hunterSpawn, cfg.emergencyJumpRadius);
      const expectedGap = Math.hypot(expected.x - cfg.hunterSpawn.x, expected.y - cfg.hunterSpawn.y);
      // 落点与猎手出生点的间距必须大于安全线（基础目视半径 300 的 3 倍以上）
      expect(expectedGap).toBeGreaterThan(cfg.hunterSightRadius * 3);

      await expect
        .poll(() => page.evaluate(() => window.__game.state.interceptCount))
        .toBe(target === 'm31' ? 1 : 2);

      const after = await page.evaluate(() => {
        const s = window.__game.state;
        return {
          universe: s.universe,
          gameState: s.gameState,
          silentMode: s.silentMode,
          silentPowerDown: s.silentPowerDown,
          interceptCount: s.interceptCount,
          hunterState: s.hunter.state,
          huntTimer: s.hunter.huntTimer,
          hunterActive: s.hunter.active,
          hunterX: s.hunter.x,
          hunterY: s.hunter.y,
          hunterOrbitAngle: s.hunter.orbitAngle,
          hunterSweeps: s.hunter.sweeps.length,
          hunterSweepCd: s.hunter.sweepCd,
          shipX: s.ship.x,
          shipY: s.ship.y,
          radius: Math.hypot(s.ship.x, s.ship.y),
          gap: Math.hypot(s.hunter.x - s.ship.x, s.hunter.y - s.ship.y),
          warpCap: s.warpCap,
        };
      });
      expect(after.universe).toBe(target);
      expect(after.gameState).toBe('explore');
      expect(after.silentMode).toBe(true);
      expect(after.silentPowerDown).toBe(0);
      expect(after.hunterActive).toBe(true);
      expect(after.hunterState).toBe('patrol');
      expect(after.huntTimer).toBe(0);
      expect(after.hunterSweeps).toBe(0);
      // 落点是纯函数选出的离猎手出生点最远的候选点，位于紧急跃迁半径圆周上
      expect(after.radius).toBeGreaterThan(cfg.emergencyJumpRadius - 1.5);
      expect(after.radius).toBeLessThan(cfg.emergencyJumpRadius + 1.5);
      expect(after.shipX).toBeCloseTo(expected.x, 0);
      expect(after.shipY).toBeCloseTo(expected.y, 0);
      // 猎手重置回该星系自己的出生点（不是太阳系出生点）
      expect(Math.hypot(after.hunterX - cfg.hunterSpawn.x, after.hunterY - cfg.hunterSpawn.y)).toBeLessThan(
        120
      );
      expect(
        Math.abs(after.hunterOrbitAngle - Math.atan2(cfg.hunterSpawn.y, cfg.hunterSpawn.x))
      ).toBeLessThan(0.2);
      // 重生瞬间：飞船与猎手的间距 ≈ 落点到猎手出生点的最大距离（> 紧急跃迁半径 1180）
      expect(after.gap).toBeGreaterThan(cfg.emergencyJumpRadius);
      expect(after.gap).toBeGreaterThan(expectedGap - 250);
      // 截断后警戒 +1，首次扫描间隔按新警戒等级缩短（14 - 1.2 × Lv，封顶 arrivalSweepCd）
      expect(after.hunterSweepCd).toBeLessThanOrEqual(cfg.arrivalSweepCd);
      expect(after.warpCap).toBeLessThan(10);
      await expect(page.locator('#hunterWarn')).toBeHidden();
      await expect(page.locator('#hunterNearWarn')).toBeHidden();

      // 重生后 0.5 秒内不会被再次锁定 / 截断（猎手仍在出生点附近，飞船远在目视范围外）
      await page.waitForTimeout(500);
      const later = await page.evaluate(() => {
        const s = window.__game.state;
        return {
          hunterState: s.hunter.state,
          interceptCount: s.interceptCount,
          silentMode: s.silentMode,
          gap: Math.hypot(s.hunter.x - s.ship.x, s.hunter.y - s.ship.y),
        };
      });
      expect(later.hunterState).toBe('patrol');
      expect(later.interceptCount).toBe(after.interceptCount);
      expect(later.silentMode).toBe(true);
      expect(later.gap).toBeGreaterThan(expectedGap - 320);
      expect(later.gap).toBeGreaterThan(1300);
    }

    expect(errors).toEqual([]);
  });
});

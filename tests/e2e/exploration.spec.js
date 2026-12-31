import { test, expect } from '@playwright/test';
import { SOLAR_TARGETS } from '../../src/data/index.js';
import { getPos } from '../../src/core/geometry.js';
import {
  attachErrorCollector,
  closeArchive,
  completeTutorial,
  decodeByChoice,
  grantModule,
  openCommById,
  solveWithAutofill,
  startGame,
  waitDecodeUnlocked,
} from './helpers.js';

/** 找一个离当前所有太阳系目标都大于 margin 的空旷位置（声纳半径扩大后避免误命中附近目标或掩体）。 */
async function findEmptySpot(page, margin) {
  const angles = await page.evaluate(() => ({ ...window.__game.state.angles }));
  const pseudoState = { angles };
  for (let ring = 900; ring <= 2700; ring += 100) {
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const x = Math.cos(a) * ring;
      const y = Math.sin(a) * ring;
      const clear = SOLAR_TARGETS.every((obj) => {
        const p = getPos(obj, pseudoState);
        return Math.hypot(p.x - x, p.y - y) > margin;
      });
      if (clear) return { x, y };
    }
  }
  throw new Error('未找到空旷位置');
}

test.describe('正式探索：模块、掩护区、静默、诱饵与穿梭门', () => {
  test('回收机遇号芯片：正式探索中可展开/收起二叉树辅助，快捷填入恢复', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);

    // 教学阶段辅助仍可用：顺手回收「机遇号」的自动解码芯片
    await solveWithAutofill(page, {
      id: 'opportunity',
      title: '探测器 · 机遇号',
      rx: 'LOW',
      tx: 'LOW 或 OK',
      badge: '模块已回收',
    });
    await expect(page.locator('#acTitle')).toHaveText('机遇号');
    await expect(page.locator('#btnAutoFillTx')).toBeHidden();
    expect(await page.evaluate(() => window.__game.state.txLetters.join(' '))).toBe('.-.. --- .--');
    await closeArchive(page);

    await expect(page.locator('#hudProbe')).toHaveText('模块 1/5');
    await expect(page.locator('#modChip')).toHaveClass(/active/);
    await expect(page.locator('#toast .inner')).toContainText('获得模块：【自动解码芯片】');
    const logs = await page.evaluate(() => window.__game.state.logs.map((l) => l.text));
    expect(logs.some((t) => t.includes('回收模块：【自动解码芯片】'))).toBe(true);

    // 完成新手引导后，正式探索默认锁定二叉树——但已持有芯片，所以可以随时展开/收起
    await completeTutorial(page);
    await openCommById(page, 'mars');
    await expect(page.locator('#treeLockedHint')).toBeHidden();
    await expect(page.locator('#btnToggleTree')).toBeVisible();
    await expect(page.locator('#btnToggleTree')).toHaveText('隐藏辅助');
    await expect(page.locator('#treeBox')).toBeVisible();
    await expect(page.locator('#btnQuickDecode')).toBeVisible();

    await page.click('#btnToggleTree');
    await expect(page.locator('#treeBox')).toBeHidden();
    await expect(page.locator('#btnToggleTree')).toHaveText('显示二叉树');
    await page.click('#btnToggleTree');
    await expect(page.locator('#treeBox')).toBeVisible();
    await expect(page.locator('#btnToggleTree')).toHaveText('隐藏辅助');

    // 二叉树辅助可用时，进入发报阶段也会恢复「快捷填入」
    await decodeByChoice(page, 'DONT');
    await expect(page.locator('#btnAutoFillTx')).toBeVisible();

    await page.click('#btnCloseComm');
    await expect(page.locator('#commPanel')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('回收旅行者号天线：声纳半径提升到 560，单次扫描只增加 13 暴露值', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'chip'); // 用于走快捷填入，不参与本用例断言

    // 暴露值每帧都会自然衰减（闲置 2.5/s），所以用逐帧峰值来测「这一下扫描加了多少」，
    // 避免外部轮询的延迟把读数拉低。
    const armExposurePeak = () =>
      page.evaluate(() => {
        cancelAnimationFrame(window.__peakRaf);
        window.__peakExposure = 0;
        const tick = () => {
          window.__peakExposure = Math.max(window.__peakExposure, window.__game.state.exposure);
          window.__peakRaf = requestAnimationFrame(tick);
        };
        tick();
      });

    // 没有天线时：声纳半径 420，教学结束后扫描会增加 18 暴露值
    // 先移到没有目标、也不在任何掩护区内的空旷位置，避免声纳波命中别的对象或吃到掩护减半
    const emptySpot = await findEmptySpot(page, 700);
    await page.evaluate(({ x, y }) => {
      const s = window.__game.state;
      s.ship.scanCd = 0;
      s.exposure = 0;
      window.__game.actions.teleport(x, y);
    }, emptySpot);
    await armExposurePeak();
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => window.__game.state.sonarWaves[0]?.maxR ?? null)).toBe(420);
    await expect.poll(() => page.evaluate(() => window.__peakExposure)).toBeGreaterThan(17.5);
    const firstScanExposure = await page.evaluate(() => window.__peakExposure);
    expect(firstScanExposure).toBeLessThanOrEqual(18);

    // 等声纳波结束（附近没有目标，不会弹窗）
    await expect.poll(() => page.evaluate(() => window.__game.state.sonarWaves.length)).toBe(0);
    await expect(page.locator('#commPanel')).toBeHidden();
    await page.evaluate(() => cancelAnimationFrame(window.__peakRaf));

    // 回收旅行者 1 号 → 深空监听天线
    await solveWithAutofill(page, {
      id: 'voyager',
      title: '探测器 · 旅行者 1 号',
      rx: 'VGR',
      tx: 'VGR 或 OK',
      badge: '模块已回收',
    });
    await expect(page.locator('#acTitle')).toHaveText('旅行者 1 号');
    await closeArchive(page);

    await expect(page.locator('#hudProbe')).toHaveText('模块 2/5');
    await expect(page.locator('#modAntenna')).toHaveClass(/active/);
    await expect(page.locator('#modChip')).toHaveClass(/active/);

    // 装备天线后：半径 560，扫描只增加 13 暴露值
    const emptySpot2 = await findEmptySpot(page, 700);
    await page.evaluate(({ x, y }) => {
      const s = window.__game.state;
      s.ship.scanCd = 0;
      s.exposure = 0;
      window.__game.actions.teleport(x, y);
    }, emptySpot2);
    await armExposurePeak();
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => window.__game.state.sonarWaves[0]?.maxR ?? null)).toBe(560);
    await expect.poll(() => page.evaluate(() => window.__peakExposure)).toBeGreaterThan(12.5);
    const secondScanExposure = await page.evaluate(() => window.__peakExposure);
    expect(secondScanExposure).toBeLessThanOrEqual(13);
    await page.evaluate(() => cancelAnimationFrame(window.__peakRaf));

    expect(errors).toEqual([]);
  });

  test('回收卡西尼号滤波模块：解锁诱饵；静默清航点；小行星带与木星磁暴提供掩护', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'chip');

    await expect(page.locator('#btnDecoy')).toBeHidden();
    await solveWithAutofill(page, {
      id: 'cassini',
      title: '探测器 · 卡西尼号',
      rx: 'END',
      tx: 'END 或 OK',
      badge: '模块已回收',
    });
    await expect(page.locator('#acTitle')).toHaveText('卡西尼号');
    await closeArchive(page);

    await expect(page.locator('#modFilter')).toHaveClass(/active/);
    await expect(page.locator('#hudProbe')).toHaveText('模块 2/5');
    await expect(page.locator('#btnDecoy')).toBeVisible();

    // 点击主画布设置航点，然后 Q 进入静默：航点被清除
    await page.mouse.click(820, 420);
    await expect.poll(() => page.evaluate(() => Boolean(window.__game.state.waypoint))).toBe(true);
    await page.keyboard.press('q');
    await expect.poll(() => page.evaluate(() => window.__game.state.silentMode)).toBe(true);
    await expect(page.locator('#btnSilent')).toHaveClass(/btn-silent-on/);
    await expect(page.locator('#btnSilent')).toContainText('静默中');
    expect(await page.evaluate(() => window.__game.state.waypoint)).toBeNull();
    await page.keyboard.press('q');
    await expect.poll(() => page.evaluate(() => window.__game.state.silentMode)).toBe(false);
    await expect(page.locator('#btnSilent')).not.toHaveClass(/btn-silent-on/);
    // 解除静默后进入 6 秒传感器冷却：按钮禁用并显示倒计时，期间无法再次静默
    await expect(page.locator('#btnSilent')).toBeDisabled();
    await expect(page.locator('#btnSilent')).toContainText('冷却');
    expect(await page.evaluate(() => window.__game.state.silentCd)).toBeGreaterThan(5);
    await page.keyboard.press('q');
    await expect(page.locator('#toast .inner')).toContainText('传感器冷却中');
    expect(await page.evaluate(() => window.__game.state.silentMode)).toBe(false);

    // E 部署诱饵：进入冷却，按钮禁用并显示倒计时
    await page.keyboard.press('e');
    await expect(page.locator('#toast .inner')).toHaveText('◈ 已抛射假信标！猎手正转向诱饵坐标');
    const decoyState = await page.evaluate(() => {
      const s = window.__game.state;
      return { decoy: s.decoy, decoyCd: s.decoyCd };
    });
    expect(decoyState.decoy).not.toBeNull();
    expect(decoyState.decoyCd).toBeGreaterThan(17);
    await expect(page.locator('#btnDecoy')).toBeDisabled();
    await expect(page.locator('#btnDecoy')).toHaveText(/^◈ \d+s$/);

    // 小行星带：540 < dSun < 620 → 小行星掩护
    await page.evaluate(() => window.__game.actions.teleport(580, 0));
    await expect
      .poll(() =>
        page.evaluate(() => {
          const s = window.__game.state;
          return { cover: s.coverType, belt: s.beltDiscovered, ring: s.ringNoiseActive };
        })
      )
      .toEqual({ cover: 'asteroid', belt: true, ring: true });
    await expect(page.locator('#coverWarn')).toBeVisible();

    // 木星磁暴：time % 9 < 2.5 且靠近木星 → storm 掩护，同时提示磁暴干扰
    await page.evaluate(() => {
      const s = window.__game.state;
      s.time = 0;
      window.__game.actions.teleportTo('jupiter');
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const s = window.__game.state;
          return { cover: s.coverType, storm: s.inStorm, burst: s.jupiterBurstActive };
        })
      )
      .toEqual({ cover: 'storm', storm: true, burst: true });
    await expect(page.locator('#stormWarn')).toBeVisible();
    await expect(page.locator('#coverWarn')).toBeVisible();

    // 离开磁暴窗口：掩护消失
    await page.evaluate(() => {
      window.__game.state.time = 3;
      window.__game.actions.teleport(0, 1500);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const s = window.__game.state;
          return { cover: s.coverType, storm: s.inStorm };
        })
      )
      .toEqual({ cover: '', storm: false });
    await expect(page.locator('#coverWarn')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('辅助与猜错都有代价：快捷破译 +10、快捷填入 +8、选项猜错 +8，且都不授予盲听印章', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'chip'); // 解锁二叉树 / 快捷破译 / 快捷填入

    // 用逐帧峰值记录每次操作的暴露增量（避免自然衰减把读数拉低）
    const armPeak = () =>
      page.evaluate(() => {
        cancelAnimationFrame(window.__peakRaf);
        window.__peakExposure = 0;
        const tick = () => {
          window.__peakExposure = Math.max(window.__peakExposure, window.__game.state.exposure);
          window.__peakRaf = requestAnimationFrame(tick);
        };
        tick();
      });
    const readPeak = () =>
      page.evaluate(async () => {
        // 等到采样循环至少再跑两帧：CI 的 Linux 机器上 expect 可能先于下一帧返回，直接读会得到旧的 0。
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        cancelAnimationFrame(window.__peakRaf);
        return window.__peakExposure;
      });
    const resetExposure = () =>
      page.evaluate(() => {
        window.__game.state.exposure = 0;
      });

    // 1) 快捷破译：按钮明确标注「辅助」，听完一遍解锁后直接填入答案但暴露 +18，不授盲听印章
    await openCommById(page, 'mars');
    await waitDecodeUnlocked(page);
    await expect(page.locator('#btnQuickDecode')).toContainText('辅助');
    await expect(page.locator('#choiceHint')).toBeVisible();
    await expect(page.locator('#choiceHint')).toContainText('不获得盲听印章');
    await resetExposure();
    await armPeak();
    await page.click('#btnQuickDecode');
    await expect(page.locator('#decodeMsg')).toContainText('辅助破译：「DONT」');
    await expect(page.locator('#decodeMsg')).toContainText('暴露 +18%');
    await expect(page.locator('#phaseReply')).toBeVisible();
    const quickPeak = await readPeak();
    expect(quickPeak).toBeGreaterThan(17.8);
    expect(quickPeak).toBeLessThanOrEqual(18);
    const afterQuickDecode = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        blindCleared: s.blindCleared.size,
        blindLetters: s.blindLetters.size,
        mastered: [...s.masteredLetters].sort(),
      };
    });
    expect(afterQuickDecode.blindCleared).toBe(0);
    expect(afterQuickDecode.blindLetters).toBe(0);
    // 教学阶段已经掌握 E；快捷破译仍会记录已掌握字母，但不授予盲听字母
    expect(afterQuickDecode.mastered).toEqual(['D', 'E', 'N', 'O', 'T']);

    // 2) 快捷填入回复：按钮标注「辅助」，首次点击按词长计费（HEAR 4 字母 +16），重复点击不重复计费
    await expect(page.locator('#btnAutoFillTx')).toBeVisible();
    await expect(page.locator('#btnAutoFillTx')).toContainText('辅助');
    await resetExposure();
    await armPeak();
    await page.click('#btnAutoFillTx');
    await expect(page.locator('#replyMsg')).toContainText('暴露 +16%');
    const fillPeak = await readPeak();
    expect(fillPeak).toBeGreaterThan(15.8);
    expect(fillPeak).toBeLessThanOrEqual(16);
    expect(await page.evaluate(() => window.__game.state.txLetters.join(' '))).toBe('.... . .- .-.');
    const beforeRepeat = await page.evaluate(() => window.__game.state.exposure);
    await page.click('#btnAutoFillTx');
    await page.waitForTimeout(80);
    const afterRepeat = await page.evaluate(() => window.__game.state.exposure);
    expect(afterRepeat).toBeLessThanOrEqual(beforeRepeat); // 面板内闲置不衰减，且没有再次计费

    // 3) 发送回音：无论手动还是辅助填入，提交统一 +10 暴露
    await resetExposure();
    await armPeak();
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    const sendPeak = await readPeak();
    expect(sendPeak).toBeGreaterThan(9.8);
    expect(sendPeak).toBeLessThanOrEqual(10);
    await closeArchive(page);

    // 4) 选项只是低难度兜底：新手保护期（已破译 <3）选错 +8 且不锁选项；之后选对不额外计费，也不算盲听
    await openCommById(page, 'mars');
    await expect(page.locator('#choiceGrid')).toBeVisible();
    await resetExposure();
    await armPeak();
    await page.click('#choiceGrid button[data-w="HOME"]');
    await expect(page.locator('#decodeMsg')).toContainText('暴露 +8%');
    const wrongPeak = await readPeak();
    expect(wrongPeak).toBeGreaterThan(7.8);
    expect(wrongPeak).toBeLessThanOrEqual(8);
    await page.click('#choiceGrid button[data-w="DONT"]');
    await expect(page.locator('#phaseReply')).toBeVisible();
    const afterChoice = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        exposure: s.exposure,
        blindCleared: s.blindCleared.size,
        blindLetters: s.blindLetters.size,
        silentMode: s.silentMode,
      };
    });
    expect(afterChoice.exposure).toBeGreaterThan(4);
    expect(afterChoice.exposure).toBeLessThanOrEqual(8);
    expect(afterChoice.blindCleared).toBe(0);
    expect(afterChoice.blindLetters).toBe(0);
    expect(afterChoice.silentMode).toBe(false);
    await page.click('#btnCloseComm');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    expect(errors).toEqual([]);
  });

  test('曲率加速器：按住 Shift 进入超曲率巡航，消耗曲率电容并拉远镜头；松开后回充', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'warp');

    await expect(page.locator('#modWarp')).toHaveClass(/active/);
    await expect(page.locator('#warpCapWrap')).toBeVisible();
    await expect(page.locator('#warpCapVal')).toHaveText('100%');
    const startPos = await page.evaluate(() => ({ ...window.__game.state.ship }));

    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    await expect
      .poll(() => page.evaluate(() => window.__game.state.warpCap), { timeout: 3000 })
      .toBeLessThan(85);

    const cruising = await page.evaluate(() => {
      const s = window.__game.state;
      return { y: s.ship.y, zoom: s.cam.zoom, warpCap: s.warpCap, exposure: s.exposure, vy: s.ship.vy };
    });
    expect(cruising.vy).toBeLessThan(-100); // 超曲率速度远高于普通推进 240
    expect(cruising.zoom).toBeLessThan(0.85); // 超曲率镜头 0.62×
    expect(cruising.y).toBeLessThan(startPos.y - 20);
    await expect(page.locator('#warpCapVal')).not.toHaveText('100%');

    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    const releasedCap = await page.evaluate(() => window.__game.state.warpCap);
    await expect
      .poll(() => page.evaluate(() => window.__game.state.warpCap), { timeout: 3000 })
      .toBeGreaterThan(releasedCap + 3);

    expect(errors).toEqual([]);
  });

  test('太阳系星际穿梭门：靠近后按 G 弹出锚点列表，选择另一锚点跃迁并增加 12 暴露值', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 传送到内环锚点（orbit 365，运行时轨道角取 state.angles.inner）
    await page.evaluate(() => {
      const s = window.__game.state;
      const ang = s.angles.inner;
      s.exposure = 0;
      window.__game.actions.teleport(Math.cos(ang) * 365, Math.sin(ang) * 365);
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.activeGate?.id ?? null)).toBe('inner');
    await expect(page.locator('#btnWarpGate')).toBeVisible();

    await page.keyboard.press('g');
    await expect(page.locator('#gateModal')).toBeVisible();
    await expect(page.locator('#gateTitle')).toHaveText('INNER-GATE · 内环锚点（水/金/地附近）');
    const gateButtons = page.locator('#gateList button');
    await expect(gateButtons).toHaveCount(3);
    await expect(page.locator('#gateList button[data-gid="belt"]')).toContainText('未知锚点 · BELT-GATE');
    await expect(page.locator('#gateList button[data-gid="belt"] .gate-state')).toHaveText('盲跃');

    await page.click('#gateList button[data-gid="belt"]');
    await expect(page.locator('#gateModal')).toBeHidden();
    await expect(page.locator('#toast .inner')).toHaveText('⇶ 跃迁完成：抵达 BELT-GATE');
    await expect.poll(() => page.evaluate(() => window.__game.state.activeGate?.id ?? null)).toBe('belt');

    const after = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gates: [...s.discoveredGates],
        distFromSun: Math.hypot(s.ship.x, s.ship.y),
        exposure: s.exposure,
        logs: s.logs.length,
      };
    });
    expect(after.gates).toEqual(['inner', 'belt']);
    expect(after.distFromSun).toBeGreaterThan(650);
    expect(after.distFromSun).toBeLessThan(700);
    // 跃迁脉冲 +12 暴露值（之后没有推进，只有极慢的自然衰减）
    expect(after.exposure).toBeGreaterThan(9);
    expect(after.exposure).toBeLessThanOrEqual(12);

    // 再次打开弹窗：已发现的锚点显示「可直达」
    await page.keyboard.press('g');
    await expect(page.locator('#gateList button[data-gid="inner"]')).toContainText('可直达');
    await expect(page.locator('#gateList button[data-gid="inner"] .gate-state')).toHaveText('可直达');
    await page.click('#btnCloseGate');
    await expect(page.locator('#gateModal')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('手机通信面板内直接静默：断电 / 静默中 / 冷却状态与底栏按钮同步，头部显示暴露与猎手威胁', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await startGame(page);
    await completeTutorial(page);
    await openCommById(page, 'mars');

    const commSilent = page.locator('#btnCommSilent');
    await expect(commSilent).toBeVisible();
    await expect(page.locator('#commThreat')).toContainText('暴露');
    await expect(page.locator('#commThreat')).toContainText('猎手巡逻');

    // 通信面板头部按钮进入静默：先经历 1 秒断电，期间仍可被侦测
    await commSilent.click();
    await expect.poll(() => page.evaluate(() => window.__game.state.silentMode)).toBe(true);
    await expect(commSilent).toContainText('断电');
    await expect(page.locator('#btnSilent')).toContainText('断电');
    await expect(page.locator('#expStatusText')).toHaveText('(断电中)');
    await expect
      .poll(() => page.evaluate(() => window.__game.state.silentPowerDown), { timeout: 3000 })
      .toBe(0);
    await expect(commSilent).toHaveText('☾ 静默中');
    await expect(page.locator('#btnSilent')).toContainText('静默中');

    // 再次点击解除静默：进入 6 秒冷却，通信面板按钮与底栏按钮同时禁用并显示倒计时
    await commSilent.click();
    await expect(commSilent).toContainText('冷却');
    await expect(commSilent).toBeDisabled();
    await expect(page.locator('#btnSilent')).toContainText('冷却');
    await expect(page.locator('#btnSilent')).toBeDisabled();
    expect(await page.evaluate(() => window.__game.state.silentCd)).toBeGreaterThan(5);

    await page.click('#btnCloseComm');
    await expect(page.locator('#commPanel')).toBeHidden();
    await expect(page.locator('#btnSilent')).toBeDisabled();

    expect(errors).toEqual([]);
  });

  test('金星浓密硫酸云需要滤波模块才不报警；海王星回复 OK 后猎手立刻上线并提前扫描', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 1) 无滤波模块打开金星：显示浓密硫酸云噪声警告
    await openCommById(page, 'venus');
    await expect(page.locator('#commNoiseWarn')).toBeVisible();
    await expect(page.locator('#commNoiseWarn')).toContainText('金星浓密硫酸云');
    await page.click('#btnCloseComm');
    await expect(page.locator('#commPanel')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    // 2) 回收滤波模块后再打开金星：警告消失
    await grantModule(page, 'filter');
    await openCommById(page, 'venus');
    await expect(page.locator('#commNoiseWarn')).toBeHidden();
    await page.click('#btnCloseComm');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    // 3) 海王星数据里承诺的警告：回复 OK 后猎手立即上线并把下一次扫描提前到 1.5 秒内
    await grantModule(page, 'chip');
    await page.evaluate(() => {
      const s = window.__game.state;
      s.hunter.active = false;
      s.hunter.state = 'patrol';
      s.hunter.sweeps = [];
      s.hunter.sweepCd = 999;
    });
    await openCommById(page, 'neptune');
    await expect(page.locator('#commTitle')).toHaveText('01 海王星');
    await decodeByChoice(page, 'HI');
    await page.click('#btnAutoFillTx');
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('海王星');
    await expect(page.locator('#toast .inner')).toHaveText('警告：暗影猎手已截获你的回复并开始扫描太阳系！');
    const neptune = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        hunterActive: s.hunter.active,
        sweepCd: s.hunter.sweepCd,
        logs: s.logs.map((l) => l.text),
      };
    });
    expect(neptune.hunterActive).toBe(true);
    expect(neptune.sweepCd).toBeGreaterThan(0);
    expect(neptune.sweepCd).toBeLessThanOrEqual(1.5);
    expect(neptune.logs.some((t) => t.includes('暗影猎手已截获你的回复'))).toBe(true);

    expect(errors).toEqual([]);
  });

  test('堵猜测绕过：听完解锁、猜错锁选项、连错干扰重播、关面板尝试不清零', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'chip');
    // 退出新手保护期（已破译 >=3），验证正式惩罚结构
    await page.evaluate(() => {
      window.__game.state.cleared.add('__pad1');
      window.__game.state.cleared.add('__pad2');
      window.__game.state.exposure = 0;
    });

    // 打开面板：听完一遍前选项 / 手动输入 / 快捷破译全部禁用，播完后启用
    await openCommById(page, 'mars');
    await expect(page.locator('#choiceGrid button[data-w="HOME"]')).toBeDisabled();
    await expect(page.locator('#manualDecodeInput')).toBeDisabled();
    await expect(page.locator('#btnQuickDecode')).toBeDisabled();
    await waitDecodeUnlocked(page);
    await expect(page.locator('#choiceGrid button[data-w="HOME"]')).toBeEnabled();

    // 第一次猜错：+12 且选项全锁，手动输入仍可用
    await page.click('#choiceGrid button[data-w="HOME"]');
    await expect(page.locator('#decodeMsg')).toContainText('暴露 +12%');
    await expect(page.locator('#choiceGrid button[data-w="DONT"]')).toBeDisabled();
    await expect(page.locator('#manualDecodeInput')).toBeEnabled();

    // 第二次猜错（手动打字计入同一次数）：+20 触发信号干扰，答题区锁定、快捷破译作逃生口
    await page.fill('#manualDecodeInput', 'DENT');
    await page.click('#btnManualDecode');
    await expect(page.locator('#decodeMsg')).toContainText('暴露 +20%');
    await expect(page.locator('#decodeMsg')).toContainText('信号干扰');
    await expect(page.locator('#manualDecodeInput')).toBeDisabled();
    await expect(page.locator('#btnQuickDecode')).toBeEnabled();

    // 完整重播一遍后解锁，手动输入正确答案进入发报阶段
    await waitDecodeUnlocked(page);
    await page.fill('#manualDecodeInput', 'DONT');
    await page.click('#btnManualDecode');
    await expect(page.locator('#phaseReply')).toBeVisible();
    await page.click('#btnCloseComm');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    // 关面板重开同一对象尝试次数不清零：金星猜错一次后关闭再打开，选项仍锁定
    await openCommById(page, 'venus');
    await waitDecodeUnlocked(page);
    await page.click('#choiceGrid button[data-w="HEAT"]');
    await expect(page.locator('#decodeMsg')).toContainText('暴露 +12%');
    await page.click('#btnCloseComm');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
    await openCommById(page, 'venus');
    await waitDecodeUnlocked(page);
    await expect(page.locator('#choiceGrid button[data-w="ACID"]')).toBeDisabled();
    await expect(page.locator('#manualDecodeInput')).toBeEnabled();
    expect(await page.evaluate(() => window.__game.state.decodeSession.attempts)).toBe(1);

    expect(errors).toEqual([]);
  });
});

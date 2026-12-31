import { test, expect } from '@playwright/test';
import {
  attachErrorCollector,
  completeTutorial,
  grantModule,
  openCommById,
  startGame,
  unlockEndingPrereqs,
  waitDecodeUnlocked,
} from './helpers.js';

test.describe('重新启航回归测试', () => {
  test('终章弹窗点「重新启航」：整局状态、浮层、按钮与星空全部复位，游戏循环继续运行', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);

    // 把能改动的状态尽量弄脏：完成引导、拿模块、静默、诱饵、盲听、终章
    await completeTutorial(page);
    await grantModule(page, 'filter');
    await grantModule(page, 'chip');

    await page.keyboard.press('q');
    await expect.poll(() => page.evaluate(() => window.__game.state.silentMode)).toBe(true);
    // 等 1 秒断电完成并让「静默断电完成」toast 先出现，避免它晚于后面的盲听提示覆盖 #toast。
    await expect.poll(() => page.evaluate(() => window.__game.state.silentPowerDown)).toBeLessThanOrEqual(0);
    await expect(page.locator('#toast .inner')).toContainText('静默断电完成');
    await page.keyboard.press('e');
    await expect.poll(() => page.evaluate(() => Boolean(window.__game.state.decoy))).toBe(true);
    await expect(page.locator('#btnDecoy')).toBeDisabled();

    // 打开火星后再开启盲听：只对下一条信号生效，当前火星保持非盲听
    await openCommById(page, 'mars');
    await page.click('#btnBlindMode');
    await expect(page.locator('#btnBlindMode')).toHaveText('🎧 盲听: 开');
    await expect(page.locator('#toast .inner')).toContainText('只对下一个信号生效');
    await expect(page.locator('#rxMorseStrip')).not.toHaveClass(/blind-hidden-box/);
    await expect(page.locator('#choiceGrid')).toBeVisible();
    await expect(page.locator('#btnQuickDecode')).toBeVisible();

    // 下一条信号地球在打开面板时锁定为盲听：无选项、无快捷填入，必须手动输入（先满足终章前置）
    await unlockEndingPrereqs(page);
    await openCommById(page, 'earth');
    await expect(page.locator('#commTitle')).toHaveText('09 地球（终章）');
    await expect(page.locator('#rxMorseStrip')).toHaveClass(/blind-hidden-box/);
    await expect(page.locator('#rxMorseStrip')).toContainText('盲听锁定');
    await expect(page.locator('#choiceGrid')).toBeHidden();
    await expect(page.locator('#blindBadge')).toBeVisible();
    await waitDecodeUnlocked(page);
    await page.fill('#manualDecodeInput', 'SILENT');
    await page.press('#manualDecodeInput', 'Enter');
    await expect(page.locator('#phaseReply')).toBeVisible();
    await expect(page.locator('#endingRow')).toBeVisible();
    await expect(page.locator('#btnAutoFillTx')).toBeHidden();
    await page.click('#btnFillHere');
    await expect(page.locator('#txDecoded')).toHaveText('HERE');
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('地球');
    await expect(page.locator('#acBlindStamp')).toBeVisible();
    await page.click('#btnCloseArchive');
    await expect(page.locator('#endingModal')).toBeVisible();
    await expect(page.locator('#endTitle')).toHaveText('结局一：《点燃灯塔的旅人》');

    // 同时把抽屉也打开（真实按钮处理函数），验证重新启航时一并收起
    await page.evaluate(() => {
      document.getElementById('btnDrawer').click();
    });
    await expect(page.locator('#drawer')).toHaveClass(/open/);

    const beforeRestart = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        tutorialDone: s.tutorialDone,
        exposure: s.exposure,
        silentMode: s.silentMode,
        blindMode: s.blindMode,
        sessionBlind: s.sessionBlind,
        blindFailed: s.blindFailed.size,
        txAutofilled: s.txAutofilled,
        silentCd: s.silentCd,
        cleared: [...s.cleared],
        modules: [...s.modules],
        mastered: [...s.masteredLetters].sort().join(''),
        blindCleared: [...s.blindCleared],
        logs: s.logs.length,
        rafId: s.rafId,
      };
    });
    expect(beforeRestart.tutorialDone).toBe(true);
    expect(beforeRestart.silentMode).toBe(true);
    expect(beforeRestart.blindMode).toBe(true);
    expect(beforeRestart.sessionBlind).toBe(false); // 提交回复后已收起当前会话
    expect(beforeRestart.blindFailed).toBe(0);
    expect(beforeRestart.txAutofilled).toBe(false);
    expect(beforeRestart.silentCd).toBe(0);
    expect(beforeRestart.cleared).toEqual(expect.arrayContaining(['pluto', 'earth']));
    expect(beforeRestart.modules.sort()).toEqual(['chip', 'filter']);
    expect(beforeRestart.mastered).toContain('S');
    expect(beforeRestart.blindCleared).toEqual(['earth']);
    expect(beforeRestart.logs).toBeGreaterThan(0);
    expect(beforeRestart.rafId).not.toBeNull();

    // 点击终章弹窗里的「重新启航」
    await page.evaluate(() => {
      document.getElementById('btnRestart').click();
    });

    // ---- 浮层 / 面板全部复位 ----
    await expect(page.locator('#endingModal')).toBeHidden();
    await expect(page.locator('#archiveModal')).toBeHidden();
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);
    await expect(page.locator('#commPanel')).toBeHidden();
    await expect(page.locator('#gateModal')).toBeHidden();
    await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/);
    await expect(page.locator('#startOverlay')).toBeHidden();
    await expect(page.locator('#errorStatus')).toBeHidden();

    // ---- 界面文案 / 按钮 / 瞬态显示全部复位 ----
    await expect(page.locator('#hudMode')).toHaveText('指引阶段');
    await expect(page.locator('#hudMode')).not.toHaveClass(/tag-amber|tag-violet|tag-red/);
    await expect(page.locator('#hudProgress')).toHaveText('已揭晓 0/10');
    await expect(page.locator('#hudProbe')).toHaveText('模块 0/5');
    await expect(page.locator('#hudGalaxy')).toHaveText('星系 0/6');
    await expect(page.locator('#hudTargetName')).toHaveText('未知信标 · 引导中');
    await expect(page.locator('#hudHunterState')).toBeHidden();
    await expect(page.locator('#hudHunterState')).toHaveText('猎手潜伏');
    await expect(page.locator('#navIndicator')).toBeVisible();
    await expect(page.locator('#btnSwitchUniverse')).toBeHidden();
    await expect(page.locator('#btnWarpGate')).toBeHidden();
    await expect(page.locator('#btnDecoy')).toBeHidden();
    await expect(page.locator('#btnDecoy')).toBeEnabled();
    await expect(page.locator('#warpCapWrap')).toBeHidden();
    for (const id of ['#modAntenna', '#modFilter', '#modChip', '#modWarp', '#modPhase']) {
      await expect(page.locator(id)).not.toHaveClass(/active/);
    }
    await expect(page.locator('#practiceModal')).toBeHidden();
    await expect(page.locator('#startOverlay')).toBeHidden();
    await expect(page.locator('#btnSilent')).not.toHaveClass(/btn-silent-on/);
    await expect(page.locator('#btnSilent')).toContainText('静默');
    await expect(page.locator('#btnSilent')).toBeEnabled(); // 静默冷却也随重新启航清零
    await expect(page.locator('#expVal')).toHaveText('0%');
    await expect(page.locator('#expStatusText')).toHaveText('(安全)');
    await expect(page.locator('#btnBlindMode')).toHaveText('🎧 盲听: 关');
    await expect(page.locator('#btnBlindMode')).not.toHaveClass(/btn-blind-on/);
    await expect(page.locator('#rxMorseStrip')).not.toHaveClass(/blind-hidden-box/);
    await expect(page.locator('#rxMorseStrip')).toHaveText('');
    await expect(page.locator('#blindBadge')).toBeHidden();
    await expect(page.locator('#choiceGrid button')).toHaveCount(0);
    await expect(page.locator('#choiceGrid')).toBeHidden();
    await expect(page.locator('#choiceHint')).toBeHidden();
    await expect(page.locator('#btnToggleTree')).toHaveText('隐藏辅助');
    await expect(page.locator('#treeBox')).not.toHaveClass(/hidden/);
    await expect(page.locator('#phaseDecode')).not.toHaveClass(/hidden/);
    await expect(page.locator('#phaseReply')).toHaveClass(/hidden/);
    await expect(page.locator('#endingRow')).toHaveClass(/hidden/);
    await expect(page.locator('#coverWarn')).toBeHidden();
    await expect(page.locator('#stormWarn')).toBeHidden();
    await expect(page.locator('#hunterWarn')).toBeHidden();
    await expect(page.locator('#hudTip')).toContainText('WASD');

    // ---- 游戏状态全部复位（旧版 restartGame 漏掉的字段全部覆盖） ----
    const reset = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        universe: s.universe,
        m31Unlocked: s.m31Unlocked,
        m51Unlocked: s.m51Unlocked,
        tutorialDone: s.tutorialDone,
        discovered: s.discovered.size,
        cleared: s.cleared.size,
        blindCleared: s.blindCleared.size,
        blindFailed: s.blindFailed.size,
        masteredLetters: s.masteredLetters.size,
        blindLetters: s.blindLetters.size,
        modules: s.modules.size,
        discoveredGates: s.discoveredGates.size,
        warpCap: s.warpCap,
        logs: s.logs.length,
        ship: { x: s.ship.x, y: s.ship.y, vx: s.ship.vx, vy: s.ship.vy, scanCd: s.ship.scanCd },
        cam: { x: s.cam.x, y: s.cam.y },
        keys: Object.keys(s.keys),
        joystickActive: s.joystick.active,
        waypoint: s.waypoint,
        mapPins: s.mapPins.length,
        beltDiscovered: s.beltDiscovered,
        sonarWaves: s.sonarWaves.length,
        particles: s.particles.length,
        activeObj: s.activeObj,
        activeGate: s.activeGate,
        blindMode: s.blindMode,
        sessionBlind: s.sessionBlind,
        treeVisible: s.treeVisible,
        exposure: s.exposure,
        silentMode: s.silentMode,
        silentCd: s.silentCd,
        coverType: s.coverType,
        interceptCount: s.interceptCount,
        decoy: s.decoy,
        decoyCd: s.decoyCd,
        hunter: {
          active: s.hunter.active,
          state: s.hunter.state,
          x: s.hunter.x,
          y: s.hunter.y,
          orbitAngle: s.hunter.orbitAngle,
          sweepCd: s.hunter.sweepCd,
          sweeps: s.hunter.sweeps.length,
        },
        txCurr: s.txCurr,
        txLetters: s.txLetters.length,
        txAutofilled: s.txAutofilled,
        rafRunning: s.rafId !== null,
        stars: [s.starsFar.length, s.starsMid.length, s.starsNear.length],
      };
    });
    expect(reset).toEqual({
      gameState: 'explore',
      universe: 'solar',
      m31Unlocked: false,
      m51Unlocked: false,
      tutorialDone: false,
      discovered: 0,
      cleared: 0,
      blindCleared: 0,
      blindFailed: 0,
      masteredLetters: 0,
      blindLetters: 0,
      modules: 0,
      discoveredGates: 0,
      warpCap: 100,
      logs: 0,
      ship: { x: 0, y: 1720, vx: 0, vy: 0, scanCd: 0 },
      cam: { x: 0, y: 1720 },
      keys: [],
      joystickActive: false,
      waypoint: null,
      mapPins: 0,
      beltDiscovered: false,
      sonarWaves: 0,
      particles: 0,
      activeObj: null,
      activeGate: null,
      blindMode: false,
      sessionBlind: false,
      treeVisible: true,
      exposure: 0,
      silentMode: false,
      silentCd: 0,
      coverType: '',
      interceptCount: 0,
      decoy: null,
      decoyCd: 0,
      hunter: {
        active: false,
        state: 'patrol',
        x: -1150,
        y: -900,
        orbitAngle: Math.atan2(-900, -1150),
        sweepCd: 11,
        sweeps: 0,
      },
      txCurr: '',
      txLetters: 0,
      txAutofilled: false,
      rafRunning: true,
      stars: [160, 100, 65],
    });

    // ---- 游戏循环真的在跑：按住 D 向右侧空域推进（远离冥王星校准区，不会触发教学退出） ----
    await page.keyboard.down('d');
    await expect
      .poll(() => page.evaluate(() => window.__game.state.ship.x), { timeout: 3000 })
      .toBeGreaterThan(25);
    await page.keyboard.up('d');
    const moving = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        tutorialDone: s.tutorialDone,
        hunterActive: s.hunter.active,
        keyD: s.keys.KeyD,
        vx: s.ship.vx,
      };
    });
    expect(moving.gameState).toBe('explore');
    expect(moving.tutorialDone).toBe(false); // 仍在冥王星校准区内
    expect(moving.hunterActive).toBe(false);
    expect(moving.keyD).toBe(false); // 松开按键后不再推进
    expect(moving.vx).toBeGreaterThan(0);
    // 松开后靠阻尼减速直至停稳
    await expect.poll(() => page.evaluate(() => window.__game.state.ship.vx)).toBeLessThan(2);
    expect(errors).toEqual([]);
  });

  test('穿梭门弹窗与星图抽屉打开时重新启航：浮层全部收起，穿梭门按钮随状态隐藏', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 传送到内环锚点并打开穿梭门弹窗
    await page.evaluate(() => {
      const s = window.__game.state;
      const ang = s.angles.inner;
      window.__game.actions.teleport(Math.cos(ang) * 365, Math.sin(ang) * 365);
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.activeGate?.id ?? null)).toBe('inner');
    await page.keyboard.press('g');
    await expect(page.locator('#gateModal')).toBeVisible();
    await page.evaluate(() => {
      document.getElementById('btnDrawer').click();
    });
    await expect(page.locator('#drawer')).toHaveClass(/open/);

    await page.evaluate(() => window.__game.actions.restart());

    await expect(page.locator('#gateModal')).toBeHidden();
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);
    await expect(page.locator('#hudMode')).toHaveText('指引阶段');
    await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/);
    await expect(page.locator('#btnWarpGate')).toBeHidden(); // 下一帧 updateMovement 会按 activeGate=null 收起
    const after = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        activeGate: s.activeGate,
        discoveredGates: s.discoveredGates.size,
        gateHidden: document.getElementById('gateModal').classList.contains('hidden'),
        drawerOpen: document.getElementById('drawer').classList.contains('open'),
      };
    });
    expect(after).toEqual({ activeGate: null, discoveredGates: 0, gateHidden: true, drawerOpen: false });
    expect(errors).toEqual([]);
  });
});

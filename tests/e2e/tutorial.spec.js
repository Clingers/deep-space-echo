import { test, expect } from '@playwright/test';
import {
  attachErrorCollector,
  closeArchive,
  completeTutorial,
  grantModule,
  openCommById,
  startGame,
  typeReplyByMorse,
  waitDecodeUnlocked,
} from './helpers.js';

test.describe('新手引导与通信主流程', () => {
  test('启动 → 声纳发现冥王星 → 手动破译 → 快捷发报 → 档案卡 → 正式探索', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);

    await expect(page.locator('#hudMode')).toHaveText('指引阶段');
    await expect(page.locator('#hudProgress')).toHaveText('已揭晓 0/10');
    await expect(page.locator('#navIndicator')).toBeVisible();
    await expect(page.locator('#hudHunterState')).toBeHidden();
    await expect(page.locator('#startOverlay')).toBeHidden();

    // 真实按空格发射声纳：飞船上一次扫描冷却期间应忽略第二次触发
    await page.evaluate(() => window.__game.actions.teleportTo('pluto'));
    await page.keyboard.press('Space');
    await expect(page.locator('#commPanel')).toBeVisible();
    await expect(page.locator('#commTitle')).toHaveText('00 冥王星');
    await expect(page.locator('#commMeta')).toHaveText('载波 520Hz · 9 WPM');
    await expect(page.locator('#choiceGrid button')).toHaveText(['E', 'T', 'I']);
    await expect(page.locator('#phaseDecode')).toBeVisible();
    await expect(page.locator('#phaseReply')).toBeHidden();
    await expect(page.locator('#treeBox')).toBeVisible();

    // 错误选项给出提示但不推进阶段
    await page.click('#choiceGrid button[data-w="T"]');
    await expect(page.locator('#decodeMsg')).toContainText('不匹配');
    await expect(page.locator('#phaseDecode')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('decode');

    // 手动输入（小写 + 前后空格也应通过规范化）
    await page.fill('#manualDecodeInput', '  e ');
    await page.press('#manualDecodeInput', 'Enter');
    await expect(page.locator('#decodeMsg')).toContainText('破译成功：「E」');
    await expect(page.locator('#phaseReply')).toBeVisible();
    await expect(page.locator('#phaseDecode')).toBeHidden();

    // 发报阶段
    await expect(page.locator('#txTargetWord')).toHaveText('E');
    await expect(page.locator('#endingRow')).toBeHidden();
    await expect(page.locator('#btnAutoFillTx')).toBeVisible();
    await page.click('#btnAutoFillTx');
    await expect(page.locator('#txDecoded')).toHaveText('E');
    await page.click('#btnSendTx');

    // 档案收藏卡
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('冥王星');
    await expect(page.locator('#acCode')).toContainText('ARCHIVE-00');
    await expect(page.locator('#acBadge')).toHaveText('档案已收录');
    await expect(page.locator('#acBlindStamp')).toBeHidden();
    await expect(page.locator('#acSpecs .spec-item')).toHaveCount(4);
    await expect(page.locator('#acPhotoWrap svg')).toHaveCount(1);
    await expect(page.locator('#btnCloseArchive')).toHaveText('收入星际图鉴并继续');
    await expect(page.locator('#btnEnterM31FromCard')).toBeHidden();
    await expect(page.locator('#btnEnterM51FromCard')).toBeHidden();

    const afterSubmit = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        cleared: [...s.cleared],
        discovered: [...s.discovered],
        tutorialDone: s.tutorialDone,
        hunterActive: s.hunter.active,
        logs: s.logs.map((l) => l.text),
        gameState: s.gameState,
      };
    });
    expect(afterSubmit.cleared).toContain('pluto');
    expect(afterSubmit.discovered).toContain('pluto');
    expect(afterSubmit.tutorialDone).toBe(true);
    expect(afterSubmit.hunterActive).toBe(true);
    expect(afterSubmit.gameState).toBe('explore');
    expect(afterSubmit.logs.some((t) => t.includes('指引完成'))).toBe(true);
    expect(afterSubmit.logs.some((t) => t.includes('已破译并回复【冥王星】'))).toBe(true);

    // 关闭档案卡 → HUD 切到正式探索，二叉树辅助按规则收起
    await page.click('#btnCloseArchive');
    await expect(page.locator('#archiveModal')).toBeHidden();
    await expect(page.locator('#hudMode')).toHaveText('正式探索');
    await expect(page.locator('#hudMode')).toHaveClass(/tag-amber/);
    await expect(page.locator('#hudTargetName')).toHaveText('黑暗森林潜行中');
    await expect(page.locator('#hudProgress')).toHaveText('已揭晓 1/10');
    await expect(page.locator('#hudHunterState')).toBeVisible();
    await expect(page.locator('#hudHunterState')).toContainText('猎手巡逻');
    await expect(page.locator('#navIndicator')).toBeHidden();
    await expect(page.locator('#commPanel')).toBeHidden(); // 通信面板收起后，辅助提示随面板一起不可见
    await expect(page.locator('#treeLockedHint')).toBeHidden();
    await expect(page.locator('#btnDecoy')).toBeHidden(); // 还没有滤波模块

    // 日志抽屉：字母掌握 + 已收录天体的图鉴槽位可点击打开档案卡
    await page.click('#btnDrawer');
    await expect(page.locator('#drawer')).toHaveClass(/open/);
    await expect(page.locator('.letter-badge.mastered')).toHaveText(['E']);
    await expect(page.locator('.mastery-count')).toContainText('1/26');
    const slot = page.locator('.codex-slot[data-cid="pluto"]');
    await expect(slot).toBeVisible();
    await expect(page.locator('.codex-slot')).toHaveCount(1); // 其余 27 个对象尚未发现
    await slot.click();
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('冥王星');
    await closeArchive(page);
    await page.click('#btnCloseDrawer');
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);

    // 正式探索阶段再打开通信面板：二叉树默认锁定，并提示解锁方式
    await openCommById(page, 'mars');
    await expect(page.locator('#treeLockedHint')).toBeVisible();
    await expect(page.locator('#treeLockedHint')).toContainText('自动解码芯片');
    await expect(page.locator('#treeBox')).toBeHidden();
    await expect(page.locator('#btnToggleTree')).toBeHidden();
    await expect(page.locator('#btnQuickDecode')).toBeHidden();
    await expect(page.locator('#btnAutoFillTx')).toBeHidden();
    await page.click('#btnCloseComm');
    await expect(page.locator('#commPanel')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    expect(errors).toEqual([]);
  });

  test('盲听锁定：必须在信号出现前开启，隐藏选项与辅助，手动破译清零暴露并获黄金印章', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);

    // 盲听开关在 HUD 右上角，只决定「下一个信号」；必须在打开面板前开启
    await expect(page.locator('#btnBlindMode')).toHaveText('🎧 盲听: 关');
    await page.click('#btnBlindMode');
    await expect(page.locator('#btnBlindMode')).toHaveText('🎧 盲听: 开');
    await expect(page.locator('#btnBlindMode')).toHaveClass(/btn-blind-on/);
    await expect(page.locator('#toast .inner')).toContainText('已开启盲听');

    await openCommById(page, 'mars');
    await expect(page.locator('#commTitle')).toHaveText('06 火星');
    await expect(page.locator('#maskedHint')).toBeVisible();
    await expect(page.locator('#maskedHint')).toContainText('D _ N T');
    await expect(page.locator('#blindBadge')).toBeVisible();
    await expect(page.locator('#rxMorseStrip')).toHaveClass(/blind-hidden-box/);
    await expect(page.locator('#rxMorseStrip')).toContainText('盲听锁定');
    await expect(page.locator('#choiceGrid')).toBeHidden();
    await expect(page.locator('#choiceHint')).toBeHidden();
    await expect(page.locator('#btnQuickDecode')).toBeHidden();
    await expect(page.locator('#treeBox')).toBeHidden();
    await expect(page.locator('#btnToggleTree')).toBeHidden();
    await expect(page.locator('#treeLockedHint')).toBeHidden();

    // 面板打开后再切换盲听开关，不会改变当前信号已锁定的模式
    await page.click('#btnBlindMode');
    await expect(page.locator('#btnBlindMode')).toHaveText('🎧 盲听: 关');
    await expect(page.locator('#toast .inner')).toContainText('只对下一个信号生效');
    await expect(page.locator('#blindBadge')).toBeVisible();
    await expect(page.locator('#rxMorseStrip')).toHaveClass(/blind-hidden-box/);
    await expect(page.locator('#choiceGrid')).toBeHidden();
    await expect(page.locator('#btnQuickDecode')).toBeHidden();
    await page.click('#btnBlindMode'); // 重新打开，供后续断言 blindMode=true
    await expect(page.locator('#btnBlindMode')).toHaveText('🎧 盲听: 开');

    // 手动输入正确：盲听奖励清零暴露值、进入静默、记录金徽字母
    await page.evaluate(() => {
      window.__game.state.exposure = 48;
    });
    await waitDecodeUnlocked(page);
    await page.fill('#manualDecodeInput', 'dont');
    await page.click('#btnManualDecode');
    await expect(page.locator('#decodeMsg')).toContainText('破译成功：「DONT」');
    await expect(page.locator('#phaseReply')).toBeVisible();
    await expect(page.locator('#btnSilent')).toHaveClass(/btn-silent-on/);
    await expect(page.locator('#toast .inner')).toContainText('盲听破译成功');

    const blindState = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        exposure: s.exposure,
        blindCleared: [...s.blindCleared],
        blindFailed: [...s.blindFailed],
        blindLetters: [...s.blindLetters].sort(),
        mastered: [...s.masteredLetters].sort(),
        silentMode: s.silentMode,
        blindMode: s.blindMode,
        sessionBlind: s.sessionBlind,
      };
    });
    expect(blindState.exposure).toBe(0);
    expect(blindState.blindCleared).toEqual(['mars']);
    expect(blindState.blindFailed).toEqual([]);
    expect(blindState.blindLetters).toEqual(['D', 'N', 'O', 'T']);
    expect(blindState.mastered).toEqual(['D', 'N', 'O', 'T']);
    expect(blindState.silentMode).toBe(true);
    expect(blindState.blindMode).toBe(true);
    expect(blindState.sessionBlind).toBe(true);

    // 盲听锁定贯穿整段信号：发报阶段同样没有「快捷填入」，必须手动敲击电键
    await expect(page.locator('#btnAutoFillTx')).toBeHidden();
    await expect(page.locator('#treeBox')).toBeHidden();
    await typeReplyByMorse(page, 'HEAR');
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('火星');
    await expect(page.locator('#acBlindStamp')).toBeVisible();
    await expect(page.locator('#acBlindStamp')).toHaveText('★ BLIND DECODE');
    await closeArchive(page);

    // 抽屉里显示 BLIND 徽章与金色字母
    await page.click('#btnDrawer');
    await expect(page.locator('.codex-slot[data-cid="mars"] .blind-stamp')).toBeVisible();
    await expect(page.locator('.letter-badge.blind')).toHaveText(['D', 'N', 'O', 'T']);
    await page.click('#btnCloseDrawer');

    expect(errors).toEqual([]);
  });

  test('盲听中猜错：暴露 +8 并取消该信号的盲听资格；打开面板后才切盲听不算数', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await grantModule(page, 'chip'); // 让辅助按钮可见，验证开面板后再开盲听不会隐藏当前信号辅助

    // 1) 非盲听打开火星，再按 HUD 盲听开关：只对下一个信号生效，当前信号仍显示明文、选项与辅助
    await page.evaluate(() => {
      window.__game.state.exposure = 20;
    });
    await openCommById(page, 'mars');
    await expect(page.locator('#choiceGrid')).toBeVisible();
    await expect(page.locator('#rxMorseStrip')).not.toHaveClass(/blind-hidden-box/);
    await expect(page.locator('#btnQuickDecode')).toBeVisible();
    await page.click('#btnBlindMode');
    await expect(page.locator('#btnBlindMode')).toHaveText('🎧 盲听: 开');
    await expect(page.locator('#toast .inner')).toContainText('只对下一个信号生效');
    await expect(page.locator('#blindBadge')).toBeHidden();
    await expect(page.locator('#choiceGrid')).toBeVisible();
    await expect(page.locator('#rxMorseStrip')).not.toHaveClass(/blind-hidden-box/);
    await expect(page.locator('#btnQuickDecode')).toBeVisible();
    expect(
      await page.evaluate(() => ({
        blindMode: window.__game.state.blindMode,
        sessionBlind: window.__game.state.sessionBlind,
      }))
    ).toEqual({ blindMode: true, sessionBlind: false });

    // 当前信号手动破译成功：不算盲听，不清零暴露、不盖金章
    await waitDecodeUnlocked(page);
    await page.fill('#manualDecodeInput', 'DONT');
    await page.press('#manualDecodeInput', 'Enter');
    await expect(page.locator('#phaseReply')).toBeVisible();
    const normalDecode = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        exposure: s.exposure,
        blindCleared: s.blindCleared.size,
        blindLetters: s.blindLetters.size,
        silentMode: s.silentMode,
      };
    });
    expect(normalDecode.exposure).toBeGreaterThan(15);
    expect(normalDecode.blindCleared).toBe(0);
    expect(normalDecode.blindLetters).toBe(0);
    expect(normalDecode.silentMode).toBe(false);
    await page.click('#btnCloseComm');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    // 2) 盲听模式下重新打开火星：猜错「HOME」→ 暴露 +8，并且该信号永久失去盲听奖励资格
    await openCommById(page, 'mars');
    await expect(page.locator('#blindBadge')).toBeVisible();
    await expect(page.locator('#choiceGrid')).toBeHidden();
    await page.evaluate(() => {
      window.__game.state.exposure = 30;
    });
    await waitDecodeUnlocked(page);
    await page.fill('#manualDecodeInput', 'home');
    await page.click('#btnManualDecode');
    await expect(page.locator('#decodeMsg')).toContainText('不匹配');
    await expect(page.locator('#decodeMsg')).toContainText('盲听资格已取消');
    await expect(page.locator('#decodeMsg')).toContainText('暴露 +8%');
    const afterWrong = await page.evaluate(() => {
      const s = window.__game.state;
      return { exposure: s.exposure, blindFailed: [...s.blindFailed] };
    });
    expect(afterWrong.blindFailed).toEqual(['mars']);
    expect(afterWrong.exposure).toBeGreaterThan(36);
    expect(afterWrong.exposure).toBeLessThanOrEqual(38);

    // 之后即使手动输入正确，也只算普通破译：不清零暴露、不进入静默、不授予金章
    await page.fill('#manualDecodeInput', 'DONT');
    await page.click('#btnManualDecode');
    await expect(page.locator('#decodeMsg')).toContainText('破译成功：「DONT」');
    await expect(page.locator('#phaseReply')).toBeVisible();
    await expect(page.locator('#btnSilent')).not.toHaveClass(/btn-silent-on/);
    await expect(page.locator('#btnAutoFillTx')).toBeHidden();
    const afterCorrect = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        exposure: s.exposure,
        blindCleared: s.blindCleared.size,
        blindLetters: s.blindLetters.size,
        mastered: [...s.masteredLetters].sort(),
        silentMode: s.silentMode,
      };
    });
    expect(afterCorrect.exposure).toBeGreaterThan(32);
    expect(afterCorrect.blindCleared).toBe(0);
    expect(afterCorrect.blindLetters).toBe(0);
    // 猜错只取消盲听资格，之后手动答对仍是普通破译：已掌握字母照常记录（含教学阶段的 E）
    expect(afterCorrect.mastered).toEqual(['D', 'E', 'N', 'O', 'T']);
    expect(afterCorrect.silentMode).toBe(false);

    await page.click('#btnCloseComm');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
    expect(errors).toEqual([]);
  });

  test('在校准区内扫描到非冥王星目标会提前结束教学并上线猎手', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    // 仍停留在冥王星校准区（不触发“离开校准区”），让声纳波先命中火星
    await page.evaluate(() => window.__game.actions.spawnSonarAt('mars'));
    await expect(page.locator('#commPanel')).toBeVisible();
    await expect(page.locator('#phaseDecode')).toBeVisible();
    await expect(page.locator('#commTitle')).toHaveText('06 火星');

    const state = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        tutorialDone: s.tutorialDone,
        hunterActive: s.hunter.active,
        logs: s.logs.map((l) => l.text),
        hudMode: document.getElementById('hudMode').textContent,
        discovered: [...s.discovered],
      };
    });
    expect(state.tutorialDone).toBe(true);
    expect(state.hunterActive).toBe(true);
    expect(state.hudMode).toBe('正式探索');
    expect(state.discovered).toContain('mars');
    expect(state.logs.some((t) => t.includes('已接入深空目标，暗影猎手已上线'))).toBe(true);

    // 面板仍打开时：二叉树辅助已锁定并显示解锁提示，需要芯片
    await expect(page.locator('#treeLockedHint')).toBeVisible();
    await expect(page.locator('#treeBox')).toBeHidden();
    await expect(page.locator('#btnToggleTree')).toBeHidden();

    await page.click('#btnCloseComm');
    await expect(page.locator('#commPanel')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    expect(errors).toEqual([]);
  });

  test('离开冥王星校准区（>280）同样会结束教学', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await page.evaluate(() => {
      window.__game.actions.teleportTo('pluto');
      window.__game.state.ship.x += 300;
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.tutorialDone)).toBe(true);
    const state = await page.evaluate(() => ({
      hunterActive: window.__game.state.hunter.active,
      logs: window.__game.state.logs.map((l) => l.text),
      hudMode: document.getElementById('hudMode').textContent,
    }));
    expect(state.hunterActive).toBe(true);
    expect(state.hudMode).toBe('正式探索');
    expect(state.logs.some((t) => t.includes('已离开校准区'))).toBe(true);
    expect(errors).toEqual([]);
  });

  test('横屏手机与窄窗口布局下也能完整走完引导（含铜制电键发报）', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await page.setViewportSize({ width: 900, height: 480 });
    await startGame(page);
    // 窄屏/矮屏下仍是桌面交互布局（isMobileView 为 true 会显示摇杆，但键盘仍可用）
    await page.evaluate(() => window.__game.actions.teleportTo('pluto'));
    await page.keyboard.press('Space');
    await expect(page.locator('#commPanel')).toBeVisible();
    await expect(page.locator('#phaseDecode')).toBeVisible();

    // 横屏媒体查询（max-height:500）下通信面板贴右，不与 HUD 重叠
    const layout = await page.evaluate(() => {
      const c = document.getElementById('commPanel').getBoundingClientRect();
      const h = document.getElementById('hudLeft').getBoundingClientRect();
      return {
        c: { l: c.left, r: c.right, t: c.top, b: c.bottom },
        h: { l: h.left, r: h.right, t: h.top, b: h.bottom },
      };
    });
    expect(layout.c.l).toBeGreaterThanOrEqual(layout.h.r - 0.5);
    expect(layout.c.t).toBeGreaterThanOrEqual(0);
    expect(layout.c.b).toBeLessThanOrEqual(480.5);

    // 走完破译 → 用铜制电键真实敲出 E（短点）
    await page.click('#choiceGrid button[data-w="E"]');
    await expect(page.locator('#phaseReply')).toBeVisible();
    const key = page.locator('#copperKey');
    await key.scrollIntoViewIfNeeded();
    const box = await key.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(70);
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => window.__game.state.txCurr)).toBe('.');
    // 不等待 720ms 自动切分，直接点发送也会先提交当前字母
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('冥王星');
    await closeArchive(page);
    expect(await page.evaluate(() => window.__game.state.cleared.has('pluto'))).toBe(true);
    expect(errors).toEqual([]);
  });
});

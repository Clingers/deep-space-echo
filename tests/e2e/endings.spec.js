import { test, expect } from '@playwright/test';
import {
  attachErrorCollector,
  completeTutorial,
  decodeByChoice,
  openCommById,
  startGame,
} from './helpers.js';

test.describe('地球终章：HERE / OFF 两个结局', () => {
  test('HERE 点燃灯塔 → 继续探索 → 再次破译选择 OFF → 沉默的守望者', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // ---------- 结局一：HERE ----------
    await openCommById(page, 'earth');
    await expect(page.locator('#commTitle')).toHaveText('09 地球（终章）');
    await decodeByChoice(page, 'SILENT');
    await expect(page.locator('#endingRow')).toBeVisible();
    await expect(page.locator('#btnAutoFillTx')).toBeHidden(); // 终章必须手动选择 HERE / OFF
    await expect(page.locator('#txTargetWord')).toHaveText('HERE 或 OFF');
    await expect(page.locator('#txTargetMorse')).toContainText('HERE');
    await expect(page.locator('#txTargetMorse')).toContainText('OFF');

    await page.click('#btnFillHere');
    await expect(page.locator('#txDecoded')).toHaveText('HERE');
    await expect(page.locator('#txBuffer')).toHaveText('···· · ·—· ·');
    await page.click('#btnSendTx');

    // 先弹档案卡，关闭后才进入终章
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('地球');
    await expect(page.locator('#acBadge')).toHaveText('档案已收录');
    await expect(page.locator('#btnCloseArchive')).toHaveText('查看终章结局 ✦');
    await expect(page.locator('#endingModal')).toBeHidden();

    await page.click('#btnCloseArchive');
    await expect(page.locator('#archiveModal')).toBeHidden();
    await expect(page.locator('#endingModal')).toBeVisible();
    await expect(page.locator('#endIcon')).toHaveText('✦');
    await expect(page.locator('#endTitle')).toHaveText('结局一：《点燃灯塔的旅人》');
    await expect(page.locator('#endStory')).toContainText('HERE');
    const afterHere = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        cleared: [...s.cleared],
        mastered: [...s.masteredLetters].sort().join(''),
        logs: s.logs.map((l) => l.text),
      };
    });
    expect(afterHere.gameState).toBe('explore');
    expect(afterHere.cleared).toContain('earth');
    expect(afterHere.mastered).toBe('EILNST'); // SILENT 的 6 个字母
    expect(afterHere.logs.some((t) => t.includes('已破译并回复【地球】→ HERE'))).toBe(true);

    // 继续自由探索：关闭终章弹窗后可以重新打开地球再选另一个结局
    await page.click('#btnKeepExplore');
    await expect(page.locator('#endingModal')).toBeHidden();
    await expect(page.locator('#hudMode')).toHaveText('正式探索');

    // ---------- 结局二：OFF ----------
    await openCommById(page, 'earth');
    await decodeByChoice(page, 'SILENT');
    await expect(page.locator('#endingRow')).toBeVisible();
    await page.click('#btnFillOff');
    await expect(page.locator('#txDecoded')).toHaveText('OFF');
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await expect(page.locator('#acTitle')).toHaveText('地球');
    await expect(page.locator('#btnCloseArchive')).toHaveText('查看终章结局 ✦');
    await page.click('#btnCloseArchive');
    await expect(page.locator('#endingModal')).toBeVisible();
    await expect(page.locator('#endIcon')).toHaveText('◎');
    await expect(page.locator('#endTitle')).toHaveText('结局二：《沉默的守望者》');
    await expect(page.locator('#endStory')).toContainText('OFF');
    expect(
      await page.evaluate(() => window.__game.state.logs.some((l) => l.text.includes('回复【地球】→ OFF')))
    ).toBe(true);

    await page.click('#btnKeepExplore');
    await expect(page.locator('#endingModal')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('终章弹窗期间重新启航：所有状态复位并回到冥王星校准区', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);
    await openCommById(page, 'earth');
    await decodeByChoice(page, 'SILENT');
    await page.click('#btnFillHere');
    await page.click('#btnSendTx');
    await expect(page.locator('#archiveModal')).toBeVisible();
    await page.click('#btnCloseArchive');
    await expect(page.locator('#endingModal')).toBeVisible();

    await page.click('#btnRestart');
    await expect(page.locator('#endingModal')).toBeHidden();
    await expect(page.locator('#startOverlay')).toBeHidden();
    await expect(page.locator('#hudMode')).toHaveText('指引阶段');
    await expect(page.locator('#hudProgress')).toHaveText('已揭晓 0/10');

    const reset = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        gameState: s.gameState,
        tutorialDone: s.tutorialDone,
        exposure: s.exposure,
        cleared: s.cleared.size,
        discovered: s.discovered.size,
        mastered: s.masteredLetters.size,
        hunterActive: s.hunter.active,
        universe: s.universe,
        shipX: s.ship.x,
        shipY: s.ship.y,
        stars: s.starsFar.length + s.starsMid.length + s.starsNear.length,
      };
    });
    expect(reset).toEqual({
      gameState: 'explore',
      tutorialDone: false,
      exposure: 0,
      cleared: 0,
      discovered: 0,
      mastered: 0,
      hunterActive: false,
      universe: 'solar',
      shipX: 0,
      shipY: 1720,
      stars: 160 + 100 + 65,
    });
    expect(errors).toEqual([]);
  });
});

import { test, expect } from '@playwright/test';
import { attachErrorCollector, completeTutorial, grantModule, startGame } from './helpers.js';
import { MORSE_MAP } from '../../src/core/morse.js';

const SAVE_KEY = 'deep-space-echo:save:v1';
const SETTINGS_KEY = 'deep-space-echo:settings:v1';

async function readStored(page, key) {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : null;
  }, key);
}

/** 读取当前练习题目（跟敲 / 听音模式下提示区显示的是字母本身）。 */
async function currentPracticeLetter(page) {
  return (await page.locator('#practicePrompt').textContent()).trim();
}

/** 按给定点划序列点击「点 / 划」快捷按钮。 */
async function enterSymbols(page, symbols) {
  for (const sym of symbols) {
    await page.click(sym === '.' ? '#btnPracticeDot' : '#btnPracticeDash');
  }
}

/** 自由模式：输入点划并等待 900ms 自动解码。 */
async function freeDecode(page, symbols) {
  await enterSymbols(page, symbols);
  await expect(page.locator('#practiceInput')).not.toHaveText('_');
  await expect(page.locator('#practiceFeedback')).toContainText('最近解码', { timeout: 3000 });
}

test.describe('莫尔斯练习模式（零风险新手训练）', () => {
  test('标题页直接进入练习：跟敲判定正确 / 错误、听音隐藏答案、自由敲击解码，全程不写存档不惊动猎手', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await page.goto('/');
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#btnPractice')).toBeVisible();

    // 1) 从标题页打开练习舱
    await page.click('#btnPractice');
    await expect(page.locator('#practiceModal')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('practice');
    await expect(page.locator('#practiceTitle')).toHaveText('莫尔斯练习模式');
    await expect(page.locator('#practiceModeDesc')).toContainText('看字母与莫尔斯码');
    await expect(page.locator('#practiceLevel')).toHaveValue('starter');
    await expect(page.locator('#practiceSheet .sheet-item')).toHaveCount(6);
    await expect(page.locator('#practiceSheet .sheet-item[data-letter="E"] strong')).toHaveText('·');
    await expect(page.locator('#practiceSheet .sheet-item[data-letter="T"] strong')).toHaveText('—');
    await expect(page.locator('#btnPracticeReplay')).toBeEnabled();
    await expect(page.locator('#btnPracticeSkip')).toHaveText('跳过本题');
    await expect(page.locator('#practiceInput')).toHaveText('_');

    const snapshot = () =>
      page.evaluate(() => {
        const s = window.__game.state;
        return {
          gameState: s.gameState,
          exposure: s.exposure,
          shipX: s.ship.x,
          shipY: s.ship.y,
          hunterX: s.hunter.x,
          hunterY: s.hunter.y,
          hunterState: s.hunter.state,
          interceptCount: s.interceptCount,
          cleared: s.cleared.size,
        };
      });
    const before = await snapshot();
    expect(before).toMatchObject({
      gameState: 'practice',
      exposure: 0,
      shipX: 0,
      shipY: 1720,
      hunterX: -1150,
      hunterY: -900,
      hunterState: 'patrol',
      interceptCount: 0,
      cleared: 0,
    });

    // 2) 跟敲模式：按当前字母的点划敲击 → 900ms 自动判定正确
    const letter = await currentPracticeLetter(page);
    expect(['E', 'T', 'I', 'A', 'N', 'M']).toContain(letter);
    expect(MORSE_MAP[letter]).toBeTruthy();
    await enterSymbols(page, [...MORSE_MAP[letter]]);
    await expect(page.locator('#practiceInput')).not.toHaveText('_');
    await expect(page.locator('#practiceFeedback')).toContainText(`✓ 正确！${letter} =`, {
      timeout: 3000,
    });
    await expect(page.locator('#practiceStats')).toContainText('正确 1 · 错误 0 · 连对 1 · 最佳 1');
    // 自动进入下一题
    await expect(page.locator('#practiceFeedback')).toHaveText('看提示，敲出与上方一致的点划', {
      timeout: 3000,
    });

    // 3) 故意敲错：把第一位点划改成相反的符号 → 判定错误并公布答案
    const wrongLetter = await currentPracticeLetter(page);
    const wrongCode = [...MORSE_MAP[wrongLetter]];
    wrongCode[0] = wrongCode[0] === '.' ? '-' : '.';
    await enterSymbols(page, wrongCode);
    await expect(page.locator('#practiceFeedback')).toContainText(`✗ 答错了：${wrongLetter} =`, {
      timeout: 3000,
    });
    await expect(page.locator('#practiceFeedback')).toHaveClass(/is-wrong/);
    await expect(page.locator('#practiceStats')).toContainText('正确 1 · 错误 1 · 连对 0 · 最佳 1');
    // 答错后 1350ms 自动进入下一题（这里直接切模式，等价于放弃等待）
    await page.click('.practice-tab[data-mode="listen"]');
    await expect(page.locator('.practice-tab[data-mode="listen"]')).toHaveClass(/is-active/);
    await expect(page.locator('#practiceModeDesc')).toContainText('只听声音');
    await expect(page.locator('#practicePrompt')).toHaveText('🎧 ？');
    await expect(page.locator('#practicePromptCode')).toHaveText('听声音，敲出它的点划');
    // 听音模式下当前字母的对照表编码被隐藏为 · · ·
    await expect(page.locator('#practiceSheet .sheet-item strong', { hasText: '· · ·' })).toHaveCount(1);
    await page.click('#btnPracticeReplay'); // 重播不报错、不揭示答案
    await expect(page.locator('#practicePrompt')).toHaveText('🎧 ？');
    const listenBefore = await page
      .locator('#practiceSheet .sheet-item strong', { hasText: '· · ·' })
      .textContent();
    await page.click('#btnPracticeSkip');
    await expect(page.locator('#practicePrompt')).toHaveText('🎧 ？');
    const hiddenCodes = await page.locator('#practiceSheet .sheet-item strong', { hasText: '· · ·' }).count();
    expect(listenBefore).toBe('· · ·');
    expect(hiddenCodes).toBe(1);

    // 4) 自由敲击：··· → S，·—— → W；清空输入会取消尚未触发的自动判定
    await page.click('.practice-tab[data-mode="free"]');
    await expect(page.locator('#practicePrompt')).toHaveText('自由敲击');
    await expect(page.locator('#practicePromptCode')).toContainText('敲出任意点划组合');
    await expect(page.locator('#btnPracticeReplay')).toBeDisabled();
    await expect(page.locator('#btnPracticeSkip')).toHaveText('清空输入');
    await expect(page.locator('#practiceStats')).toContainText('正确 0 · 错误 0 · 连对 0 · 最佳 0');
    await freeDecode(page, ['.', '.', '.']);
    await expect(page.locator('#practiceFeedback')).toHaveText('最近解码：S');
    await expect(page.locator('#practiceInput')).toHaveText('_');
    await freeDecode(page, ['.', '-', '-']);
    await expect(page.locator('#practiceFeedback')).toHaveText('最近解码：S · W');
    await enterSymbols(page, ['.']);
    await expect(page.locator('#practiceInput')).toHaveText('·');
    await page.click('#btnPracticeClear');
    await expect(page.locator('#practiceInput')).toHaveText('_');
    await page.waitForTimeout(1050);
    await expect(page.locator('#practiceFeedback')).toHaveText('最近解码：S · W');
    // 自由模式不计对错：换模式重开一局后统计归零
    await page.click('.practice-tab[data-mode="copy"]');
    await expect(page.locator('#practiceStats')).toContainText('正确 0 · 错误 0 · 连对 0 · 最佳 0');
    await expect(page.locator('#practiceFeedback')).toHaveText('看提示，敲出与上方一致的点划');
    // 切回跟敲仍然是完整的 6 字母入门题库
    await page.click('.practice-tab[data-mode="copy"]');
    await expect(page.locator('#practicePromptCode')).not.toHaveText('听声音，敲出它的点划');
    const backLetter = await currentPracticeLetter(page);
    expect(['E', 'T', 'I', 'A', 'N', 'M']).toContain(backLetter);

    // 5) 整个练习过程零风险：状态不变、未触发破译 / 截断、未写入存档
    expect(await snapshot()).toEqual(before);
    expect(await readStored(page, SAVE_KEY)).toBeNull();
    await expect(page.locator('#startOverlay')).toBeVisible();

    // 6) Esc 返回标题页
    await page.keyboard.press('Escape');
    await expect(page.locator('#practiceModal')).toBeHidden();
    expect(await page.evaluate(() => window.__game.state.gameState)).toBe('menu');
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#btnStart')).toBeVisible();
    expect(await readStored(page, SAVE_KEY)).toBeNull();
    expect(errors).toEqual([]);
  });

  test('探索中从 HUD / 抽屉打开练习：模拟暂停（飞船、猎手与暴露值冻结），关闭后恢复探索且不改变当前局势', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    // 制造一个正在倒计时的探索局势
    await page.evaluate(() => {
      const s = window.__game.state;
      s.exposure = 30;
      s.hunter.state = 'patrol';
      s.hunter.huntTimer = 0;
      s.hunter.sweeps = [];
      s.hunter.sweepCd = 999;
    });
    const beforeOpen = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        shipX: s.ship.x,
        shipY: s.ship.y,
        hunterX: s.hunter.x,
        hunterY: s.hunter.y,
        hunterState: s.hunter.state,
        playTime: s.stats.playTime,
        sonarWaves: s.sonarWaves.length,
      };
    });

    // 1) HUD 上的「练习模式」按钮
    await expect(page.locator('#btnPracticeHud')).toBeVisible();
    await page.click('#btnPracticeHud');
    await expect(page.locator('#practiceModal')).toBeVisible();
    expect(await page.evaluate(() => window.__game.state.gameState)).toBe('practice');

    // 练习期间模拟完全冻结：飞船、猎手、扫描冷却、暴露衰减与航行时长都不再变化
    const frozenA = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        shipX: s.ship.x,
        shipY: s.ship.y,
        hunterX: s.hunter.x,
        hunterY: s.hunter.y,
        sweepCd: s.hunter.sweepCd,
        exposure: s.exposure,
        playTime: s.stats.playTime,
        sonarWaves: s.sonarWaves.length,
      };
    });
    await page.waitForTimeout(400);
    const frozenB = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        shipX: s.ship.x,
        shipY: s.ship.y,
        hunterX: s.hunter.x,
        hunterY: s.hunter.y,
        sweepCd: s.hunter.sweepCd,
        exposure: s.exposure,
        playTime: s.stats.playTime,
        sonarWaves: s.sonarWaves.length,
      };
    });
    expect(frozenB).toEqual(frozenA);
    // 打开练习前暴露值已按自然衰减略低于 30，但练习期间完全冻结
    expect(frozenA.exposure).toBeGreaterThan(28);
    expect(frozenA.exposure).toBeLessThanOrEqual(30);
    expect(frozenA.sweepCd).toBeGreaterThan(998); // 打开练习前扫描冷却已经开始倒数
    expect(frozenA.playTime).toBeGreaterThan(beforeOpen.playTime);

    // 练习中答对一题后关闭：回到探索，暴露值 / 猎手 / 飞船位置原样保留
    const letter = await currentPracticeLetter(page);
    await enterSymbols(page, [...MORSE_MAP[letter]]);
    await expect(page.locator('#practiceFeedback')).toContainText('✓ 正确！', { timeout: 3000 });
    await page.click('#btnClosePractice');
    await expect(page.locator('#practiceModal')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
    await expect(page.locator('#startOverlay')).toBeHidden();

    // 关闭后模拟恢复推进（扫描冷却从暂停时的读数继续倒数，航行时长继续累积）
    await expect
      .poll(() => page.evaluate(() => window.__game.state.hunter.sweepCd))
      .toBeLessThan(frozenA.sweepCd - 0.15);
    const resumed = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        shipX: s.ship.x,
        shipY: s.ship.y,
        hunterState: s.hunter.state,
        interceptCount: s.interceptCount,
        exposure: s.exposure,
        silentMode: s.silentMode,
        displayedExposure: document.getElementById('expVal').textContent,
      };
    });
    expect(resumed.hunterState).toBe('patrol');
    expect(resumed.interceptCount).toBe(0);
    expect(resumed.silentMode).toBe(false);
    // HUD 读数与内部暴露值一致（关闭后恢复自然衰减，但不应跌到 25 以下）
    expect(resumed.displayedExposure).toBe(`${Math.round(resumed.exposure)}%`);
    expect(Math.round(resumed.exposure)).toBeGreaterThanOrEqual(28);
    // 飞船没有因练习被挪动（关闭后最多只有极小的速度漂移）
    expect(Math.abs(resumed.shipX - beforeOpen.shipX)).toBeLessThan(5);
    expect(Math.abs(resumed.shipY - beforeOpen.shipY)).toBeLessThan(5);
    expect(resumed.exposure).toBeLessThanOrEqual(frozenA.exposure);
    expect(resumed.exposure).toBeGreaterThan(25);

    // 2) 从日志抽屉打开练习：抽屉自动收起；Esc 关闭回到探索
    await page.click('#btnDrawer');
    await expect(page.locator('#drawer')).toHaveClass(/open/);
    await expect(page.locator('#btnDrawerPractice')).toBeVisible();
    await page.click('#btnDrawerPractice');
    await expect(page.locator('#practiceModal')).toBeVisible();
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);
    expect(await page.evaluate(() => window.__game.state.gameState)).toBe('practice');
    await page.keyboard.press('Escape');
    await expect(page.locator('#practiceModal')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
    await expect(page.locator('#startOverlay')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('手机竖屏 390×844：练习卡片在视口内可滚动，HUD 按钮可打开，电键与点划按钮可触控', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await startGame(page);
    await expect(page.locator('#btnPracticeHud')).toBeVisible();
    await page.click('#btnPracticeHud');
    await expect(page.locator('#practiceModal')).toBeVisible();
    await expect(page.locator('#practiceTitle')).toBeVisible();
    const card = await page.evaluate(() => {
      const r = document.querySelector('.practice-card').getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, scrollable: r.height };
    });
    expect(card.top).toBeGreaterThanOrEqual(-0.5);
    expect(card.bottom).toBeLessThanOrEqual(844.5);
    expect(card.left).toBeGreaterThanOrEqual(-0.5);
    expect(card.right).toBeLessThanOrEqual(390.5);
    await expect(page.locator('#practiceKey')).toBeVisible();
    await expect(page.locator('#btnPracticeDot')).toBeVisible();
    await expect(page.locator('#btnPracticeDash')).toBeVisible();
    await expect(page.locator('#btnClosePractice')).toBeVisible();

    // 在手机视口用快捷点划按钮完成一题
    const letter = await currentPracticeLetter(page);
    await enterSymbols(page, [...MORSE_MAP[letter]]);
    await expect(page.locator('#practiceFeedback')).toContainText(`✓ 正确！${letter} =`, {
      timeout: 3000,
    });
    await page.click('#btnClosePractice');
    await expect(page.locator('#practiceModal')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');

    const scroll = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    expect(scroll.sw).toBeLessThanOrEqual(scroll.iw);
    expect(errors).toEqual([]);
  });
});

test.describe('本地存档、继续航行与偏好设置', () => {
  test('完成引导并跃迁到 M31 后刷新页面：继续上次航行恢复长期进度，飞船回到出生点、猎手与暴露值重置；重新启航清除存档', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await expect(page.locator('#btnContinue')).toBeHidden();

    // 真实流程积累进度：完成冥王星引导 → 回收模块 → 解锁并跃迁到 M31（到站时写入存档）
    await completeTutorial(page);
    await grantModule(page, 'chip');
    await grantModule(page, 'filter');
    await page.evaluate(() => {
      window.__game.state.m31Unlocked = true;
      window.__game.actions.refreshUI();
      window.__game.actions.warpToUniverse('m31');
    });
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('m31');
    await expect(page.locator('#warpOverlay')).not.toHaveClass(/active/, { timeout: 4000 });

    const saved = await readStored(page, SAVE_KEY);
    expect(saved).not.toBeNull();
    expect(saved.universe).toBe('m31');
    expect(saved.m31Unlocked).toBe(true);
    expect(saved.tutorialDone).toBe(true);
    expect(saved.cleared).toEqual(expect.arrayContaining(['pluto']));
    expect(saved.modules.sort()).toEqual(['chip', 'filter']);
    expect(saved.stats.warp).toBe(1);
    // 存档只包含长期进度：不保存飞船 / 猎手位置与暴露值
    expect(saved).not.toHaveProperty('ship');
    expect(saved).not.toHaveProperty('hunter');
    expect(saved).not.toHaveProperty('exposure');

    // 调整偏好设置（独立于存档保存）
    await page.click('#btnDrawer');
    await page.locator('#volumeRange').evaluate((el) => {
      el.value = '35';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#volumeVal')).toHaveText('35%');
    await page.click('#btnCloseDrawer');
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);
    await page.click('#btnMute');
    await expect(page.locator('#btnMute')).toHaveText('音效: 关');

    // 制造“危险瞬态”：贴近猎手出生点、高暴露且处于静默——继续游戏时都不应恢复
    await page.evaluate(() => {
      const s = window.__game.state;
      s.hunter.sweepCd = 999;
      s.hunter.sweeps = [];
      s.hunter.state = 'patrol';
      window.__game.actions.teleport(-700, -420);
      s.exposure = 72;
      s.silentMode = true;
      s.silentPowerDown = 0;
      s.silentCd = 0;
    });

    // 刷新页面：标题页出现「继续上次航行」
    await page.reload();
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#btnContinue')).toBeVisible();
    await expect(page.locator('#errorStatus')).toBeHidden();
    // 读档前设置已在启动时套用
    await expect(page.locator('#volumeVal')).toHaveText('35%');
    await expect(page.locator('#btnMute')).toHaveText('音效: 关');

    await page.click('#btnContinue');
    await expect(page.locator('#startOverlay')).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
    await expect(page.locator('#errorStatus')).toBeHidden();

    const restored = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        universe: s.universe,
        m31Unlocked: s.m31Unlocked,
        tutorialDone: s.tutorialDone,
        cleared: [...s.cleared],
        modules: [...s.modules].sort(),
        statsWarp: s.stats.warp,
        ship: { x: s.ship.x, y: s.ship.y, vx: s.ship.vx, vy: s.ship.vy },
        exposure: s.exposure,
        silentMode: s.silentMode,
        silentCd: s.silentCd,
        silentPowerDown: s.silentPowerDown,
        hunterActive: s.hunter.active,
        hunterState: s.hunter.state,
        hunterX: s.hunter.x,
        hunterY: s.hunter.y,
        hunterOrbitAngle: s.hunter.orbitAngle,
        hunterSweepCd: s.hunter.sweepCd,
        hunterSweeps: s.hunter.sweeps.length,
        settings: { ...s.settings },
        toast: document.querySelector('#toast .inner').textContent,
      };
    });
    expect(restored.universe).toBe('m31');
    expect(restored.m31Unlocked).toBe(true);
    expect(restored.tutorialDone).toBe(true);
    expect(restored.cleared).toEqual(expect.arrayContaining(['pluto']));
    expect(restored.modules).toEqual(['chip', 'filter']);
    expect(restored.statsWarp).toBe(1);
    // 飞船回到 M31 出生点，暴露 / 静默瞬态清零
    expect(restored.ship).toEqual({ x: 0, y: 1120, vx: 0, vy: 0 });
    expect(restored.exposure).toBe(0);
    expect(restored.silentMode).toBe(false);
    expect(restored.silentCd).toBe(0);
    expect(restored.silentPowerDown).toBe(0);
    // 猎手回到 M31 出生点附近重新巡逻（初始巡逻角对准出生点方向）
    expect(restored.hunterActive).toBe(true);
    expect(restored.hunterState).toBe('patrol');
    expect(Math.hypot(restored.hunterX + 760, restored.hunterY + 480)).toBeLessThan(120);
    expect(Math.abs(restored.hunterOrbitAngle - Math.atan2(-480, -760))).toBeLessThan(0.2);
    expect(restored.hunterSweeps).toBe(0);
    expect(restored.hunterSweepCd).toBeGreaterThan(9.5);
    expect(restored.hunterSweepCd).toBeLessThanOrEqual(11);
    // 猎手与飞船的初始间距远大于最大有效目视半径（345）
    expect(Math.hypot(restored.hunterX - 0, restored.hunterY - 1120)).toBeGreaterThan(1400);
    // 偏好设置随读档保留
    expect(restored.settings).toMatchObject({ volume: 0.35, muted: true });
    // 界面同步
    await expect(page.locator('#hudMode')).toHaveText('第二章 · M31');
    await expect(page.locator('#hudProbe')).toHaveText('模块 2/5');
    await expect(page.locator('#modChip')).toHaveClass(/active/);
    await expect(page.locator('#modFilter')).toHaveClass(/active/);
    await expect(page.locator('#modPhase')).not.toHaveClass(/active/);
    await expect(page.locator('#expVal')).toHaveText('0%');
    await expect(page.locator('#btnSilent')).toBeEnabled();
    await expect(page.locator('#toast .inner')).toContainText('已读取本地存档');
    expect(restored.toast).toContain('已读取本地存档');

    // 探索中每 5 秒自动存档：新增长期进度会在 5 秒内写入 localStorage
    await page.evaluate(() => {
      const s = window.__game.state;
      s.cleared.add('mars');
      s.stats.sonar += 3;
    });
    await expect
      .poll(async () => (await readStored(page, SAVE_KEY))?.cleared ?? [], { timeout: 9000 })
      .toContain('mars');
    const autoSaved = await readStored(page, SAVE_KEY);
    expect(autoSaved?.cleared ?? []).toContain('mars');
    expect(autoSaved.stats.sonar).toBeGreaterThanOrEqual(3);

    // 重新启航：旧存档立刻被清除，回到太阳系初始状态（偏好设置保留）
    await page.evaluate(() => window.__game.actions.restart());
    await expect.poll(() => page.evaluate(() => window.__game.state.universe)).toBe('solar');
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toBeNull();
    const afterRestart = await page.evaluate(() => {
      const s = window.__game.state;
      return {
        universe: s.universe,
        m31Unlocked: s.m31Unlocked,
        tutorialDone: s.tutorialDone,
        modules: s.modules.size,
        ship: { x: s.ship.x, y: s.ship.y },
        exposure: s.exposure,
        settings: { ...s.settings },
      };
    });
    expect(afterRestart).toEqual({
      universe: 'solar',
      m31Unlocked: false,
      tutorialDone: false,
      modules: 0,
      ship: { x: 0, y: 1720 },
      exposure: 0,
      settings: { volume: 0.35, muted: true },
    });

    // 刷新后旧进度不会以任何形式回来：页面隐藏时可能按设计补写了一份新存档，
    // 但它只能是「初始太阳系」进度（旧章节 / 模块 / 统计全部消失）。
    await page.reload();
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#volumeVal')).toHaveText('35%');
    await expect(page.locator('#btnMute')).toHaveText('音效: 关');
    const freshSave = await readStored(page, SAVE_KEY);
    if (freshSave) {
      expect(freshSave.universe).toBe('solar');
      expect(freshSave.m31Unlocked).toBe(false);
      expect(freshSave.tutorialDone).toBe(false);
      expect(freshSave.cleared).toEqual([]);
      expect(freshSave.modules).toEqual([]);
      expect(freshSave.stats.warp ?? 0).toBe(0);
      await expect(page.locator('#btnContinue')).toBeVisible();
      await page.click('#btnContinue');
      await expect(page.locator('#startOverlay')).toBeHidden();
      await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
      const fresh = await page.evaluate(() => {
        const s = window.__game.state;
        return {
          universe: s.universe,
          m31Unlocked: s.m31Unlocked,
          tutorialDone: s.tutorialDone,
          modules: s.modules.size,
          cleared: s.cleared.size,
          ship: { x: s.ship.x, y: s.ship.y },
          settings: { ...s.settings },
        };
      });
      expect(fresh).toEqual({
        universe: 'solar',
        m31Unlocked: false,
        tutorialDone: false,
        modules: 0,
        cleared: 0,
        ship: { x: 0, y: 1720 },
        settings: { volume: 0.35, muted: true },
      });
    } else {
      await expect(page.locator('#btnContinue')).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  test('损坏 / 版本不符的存档会被忽略：标题页不显示继续按钮，点击开始会写回干净进度', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await page.goto('/');
    await expect(page.locator('#startOverlay')).toBeVisible();

    // 版本不符的存档
    await page.evaluate((key) => {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 999, universe: 'solar', discovered: [], cleared: [] })
      );
    }, SAVE_KEY);
    await page.reload();
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#btnContinue')).toBeHidden();
    await expect(page.locator('#errorStatus')).toBeHidden();

    // 版本正确但缺字段的存档
    await page.evaluate((key) => {
      localStorage.setItem(key, JSON.stringify({ version: 1, universe: 'solar' }));
    }, SAVE_KEY);
    await page.reload();
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#btnContinue')).toBeHidden();
    await expect(page.locator('#errorStatus')).toBeHidden();

    // 非法 JSON 同样安全降级
    await page.evaluate((key) => localStorage.setItem(key, '{not-json'), SAVE_KEY);
    await page.reload();
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#btnContinue')).toBeHidden();
    await expect(page.locator('#errorStatus')).toBeHidden();

    await page.click('#btnStart');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
    // 新游戏从零开始，并清掉损坏存档
    expect(await page.evaluate(() => window.__game.state.tutorialDone)).toBe(false);
    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toBeNull();
    expect(errors).toEqual([]);
  });

  test('偏好设置（主音量滑条 + 静音开关）独立于存档持久化，刷新后自动套用', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await page.goto('/');
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#btnMute')).toHaveText('音效: 开');
    expect(await page.evaluate(() => ({ ...window.__game.state.settings }))).toEqual({
      volume: 0.8,
      muted: false,
    });

    await startGame(page);
    await page.click('#btnDrawer');
    await expect(page.locator('#drawer')).toHaveClass(/open/);
    await expect(page.locator('#drawerSettings')).toBeVisible();
    await expect(page.locator('#volumeRange')).toHaveValue('80');
    await expect(page.locator('#volumeVal')).toHaveText('80%');

    // 拖动主音量到 35%
    await page.locator('#volumeRange').evaluate((el) => {
      el.value = '35';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#volumeVal')).toHaveText('35%');
    await expect.poll(async () => (await readStored(page, SETTINGS_KEY))?.volume).toBeCloseTo(0.35, 5);
    expect(await page.evaluate(() => window.__game.state.settings.volume)).toBeCloseTo(0.35, 5);

    // 静音开关（在抽屉外右上角的小地图操作条上）
    await page.click('#btnCloseDrawer');
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);
    await page.click('#btnMute');
    await expect(page.locator('#btnMute')).toHaveText('音效: 关');
    await expect.poll(async () => (await readStored(page, SETTINGS_KEY))?.muted).toBe(true);
    expect(await page.evaluate(() => window.__game.state.settings.muted)).toBe(true);
    const stored = await readStored(page, SETTINGS_KEY);
    expect(stored).toEqual({ version: 1, muted: true, volume: 0.35 });

    // 标题页启动即套用（不需要读档）
    await page.reload();
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#volumeRange')).toHaveValue('35');
    await expect(page.locator('#volumeVal')).toHaveText('35%');
    await expect(page.locator('#btnMute')).toHaveText('音效: 关');
    expect(await page.evaluate(() => ({ ...window.__game.state.settings }))).toEqual({
      volume: 0.35,
      muted: true,
    });

    // 停留在标题页再刷新一次：设置仍然生效（菜单状态不会改动存档）
    const saveBeforeMenuReload = await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
    await page.reload();
    await expect(page.locator('#startOverlay')).toBeVisible();
    await expect(page.locator('#volumeVal')).toHaveText('35%');
    await expect(page.locator('#btnMute')).toHaveText('音效: 关');
    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY)).toBe(saveBeforeMenuReload);

    // 进入游戏后点静音按钮恢复音效并写回设置
    await page.click('#btnStart');
    await expect.poll(() => page.evaluate(() => window.__game.state.gameState)).toBe('explore');
    await expect(page.locator('#btnMute')).toHaveText('音效: 关');
    await page.click('#btnMute');
    await expect(page.locator('#btnMute')).toHaveText('音效: 开');
    await expect.poll(async () => (await readStored(page, SETTINGS_KEY))?.muted).toBe(false);
    expect(await readStored(page, SETTINGS_KEY)).toEqual({ version: 1, muted: false, volume: 0.35 });
    expect(await page.evaluate(() => window.__game.state.settings.muted)).toBe(false);
    await page.click('#btnDrawer');
    await expect(page.locator('#volumeVal')).toHaveText('35%');
    await expect(page.locator('#volumeRange')).toHaveValue('35');
    expect(errors).toEqual([]);
  });
});

test.describe('日志抽屉：航行统计与成就', () => {
  test('完成引导后抽屉展示航行统计与 10 项成就，已解锁项高亮并在后续进度中更新', async ({ page }) => {
    const errors = attachErrorCollector(page);
    await startGame(page);
    await completeTutorial(page);

    await page.click('#btnDrawer');
    await expect(page.locator('#drawer')).toHaveClass(/open/);
    await expect(page.locator('#drawer .drawer-extra-panel')).toHaveCount(2);
    await expect(page.locator('#drawerBody .ach-item')).toHaveCount(10);
    // 完成引导只解锁「初次聆听」
    await expect(page.locator('#drawerBody .ach-item.unlocked')).toHaveCount(1);
    await expect(page.locator('.ach-item[data-ach="first_signal"]')).toHaveClass(/unlocked/);
    await expect(page.locator('.ach-item[data-ach="first_signal"]')).toContainText('初次聆听');
    await expect(page.locator('.ach-item[data-ach="all_modules"]')).not.toHaveClass(/unlocked/);
    await expect(page.locator('.ach-item[data-ach="all_modules"]')).toContainText('满载而归');
    await expect(page.locator('.drawer-extra-panel .drawer-extra-meta').last()).toHaveText('1/10');

    // 航行统计（8 项）：冥王星引导完成后声纳 ≥1、破译 1/0、回复 1 次、未被截断、0 模块
    await expect(page.locator('.stats-grid .summary-item')).toHaveCount(8);
    await expect(page.locator('[data-stat="replies"] .summary-val')).toHaveText('1 次');
    await expect(page.locator('[data-stat="decode"] .summary-val')).toHaveText('1 / 0');
    await expect(page.locator('[data-stat="blind"] .summary-val')).toHaveText('0 次');
    await expect(page.locator('[data-stat="modules"] .summary-val')).toHaveText('0/5');
    await expect(page.locator('[data-stat="alert"] .summary-val')).toHaveText('Lv.0');
    await expect(page.locator('[data-stat="endings"]')).toHaveCount(0); // 抽屉统计不含结局列
    const sonarVal = await page.locator('[data-stat="sonar"] .summary-val').textContent();
    expect(Number.parseInt(sonarVal, 10)).toBeGreaterThanOrEqual(1);
    const timeVal = await page.locator('[data-stat="time"] .summary-val').textContent();
    expect(timeVal).toMatch(/秒|分/);
    await expect(page.locator('[data-stat="intercepts"] .summary-val')).toHaveText('0 次');

    // 回收 5 个模块 + 写入两种结局 → 对应成就解锁、统计刷新
    await page.click('#btnCloseDrawer');
    await page.evaluate(() => {
      const s = window.__game.state;
      for (const id of ['antenna', 'filter', 'chip', 'warp', 'phase']) s.modules.add(id);
      s.endings.add('HERE');
      s.endings.add('OFF');
      s.interceptCount = 4;
      window.__game.actions.refreshUI();
    });
    await page.click('#btnDrawer');
    await expect(page.locator('#drawerBody .ach-item.unlocked')).toHaveCount(6);
    for (const id of [
      'first_signal',
      'all_modules',
      'ending_here',
      'ending_off',
      'all_endings',
      'alert_max',
    ]) {
      await expect(page.locator(`.ach-item[data-ach="${id}"]`)).toHaveClass(/unlocked/);
    }
    await expect(page.locator('.drawer-extra-panel .drawer-extra-meta').last()).toHaveText('6/10');
    await expect(page.locator('[data-stat="modules"] .summary-val')).toHaveText('5/5');
    await expect(page.locator('[data-stat="alert"] .summary-val')).toHaveText('Lv.4');
    await page.click('#btnCloseDrawer');
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);
    expect(errors).toEqual([]);
  });
});

# 项目审查与验证记录（REVIEW）

本文档记录本轮重构的审查要点、相对原始单文件的有意改动、当前验证结果与后续可继续推进的事项。

## 1. 重构前后对照

| 维度            | 原版 `code_artifact_2.html`                | 重构后                                                             |
| --------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| 代码组织        | 单文件 2,786 行，HTML/CSS/JS 混在一起      | `index.html` + `src/` 下 30+ 个 ES 模块，按数据/规则/系统/界面分层 |
| 构建            | 无                                         | Vite 8（`npm run build` 产出 `dist/`，相对路径，可静态托管）       |
| 代码规范        | 无                                         | ESLint 10（flat config）+ Prettier 3 + `.editorconfig`             |
| 自动化测试      | 无                                         | Vitest 单元测试 56 条 + Playwright E2E 25 条                       |
| 章节扩展        | M31 / M51 逻辑复制粘贴，改数值要改多处     | `src/core/chapters.js` 配置化 + `rules.js` 集中数值                |
| 移动端 / 响应式 | 有基础媒体查询，但窄屏 HUD 与小地图重叠    | 补齐 `responsive.css`，6 种视口有布局断言                          |
| 可访问性        | 视口禁用缩放、输入框无标签、图鉴槽是 `div` | 允许缩放、`label` 关联、槽位改 `button`、对话框语义与 `aria-live`  |
| 可观测性        | 无                                         | 全局错误条 + E2E 全程收集 `console.error` / 未捕获异常 / 404       |

## 2. 相对原版的有意行为改动

重构以「行为对齐原版」为默认原则，以下是有意修正的原版缺陷或体验问题（均有测试或注释对应）：

1. **战争迷雾按星系独立缩放**：原版使用固定比例，进入 M31/M51 后迷雾与实际对象分布不匹配；现在每个星系的 fog 比例来自 `chapters.js`。
2. **破译倒计时句柄化**：`checkDecode` 的 260ms 切换定时器记录到 `state.decodeTimer`，在关闭面板、重新启航、跃迁时统一清理，避免隐藏面板里继续结算或弹出过期的发报阶段。
3. **发报分字定时器清理**：`txUp` 会先清除上一次的 `splitTimer`；`clearTx` 同时复位 `holdFill`，快速连按不会残留。
4. **跃迁 / 紧急跳跃中止进行中的交互**：`warpToUniverse`、`triggerEmergencyJump` 等会先取消莫尔斯播放、停止发报音、清除破译/分字定时器与 `activeObj`、`keyDown`、电键按压样式与待弹结局；原版在这些路径上可能留下仍在运行的定时器或面板状态。
5. **非法跃迁目标被忽略**：对未解锁或不存在星系的跃迁请求直接返回，不修改状态。
6. **窗口失焦释放输入**：`window.blur` 释放所有按键、摇杆与按住电键状态，避免切窗后飞船持续漂移或电键卡住。
7. **`startGame` 清空按键状态**：重新开始时不继承上一局按住的方向键。
8. **`restartGame` 完整复位并重建星空**：`resetGameState` 覆盖 `beltDiscovered`、`beaconTimer`、`interceptCount`、盲听、诱饵、猎手、定时器、`rafId` 等全部字段；重新启航后调用 `buildStarfield()` 重建 160/100/65 颗星，游戏循环正常续跑。
9. **HUD 写入去抖**：`updateWarpCapUi` 只有四舍五入后的百分比变化时才写 DOM；诱饵按钮倒计时文案去重，避免每帧重排。
10. **通信面板边界同步**：`syncCommPanelBounds` 按 HUD 与左下模块栏的实际高度设置面板上下边界，修复 1440×900 下面板与模块栏重叠 8px 的问题；窄屏（≤640px）`#hudLeft` 右侧预留 146px，修复 390×844 下 HUD 与小地图重叠 8px 的问题。
11. **可访问性**：移除 `user-scalable=no` / `maximum-scale`；手动输入框加 `label`；图鉴槽位改为 `<button>`；启动遮罩、档案卡、终章等弹窗带 `role="dialog"` / `aria-modal` / `aria-labelledby`；新增 toast 与提示的 `aria-live`。
12. **补全海报**：原版部分对象复用或缺失海报；现在 28 个观测对象各自一份唯一 SVG（单测断言）。
13. **收藏夹 / 档案卡按钮的 hover 样式**：修复 `.btn-cyan / .btn-amber / .btn-red` 的 hover 渐变被基础规则覆盖的问题。
14. **favicon**：新增 `public/favicon.svg`，消除开发与生产环境的 `/favicon.ico` 404 控制台报错。
15. **返回灯 / 结局自动填入条件**：`openReply` 中地球终章（`isEnding`）或没有树辅助时自动填入按钮隐藏，与原版逻辑一致并已加测试锁定。
16. **巡逻猎手近距目视侦测**：原版猎手在巡逻状态只靠 14 秒一次的扫描波锁定，即使与未静默的飞船同屏（甚至贴脸）也不会发现。现在巡逻猎手与飞船距离小于目视半径（`chapters.js` 的 `hunterSightRadius`：太阳系 460、M31 / M51 300 世界单位，太阳系出生点距巡逻轨道最近 540，不会一开局就被发现）且飞船未静默、不在掩护区、无诱饵干扰时，会立即进入追踪（与暴露值无关，暴露值 0 也会被发现）。同时把隐蔽规则统一为「静默或掩护区 = 屏蔽扫描波锁定 + 立即切断追踪（诱饵在场时猎手仍追诱饵）」，因此提示语「快静默或躲入掩护区」在静止状态下也真实有效；`Q` 静默键在破译 / 发报面板打开时也可用，避免通信中被猎手发现却无法第一时间隐蔽。

> 除以上条目外，数值、文案、对象数据、流程与原始文件保持一致。原始文件保留在 `game/code_artifact_2.html` 与 `game/legacy/code_artifact_2.html`（内容相同，SHA256 一致）。

## 3. 审查清单（本轮已核对）

- [x] 数据完整性：28 个对象 id 唯一、字段齐全、`posters` 一一对应、选项必然包含正确项（`tests/unit/data.test.js`）。
- [x] 规则数值：推进/超曲率/暴露值/衰减/锁定阈值/紧急跃迁半径与角度（`tests/unit/rules.test.js`）。
- [x] 状态生命周期：初始值 → 游玩污染 → 复位与初始值逐字段相等（`tests/unit/state.test.js`）。
- [x] 章节配置：三星系 HUD 文案、进度统计、标题标签（`tests/unit/chapters.test.js`）。
- [x] 摩尔斯：表完整性、编码往返、二叉树路径、启停时长（`tests/unit/morse.test.js`）。
- [x] 教学流程：手动输入、快捷填入、档案卡、图鉴、盲听金章、校准区内外、矮屏输入。
- [x] 正式探索：四个探测器模块的获取与效果、静默、诱饵、掩体、超曲率、穿梭门。
- [x] 猎手：近距目视侦测（暴露值 0）、静默 / 掩护切断追踪、扫描波、锁定、追踪、截断与紧急跃迁、掩体规避、诱饵引开、诱饵到期。
- [x] 终章：HERE / OFF 两个结局、档案卡衔接、弹窗内重新启航。
- [x] 跨星系：M31 解锁 → 跃迁 → 四个遗迹 → 返航 → M51 解锁 → 跃迁 → 返回；跃迁中止通信。
- [x] 布局：1440×900、1280×720、1024×768、900×600、390×844、900×480 无重叠、不溢出。
- [x] 可访问性：缩放、标签、按钮语义、对话框角色、`aria-live`、画布名称。
- [x] 重新启航：脏状态全量复位、浮层收起、循环继续。
- [x] 生产构建：无控制台报错/警告、无 404/失败请求、DEV 钩子不泄漏。
- [ ] 真实人工听音体验、不同声卡/浏览器音频兼容性（无法自动化，需手动验收）。
- [ ] Firefox / Safari 真机兼容性（当前只在本机 Chrome 自动化验证）。
- [ ] 长时间游玩（>30 分钟）与低端手机真机性能。

## 4. 验证记录

| 检查         | 命令                          | 结果                                                                                                 |
| ------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| 代码规范     | `npm run lint`                | 通过，0 error / 0 warning                                                                            |
| 格式         | `npm run format:check`        | 通过（`code_artifact_2.html` 与 `legacy/` 已加入 `.prettierignore`）                                 |
| 单元测试     | `npm run test`                | 5 个文件，56 条全部通过（约 1 秒）                                                                   |
| 生产构建     | `npm run build`               | 通过：39 modules，`dist/index.html` 14.54 kB，CSS 23.91 kB，JS 85.72 kB（sourcemap 243 kB）          |
| 端到端测试   | `npm run test:e2e`            | 7 个文件，25 条全部通过（约 1.6 分钟，Chrome stable，1440×900 基准）                                 |
| 生产构建冒烟 | `vite preview` + 临时脚本     | 真实菜单 → 教学扫描 → 破译 → 发报 → 档案卡 → 图鉴流程：`problems: []`，`window.__game === undefined` |
| 视觉对照     | 截图 `game-smoke/final/*.png` | 启动卡、破译、发报、档案卡、图鉴、终章后界面与原版基线风格一致，无错位                               |
| GitHub CI    | GitHub Actions `CI` 工作流    | 通过（Ubuntu + Node 24 + 预装 Chrome）：lint、format:check、56 条单测、build、25 条 E2E 全部通过     |

> 仓库已托管在 GitHub：<https://github.com/Clingers/deep-space-echo>（`main` 分支，`origin` 已配置，提交身份 `clingers <1632701648@qq.com>`）。`.gitattributes` 统一 LF 换行，避免 Windows 检出时 CRLF 影响 `format:check`。

**部署**：GitHub Pages（Pages 源为 GitHub Actions），线上地址 <https://clingers.github.io/deep-space-echo/>。工作流 `.github/workflows/deploy.yml` 在每次推送到 `main` 后执行 `npm ci && npm run build`，上传 `dist/` 并部署；`vite.config.js` 使用相对 `base: './'`，因此 `/deep-space-echo/` 子路径下资源与 favicon 均正常。线上冒烟（真实教学流程：菜单 → 扫描 → 破译 → 发报 → 档案卡）结果：HTTP 200，控制台与网络请求零错误，`window.__game` 为 `undefined`。

## 5. 已知限制

- **CI 的运行环境**：GitHub Actions 上 `ubuntu-latest` 预装 Chrome stable，E2E 直接使用 `channel: 'chrome'`；本地 Windows 需自备 Chrome。
- **音频只做了无报错与流程验证**：自动化环境不实际听取 WebAudio 输出；音高、节奏手感需人工确认。
- **只在 Chrome 验证**：Playwright 配置固定 `channel: 'chrome'`；未跑 Firefox / WebKit。
- **无存档**：刷新页面即从头开始（与原版一致），尚无 `localStorage` 进度保存。
- **章节仍含少量分支逻辑**：M31 / M51 的出生点、猎手初始位置与专属遗迹效果（如暗物质港湾清零暴露值）仍在 `warp.js` / `progression.js` 中按星系 id 分支，新增第四章时需按 README 的步骤补充。
- **`window.__game` 仅 DEV 可用**：E2E 依赖它直达深层状态；如果希望纯黑盒 E2E，可改用真实飞行与声纳，但单条用例耗时将显著增加。

## 6. 后续迭代建议

1. **存档与设置**：`localStorage` 保存图鉴、模块、已解锁章节、盲听/音效设置，并提供清档入口。
2. **配置驱动章节**：把出生点、猎手轨道、远程星系、特殊遗迹效果抽成 `UNIVERSES` 字段，消除 `warp.js` 的星系分支。
3. **内容扩展**：基于现有数据结构新增第四章或限时活动关卡；`data/index.js` 与 `chapters.js` 已为此预留。
4. **体验细节**：通信面板在 720 高度下加「折叠说明书 / 历史记录」；手机端摇杆与手柄支持；键位自定义。
5. **音频与可访问性**：为盲听模式增加视觉节拍指示；支持 `prefers-reduced-motion` 减少星点闪烁与脉冲动画。
6. **测试深化**：补充 Firefox 项目、Lighthouse 性能预算、以及针对 `render-world.js` 纯计算函数的截图回归。

# 深空回声：不要回答 · 多星系跃迁解锁版

一款「莫尔斯电码 × 黑暗森林」题材的浏览器太空探索游戏：在太阳系监听神秘信标，听音破译莫尔斯码并回电，同时控制信号暴露值、躲避暗影猎手，回收探测器模块，最终解开 M31（仙女座星系）与 M51（涡状星系）的跨星系遗迹，并在终章对地球做出选择。

项目已从单文件 HTML 重构为 **Vite + 原生 ES 模块** 的多文件前端工程，带有单元测试、Playwright 端到端测试、ESLint 与 Prettier 校验。

当前版本包含一轮 **P0 玩法平衡**（详见 [`REVIEW.md`](./REVIEW.md) 第 2 节）：盲听在打开信号时锁定整段会话（不能中途开启补领金章，盲听中猜错也会取消资格）、快捷破译 / 快捷填入 / 猜错都要付出暴露代价、手动发报不再逐键计费、解除静默后有 6 秒传感器冷却、猎手追踪提速并会随截断次数升级警戒，紧急跃迁还会清空曲率电容。

- **在线试玩（GitHub Pages）**：<https://clingers.github.io/deep-space-echo/>
- **源码仓库**：<https://github.com/Clingers/deep-space-echo>

推送到 `main` 后，GitHub Actions 会自动运行 CI（lint / 格式 / 单测 / 构建 / E2E）并把 `dist/` 部署到 GitHub Pages；也可以在 Actions 页手动触发 `Deploy to GitHub Pages`。

---

## 快速开始

环境要求：Node.js ≥ 22（开发时使用 v24），npm；端到端测试使用本机已安装的 Google Chrome。

```bash
npm install
npm run dev        # 启动开发服务器 http://127.0.0.1:5173
npm run build      # 产出 dist/（相对路径 base: './'，可直接静态托管）
npm run preview    # 预览构建产物 http://127.0.0.1:4173
```

## 常用命令

| 命令                   | 作用                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| `npm run dev`          | 开发服务器（热更新）                                                     |
| `npm run build`        | 生产构建到 `dist/`（含 sourcemap）                                       |
| `npm run preview`      | 预览 `dist/`                                                             |
| `npm run lint`         | ESLint 检查                                                              |
| `npm run lint:fix`     | ESLint 自动修复                                                          |
| `npm run format`       | Prettier 格式化                                                          |
| `npm run format:check` | 校验格式（CI 用）                                                        |
| `npm run test`         | Vitest 单元测试（62 条，约 1 秒）                                        |
| `npm run test:watch`   | 单元测试监听模式                                                         |
| `npm run test:e2e`     | Playwright 端到端测试（28 条，约 2 分钟；自动复用 4173 上的 dev server） |
| `npm run check`        | 依次执行 lint → format:check → test → build → test:e2e                   |

> Windows PowerShell 下建议用 `npm.cmd run <script>` 或直接 `node node_modules/...` 调用，避免执行策略拦截 `npm.ps1`。

## 操作方式

| 输入                      | 作用                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `W A S D` / 方向键        | 推进飞船；鼠标按住画布可拖拽摇杆移动                                                                                                                               |
| `空格`                    | 声纳扫描（探索中）；发报阶段按住敲击铜制电键                                                                                                                       |
| `Q`                       | 静默模式（不被猎手目视 / 扫描波发现、切断追踪、暴露值快速降温；机动与超曲率受限，并清除航点）。解除静默后进入 6 秒传感器冷却，期间无法再次静默                     |
| `E`                       | 抛射假信标诱饵（需回收卡西尼号滤波模块）                                                                                                                           |
| `G`                       | 在星际穿梭门附近打开锚点跃迁列表                                                                                                                                   |
| `Shift`（按住）           | 超曲率巡航（需曲率加速器模块，消耗曲率电容）                                                                                                                       |
| `Enter`                   | 确认手动输入的破译单词                                                                                                                                             |
| 鼠标左键 / 右键点击小地图 | 左键设置航点，右键标记                                                                                                                                             |
| 小地图下方「🎧 盲听」按钮 | 开关「下一条信号盲听锁定」：打开信号时整段会话锁定为盲听（无明文、无选项、无快捷破译 / 快捷填入 / 二叉树），只能在打开面板前开启，手动破译成功清零暴露并获黄金印章 |
| 通信面板内                | 选项仅作低难度兜底（正式探索中选错 +8 暴露）或手动输入；发报阶段可用铜制电键手动回复，或使用「快捷填入 · 辅助」（+8 暴露）；发送回音统一 +10 暴露                  |

## 目录结构

```
game/
├── index.html                 # 唯一 HTML 入口（只保留结构与 ARIA 语义）
├── public/favicon.svg         # 站点图标
├── src/
│   ├── main.js                # 启动入口：绑定事件、首帧渲染、全局错误提示、DEV 调试钩子
│   ├── game.js                # 游戏循环、星空生成、开始/重新启航、声纳触发
│   ├── core/                  # 纯逻辑与规则（不碰 DOM、可单测）
│   │   ├── rules.js           # 速度、暴露值、冷却、小队/掩体判定等全部数值规则
│   │   ├── chapters.js        # 三个星系（solar / m31 / m51）的 HUD 文案与进度口径
│   │   ├── morse.js           # 摩尔斯表、编码/解码、二叉树、音频时长
│   │   ├── state.js           # createInitialState / resetGameState（唯一状态树）
│   │   ├── store.js           # 单例可变 store（全项目共享同一 state 引用）
│   │   └── geometry.js        # 角度/距离小工具
│   ├── data/                  # 纯数据（全部冻结，测试保证 28 个对象海报唯一）
│   │   ├── bodies.js          # 太阳系 10 大天体（含冥王星）
│   │   ├── probes.js          # 4 个深空探测器 + 4 个可回收模块定义
│   │   ├── galaxies.js        # 6 个可破译的河外星系（含 M31 / M51 解锁卡）
│   │   ├── m31.js / m51.js    # 第二、三章各 4 个遗迹对象
│   │   ├── warp-gates.js      # 4 个星际穿梭门锚点
│   │   ├── archive-meta.js    # 档案卡编号、标题、结局文案
│   │   └── posters.js         # 每个对象的 SVG 海报（数据驱动）
│   ├── systems/               # 每帧更新与玩法系统
│   │   ├── update.js          # 移动/超曲率/镜头、环境掩体、穿梭门接近、声纳波命中
│   │   ├── hunter.js          # 暗影猎手：巡逻、近距目视侦测、扫描波、追踪、截断、诱饵
│   │   ├── warp.js            # 跨星系跃迁、到站处理、穿梭门弹窗与执行
│   │   ├── progression.js     # 教学结束/退出、紧急跃迁、回电成功后的进度结算
│   │   ├── input.js           # 键盘/鼠标/触摸摇杆/小地图/按钮事件绑定
│   │   ├── audio.js           # WebAudio 提示音与莫尔斯/电键音效
│   │   ├── fog.js             # 战争迷雾（每星系独立比例）
│   │   ├── render-world.js    # 主画布渲染（星空、轨道、天体、飞船、猎手、特效）
│   │   └── render-minimap.js  # 小地图渲染
│   ├── ui/                    # DOM 面板与反馈
│   │   ├── comm.js            # 通信面板：破译、二叉树、发报、倒计时
│   │   ├── morse-playback.js  # 波形示波器与音频播放
│   │   ├── archive.js         # 档案卡与终章结局弹窗
│   │   ├── hud.js             # HUD、暴露值条、警告条、通信面板边界同步
│   │   ├── feedback.js        # toast / 日志 / 报错状态
│   │   ├── joystick.js / scope.js / dom.js
│   └── styles/                # 样式按职责拆分，index.css 统一按顺序 @import
│       ├── base.css / hud.css / comm.css / overlays.css / responsive.css
├── tests/
│   ├── unit/                  # Vitest：data / morse / rules / state / chapters
│   └── e2e/                   # Playwright：tutorial / exploration / hunter / endings / chapters / layout / restart
├── legacy/code_artifact_2.html # 重构前的原始单文件副本（只读对照，不参与构建与校验）
├── code_artifact_2.html        # 原始单文件（保留不动）
└── dist/                       # 构建产物（已 gitignore）
```

## 架构要点

- **数据 / 规则 / 系统 / 界面四层分离**：`data` 只放冻结的数据；`core` 是不触碰 DOM 的纯函数；`systems` 负责状态推进与 canvas 渲染；`ui` 负责 DOM 面板。新增一个天体、一个章节或一个新模块，大部分时候只需改 `src/data` 和 `src/core/chapters.js`。
- **单一可变状态树**：`src/core/store.js` 导出唯一的 `state`，所有模块读写同一引用；`resetGameState(state)` 原地复位全部字段（重新启航不会留下旧状态的引用）。
- **章节配置化**：`src/core/chapters.js` 集中描述 `solar / m31 / m51` 三个星系的 HUD 标题、配色标签、进度口径（`已揭晓 x/10`、`M31遗迹 x/4` 等）与目标语，不再为每个星系复制一套逻辑。
- **数值集中在 `src/core/rules.js`**：推进速度、暴露值增减、噪声衰减、猎手锁定阈值与目视 / 隐蔽判定、模块修正等都在这里，单元测试直接覆盖；各星系的猎手巡逻半径与目视半径在 `src/core/chapters.js` 的 `UNIVERSES` 中配置。P0 新增的 `EXPOSURE_DECAY_*`、`DECODE_FAIL_EXPOSURE`、`DECODE_ASSIST_EXPOSURE`、`TX_AUTOFILL_EXPOSURE`、`SILENT_COOLDOWN`、`HUNTER_ALERT_*` 以及 `getHunterAlertLevel / getHunterSweepInterval / getHunterHuntSpeed` 也统一放在这里。
- **教程与正式探索的差异**：教学阶段固定豁免暴露惩罚，并始终显示二叉树与快捷填入；正式探索默认锁定辅助，需要回收「机遇号」获得自动解码芯片后才恢复辅助按钮，并且任何阶段只要当前信号是盲听锁定，就一律隐藏快捷破译 / 快捷填入 / 二叉树。
- **盲听、辅助与代价**：`openComm` 把 `state.blindMode` 锁定为本次会话的 `state.sessionBlind`；盲听猜错会把信号 id 写入 `state.blindFailed`（本局不再授予金章）。快捷破译（+10 暴露）、快捷填入回复（首次 +8 暴露）与猜错（+8 暴露）通过 `addExposure` 结算，因此自动享受掩护减半与教学阶段豁免；手动敲击电键不再逐键计费，只在「发送回音」统一 +10。静默切换由 `state.silentCd` 管冷却，截断 / 盲听奖励等强制静默可绕过冷却。
- **猎手警戒**：`interceptCount` 同时就是警戒等级（0–4，`getHunterAlertLevel`）。每次紧急跃迁后警戒 +1：追踪速度 280 + 10×等级（仍低于加速巡航终端速度约 451），扫描间隔 14 − 1.2×等级（下限 9 秒），HUD 显示 `警戒Lv.n`，截断提示与日志会写明代价（曲率电容清空、当前警戒等级）。
- **DEV 调试钩子**：仅在 `npm run dev` 下暴露 `window.__game`（`state` 与 `actions.*`），生产构建中为 `undefined`。端到端测试的深水区用例（直接打开某个目标、瞬移到坐标、发放模块）依赖它，生产代码不受影响。

## 如何新增内容

### 新增一个天体 / 探测器 / 星系对象

1. 在对应数据文件（如 `src/data/bodies.js`）追加对象，字段参考同文件已有项：
   - 必需：`id, order, name, label, orbit, angle, speed, radius, color, freq, wpm, rx, rxAccepted, txAccepted, txDisplay, choices, story, trivia, masked`
   - 探测器额外需要 `codeLabel`（`UNKNOWN-*` / `WARP-*`）与可选的 `module`；星系卡片需要 `galaxyKey`、`isGalaxy: true` 等字段。
2. 在 `src/data/archive-meta.js` 补充 `ARCHIVE-XX` 编号 / 标题文案。
3. 在 `src/data/posters.js` 为 `id` 增加一张海报 SVG。
4. 如属于太阳系可发现目标，无需改 `src/data/index.js`（`SOLAR_TARGETS = BODIES + PROBES + GALAXIES` 自动包含）；如属于新章节，则加入 `ALL_OBJECTS` 并在 `chapters.js` 注册。
5. 运行 `npm run test`：`tests/unit/data.test.js` 会检查字段完整性、海报唯一性与选项合法性。

### 新增一个章节（星系）

1. 新建 `src/data/mX.js` 描述该星系的遗迹对象。
2. 在 `src/core/chapters.js` 的 `UNIVERSES` 中增加一项（HUD 文案、标签色、进度字段名、目标语、远程星系 ID）。
3. 在 `src/systems/warp.js` 的 `warpToUniverse` 中处理出生点与猎手位置（参考 `m31` / `m51` 分支）。
4. 在 `src/data/galaxies.js` 的对应星系卡片上设置解锁标记（参考 `m31` / `m51`）。
5. 在档案卡模板（`src/ui/archive.js`）和章节跳转按钮里挂上入口。

## 测试说明

- **单元测试**（`tests/unit`）运行在 Node 环境，不需要浏览器：数据不变量、摩尔斯编码与二叉树、规则数值、状态创建/复位、章节与进度口径。
- **端到端测试**（`tests/e2e`）通过 Playwright 驱动本机 Chrome（`channel: 'chrome'`），每个用例都挂载错误收集器，断言全程没有 `console.error`、未捕获异常或资源 404。覆盖：
  - `tutorial.spec.js`：教学主流程（手动输入 + 快捷填入 + 档案卡 + 图鉴）、盲听锁定与手动破译金章、盲听猜错扣暴露并取消金章资格、开面板后再切盲听只影响下一条信号、校准区内扫描其他目标、离开校准区、矮屏（900×480）按键流程。
  - `exploration.spec.js`：探测器模块回收（芯片 / 天线 / 滤波 / 曲率）、声纳半径与暴露值、静默清航点与解除后的 6 秒冷却、诱饵冷却、小行星带与木星磁暴掩体、快捷破译 / 快捷填入 / 猜错的暴露代价与「辅助」标注、超曲率巡航、太阳系穿梭门。
  - `hunter.spec.js`：周期扫描波、暴露值锁定与追踪、被截断后的紧急跃迁（曲率电容清空、强制静默绕过冷却、警戒 Lv.1 与 12.8 秒扫描间隔）、警戒升级上限 Lv.4 与 HUD 显示、追踪中 1.2×目视半径实时跟踪、掩体规避、诱饵引开猎手、巡逻猎手目视侦测与静默 / 掩护切断追踪、静默冷却拦截。
  - `endings.spec.js`：地球终章 HERE / OFF 两个结局与档案卡衔接、终章弹窗内重新启航。
  - `chapters.spec.js`：M31 与 M51 的解锁、跃迁、遗迹清理、返航信标、返回太阳系、章节独立进度、跃迁中止通信。
  - `layout.spec.js`：1440×900 / 1280×720 / 1024×768 / 900×600 / 390×844 / 900×480 下的面板避让与不溢出、可访问性与语义标记。
  - `restart.spec.js`：脏状态下一键重新启航的完整复位（状态树、浮层、文案、按钮、星空与游戏循环）。
- **截图冒烟**：对生产构建（`npm run preview`）跑真实教学流程时，控制台没有 error / warning，也没有失败请求；`window.__game` 在生产构建中为 `undefined`。

## 与原始单文件的关系

`code_artifact_2.html` 与 `legacy/code_artifact_2.html` 是重构前的原版（内容一致），仅作为行为对照与回退基线保留，不参与构建、lint、格式化与测试。重构过程中修复的若干原版行为问题与取舍记录在 [`REVIEW.md`](./REVIEW.md)。

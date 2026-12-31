# 深空回声：不要回答 · 多星系跃迁解锁版

一款「莫尔斯电码 × 黑暗森林」题材的浏览器太空探索游戏：在太阳系监听神秘信标，听音破译莫尔斯码并回电，同时控制信号暴露值、躲避暗影猎手，回收探测器模块，最终解开 M31（仙女座星系）与 M51（涡状星系）的跨星系遗迹，并在终章对地球做出选择。

项目已从单文件 HTML 重构为 **Vite + 原生 ES 模块** 的多文件前端工程，带有单元测试、Playwright 端到端测试、ESLint 与 Prettier 校验。

当前版本在 **P0 玩法平衡**（详见 [`REVIEW.md`](./REVIEW.md) 第 2 节第 17–23 条）之上，完成了审查总表第 5–14 项、两项新人 / 体验修复（第 24–35 条）、防三选一猜测的最小版补丁（第 36 条）、地图尺度重调（第 37 条）、移动暴露速率下调（第 38 条）与小地图战术面板 / 航点自动停稳（第 39 条，后续计划 M1，见 [`PLAN.md`](./PLAN.md)）：

- **新人友好与容错**：标题页 / HUD / 日志抽屉均可打开 **莫尔斯练习模式**（认字母跟敲、听音辨字、自由敲击；分级字母表；不增加暴露、不惊动猎手、不写存档，练习期间模拟暂停）；紧急跃迁改为在圆周上挑选离猎手出生点最远的落点，并把猎手重置回出生点，不会再「每次重生都在猎手面前」。
- **静默的真实代价与移动端**：按 Q 静默需要 **1 秒断电**，断电期间仍会被目视 / 扫描波发现；解除静默后进入 6 秒传感器冷却（M51 潮汐谐振器可把断电缩到 0.4 秒、冷却缩到 3 秒）。通信面板内新增静默按钮与实时威胁信息（暴露值、猎手状态 / 距离 / 警戒等级），手机玩家不用退出面板也能隐蔽。
- **章节差异化与门槛**：M31 有「星晕 / 引力井」掩护区，M51 有「潮汐尘埃带 / 潮汐流」掩护区与第五模块「潮汐谐振器」；M51 需要先在 M31 建成跨星系返航信标，地球终章需要完成 M31「双核灯塔」与 M51「潮汐引力桥观测站」，终章弹窗展示航行总结。
- **长期进度**：`localStorage` 自动存档（每 5 秒及关键节点）、标题页「继续上次航行」、主音量滑条与静音开关（独立持久化）、日志抽屉中的航行统计与 10 项成就。
- **可读性与氛围**：未知目标改为脉冲信号光点，只在靠近时给出强 / 中 / 弱提示；音频加入氛围低鸣、不同目标的音色与页面切后台自动暂停；主画布补齐木星大红斑、冥王星心形、旋涡星系、金星云带、卫星与行星环，标签去重叠并支持 `prefers-reduced-motion`；金星浓密硫酸云在未携带滤波模块时持续干扰；海王星回复后猎手立刻提前上线；猎手目视半径随暴露值缩放，并新增警戒圈 / 近距警告 / 小地图提示。
- **探索尺度与速度重调**：飞船推进 / 加速 / 超曲率推力 240 / 440 / 1020（终端约 187 / 342 / 793），太阳系横穿约 31 / 17 / 7.3 秒；猎手追踪 230/s（每级警戒 +10，上限 270 仍慢于加速）、巡逻 0.12 rad/s（约 52 秒一圈）；声纳半径 420（监听天线 560），太阳系可活动面积覆盖由约 1.4% 提升到约 2.1%（天线约 3.7%）；未知信号提示 400 / 800 / 1300，已发现标签半径 680；曲率电容满槽约 2.8 秒（单次满槽飞不出太阳系半径）、回充约 4.5 秒，作为需要规划的资源保留；移动暴露速率随减速同步下调为 3.5 / 10.5 / 18 %/s（约 −22% / −25% / −18%），每 1000 单位暴露约 18.8 / 30.7 / 22.7，回到减速前水平，满槽超曲率约 +50 暴露（旧版约 61）。
- **小地图战术面板与航点自动停稳（第 39 条 / M1）**：小地图分层绘制轨道淡线、掩体区域（小行星带 540–620 / M31 暗物质晕 / M51 潮汐尘埃带）、迷雾、按类型区分的已发现目标（天体圆点、探测器菱形、星系椭圆、穿梭门方块，已破译绿色）、木星磁暴 / 水星耀斑周期进度环、猎手扫描波环、猎手位置、当前视口框、航点连线与飞船。点击小地图 8px 内已发现目标会把航点吸附到该目标并跟随其轨道，空白处仍为自由航点；正式探索有航点时 HUD 显示方位箭头、AU 距离与 ETA（按巡航终端速度约 186.5 估算）。距航点 90 单位起自动速度匹配制动，进入 24 单位（吸附目标 40 单位）且速度 ≤25 时清除航点并停稳；手动方向键 / 摇杆 / 静默仍立即取消航点。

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
| `npm run test`         | Vitest 单元测试（109 条，约 1 秒）                                       |
| `npm run test:watch`   | 单元测试监听模式                                                         |
| `npm run test:e2e`     | Playwright 端到端测试（42 条，约 6 分钟；自动复用 4173 上的 dev server） |
| `npm run check`        | 依次执行 lint → format:check → test → build → test:e2e                   |

> Windows PowerShell 下建议用 `npm.cmd run <script>` 或直接 `node node_modules/...` 调用，避免执行策略拦截 `npm.ps1`。

## 操作方式

| 输入                       | 作用                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `W A S D` / 方向键         | 推进飞船；鼠标按住画布可拖拽摇杆移动                                                                                                                                                                                                                                                                                                                                                                  |
| `空格`                     | 声纳扫描（探索中）；发报阶段按住敲击铜制电键                                                                                                                                                                                                                                                                                                                                                          |
| `Q`                        | 静默模式：按下后先经过 1 秒断电（`#btnSilent` 显示「断电」），断电期间仍可能被目视 / 扫描波发现；断电完成后不被猎手目视 / 扫描波发现、切断追踪、暴露值快速降温（机动与超曲率受限，并清除航点）。解除静默后进入 6 秒传感器冷却（回收 M51「潮汐谐振器」后为 0.4 秒 / 3 秒）；截断与盲听奖励的强制静默立即生效                                                                                           |
| `E`                        | 抛射假信标诱饵（需回收卡西尼号滤波模块）                                                                                                                                                                                                                                                                                                                                                              |
| `G`                        | 在星际穿梭门附近打开锚点跃迁列表                                                                                                                                                                                                                                                                                                                                                                      |
| `Shift`（按住）            | 超曲率巡航（需曲率加速器模块，消耗曲率电容）                                                                                                                                                                                                                                                                                                                                                          |
| `Enter`                    | 确认手动输入的破译单词                                                                                                                                                                                                                                                                                                                                                                                |
| 鼠标左键 / 右键点击小地图  | 左键设置航点：点到已发现目标 8px 内会吸附该目标并跟随其轨道，空白处为自由航点；距航点 90 单位开始制动，24 单位（吸附目标 40 单位）且速度 ≤25 时自动清除并停稳；右键标记（长按 420ms 也可标记）                                                                                                                                                                                                        |
| 小地图下方「🎧 盲听」按钮  | 开关「下一条信号盲听锁定」：打开信号时整段会话锁定为盲听（无明文、无选项、无快捷破译 / 快捷填入 / 二叉树），只能在打开面板前开启，手动破译成功清零暴露并获黄金印章                                                                                                                                                                                                                                    |
| 通信面板内                 | 选项仅作低难度兜底（正式探索中听完一遍后才可作答；选项每次打乱；第 1 次猜错 +12 并锁选项，第 2 次起 +20 并触发信号干扰，须完整重播一遍；盲听与新手保护期第一次猜错 +8）或手动输入；发报阶段可用铜制电键手动回复，或使用「快捷填入 · 辅助」（按词长计费：4 + 3 × 词长，即 7/10/13/16 暴露）；发送回音统一 +10 暴露；面板右上角有「☾ 静默」按钮与实时威胁信息（暴露值 / 猎手追踪倒计时 / 巡逻扫描冷却） |
| 标题页 / 小地图 / 日志抽屉 | 「🎧 练习模式」：零风险莫尔斯练习舱（认字母跟敲 / 听音辨字 / 自由敲击；入门 6 字母 / 常用 12 字母 / 完整 26 字母）。短按 <210ms 为点、长按 ≥210ms 为划，松开 0.9 秒自动判定；`Esc` 或「返回」退出，回到进入前的菜单 / 探索状态                                                                                                                                                                        |
| 日志抽屉                   | 主音量滑条（默认 80%）与静音开关（小地图下方「音效」按钮）；「航行统计」与「成就」面板；图鉴与模块收藏；标题页有存档时显示「继续上次航行 · 读取本地存档」                                                                                                                                                                                                                                             |

## 目录结构

```
game/
├── index.html                 # 唯一 HTML 入口（只保留结构与 ARIA 语义）
├── public/favicon.svg         # 站点图标
├── src/
│   ├── main.js                # 启动入口：绑定事件、首帧渲染、全局错误提示、设置 / 可见性音频、DEV 调试钩子
│   ├── game.js                # 游戏循环、星空生成、开始 / 继续 / 重新启航、声纳触发
│   ├── core/                  # 纯逻辑与规则（不碰 DOM、可单测）
│   │   ├── rules.js           # 速度、暴露值、冷却、静默断电、掩护、猎手侦测 / 警戒、章节门槛等数值与纯函数
│   │   ├── chapters.js        # 三个星系（solar / m31 / m51）的出生点、猎手、掩护区与 HUD 文案
│   │   ├── morse.js           # 摩尔斯表、编码/解码、二叉树、音频时长
│   │   ├── state.js           # createInitialState / resetGameState（唯一状态树）
│   │   ├── store.js           # 单例可变 store（全项目共享同一 state 引用）
│   │   ├── geometry.js        # 角度/距离小工具
│   │   ├── nav.js             # 探索导航纯函数：小地图视口 / 目标吸附 / 航点 ETA / 自动制动 / 掩体周期
│   │   ├── save.js            # localStorage 存档与偏好设置：序列化 / 校验 / 读档恢复
│   │   ├── achievements.js    # 10 项成就定义与判定（纯函数）
│   │   ├── summary.js         # 终章航行总结与抽屉航行统计（纯数据）
│   │   └── practice.js        # 练习模式纯逻辑：分级字母表、出题、点划判定、自由解码
│   ├── data/                  # 纯数据（全部冻结，测试保证 28 个对象海报唯一）
│   │   ├── bodies.js          # 太阳系 10 大天体（含冥王星）与视觉特征（大红斑 / 心形 / 云带等）
│   │   ├── probes.js          # 4 个深空探测器 + 5 个可回收模块定义（第 5 个「潮汐谐振器」由 M51 观测站发放）
│   │   ├── galaxies.js        # 6 个可破译的河外星系（含 M31 / M51 解锁卡）
│   │   ├── m31.js / m51.js    # 第二、三章各 4 个遗迹对象（M51 观测站发放第五模块「潮汐谐振器」）
│   │   ├── warp-gates.js      # 4 个星际穿梭门锚点
│   │   ├── archive-meta.js    # 档案卡编号、标题、结局文案
│   │   └── posters.js         # 每个对象的 SVG 海报（数据驱动）
│   ├── systems/               # 每帧更新与玩法系统
│   │   ├── update.js          # 移动/超曲率/镜头、环境掩体与星系掩护区、静默断电、练习暂停、自动存档、声纳波命中
│   │   ├── hunter.js          # 暗影猎手：巡逻、暴露缩放的目视侦测、扫描波、追踪、截断、诱饵、警戒圈
│   │   ├── warp.js            # 跨星系跃迁、到站处理（重置猎手 / 首次扫描间隔）、穿梭门弹窗与执行
│   │   ├── progression.js     # 教学结束/退出、紧急跃迁落点选择与重置、回电成功后的进度结算
│   │   ├── input.js           # 键盘 / 鼠标 / 触摸摇杆 / 小地图 / 按钮 / 练习舱 / 音量滑条事件绑定
│   │   ├── audio.js           # WebAudio 提示音、环境低鸣、目标音色、主音量 / 静音、后台暂停
│   │   ├── fog.js             # 战争迷雾（每星系独立比例）
│   │   ├── render-world.js    # 主画布渲染（星空、轨道、天体细节、飞船、猎手、信号光点、标签去重叠）
│   │   └── render-minimap.js  # 小地图战术面板渲染（轨道 / 掩体 / 目标类型 / 扫描波 / 视口框 / 航点 / 猎手）
│   ├── ui/                    # DOM 面板与反馈
│   │   ├── comm.js            # 通信面板：破译、二叉树、发报、倒计时、噪声警告、终章总结
│   │   ├── morse-playback.js  # 波形示波器与音频播放
│   │   ├── archive.js         # 档案卡、终章结局弹窗与日志抽屉（统计 / 成就 / 图鉴）
│   │   ├── hud.js             # HUD、暴露值条、警告条、静默按钮 / 通信威胁信息同步
│   │   ├── practice.js        # 练习模式界面：电键时长、自动判定、示范音、字母对照表
│   │   ├── feedback.js        # toast（含解锁动画）/ 日志 / 报错状态
│   │   ├── joystick.js / scope.js / dom.js
│   └── styles/                # 样式按职责拆分，index.css 统一按顺序 @import
│       ├── base.css / hud.css / comm.css / overlays.css / responsive.css（含 prefers-reduced-motion）
├── tests/
│   ├── unit/                  # Vitest：data / morse / rules / state / chapters / save / achievements / summary / practice / nav
│   └── e2e/                   # Playwright：tutorial / exploration / hunter / endings / chapters / layout / restart / progression / minimap
├── legacy/code_artifact_2.html # 重构前的原始单文件副本（只读对照，不参与构建与校验）
├── code_artifact_2.html        # 原始单文件（保留不动）
└── dist/                       # 构建产物（已 gitignore）
```

## 架构要点

- **数据 / 规则 / 系统 / 界面四层分离**：`data` 只放冻结的数据；`core` 是不触碰 DOM 的纯函数；`systems` 负责状态推进与 canvas 渲染；`ui` 负责 DOM 面板。新增一个天体、一个章节或一个新模块，大部分时候只需改 `src/data` 和 `src/core/chapters.js`。
- **单一可变状态树**：`src/core/store.js` 导出唯一的 `state`，所有模块读写同一引用；`resetGameState(state)` 原地复位全部字段（重新启航不会留下旧状态的引用）。
- **章节配置化**：`src/core/chapters.js` 集中描述 `solar / m31 / m51` 三个星系的 HUD 标题、配色标签、进度口径（`已揭晓 x/10`、`M31遗迹 x/4` 等）与目标语，不再为每个星系复制一套逻辑。
- **数值集中在 `src/core/rules.js`**：推进速度、暴露值增减、噪声衰减、猎手锁定阈值与目视 / 隐蔽判定、模块修正等都在这里，单元测试直接覆盖；各星系的出生点、紧急跃迁半径、猎手出生点 / 巡逻半径 / 目视半径、到站首次扫描冷却（`arrivalSweepCd`）与掩护区（`covers`）在 `src/core/chapters.js` 的 `UNIVERSES` 中配置。P0 新增的 `EXPOSURE_DECAY_*`、`DECODE_FAIL_EXPOSURE`、`DECODE_ASSIST_EXPOSURE`、`getAutofillExposure`（快捷填入按词长计费）、`SILENT_COOLDOWN`、`HUNTER_ALERT_*`，防猜测补丁新增的 `DECODE_FAIL_FIRST_EXPOSURE`（12）、`DECODE_FAIL_REPEAT_EXPOSURE`（20）、`DECODE_NEWCOMER_PROTECT_CLEARED`（3）与 `getDecodeFailExposure / getDecayRate / shuffleChoices`，以及本轮的 `SILENT_POWER_DOWN`（1.0s）、`PHASE_POWER_DOWN`（0.4s）、`PHASE_SILENT_COOLDOWN`（3s）、`MODULE_TOTAL`（5）、`HUNTER_SIGHT_EXPOSURE_MIN / MAX`（0.85–1.15）、`HUNTER_CAUTION_FACTOR`（1.3）、`LABEL_RADIUS`（680），地图尺度重调新增的 `SHIP_THRUST / SHIP_BOOST_THRUST / SHIP_HYPER_THRUST`（240 / 440 / 1020）、`SHIP_DAMP`（0.28）、`WARP_CAP_MAX / WARP_CAP_DRAIN / WARP_CAP_RECHARGE`（100 / 36 / 22）、`HUNTER_PATROL_ANGULAR_SPEED`（0.12）、`SONAR_RADIUS / SONAR_RADIUS_ANTENNA`（420 / 560）、`EXPOSURE_THRUST_RATE / EXPOSURE_BOOST_RATE / EXPOSURE_HYPER_RATE`（3.5 / 10.5 / 18，移动暴露），以及 `getHunterSightRadius / getSilentCooldown / getSilentPowerDown / isSilentHidden / chooseEmergencyJumpPoint / canUnlockM51 / canAccessEnding / getEndingPrerequisites / getSignalHint / isSignalNoisy / getTerminalSpeed` 等纯函数也统一放在这里。
- **探索导航（第 39 条 / M1）**：`src/core/nav.js` 提供不碰 DOM 的纯函数——`getMinimapViewportRect`（相机 / 缩放 / 窗口 → 裁剪后的小地图视口矩形）、`pickMinimapTarget`（8px 内最近已发现目标）、`getMinimapSnapCandidates`（候选只含已发现天体 / 探测器 / 星系 / 已知穿梭门 / 河外遗迹）、`getWaypointEta` / `formatEta`（按 `WAYPOINT_CRUISE_SPEED = getTerminalSpeed(SHIP_THRUST) ≈ 186.5`）、`getWaypointDrive`（90 单位外巡航、90 内速度匹配制动、24 / 吸附目标 40 且速度 ≤25 判定到站）、`getWaypointPosition`（吸附目标跟随轨道角）与 `getHazardCycle`（掩体周期相位）。`state.waypoint` 结构为 `{ x, y, targetId }`，吸附目标时每帧刷新坐标；到站清除航点并把速度归零，静默 / 手动输入 / 传送仍会立即清除航点。HUD 的 `#navIndicator` 在指引阶段指向冥王星，正式探索时改为显示航点方位、AU 距离与 ETA。
- **紧急跃迁落点与重生安全**：`chooseEmergencyJumpPoint(ship, hunterPos, radius)` 在固定候选方位角中挑选离猎手出生点最远的点（太阳系半径 1720，M31 / M51 半径 1180）；`triggerEmergencyJump` 与 `warpToUniverse` 到站时都会把猎手放回该星系自己的 `hunterSpawn`、把 `orbitAngle` 对准出生点方向并清空扫描波 / 追踪 / 警戒提示。太阳系初始出生点 (0,1720) 距猎手巡逻轨道最近 540 > 最大有效目视半径 529；河外星系出生点 (0,1120) 与猎手出生点 (-760,-480) 的最近间距 360 / 420 > 最大有效目视半径 345，所以开局与每次重生都留有安全缓冲。
- **练习模式**：`src/core/practice.js` 只负责出题与判定（`PRACTICE_MODES`、`PRACTICE_LEVELS`、`createPracticeSession / submitPracticeLetter`），`src/ui/practice.js` 负责按住时长（≥210ms 为划）、900ms 自动提交、示范音与对照表。练习期间 `state.gameState = 'practice'`，`update()` 在推进轨道后提前返回：飞船、猎手、暴露值、扫描冷却、航行时长全部冻结，不触发任何进度 / 猎手 / 存档逻辑；关闭后恢复到进入前的 `menu` 或 `explore`。
- **存档与偏好设置**：`src/core/save.js` 的 `SAVE_KEY = 'deep-space-echo:save:v1'` 只保存长期进度（章节解锁、已发现 / 已破译、盲听、模块、结局、成就、统计与日志），每 5 秒及回电 / 跃迁 / 页面隐藏时写入；读档时飞船回到当前星系出生点、猎手回到出生点、暴露值与静默瞬态清零，避免恢复到危险位置。`SETTINGS_KEY = 'deep-space-echo:settings:v1'` 独立保存 `{ muted, volume }`，启动时由 `applySettingsToAudio()` 套用；版本不符或缺字段的存档会被安全忽略。
- **章节门槛与终章**：`canUnlockM51` 要求先完成 M31 返航信标（`m31_solgate`），提前扫到 M51 只记录坐标并在建成后补发解锁；`canAccessEnding` 要求同时完成 `m31_core` 与 `m51_bridge`，`openComm` / `submitTx` 均有守卫；终章与日志抽屉的统计共用 `src/core/summary.js`，成就由 `src/core/achievements.js` 的 `evaluateAchievements` 在进度变化后判定并持久化。
- **星系差异、掩护区与噪声**：M31 的 `halo`（3 个星晕圆）与 `tidal`（M51 的 5 条潮汐尘埃带）在 `exposureMultiplier` 中提供 0.5× 暴露增速；`gravityWell` 牵引、`tidalStream` 潮汐流是各自的位移机制；金星在未装备 `filter` 时 `isSignalNoisy` 恒为真；海王星回复成功会在 `applyReplySuccess` 中提前激活猎手并缩短首次扫描延迟。
- **感知与猎手反馈**：有效目视半径 `getHunterSightRadius(state, base)` = 基础半径 × (0.85 + 0.30 × 暴露值/100)，追踪实时目标范围为有效半径 × 1.2；猎手进入有效半径 × 1.3 时进入 `state.hunterCaution`，HUD 显示 `#hunterNearWarn`、画面叠加警戒暗角、小地图给出逼近提示；未知目标不再显示 `???` / `codeLabel` 文字，只画脉冲信号光点，靠近到 1300 / 800 / 400 内才分别显示弱 / 中 / 强提示，已发现目标的标签只在 680 范围内绘制并做贪心去重叠与视口裁剪。
- **音频与动效**：`AudioSys` 增加环境低鸣（`startAmbient`）、按目标类型区分的音色（`getSignalTimbre`）、环境电码音色（`ENV_MORSE_TIMBRE`）与主音量 / 静音控制；`visibilitychange` 切后台时暂停并保存、回前台恢复。`prefers-reduced-motion` 下跳过屏幕震动、粒子与星点闪烁等动效。
- **教程与正式探索的差异**：教学阶段固定豁免暴露惩罚，并始终显示二叉树与快捷填入；正式探索默认锁定辅助，需要回收「机遇号」获得自动解码芯片后才恢复辅助按钮，并且任何阶段只要当前信号是盲听锁定，就一律隐藏快捷破译 / 快捷填入 / 二叉树。
- **盲听、辅助与代价**：`openComm` 把 `state.blindMode` 锁定为本次会话的 `state.sessionBlind`；盲听猜错会把信号 id 写入 `state.blindFailed`（本局不再授予金章）。快捷破译（+18 暴露）、快捷填入回复（首次按词长计费 `4 + 3 × 词长`，即 7/10/13/16 暴露）与猜错（盲听 / 新手保护期第一次 +8；非盲听第一次 +12 并锁定选项，第二次起 +20 并触发信号干扰）通过 `addExposure` 结算，因此自动享受掩护减半与教学阶段豁免；手动敲击电键不再逐键计费，只在「发送回音」统一 +10。静默切换由 `state.silentCd` 管冷却，截断 / 盲听奖励等强制静默可绕过冷却。
- **防猜测绕过（最小版）**：正式探索中选项在每次 `openComm` 时用 `shuffleChoices` 洗牌（教学阶段保持原序）；`state.decodeSession` 记录本次会话的 `listened / attempts / choicesLocked / interference / wrongWords`，听完一遍广播前选项、手动输入与快捷破译全部禁用（教学阶段与已破译对象重访豁免），重播保留播完回调；猜错按次升级并写入 `state.decodeAttempts`（内存保留，关面板重开不清零，破译成功后清除，不写入存档），第二次起进入信号干扰态并从头重播，快捷破译仍可作为付费逃生口；听音期间 `getDecayRate` 让 `decode / reply` 面板内的闲置衰减为 0，但静默断电完成后的 9/s 衰减保留。
- **猎手与地图尺度**：猎手巡逻角速度 `HUNTER_PATROL_ANGULAR_SPEED = 0.12` rad/s（约 52.4 秒一圈；太阳系巡逻轨道线速度约 142，低于飞船普通巡航终端约 187）。`interceptCount` 同时就是警戒等级（0–4，`getHunterAlertLevel`）。每次紧急跃迁后警戒 +1：追踪速度 230 + 10×等级（上限 270，仍低于加速终端速度约 342），扫描间隔 14 − 1.2×等级（下限 9 秒），HUD 显示 `警戒Lv.n`，截断提示与日志会写明代价（曲率电容清空、当前警戒等级）。地图尺度见 `rules.js` 的 `SHIP_THRUST / SHIP_BOOST_THRUST / SHIP_HYPER_THRUST` 与 `SONAR_RADIUS / SONAR_RADIUS_ANTENNA`，移动暴露见 `EXPOSURE_THRUST_RATE / EXPOSURE_BOOST_RATE / EXPOSURE_HYPER_RATE`（3.5 / 10.5 / 18 %/s，每 1000 单位约 18.8 / 30.7 / 22.7，与减速前基本一致；闲置 2.5、静默 9、面板内 0 不变），对应测试在 `tests/unit/rules.test.js`。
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
2. 在 `src/core/chapters.js` 的 `UNIVERSES` 中增加一项（出生点 `spawn`、猎手出生点 `hunterSpawn` / 轨道 `hunterOrbit` / 目视半径 `hunterSightRadius`、紧急跃迁半径 `emergencyJumpRadius`、到站首次扫描冷却 `arrivalSweepCd`、HUD 文案、标签色、进度字段名、目标语、远程星系 ID，以及可选的 `mechanic` / `covers`）。
3. 在 `src/systems/warp.js` 的 `warpToUniverse` 与 `src/systems/progression.js` 的 `triggerEmergencyJump` 中确认猎手重置逻辑覆盖新星系（两者已统一读取 `hunterSpawn` 与 `orbitAngle`）；如新星系有专属位移机制，在 `update.js` 中按 `cfg.mechanic` 增加分支。
4. 在 `src/data/galaxies.js` 的对应星系卡片上设置解锁标记（参考 `m31` / `m51`），并在 `rules.js` 的 `applyReplySuccess` 中补充章节门槛（参考 `canUnlockM51`）。
5. 在档案卡模板（`src/ui/archive.js`）和章节跳转按钮里挂上入口。

## 测试说明

- **单元测试**（`tests/unit`，10 个文件 109 条）运行在 Node 环境，不需要浏览器：数据不变量、摩尔斯编码与二叉树、规则数值（含静默断电 / 暴露缩放目视半径 / 紧急跃迁落点 / 金星噪声 / 章节门槛 / 海王星预警 / 选项洗牌 / 猜错升级计费 / 快捷填入词长计费 / 面板内衰减 / 飞船与猎手速度关系 / 声纳覆盖与曲率电容 / 移动暴露速率与每 1000 单位暴露代价）、探索导航纯函数（小地图视口矩形与裁剪、8px 目标吸附、ETA 与格式化、自动导航巡航 / 制动 / 到站、掩体周期相位、吸附候选与目标航点位置）、状态创建 / 复位、章节配置（出生点、掩护区、到站扫描冷却）、存档序列化 / 校验 / 读档恢复与偏好设置、成就判定、航行总结与统计、练习模式出题 / 判定 / 自由解码。
- **端到端测试**（`tests/e2e`，9 个文件 42 条）通过 Playwright 驱动本机 Chrome（`channel: 'chrome'`），每个用例都挂载错误收集器，断言全程没有 `console.error`、未捕获异常或资源 404。覆盖：
  - `tutorial.spec.js`：教学主流程（手动输入 + 快捷填入 + 档案卡 + 图鉴）、盲听锁定与手动破译金章、盲听猜错扣暴露并取消金章资格、开面板后再切盲听只影响下一条信号、校准区内扫描其他目标、离开校准区、矮屏（900×480）按键流程。
  - `exploration.spec.js`：探测器模块回收（芯片 / 天线 / 滤波 / 曲率）、声纳半径与暴露值、静默清航点与解除后的 6 秒冷却、诱饵冷却、小行星带与木星磁暴掩体、快捷破译 +18 / 快捷填入按词长 / 新手保护期猜错 +8 的暴露代价与「辅助」标注、超曲率巡航、太阳系穿梭门；防猜测绕过（听完解锁 → 猜错锁选项 → 连错干扰重播 → 关面板重开不清零）；手机通信面板内直接静默与威胁信息；金星浓密硫酸云需要滤波模块、海王星回复后猎手提前上线。
  - `hunter.spec.js`：周期扫描波、暴露值锁定与追踪、被截断后的紧急跃迁（曲率电容清空、强制静默绕过冷却、警戒 Lv.1 与 12.8 秒扫描间隔）、警戒升级上限 Lv.4 与 HUD 显示、追踪中 1.2×有效目视半径实时跟踪、掩体规避、诱饵引开猎手、巡逻猎手目视侦测（含 1 秒断电期间仍会被发现）/ 静默 / 掩护切断追踪、静默冷却拦截；M31 / M51 内截断后的紧急跃迁落点与猎手重置（出生安全距离）。
  - `endings.spec.js`：地球终章 HERE / OFF 两个结局与档案卡衔接、终章弹窗内重新启航、终章前置守卫（需 M31 双核灯塔 + M51 潮汐引力桥观测站）、终章航行总结 10 项数据。
  - `chapters.spec.js`：M31 与 M51 的解锁、跃迁、遗迹清理、返航信标、返回太阳系、章节独立进度、跃迁中止通信；M51 需先在 M31 建立返航信标（提前扫描只记录坐标，建成后补发解锁）；潮汐谐振器与模块 2/5。
  - `layout.spec.js`：1440×900 / 1280×720 / 1024×768 / 900×600 / 390×844 / 900×480 下的面板避让与不溢出、可访问性与语义标记。
  - `restart.spec.js`：脏状态下一键重新启航的完整复位（状态树、浮层、文案、按钮、星空与游戏循环）。
  - `progression.spec.js`：练习模式（标题页 / HUD / 抽屉入口、手机 390×844 布局、模拟冻结、零风险不写存档、跟敲 / 听音 / 自由三种模式）；本地存档与「继续上次航行」（恢复长期进度、飞船回出生点、猎手 / 暴露 / 静默瞬态重置、5 秒自动存档、重新启航清档、损坏 / 版本不符存档被忽略）；主音量与静音设置持久化；日志抽屉航行统计与 10 项成就。
  - `minimap.spec.js`：点击小地图已发现目标吸附航点（`waypoint.targetId`）、toast 与 HUD 方位 / 距离 / ETA、自动飞行后清除航点并停稳在判定容差内；空白处自由航点不吸附目标、方向键与静默立即取消并隐藏航点导航。
- **截图冒烟**：对生产构建（`npm run preview`）跑真实教学流程时，控制台没有 error / warning，也没有失败请求；`window.__game` 在生产构建中为 `undefined`。

## 与原始单文件的关系

`code_artifact_2.html` 与 `legacy/code_artifact_2.html` 是重构前的原版（内容一致），仅作为行为对照与回退基线保留，不参与构建、lint、格式化与测试。重构过程中修复的若干原版行为问题与取舍记录在 [`REVIEW.md`](./REVIEW.md)。

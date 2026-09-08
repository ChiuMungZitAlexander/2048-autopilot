# 2048 Autopilot

[English](README.md) · **简体中文**

[play2048.co](https://play2048.co) 和 [2048.org](https://www.2048.org) 上的 2048 一键自动游玩工具。打开游戏，点一下，选好算法，它就自己玩下去。不用安装环境，也不用命令行。

![2048 Autopilot 在 play2048.co 上自动游玩](assets/demo.gif)

## 安装

打开 **[安装页](https://chiumungzitalexander.github.io/2048-autopilot/)**，二选一：

| | 书签工具 | 油猴脚本 |
| --- | --- | --- |
| 准备 | 把一个按钮拖到书签栏 | 需要先装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/) |
| 怎么打开面板 | 在游戏页面上点这个书签 | 打开游戏页面时自动出现 |
| 适合 | 先试试看 | 经常用 |

书签工具只能放在安装页上，因为 GitHub 会删掉 README 里的 `javascript:` 链接。
油猴脚本也可以直接点这里安装：[2048-autopilot.user.js](https://chiumungzitalexander.github.io/2048-autopilot/2048-autopilot.user.js)。

> **测试情况：** 书签工具已在桌面版 Chrome 上、在 play2048.co 和 2048.org 实测通过。油猴脚本**还没有**在 Tampermonkey 或 Violentmonkey 里实测过；如果用不了，请先用书签工具，并欢迎[提 issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues)。

## 使用

1. 打开 [play2048.co](https://play2048.co) 或 [2048.org](https://www.2048.org)。
2. 点书签。右下角会出现控制面板，**这时还不会开始走**。
3. 选好算法和速度，点**开始**。

| 按钮 | 作用 |
| --- | --- |
| **算法** | 用哪种 AI 选走法（见下文）。运行中也可以换，下一步就用新算法。 |
| **开始 / 暂停** | 开始或暂停。运行中再点一次书签也会暂停；暂停时点书签不会让它开始。 |
| **走一步** | 只用当前算法走一步，方便一步一步看它怎么选。在 play2048.co 上，打开面板后的第一次"走一步"是普通的一步（往左，走不动就换下一个方向），因为这个网站要走过一步才会给出棋盘。 |
| **快 / 中 / 慢** | 每步之间的间隔：不等待 / 120 毫秒 / 400 毫秒。 |
| **×** | 关掉面板并停止。想再用的话：书签工具再点一次书签，油猴脚本刷新页面。 |

- 面板上显示最大方块、分数和步数。一局结束时，会显示这局用的算法、最大方块、分数和步数，方便比较不同算法。
- 选过的算法和速度会记住（存在网站的本地存储里），下次打开还是它们。
- 打到 2048 时，它会自动点**继续游戏**（Keep going），接着冲更高的数。
- 不会使用任何道具（撤销、交换、删除），也不会替你开新游戏。
- 你自己走了一步也没关系，它会从新的棋盘接着算。

## 算法

| 算法 | 怎么选下一步 | 打到 2048（模拟） | 每步思考 |
| --- | --- | --- | --- |
| 固定规则（角落） | 能往下就往下，不行往左，再不行往右，实在不行才往上 | 20 局 0 局（最大方块 128–512） | 约 0 毫秒 |
| 蒙特卡洛（随机模拟） | 每个方向各随机玩到底 200 局，选平均得分最高的 | 10 局 8 局 | 约 4 毫秒 |
| Minimax（防最坏出块） | 往后推 2–4 轮，假设每个新块都出在最坏的位置 | 10 局 10 局 | 约 9 毫秒 |
| **Expectimax（标准）**，默认 | 往后推 3–4 轮，新块按 90% 出 2、10% 出 4 求平均 | 20 局 20 局 | 约 13 毫秒 |
| Expectimax（深搜） | 同上，最多推 6 轮 | 5 局 5 局 | 约 54 毫秒 |

Minimax 和两种 Expectimax 用同一个打分函数给推到的棋盘打分（空格、可合并、单调、数字大小；权重来自 [nneonneo/2048-ai](https://github.com/nneonneo/2048-ai)）。蒙特卡洛不用打分函数，比的是随机对局的游戏得分。
数据来自电脑上的模拟对局（`bun run sim --algo <名字>`，种子从 1 开始，打到 2048 就停），在一台笔记本上用 Node 计时。
标准 Expectimax 另外有 6 局一直玩到结束：4 局最大方块是 **16384**，2 局是 **8192**。
样本不多，实际结果会有波动。

在真实网站上，标准 Expectimax 用**快**速，在 2048.org 上约 13 秒打到 2048，自动点了继续游戏并接着玩。

## 原理

- **play2048.co** 把棋盘画在一个 Web Worker 里的 `<canvas>` 上，页面的 HTML 里看不到棋盘。所以它截取页面发给这个绘制线程的消息（每条消息里都有完整的棋盘），再通过派发 `keydown` 事件来按方向键。
- **2048.org** 用的是原版开源 2048，每走一步都会把棋盘存进 `localStorage`。它直接读这份存档，再发带有游戏要的按键码的 `keydown` 事件。

AI 用 64 位压缩棋盘和预先算好的行移动表，在单独的 Web Worker 里跑，页面不会卡；如果浏览器不让创建 Worker，就退回到页面里计算。

所有计算都在你的浏览器里完成，不发任何网络请求，也不收集任何数据。

## 常见问题

**点了书签，棋盘没动？**
这是故意的：点书签只打开面板。选好算法，点**开始**（或**走一步**）。

**一点书签就自动开始玩了，或者面板上没有版本号？**
这是旧版书签。书签工具保存的是拖进书签栏那天的代码，不会自动更新。面板标题旁会显示版本号（v0.2.1 起；v0.2.0 起不再自动开始）。删掉旧书签，从[安装页](https://chiumungzitalexander.github.io/2048-autopilot/)重新拖一次按钮。

**不动了，或者提示"页面没有反应"？**
多半是网站改了代码。和网站相关的代码都在 [`src/adapter/`](src/adapter/) 里，欢迎[提 issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues)。

**提示"读不到棋盘"？**
请确认游戏正在进行中（不是游戏结束画面，也没有弹窗挡着），然后点**开始**。

**在 2048.org 上，玩到一半打开面板，步数从 0 开始？**
2048.org 不保存步数，所以面板从打开的那一刻起自己数（开新游戏时清零）。

**能在别的 2048 网站或手机 App 上用吗？**
只支持桌面浏览器里的 `https://play2048.co` 和 `https://2048.org`。目前在 Chrome 上测试过，Firefox、Safari 和手机浏览器还没有测试。

**网站上的"最高分"会变吗？**
会。网站会像记录你自己玩的一样记录自动游玩的成绩，所以最高分会变成它打出来的分数。

## 开发

```bash
bun install
bun run test      # 单元测试（vitest）
bun run sim --games 20 --stop-at 2048                  # 模拟对局（expectimax）；另有 --seed、--max-depth
bun run sim --games 10 --stop-at 2048 --algo minimax   # 面板上的任意算法
bun run build     # 生成 dist/site/（安装页和油猴脚本）和 dist/bookmarklet.txt
bun run typecheck
```

| 路径 | 内容 |
| --- | --- |
| `src/ai/` | 棋盘、估值、expectimax 搜索、其他算法（`algorithms.ts`）、模拟器、Worker 入口。不依赖浏览器。 |
| `src/adapter/` | 每个网站一个文件（`play2048.ts`、`org2048.ts`）：读棋盘、按方向键。`types.ts` 是它们共用的接口。 |
| `src/controller.ts` | 游玩循环：思考、按键、等页面更新，然后重复；还有"走一步"和一局结束时的总结。 |
| `src/ui/panel.ts` | 右下角的面板（Shadow DOM）。 |
| `src/settings.ts` | 记住算法和速度。 |
| `src/main.ts` | 把以上部分接起来，供书签工具和油猴脚本使用。 |
| `site/index.html` | 安装页模板。 |

**发布安装页：** 在仓库的 *Settings → Pages* 里把 *Source* 设成 **GitHub Actions**。之后每次推送到 `main`，都会自动跑测试、构建并发布 `dist/site/`（[工作流](.github/workflows/pages.yml)）。仓库地址写在 `package.json` 的 `homepage` 和 `repository.url` 里。

**演示 GIF** 由 [`scripts/record-gif.mjs`](scripts/record-gif.mjs) 录制（`bun run build && node scripts/record-gif.mjs`）：用无界面的 Chrome 打开 play2048.co，运行构建好的书签工具，抓下每一帧，再用 ffmpeg 合成 15 帧/秒的 GIF。

## 致谢

估值函数沿用了 [nneonneo/2048-ai](https://github.com/nneonneo/2048-ai)（MIT 协议）的思路和权重，其许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 免责声明

本项目与 play2048.co、2048.org 及 Gabriele Cirulli 无关，仅供娱乐。

## 协议

[MIT](LICENSE)

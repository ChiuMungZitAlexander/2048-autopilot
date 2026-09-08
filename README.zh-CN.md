# 2048 Autopilot

[English](README.md) · **简体中文**

[play2048.co](https://play2048.co) 的一键自动游玩工具。打开游戏，点一下，它就自己玩下去。不用安装环境，也不用命令行。

![2048 Autopilot 在 play2048.co 上自动游玩](assets/demo.gif)

## 安装

打开 **[安装页](https://chiumungzitalexander.github.io/2048-autopilot/)**，二选一：

| | 书签工具 | 油猴脚本 |
| --- | --- | --- |
| 准备 | 把一个按钮拖到书签栏 | 需要先装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/) |
| 怎么启动 | 在 play2048.co 上点这个书签 | 点面板上的**开始** |
| 适合 | 先试试看 | 经常用 |

书签工具只能放在安装页上，因为 GitHub 会删掉 README 里的 `javascript:` 链接。
油猴脚本也可以直接点这里安装：[2048-autopilot.user.js](https://chiumungzitalexander.github.io/2048-autopilot/2048-autopilot.user.js)。

> **测试情况：** 书签工具已在桌面版 Chromium 内核浏览器上、在 play2048.co 实测通过。油猴脚本**还没有**在 Tampermonkey 或 Violentmonkey 里实测过；如果用不了，请先用书签工具，并欢迎[提 issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues)。

## 使用

1. 打开 [play2048.co](https://play2048.co)。
2. 点书签（会立刻开始），或者在油猴脚本的面板上点**开始**。
3. 右下角会出现一个面板，显示当前最大方块和步数。

| 按钮 | 作用 |
| --- | --- |
| **开始 / 暂停** | 开始或暂停。再点一次书签效果一样。 |
| **快 / 中 / 慢** | 每步之间的间隔：不等待 / 120 毫秒 / 400 毫秒。 |
| **×** | 关掉面板并停止。想再用的话：书签工具再点一次书签，油猴脚本刷新页面。 |

- 打到 2048 时，它会自动点**继续游戏**（Keep Going），接着冲更高的数。
- 游戏结束时会停下，并在面板上提示。
- 不会使用任何道具（撤销、交换、删除），也不会替你开新游戏。
- 运行中你自己走了一步也没关系，它会从新的棋盘接着算。

## 水平如何？

在电脑上模拟对局（`npm run sim`，默认搜索深度）：

- 20 局（种子 1–20）**全部**打到 2048，平均每步约 **13 毫秒**；
- 另外 6 局一直玩到结束：4 局最大方块是 **16384**，2 局是 **8192**。

在真实网站上跑了两局，都过了 2048，到 4096 时被手动暂停。
样本不多，实际结果会有波动。

## 原理

play2048.co 把棋盘画在一个 Web Worker 里的 `<canvas>` 上，页面的 HTML 里看不到棋盘。
所以它截取页面发给这个绘制线程的消息（每条消息里都有完整的棋盘），再通过派发 `keydown` 事件来按方向键，和真的按键盘一样。

走法由 **expectimax**（期望最大化）搜索给出：玩家选最好的方向，游戏随机放一个 2 或 4。棋盘压缩成 64 位，行移动结果预先算好。搜索在单独的 Web Worker 里跑，页面不会卡；如果浏览器不让创建 Worker，就退回到页面里计算。

所有计算都在你的浏览器里完成，不发任何网络请求，也不收集任何数据。

## 常见问题

**不动了，或者提示"页面没有反应"？**
多半是 play2048.co 改了代码。和网站相关的代码都在 [`src/adapter/play2048.ts`](src/adapter/play2048.ts) 里，欢迎[提 issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues)。

**提示"读不到棋盘"？**
请确认游戏正在进行中（不是游戏结束画面，也没有弹窗挡着），然后点**开始**。

**能在别的 2048 网站或手机 App 上用吗？**
不能。只支持桌面浏览器里的 `https://play2048.co`。目前在 Chromium 内核浏览器上测试过，Firefox、Safari 和手机浏览器还没有测试。

**网站上的"最高分"会变吗？**
会。网站会像记录你自己玩的一样记录自动游玩的成绩，所以最高分会变成它打出来的分数。

## 开发

```bash
npm install
npm test          # 单元测试（vitest）
npm run sim -- --games 20 --stop-at 2048   # 模拟对局；另有 --seed、--max-depth
npm run build     # 生成 dist/site/（安装页和油猴脚本）和 dist/bookmarklet.txt
npm run typecheck
```

| 路径 | 内容 |
| --- | --- |
| `src/ai/` | 棋盘、估值、expectimax 搜索、模拟器、Worker 入口。不依赖浏览器。 |
| `src/adapter/play2048.ts` | 在 play2048.co 上读棋盘、按方向键。 |
| `src/controller.ts` | 游玩循环：思考、按键、等页面更新，然后重复。 |
| `src/ui/panel.ts` | 右下角的面板（Shadow DOM）。 |
| `src/main.ts` | 把以上部分接起来，供书签工具和油猴脚本使用。 |
| `site/index.html` | 安装页模板。 |

**发布安装页：** 在仓库的 *Settings → Pages* 里把 *Source* 设成 **GitHub Actions**。之后每次推送到 `main`，都会自动跑测试、构建并发布 `dist/site/`（[工作流](.github/workflows/pages.yml)）。仓库地址写在 `package.json` 的 `homepage` 和 `repository.url` 里。

演示 GIF 的制作方法见 [scripts/record-gif.md](scripts/record-gif.md)。

## 致谢

估值函数沿用了 [nneonneo/2048-ai](https://github.com/nneonneo/2048-ai)（MIT 协议）的思路和权重，其许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 免责声明

本项目与 play2048.co 及 Gabriele Cirulli 无关，仅供娱乐。

## 协议

[MIT](LICENSE)

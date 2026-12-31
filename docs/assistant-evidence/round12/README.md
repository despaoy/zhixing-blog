# #12：编辑中的文字能否安全离开页面？

**旧版本 44b54924c74a9febf9788f1f538ee82815998717 的实测结论：能静默丢失。** 笔记和文章各测新建、编辑；每种状态分别直接离开和点保存后等锁，再分别刷新和关闭，共 16 格。全部没有原生确认框。新建页重开为空，已有记录只剩上次保存的原文。两个库的原始 JSON 均未改变，说明丢失的是表单输入，不是已存记录。见[原版逐项输出](baseline.log)。

## 怎么重现

仅用一次性 Chromium 浏览器资料、合成标题/正文和本机环回地址，不需要登录或访问真实笔记。基线运行时 Chrome Headless Shell 151.0.7922.34，Linux，Playwright 1.62.1（Node）。在已安装这个开发依赖的候选仓库下，例如：

```sh
ORIGINAL=$(mktemp -d)
git archive 44b54924c74a9febf9788f1f538ee82815998717 dist | tar -x -C "$ORIGINAL"
EXIT_BASELINE_DIST="$ORIGINAL/dist" CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round12/baseline.cjs
CHROMIUM_PATH=/path/to/chromium node --test --test-name-pattern='editor exit:' tests/app.test.browser.cjs
```

1. 两个库各预置一条不同的已存原文，打开指定的新建或编辑表单。点击输入框取得用户激活，修改标题和正文。
2. 排队组先让第二页持有**对应库**的 Web Lock，点保存；从第二页用 `navigator.locks.query()` 确认请求确实在等待，而不是仅检查“正在保存”字样。
3. 发起实际 Chromium 刷新或允许卸载处理程序运行的标签页关闭（不是直接销毁上下文），记录 browser dialog；刷新后检查编辑框，关闭后在同一隔离资料内重开同一地址。让持锁页解锁，等待锁屏障，再对比两个库的字节。

## 修复为什么分两步

- **先处理仍在等待的保存。** 只在页面真正离开（`pagehide`）时撤回为时过晚：用户尚未回答原生提示时，另一页就能释放锁。现在请求离开时立即作废当前未写入的尝试并解除表单禁用；支持时还取消 Web Lock 请求。延迟回调和 Promise 只能处理自己的那次提交。选择留下，文字仍可编辑，页面会明确要求**再点保存**；已写入的结果不会回滚。
- **再处理真正的离开。** 只有选择离开、真的收到离开事件，或主动点编辑器的「取消」才作废当前编辑。普通站内跳转仍沿用原有同一历史项的内存快照。两种编辑表单单独关掉浏览器表单历史回填：在未加这一项的版本，实际跨文档离开后按 Back，Chrome 会把已放弃的「未提交的标题」放回空白新笔记，见[反例](form-history-before.log)。这和站点主动恢复不是一回事。代码另外处理缓存文档唤醒；普通测试中的 Back 并不证明命中 BFCache。
- **提醒不是自动备份。** 未改、改回原值、已成功保存或明确取消不会因本功能而弹窗。无 Web Locks 时，文章拒写后的文字仍保护；笔记的单页提交不等于跨页持久化，已观察到另一页覆盖本页刚提交的版本时，提醒先保留编辑框/TXT。没有添加持久化未提交正文、上传、发布或改变任何数据格式。

## 候选覆盖与边界

[36 条新增真实浏览器回归](../../../tests/editor-exit.browser-cases.cjs)：原版同样的 16 格现在先选留下再发起离开，分别检查原控件/原文、能继续输入、最终只显示旧稿或空白、两个库字节均不变。排队格另在**原生对话框仍显示时让第二个真实标签页解锁**。4 格额外验证未改字段的排队保存：撤回后无异动、无弹窗。8 格验证确认跨文档离开再 Back；其余 8 条覆盖清洁/撤销修改、明确取消、成功保存、留页后手动再提交，以及无锁拒写/提交和 TXT。另有原有全站回归；同一场景的独立复测不重复计入全套。

- 刷新使用实际浏览器 reload，关闭使用 Playwright `close({runBeforeUnload:true})`，验证收到真正的 `beforeunload` 对话框并操作其按钮。非提示组也先取得用户激活，再验证对话框数为零。没有用 JS 派发的 `beforeunload` 事件证明弹窗，也没有将强制 `context.close()` 当作用户关闭。
- “无锁”是在真实 Chromium 中隐藏 `navigator.locks` 的**能力模拟**；外部覆盖由第二页在合成库写入已知字节，不能据此宣称验证了所有老浏览器或并发顺序。
- 浏览器可因未激活或自身策略抑制提醒，原生弹窗文案也由浏览器决定。移动后台进程被回收、崩溃或强杀可能没有任何卸载事件。本轮不声称实测 iOS/Android、Safari/Firefox、系统强杀或恢复浏览器会话。无法依赖弹窗代替手动保存/复制。

## 独立复核与两个反例

另一位审查者使用单独的静态文件副本、独立脚本及 Chromium 上下文进行复验。仅清理了临时机器路径、环回端口、一次性 Web Lock 客户端标识；用例中的文字与记录均为合成。

| 版本 | 条件和结果 |
| --- | --- |
| 原版 `44b5492` | 独立复现 [16/16 无提示离开](independent/original.log)，未改动两个存储库。 |
| 仅在 pagehide 撤回的中间版（app `504e4c68`、studio `957b27be`） | [8 个弹窗中解锁场景](independent/pagehide-only-race.log)：确认离开的 4 项都意外写入。弹窗打开时读到的仍是旧库；并非“点击离开前就已经存好”。 |
| 中间版跨文档 Back | [8/8 出现原生表单回填；两种表单单独关闭 autocomplete 后 8/8 恢复为空或已存原文](independent/document-back.log)。原文中 `sameDoc` / `persisted` 未表明 BFCache 命中，不将其写作缓存唤醒实测。 |
| 候选 app `3f290c4f`、studio `f97330a5` | [独立 72/72](independent/candidate-72.log)：52 个主矩阵 + 8 个锁竞争 + 8 个文档历史 + 4 个未改字段排队。 |
| 最终 app `d779205b`、studio `f97330a5` | 唯一变化是撤回队列后再次检查是否还有风险，避免依赖特定引擎对事件的处理顺序。[最终哈希独立 28/28](independent/final-targets.log)：修改且排队 16、原生对话框打开时释放锁并分别留/离 8、未改字段排队 4。与上面的 72 有重叠，不相加为不同场景数。 |

独立脚本：[native.cjs](independent/native.cjs)。在仓库根目录运行（`CHROMIUM_PATH` 同上，末尾分别取 `matrix`、`race`、`unchangedExit`、`bfcache`；最后一种仅尝试允许缓存，不要求命中）：

```sh
CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round12/independent/native.cjs dist race
```

在 `race` 的留页用例中，真实 reload 被用户取消，不会出现新文档的 load。探针会记录该等待超时，并另查原文档身份、原文/存储以及后续显式保存，PASS 不是把超时直接算作通过。独立探针的少数临时诊断分支已略去，不影响这里引用的模式。

## 冻结后完整串行结果

同一最终产品哈希、同一 Chromium 151.0.7922.34：Node 24.24.0 单测 [54/54](units-final.log)，Python 3.12.16 / Playwright 1.62.0 全站烟测 [6/6](python-final.log)，Node Playwright 1.62.1 全浏览器回归 [105/105](browser-final.log)（含本轮 36 项），均无失败或跳过。三套串行，未登录或部署站点。可用 `sha256sum -c docs/assistant-evidence/round12/frozen-sha256.txt` 核对产品及探针指纹。

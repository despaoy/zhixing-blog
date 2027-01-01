# #31 远程 CI 导航同步修正：开发复核

远程出错提交：`b9bcddb91896cc8c236f1915268a88bcdbfb9841`（tree `548257afc6daab1d59fa5cbd7a555a5292e23473`，本地精确树重建 `01b2ec73e09d7de7197c7c8b83deecc3263981f1`）。[失败 job 164486044256](https://github.com/despaoy/zhixing-blog/actions/runs/53117827355/job/164486044256)：Node 59/59，Chromium 280/282，原 320 和 1280 像素用例均在第 62 行报 `'0 篇笔记' !== '0 篇文章'`。旧本地全量通过不能替代这次远程失败。

## 原因及最小修正

原测试在点击公开「文章」导航后，立即用 `#search` 填入合成私有关键词，再读 `#count`。两个列表都拥有这两个相同 ID；hash 已变化不代表本次 native hashchange 的路由回调已经执行，测试可能在原私人笔记列表上完成筛选并断言。之后循环里等待的任意 `#content h2` 也不证明已进入指定页面。

核对原产品 `dist/app.js`：路由回调开始即在第一次异步存储前清除原页面内容与私有控件；公开文章目录不等私有笔记读取，即由公开目录和公开筛选状态即时挂载。不存在把旧笔记列表作为新公开文章列表挂载的逻辑。故**产品不变**，仅更正注册测试 `tests/excerpt-review.browser-cases.cjs`：

- 每次切换明确等待目标 hash **和该页面唯一可见二级标题**；公开搜索额外按准确的无障碍名称「搜索文章」定位。没有在正式测试里加入猜测延时。
- 保留原来每一项断言。加强：公开搜索初始值为空且 8 个原公开条目都在（6 篇内置 + 2 篇测试文章），实际填入搜索词后验证输入框值、0 篇文章、0 结果卡、没有摘录控件或私有标记；各公开列表/归档/稍后阅读/文章草稿均实际等待目的页面而不是上一页的标题。原网络、历史状态、原笔记字节不变、键盘焦点、窄屏、同名及旧标题等断言仍在。
- 检查其余新用例中进入/重开私人笔记页面、提交另一标签页编辑后前往其他编辑页的就绪点，等待相应目标；不改变用例数量或业务行为。

`frozen-test.sha256` 是修订用例冻结校验。全部 28 个产品资源使用原 CI 基线 SHA-256 清单核对，见 `original-dist.sha256` 和 `unchanged-product.log`（均 OK）。

## 双宽度负对照与修订对照

`delayed-route-rehearsal.cjs` 从 Git 读取旧测试的准确 blob `89e14662a0b833d83439b41aa1d78cb6752b1e34`，另用新测试文本，在隔离测试副本比较。只在测试浏览器 harness 中拦住真实、`isTrusted=true` 的 hashchange 传递，把事件交给相同的实际产品监听器前人为推迟 3 秒。**不修改产品、不伪造 IDB 或 hashchange**，正式测试没有这项延迟。负对照刻意扩大 browser scheduling 窗口，不把这 3 秒描述为实际用户常见延迟。

旧序列两组都实际读到「我的私人笔记」「搜索私人笔记」「0 篇笔记」，出现与远程行 62 相同的断言错误（0/2）。新序列同样经历这些真实旧视图，先等实际公开视图再筛选，两个宽度均通过（2/2）。后续目的页面也被延迟；修订后的等待和断言依旧执行。日志保留首轮及精确 blob 的复跑：`delayed-route-rehearsal-final.log` 记录每一宽度五个真实事件进入时的上一页标题，全部通过。

真实入口、不加延迟的注册定向用例重复执行三次，每次独立启动 Chromium，6/6 + 6/6 + 6/6（18/18），无失败或跳过，见 `target-run1.log` 至 `target-run3.log`。

## 实际私密边界验证（无事件延迟注入）

`native-route-privacy.cjs` 用原版发布文件，真实 native IDB 持有 readwrite 事务但不改任何记录，阻止对应异步 readonly 完成。实际点击私人面板到公开页面/草稿页：

- 公开「文章」已真实挂载，关联私库只读事务仍为 1 开始 / 0 完成。标题「全部文章」、搜索「搜索文章」、6 篇公开文章；私密控制与私有标记为 0。主动搜索合成引文词仍为 0 篇文章。
- 从打开的私人分组前往文章草稿箱，草稿库只读事务仍为 1 开始 / 0 完成时，只有「正在打开…」，没有旧页面的私人引文或数目。释放事务后目的页正常挂载，仍无私人标记。
- 原私人笔记库和独立文章草稿库原文逐字节一致，操作期间新增网络请求/页面异常 0。

原版真实生产代码通过这一检查；远程测试的失败不能据此改称已通过，仍须新提交在 CI 中重新执行。浏览器是 Chrome for Testing 151.0.7922.34 Linux，合成数据，非 Windows Edge/实体手机。见 `native-route-privacy.json`。

## 复跑

在仓库根目录，Playwright 只用于开发测试：

```sh
sha256sum -c docs/assistant-evidence/round31/retest-development/original-dist.sha256
CHROMIUM_PATH=/path/to/chromium node --test --test-name-pattern='^excerpt review:' tests/app.test.browser.cjs
CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round31/retest-development/delayed-route-rehearsal.cjs
CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round31/retest-development/native-route-privacy.cjs
```

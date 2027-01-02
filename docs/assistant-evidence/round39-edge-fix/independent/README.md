# #39 Windows 反馈：独立复核（Linux Chromium，不是 Edge 原生验收）

**范围。** 只复核私人笔记公开界面与阅读外观两处流量断言；不涉及另一个引用导航修订。以 `git archive` 从 owner 基线 `04667b3c301d231fdfc4f96fdd7a150638eb0bab` 和最终测试修订 `f70f503103cdd7f064ce67cce2d7ffc2f9e44fc9` 独立解包。最终 tree `ca1f29aa2cc3cd67e2b1f5f93981a5a1d5b6cc35`；此修订序列前后 dist tree 都是 `86052028f74f2656af89cb3c0220815c0b1d6a04`。仅 Node 24.24.0 / Playwright 1.62.1 / Linux headless Chromium 151.0.7922.34，新隔离 profile、合成笔记、环回静态服务；未读取个人笔记或外部站点。

**owner 的真实证据（不是以下复核成绩）。** [Windows 反馈](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8303416210)：Node 73/73、定向 Edge 68/70、笔记关联 10/11；诊断记录三种 Edge 内部 GET，以及暗色的一次附加夜景 GET，未观察到站点外传。没有原生来源帧/时序的完整证据，不能断定旧版多出的那条夜景请求一定是延迟加载，也不能保证此版本在该 Edge 上一定通过。

**最终结果。** 真实 Chromium 流程 18/18 符合预期（6 个正常/启动正例、12 个故意故障全部当场识别），合成请求元数据 34/34；另从最终归档复跑仓库六个新增浏览器用例，6/6、无跳过。

**独立证据怎么读。**
- `summary.json` 按 case 列出预期、实际与相应基线；测试故意破坏时“reject”才是通过。`final-note.json` / `final-appearance.json` 是真实 Chromium 入口；注入只作用于一次性测试页或环回服务器，不改交付代码。
- HTTP 审计检查站点打印、公开搜索、Markdown/JSON 导出。站点发起的三种 edge:// 图片请求和任意其他 scheme、外部域名、同主机异端口、未知路径、query 和 POST 全部不是浏览器 UI。request 事件并不表示已完成网络传输：`provenance.json` 中三种 edge:// 作为图片会产生来源是站点帧的事件，但 fetch 尝试本身能被引擎拒绝。未访问真正 Edge 下载中心。
- `opener.json` 是普通同源弹窗的实测，不是特权页面实验。noopener/noreferrer 使 DOM 上的 opener 为空，但 Playwright 仍报告父页；中间页关闭后末页的 Playwright opener 也会消失。因此应保留当时的 frame 链和站点页/弹窗历史，不能看最后的地址或只看 opener 是否为空。`final-classifier.json` 的 34 行是**合成请求归属元数据**，包括独立 hub 三类正例、站点/跨层/未知所有权、后续改变 frame、worker、redirect、方法、端口、URL 和载荷。它们不替代原生 Edge 内部事件。
- 复核中抓到对照：`socket-before-guard.json` 在中间候选 `36c9d0b` 的实际 beforeprint 路径中，浏览器和独立环回 server 都见到 WebSocket upgrade，原断言仍放行。最终版在合成私人数据写入前启用拦截并重新载入；同一步骤必须判失败、server 收到的 upgrade 为零。不把 HTTP Request、WebSocket 尝试和实际 server upgrade 混为一谈。
- 稳定性：320/1280、亮/暗四组；独立制造启动阶段的同路径附加 image GET，环回 server 延迟 360 ms，完成后打开/恢复不再启动请求。相反，操作触发同路径 GET（含相同 image 类型、恢复按钮和章节操作）仍会失败。真夜景 URL 返回错误但合法的已打包壁纸字节时，旧版仍过，最终版不认作已经画出真夜景。所有计时来自本次合成运行，不是原生 Windows 时序。
- `upstream-targeted.tap` 另从同一个冻结归档运行仓库新加的定向场景，包含真的 wall.js 恢复门闩、分开 detached image decode 和 body CSS 响应、原请求 pending/已稳定时在同一计数游标下实际操作及注入同路径请求。这不是全量 CI。

**Windows 签收边界。** 仍需在原生 Edge 重跑公开导出及两宽度两主题；保留界面来源分类/异常计数，不需要提供私人标题、路径、查询或正文。若某个 Edge 版本无法提供独立 hub 的来源证明，未知事件仍应报错，不能因 URL 以 edge:// 开头就豁免。

**重现（在有开发用 Playwright 和 Chromium 的环境中）。** 设置 `CHROMIUM_PATH` 与可解析的 `NODE_PATH`，将 `<repo>` 替换为冻结提交的解包目录：
```sh
node classifier-controls.cjs <repo>
node fixture-driver.cjs <repo> note:socket note:ok note:edge-all note:post note:local-query note:other-port note:other-sitepath note:external
node fixture-driver.cjs <repo> reading:1280 reading:320 reading:light1280 reading:light320 reading:startup-pending reading:samepath reading:same-image reading:restore reading:chapter reading:wrong-bytes
node --test --test-name-pattern='reading appearance traffic:|note link traffic:' <repo>/tests/app.test.browser.cjs
node check-results.cjs final-note.json final-appearance.json
```

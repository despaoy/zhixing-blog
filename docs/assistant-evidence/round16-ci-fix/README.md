# 第 16 轮 CI 补修：先等待编辑页挂载再选择 JSON

## 远程失败与复核范围

[远程作业 53053589983 / 164281534957](https://github.com/despaoy/zhixing-blog/actions/runs/53053589983/job/164281534957) 对提交 `28a3d4e` 的浏览器套件为 144/145。新增的「a real download does not cancel or apply an article JSON import preview」用例在旧文件第 125 行等待“预计新增 1 篇”超时，尚未点击 Markdown 导出。Linux 本地交付前该用例与全部套件曾通过。远程失败并没有给出当时的 DOM/状态，所以不能直接认定每个 CI 内部事件的确切时序。

代码审查发现该用例是第16轮唯一一个在点击草稿箱卡片后，立即定位**两个不同页面都有的** `#articleImport`。hash URL 改变和 app.js 异步挂载新编辑器不是同一步；列表和编辑页的备份控件由各自的 handler 处理。若文件被选到旧列表的 input，旧 handler 读取后通过 `here()` 拒绝已离开的操作，新的编辑页没有自己的导入预览。因此即使旧版 Markdown 功能本身正确，新页面也会等不到预览。

## 可控验证

[route-race.cjs](route-race.cjs) 在真实 Chromium 中拦住一次原生 hashchange 到 app 的交付，随后显式重放该事件的真实 oldURL/newURL，确认 location 已为目标编辑 URL、列表 DOM 尚存。不是伪造文件内容、hash 状态或下载事件。

- 旧测试顺序下，实际文件选择 change 事件记录 `editor:false,list:true`，旧列表显示“正在读取本地备份…”。放行原事件后，新编辑页的 status/error 均为空，确认控件隐藏，旧 input 脱离文档。**原来同一等待断言得到 TimeoutError**；为了快速观察此次确定性红实验只用 1 秒超时，不改变正式回归的超时。
- 新测试顺序下，等待编辑页的独有正文控件，文件尚未进入旧列表。放行 route 后核对目标草稿摘要、正文和作用域；真实选择文件后显示“预计新增 1 篇”。实际下载 21 字节 UTF-8 Markdown，原预览完整保留，库在显式确认之前字节不变。只有点击确认才导入。两种实验均只用隔离的合成资料和环回 GET。
- 这验证了一个足以产生 CI 同样超时的机制，不宣称掌握该 CI 每个具体事件的时序，也不主张普通用户会稳定触发这个夹缝。

完整状态和红/绿观察见 [controlled.log](controlled.log)。

## 最小补修与复跑

只改 `tests/article-markdown.browser-cases.cjs` 特定用例：明确等待 `#compose/pub-blue` URL，并等待仅编辑页有的正文控件，核对正文和摘要，文件与状态定位限制在已挂载的编辑页面。新增失败时报告当前 hash/编辑页是否存在/状态/错误/确认控件是否隐藏的诊断。**不使用固定等待、不延长超时、不移除原验证、不跳过真实下载、不改变生产代码。** 两个库确认、预览份数、未确认不写及手工确认后的恢复断言全部保留。[fingerprints.txt](fingerprints.txt) 记录散列；生产散列保持与第16轮最终交付一致。

环境：Linux / Node 24.24.0 / Playwright 1.62.1 / Chrome for Testing Headless Shell 151.0.7922.34。320px 模拟视口非实体手机；Windows Edge 与远程 CI 复跑需另报告。

在仓库根目录（已安装 Playwright 与浏览器，仅访问本机）：
```sh
# export CHROMIUM_PATH=/path/to/chrome
node docs/assistant-evidence/round16-ci-fix/route-race.cjs
node --test --test-name-pattern='^article markdown: a real download' tests/app.test.browser.cjs
node --test --test-name-pattern='^article markdown:' tests/app.test.browser.cjs
```

自然重复复测记录：[final-target.log](final-target.log) 为冻结散列对应的最终测试；[repeated-target.log](repeated-target.log) 为定位过程中先前启动的一组候选测试（跨最后一次选择器作用域补修，不作为冻结版统计）。复测与受控验证有交并，不能解释为独立用户故障抽样。

最终冻结版本自然重复 **3/3**，每次真实下载 206 字节，SHA-256 一致为 `ce6de3d095e6af813b2c7998d53a6917142a03a972ab882c025fa14f57e5fbae`。无失败、跳过、取消；受控红与绿另记，不叠加此统计。

独立复核见 [independent/README.md](independent/README.md)：未改的原顺序 6 次自然真实浏览器重跑有第6次同CI 30秒超时，页面目标已切换但无导入预览/错误，未发起下载，两库未改；另有负载减速及直接监听的局部对照，不能据这些样本估计失败率。受控红绿保留同一个 isTrusted=true 原生 hashchange 事件对象并延迟 route 回调，红版旧列表 input 收文件、目标编辑页空，原30秒断言失败；绿版等编辑器挂载后实际206B下载、预览不变、显式确认只新增。没有修改生产、延长正式超时或降低断言。

最终测试散列 3aa58cde4b8e44cc058052924a3e3f4c10a050df310d6476b42e83eeddd73fee 的[定向复测](final-target.log)3/3，实际下载 SHA ce6de3…；同一产品已于第16轮本地完整206/206。远程[原失败摘录](remote-red-excerpt.log)与全部验证证据保留；新的完整 CI 待精确提交复验。

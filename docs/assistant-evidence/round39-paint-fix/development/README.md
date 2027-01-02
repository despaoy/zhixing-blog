# #39 · 延迟壁纸绘制与就绪后请求：开发复核

**本轮只改测试。** 基线 `86b1fe4168bd974fe4c2522f783108202a59572d`，首个测试冻结 `7174f956448a2420ab7d7fa4232d36d2e1fe6557`，绘制微调 `6c36e57ed82606ccc3393810fb907b45aed9847f`（只调整参考空对照与默认帧的顺序），最终 `94acc737cf36d0ddac5a2e94ab79cb2196c6ab1d`（只调整 CSS 请求十秒观察期限起点）。本文中的 Linux 实测、用户的 Windows 原生观察、远程 CI 是三种不同证据。

## 原问题和可验证的区别

- 据[作者原生复测](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8304237144)，原组合 Edge 159 为 55/57，另 7 项复测 6/7。延迟 sakura 两次在 ready 就失败；尚未注入行距的额外 GET。4×128 相对坐标 (0,0) 的 G 185→184，(1,0) 的 R 202→203。另一次 decoded-night 就绪后多一笔 image GET；诊断时未重现。上轮的 [448/448 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53280556138/job/165002064055) 不代表本轮原生验收。
- 原 oracle 用空 `about:blank`、空 body、100/200vh 模拟真实阅读页；只复制若干 computed background 字符串，将其中 URL 替换成 data URL 并重新解析。即便 CSS 视口宽高相等，这也不是相同的方案：真实页面使用有原始 `color-mix` 渐变的样式表、真实文档高度、主题 color-scheme、阅读页内容/叠层、固定背景和实际 CSS 图像请求。原版在本机 Linux 的 decoded 与 delayed sakura 两项都通过（`baseline-linux.txt`）。没有 Windows 原帧或该次网络追踪，不能把差异归因于某一步量化或某次控件操作。
- 新参考先在**独立浏览器上下文**从同一站点 origin 的路径呈现同一合成文章和导航。所有参考请求都由磁盘白名单 fulfill，禁止外网，不走实际站点 HTTP；不读取被测响应、缓存、私有存储或截图。除参考中独立控制壁纸而不运行其恢复器，HTML、原样 CSS、其余生产脚本和文章布局均与实页相同。`--wall` 用同一个 CSS URL，参考得到的字节却由测试独立选取自发布包。故实际 URL 返回别的壁纸不会自动污染参考。
- 最终参考先采集显式无壁纸的对照，再恢复默认 manga 并验证它确实画出，随后才令目标 CSS 请求保持挂起；紧接默认帧的是选择目标，和实页一致。参考必须经历无壁纸、已画默认、等 CSS 图片的三个状态；对实际 CSS 响应开闸并看到完成的资源计时后，必须画出同时不同于前三者的样本才可成为参考。实际尚未开始导航时就生成参考，避免把额外开页时间充当实页稳定等待。比较前核对内外视口、DPR、文档滚动范围、body/shell/阅读页几何、配色/动态偏好及背景图层；不同时只报字段名，不输出 CSS URL。
- 原图块不动：x=1，y=32，4×128，按 CSS 像素截图。全部 512 个像素均比较 RGBA；唯一允许的是整块至多一个 RGB 通道变化 1、alpha 恒为 255。既不换采样区也不扩大容差。单元测试重放两处报告差异，要求同时出现就拒绝；真实错图测试让站点把 sakura 字节当 night 发出，sakura 参考可辨、night 参考拒绝。真实 CSS 响应扣住时，已完成的 detached Image.decode() 不能使断言提前通过。
- decoded-night 的请求追踪在导航前挂好；解码且扣 CSS、未画、放行、已就绪未按键、进入/恢复静读都分阶段。实际通过绘制及启动响应核验只产生**一次**游标。无论之后请求同路径、来源不明、请求失败或未完成，只要上下文记录到开始就不是零新增。失败同步记录该阶段、游标（尚未 ready 则为 null）、已知路径/method/type、上下文/脱敏 referer、响应状态、CDP 发起者与 Resource Timing。尚未完成或不属页面的请求可以无 Resource Timing；不靠时序相似消掉请求。仅显示已知静态路径，不写未知路径、查询、正文或存储。真实失败报告未知额外发起方时仍失败。
- 人为反例：就绪后未按键时用不同 credentials 模式让同一路径真实发出 image GET 并返回 503；严格游标 25→26，预期拒绝。另一例在真实行距 change 后注入同路径 fetch；同样拒绝。正常、错误图、延迟和 HTTP 失败均走真浏览器。两条注入说明守卫能区分已知输入，不是对 Windows 历史原因的推测。

## 实际捕获：一次与历史 Edge +1 不同的测试失败

在共享 Linux 主机的组合运行中，6c36e57 的 503 反例有一次失败于 *before ready*。同次 trace 见 `early-deadline.json` 及 `delayed-combination-3.txt`：实际 detached 图像自起始 +11,284ms 开始、已成功；CSS 请求 +11,777ms 开始，来自 /manga.css，且真实请求确实被 gate 扣住。此时游标是 null，尚未尝试 503 注入。原来的监听从导航前就倒计时 10 秒，真正 CSS 出现时早已到期。该记录不是“实际额外请求已被接受”，也不是原生报告的因果解释。

94acc73 由拦截该真实 CSS 请求的原有 gate 留下同一个 request 对象。如果它先到，直接拿回该对象；如果还没到，从已观察到 detached 解码的阶段开始，最多再等原有的 **10 秒**。未收到真实请求会明确失败；页面加载/解码、实际绘制和后续零新增各自原有边界/判据不改。没有增加静默期或在操作间重置游标。其余案例不走这个期限。

## 本地运行（不同版本不混算）

环境为 Linux、Chromium headless shell 151.0.7922.34、Playwright 1.62.1、Node 24.24.0，真实旧版为固定 ad9e878；无跳过。清单及逐次计数见 `run-summary.json`。

| 版本 | 实际执行 | 结果 |
|---|---|---|
| 86b1fe4 原版 | Linux 原两个重点场景 | 2/2；Windows 两个历史问题未在本机原态重现 |
| 7174f95 | Node；原作者验收筛选；两轮 320 与流量组合 | 78/78；**58/58**（原 57 加真实 503 负控，包含旧版与打印回退）；11/11、11/11 |
| 6c36e57 | Node；两宽明暗及延迟/错图/未画控组；连续第三轮 320 与流量组合 | 78/78；11/11；**10/11**（此前述导航前 10s 计时而失败，未进入 503 注入） |
| 94acc73 最终 | Node；在此前大组合结束后，三个新进程串行运行 decoded-night 原例、晚 image 503、delayed sakura 行距 fetch | **78/78；每轮 3/3**。三轮中，原例均 25→25；两种注入均分别 25→26，新增 image 与 fetch 都被拒 |

58 项与最终小组合分开记录，**没有在最终 SHA 本地重跑全套浏览器或全套 Windows**。保留失败记录，未选择“最好一次”。仅将那次堆栈的三个本机 checkout 路径替换为 `<checkout>`；阶段、行号、时间、事件与结果未改。套件耗时含主机上其他任务和独立复核，不作为端到端性能结论。

## Windows 建议复测命令

使用同一旧版 `ad9e878`、原生 Edge，保持 `CHROMIUM_PATH` 和 `LEGACY_DIST` 指向既有对应版本。不要把重复观察当成更多独立用例。

```powershell
$env:READING_TYPE_TRACE="1"
node --test tests/*.test.cjs
node --test --test-name-pattern="^bibliography:|^note links:|^note link traffic:|^reading appearance:|^reading appearance traffic:|^reading type:|^reading excerpt:|^search context:|^search traffic guard:" tests/app.test.browser.cjs
1..3 | ForEach-Object { node --test --test-name-pattern="^reading type: (trace delayed|character.*320)|^reading appearance: same visible.*320|^reading appearance traffic:" tests/app.test.browser.cjs }
```

如原生再次有 +1，请保留未改断言的整条 failure request trace。就绪前后、请求开始/响应结束、context 归属、CSS/img/fetch 发起人和 HTTP 状态分开；不预设某行是根因。没有本轮 Windows、实体手机、系统打印或读屏实测。

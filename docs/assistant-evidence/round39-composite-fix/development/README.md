# #39 · 分离解码与样式表绘制：开发核对

仅修订测试。来源是所有者 `6f4ad21c55a03533e693df6b0f4d378c3b743f00` 的核对后源码；上一次线上验证和本轮验证不能互换。复现使用 Linux、Node 24.24.0、Playwright 1.62.1、Chromium headless shell 151.0.7922.34，旧客户端固定 ad9e878。未在 Windows/Edge 实机验证，也未判断浏览器像素舍入的内部原因。生产 dist 树始终是 `2fea0fb29c62d8cb028a4d46d15dec8db498ee23`。

**已确定的区别。** 原测试在 320 暗色普通场景和 decoded-night 分离解码场景之间共用 cache key；原参考把 wall.js 置空，自己先切空图/默认图，再发出唯一一笔目标 CSS 请求。被测页则在导航过程中执行 wall.js：匿名 CORS 的独立 Image.decode() 已完成，之后实际 CSS 用另一笔 HTTP GET，门闩只扣住后者。旧参考与这种分离解码场景的真实输入和绘制次序不同。这个区别能实证，但不能据此断定是上一轮 Windows 报告的两个绿色像素变暗的原因。比较器在第二处错误便返回，不能由该次报错推断其余 510 点全部相同。

**怎么改。** 仅给确实强制两笔请求的两项测试选择单独的参考协议。参考在独立上下文、原始 HTML 的 wall.js 位置启动小型受控恢复：按固定发行包文件先解码，再设置实际 CSS URL，扣住 CSS 响应直至截取未绘制对照。离线参考的原生解码完成后才设置 --wall；在 CSS 仍扣住时核对 detached 请求已成功返回、内容与发行包字节逐字节一致。放行后对另一笔实际 CSS 请求独立核对 response 对象身份、HTTP 200、完整结束和相同发行包字节，再与未绘制画面对照。检查结束仍只能有这两笔目标请求；这不会要求普通恢复也必发两笔。取到期望帧之后才做空壁纸/默认壁纸对照，不将人为恢复顺序写入期望帧的前置条件。全部实际像素都与这一张预先指定的参考比较；不从站点截图挑期望，不在多个参考里择优。

**两个不同判据。** 固定 (1,32) 起点的 4×128 实页截图照旧：512 个像素中至多一处 RGB 通道偏一级，其余必须全同，alpha 全为 255。Windows 报告的 (0,1) G42→41 与 (0,2) G41→40 两点一起出现必须失败。独立参考自身的图像切换反而要求更严：已有合成壁纸相对扣留、无图或默认的必要对照必须有过半采样点至少一个通道相差超过一级，否则拒绝建立参考，不能把几个量化差异误判成换图。

**如何读下次失败。** 开启 READING_TYPE_TRACE 时，成功的 decoded-night 会给出原生裁剪的期望与实测 RGBA 哈希、匹配结果，以及两个已完成请求的状态/发行包字节哈希（如果浏览器保留响应体）。这些只观察已有响应，不另发请求；不作为绘制证明。实际主判据失败时额外取常规整视口截图，在内存截同一固定像素并比较两种取样；哪怕此诊断比较完全一致，原失败也仍是失败。不记录正文、任意 URL 或私有存储。就绪后的原游标及各类新增请求拒绝保持不变。

**Windows 复测。** 使用既有原生 Edge 和 ad9e878 的 CHROMIUM_PATH、LEGACY_DIST。三个重点组必须用三个新 Node 进程，不能将其相加当作 33 个不同用例。如果再出现两点不同，请保留原 failure request trace、sample+details、completed source evidence，区分响应字节不同、参考与实页截图在 clip 与 viewport 中是否都不同、最后已执行到的阶段。

```powershell
$env:READING_TYPE_TRACE="1"
node --test tests/*.test.cjs
node --test --test-name-pattern="^bibliography:|^note links:|^note link traffic:|^reading appearance:|^reading appearance traffic:|^reading type:|^reading excerpt:|^search context:|^search traffic guard:" tests/app.test.browser.cjs
1..3 | ForEach-Object { node --test --test-name-pattern="^reading type: (trace delayed|character.*320)|^reading appearance: same visible.*320|^reading appearance traffic:" tests/app.test.browser.cjs }
```


**本轮留存的中间失败。** 参考首版 68bc036 三个新进程重点各 11/11、Node 79/79，但原 58 项组只通过 56/58。失败堆栈定位到参考（实页尚未建立）的 CSS 已放行后等待 `performance.getEntriesByName(...).decodedBodySize > 0`；第二项使用了同一个已拒绝的缓存 Promise，并不是第二次独立的像素观察。原轮没有参考 HTTP 完成证据，无法断言当时一定只是漏记了 Resource Timing。独立合成控制将仅参考的正文字节计时设零，在真实响应已传完时能触发同一行失败；仅证明此依赖可以误拒，并非确定历史原因。

**终版区别。** 独立参考对 detached、CSS 和回到默认图的必要控制使用实际请求/响应、已知字节和可见画面，不把资源计时条目替代真实 HTTP 完成，也不靠 DOM 状态替代绘制。参考生成如失败，该用例仍失败；从参考缓存删除拒绝的 Promise，下一个用例要重新独立生成。没有在同一个用例重试失败参考。实页原有的解码/扣留/绘制、游标与请求守卫未改。本地各版本分开记，不把中间 11/11 或 56/58 算在终版名下。


## 终版实测结果

- 最终测试文件哈希见 `checks.txt`，三处测试源码外的生产文件没有改动。`node.log`：79/79。
- 原组合 `owner-58.log`：**57/58**；原版文献打印回退用例在 `article-bibliography.browser-cases.cjs:176` 等待 `#articlePrintSheet header` 7 秒超时。该用例与产品均未在本轮编辑。脱离组合后在新进程原样单跑 `fallback-single.log`：**0/1**，同一打印路径下一行 177 等待 `#articlePrintSheet .print-body` 7 秒超时。不能把它算作通过，也不能据此确定用户打印一定有误；本轮不改它。原 58 组内的全部壁纸项均通过。
- 三个新进程严格串行重复原重点 11 项：**11/11、11/11、11/11**，无跳过、无重试，不是 33 个不同用例。在 58 组及三个重点组的四次正常 decoded-night 中，原位裁剪的 RGBA 哈希始终是 `2d7084a289a635d4bd00d790029fc1d2a488b405f17a7c8c21b2c0e2d25e894c`（参考和实页逐字节完全一致，参考整视口另裁也是全同）。两个真实 200 响应体的 SHA256 都等于独立发行包 `fc2fceea8f3783e012e1ce2c971787111cb20b948ee1af07e22a2b5eda91c9f0`。正常 25→25；额外同路径 image 503 和行距 fetch 都是 25→26，新增严格拒绝。
- `summary.json` 分组保留哈希、请求总数和每次注入，未把 Linux、多次运行或独立控制合并为原生验收。一处内部检出路径已替换为 `<checkout>`，去除终端色码，其余堆栈、阶段和计数保持不变。中间 56/58 堆栈在 `intermediate-68bc036/owner-58.log`。

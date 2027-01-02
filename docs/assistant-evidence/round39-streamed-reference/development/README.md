# #39：先把参考页与实页的壁纸加载过程对齐

**结论边界。** 本轮只改测试。上轮 Windows Edge 159 的 56/58、独立三轮 9/11、9/11、10/11 是所有者的实测，不是本次 Linux 的结果。普通阅读等通过；从 note-render.css 发出的旧额外 GET 未再出现。剩下的失败都在操作前：相同资源、相同布局，壁纸层的像素却不同。night 单独壁纸差 321/512、最大 5；sakura 为 412/512、最大 11。它们与纯色叠层、复原漂移以及 clip 裁剪方式无关。Linux 未自然复现这组 Windows 差值，不能把可能的采样或解码路径差异定为 GPU 根因。

**已查明的测试差异**

| 场景 | 旧参考 | 真实页面 | 新独立参考 |
| --- | --- | --- | --- |
| night：解码完、扣留 CSS 壁纸 | 独立的简短 wall.js 替代品；图片用 CDP fulfill 一次性供给 | 真实 wall.js、匿名 detached Image.decode()、样式表请求；从环回 HTTP 服务流式传输 | 独立环回监听端口和浏览器上下文，真实已核验 wall.js，同样的两种消费者；扣留 CSS，确认未绘制，在文章已打开后放行 |
| sakura：延迟恢复 | 禁用 wall.js，仅 CSS 取图；先强制去图、重画默认图，再手动设壁纸 | 先打开文章，再放行真实 wall.js；document 与 CSS 各请求一次樱花图 | 先打开文章，放行独立服务器的真实 wall.js；不在目标图之前额外强制重绘默认图。两个消费者均须返回已知樱花字节 |

参考和实页**原本都用了 Playwright 路由**，所以不能把问题简单归结成一边有 HTTP 缓存、一边没有。确认的差别是响应来源/传输、控制器和恢复阶段。新参考与实页共用原静态 HTTP 服务函数，但新建不同监听端口、浏览器上下文和存储。它不请求被测地址、不读被测响应或截图。参考必须在实页开始导航前建好，先核验两笔独立 200 的完整公开壁纸字节，保留真实的默认壁纸和无图负对照。控制器只接受当前已审核 JS 全文件的 LF 或 CRLF 两个精确摘要；变更控制器需复核，而不是自动信任新算法。WebP 不做任何规范化。

**未变的判据。** 固定 x=1,y=32 的 4×128 像素，alpha 全为 255，整个区域最多一个 RGB 通道差一级。没有改颜色容差、改坐标、选择较接近的参考，或从被测页面学习目标。新图片字节检查在冻结旧请求游标后才执行，检查期间出现的额外请求仍失败。拒绝扣留的 CSS、错误的已绘制图片、与控件无关的同路径 503、控件额外 GET；哈希不能代替真实像素比较。错图、空图及默认图与目标的“明显不同”只用来验证独立负对照，从不作为实页的放宽门槛。

**如原生仍失败。** 实页和参考的固定像素、整页裁剪、分层全差值仍会报告；新增两边 detached decode 开始/结束时处于文章、封面或其他页面，天然像素尺寸、viewport 与按 fixed/cover 推算的目标尺寸、image-rendering 和背景定位。这里的目标几何不是浏览器内部实际解码尺寸。夜景和延迟樱花两组均输出已完成的 document/CSS 200 字节摘要。若这些都相同仍失败，下一步可独立重复生成同一已知参考、只诊断参考对参考的稳定性，不能用第二张替换任何失败判决。

## 可复跑的三组原命令

保留 Windows 既有的 CHROMIUM_PATH（Edge）和 LEGACY_DIST（ad9e878）。所有数据为临时合成文章和发行包内的公开壁纸，不涉及实际用户笔记。以下为 PowerShell：

~~~powershell
$env:READING_TYPE_TRACE = "1"
node --test tests/*.test.cjs
node --test --test-name-pattern="^bibliography:|^note links:|^note link traffic:|^reading appearance:|^reading appearance traffic:|^reading type:|^reading excerpt:|^search context:|^search traffic guard:" tests/app.test.browser.cjs
1..3 | ForEach-Object { node --test --test-name-pattern="^reading type: (trace delayed|character.*320)|^reading appearance: same visible.*320|^reading appearance traffic:" tests/app.test.browser.cjs }
$env:READING_WALL_LAYERS = "1"
node --test --test-name-pattern="decoded image|trace delayed sakura|painted but wrong" tests/app.test.browser.cjs
~~~

## 本轮开发记录

- 产品树始终为 5cac9239b673433f547f7b6d58b123c5607eb9b9。新测试树为 0f661f23ec22cea71a25716ff130cae6a6d46cf3。
- Linux、Node 24.24.0、Playwright 1.62.1、无头 Chromium 151.0.7922.34；不是 Windows 或实体设备。原版三项 3/3，仅插入了成功时打印两张图哈希的只读日志；旧参考在本机也通过。见 baseline.log。
- 开发中的流式候选在同一机器三项 3/3；这次运行开始于最终两处收紧之前，不能冒称为最终版本的 58 项或原生验证。见 candidate.log。night 当前平台的原/新正例与各自参考均完全一致；其 SHA 也与 Windows 两个原始截图摘要均不同，不能跨平台使用同一个截图哈希作为金标准。
- 新增的两个单测分别针对完整图像双请求及 Windows CRLF/Unix LF 控制器；均通过，见 pins.log。前者还模拟两个响应各自被附加一个字节、503、缺失、次序调换或重复消费者。
- 最终冻结测试全套 Node 82/82、零跳过（原 80 + 新增 2），见 node-final.log。
- 最终冻结版本另开进程，严格按所有者重点 11 项原过滤式跑一次：**11/11，零重试、零跳过**，见 owner-11.log。包含 320px 两主题、扣留 CSS、故意的 503、错误的已绘制图片、启动未完/已就绪时故意的同路径 GET、延迟樱花行距注入。未在本开发批次重跑原 58 项或三次完整 11，不将上一轮的数字当作本次。独立复查（含 CRLF 实际检出源码、真实 HTTP 错图和两个像素偏差负对照）另报。

# #39：专注模式不重新声明壁纸；像素失败分层记录

**范围。** 对照所有者反馈提交 857fd345d26e717de68cb3a38ceacec8068e8ac7 与其之前的 d73a38c；仅改变产品的 `dist/note-render.css`。没有改壁纸 JS/缓存策略、打印代码、图片字节或请求游标。所有观测是本地合成页面、公开发行包壁纸，以及独立测试自建的临时图片，不读取访客数据。

**两种问题。** Windows Edge 159 的实测是进入专注时有独立的新 GET（来源 /note-render.css），而两个截图不一致的错误发生在操作/503 注入之前；不能将其视为同一个错误。先前 58 项只过 56 项；夜景的两处 G 和樱花的两处 RGB 差异只是严格比较器已经发现的前两处，并非整片仅有两处。

* **产品。** 原本普通 body 壁纸来自 manga.css，专注规则又从 note-render.css 声明了整个 background-image，包含同一个 var(--wall)。本次始终保留原 body 背景（URL、渐变、尺寸/位置、fixed 附着均不变）。专注模式仅在屏幕上画一块不接收事件的固定纯色桌面，位于原背景之上、阅读内容之下。切回、离开文章会撤去纯色层；没有创建另一个图片消费者。没有采用“变量里换渐变颜色”的方案，因为那仍会重新求值含 URL 的整条 background-image 声明。印刷媒体不应用此伪元素。
* **判定。** 原固定 4×128 区域全体至多 *一个* RGB 通道差一级且 alpha 全 255，响应/错误壁纸/扣留 CSS/同路径新增 GET 的断言均不变。原来只断言 body 的 background-image 字符串在专注时“变了”；现在要求它完全不变，并在跳章后的实际视口四角各读 512 个像素（共 2048），全部正好是主题的纯色，切回确实重新露出壁纸。既有可见选段、焦点、存储和请求断言保留。独立截图比较初始与恢复后的壁纸，见独审资料。
* **像素。** 不能从相同 WebP 摘要、CSS 几何和截图方法一致认定特定 Windows 合成器的根因。终端失败现在扫描整片并报告变动像素数量、RGBA 各通道计数、最大差值与外接范围，不只报首两个字节。普通（含延迟樱花）和拆分解码（夜景）的独立参考都可与整视口裁剪比较。原位固定截图仍是唯一判断用图。
* **可选分层诊断。** 设置 `READING_WALL_LAYERS=1` 时，独立参考先保存原判据要求的原始截图，再通过仅改变 background-size，把其中一个图层设为 0×0，分别记录“原壁纸无渐变”和“原渐变叠加页面底色无壁纸”，随后恢复原属性并另拍复原图。实页只在原判据已经超时失败后执行同样操作。结果仅作并列诊断，含复原图与原始帧之间的漂移；不选另一个截图接受、不修改门槛、不在操作前补等。诊断采集本身失败或出现额外请求也不能把失败改为通过。Windows 若再现，可依据 wallOnly/tintOnly/recomposed 及 restoreDrift 缩小问题范围，不能由此单独证明 GPU/量化原因。

## 照原样复测（同一版本，三个独立进程严格串行）

保留上一轮固定的 `LEGACY_DIST` 和 `CHROMIUM_PATH`；下面的 $env 是 PowerShell 写法。第一遍可先不启用额外分层。开启分层时在原组合里“错误壁纸”用例还会走到真实的终端拒绝并输出各层差值，校验诊断自身。

```powershell
$env:READING_TYPE_TRACE = "1"
node --test tests/*.test.cjs
node --test --test-name-pattern="^bibliography:|^note links:|^note link traffic:|^reading appearance:|^reading appearance traffic:|^reading type:|^reading excerpt:|^search context:|^search traffic guard:" tests/app.test.browser.cjs
1..3 | ForEach-Object { node --test --test-name-pattern="^reading type: (trace delayed|character.*320)|^reading appearance: same visible.*320|^reading appearance traffic:" tests/app.test.browser.cjs }
$env:READING_WALL_LAYERS = "1"
node --test --test-name-pattern="decoded image|trace delayed sakura|painted but wrong" tests/app.test.browser.cjs
```

`cascade.cjs <旧 checkout> <新 checkout>` 从 CDP 的实际匹配声明、伪元素规则和计算样式对照三阶段：原、进入专注、恢复；其新网络开始数与样式声明证据分开报告。Linux Chromium 151.0.7922.34 并不是 Windows Edge 159。不要把测试实验中合成的新 GET 或其缺席当作 Windows 已复测。

## 本机记录（Linux，无头 Chromium 151.0.7922.34）

* Node 80/80；首次功能预检 4/4（前置测试版本，之后恢复外观要求改为大部分像素不能仍为桌面纯色）。CDP 新旧声明与计算值见 cascade.log：旧有跨样式表声明，新没有；本 Linux 无额外 GET，不声称复现 Edge 故障。
* 冻结源码的可选分层 4/4；错误图确实在原截图判据超时失败，详见 layers-4.log 的 `wrong-wallpaper layer control`。拒绝 held CSS、拒绝随后同路径 503、拒绝延迟樱花设置后人为行距 GET 各有独立证据。不同组内重跑不相加为不同场景。
* 最终原 58 项：**58/58，零跳过**（包括原打印回退）；三个全新进程串行跑相同的原 11 项：**11/11、11/11、11/11**，未重试，未将重复项当新用例。每组均保留完整日志，详见 summary.json。四组的正常夜景帧均与其独立参考完全相同，不能推及 Windows 合成器或认为原两处色差已消失。
* 错图校准：夜景 URL 实际回传樱花文件，两张合成画面对比 512/512 个像素不同（最大 79），单独壁纸 512/512 不同（最大 241），仅渐变叠底 0/512 不同，同一页复原前后均 0/512 漂移。参考与实页内各自的 viewport 裁剪也各自等于原位 clip。这是一个能定位到“图像内容不同”的正例，不是对原 Edge 色差成因的证明。

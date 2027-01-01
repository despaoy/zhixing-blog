# #26 · 独立验收（Linux / Chromium）

**入口与证据口径。** 在临时 HTTP 服务中提供完整静态 dist；用 Chromium 151.0.7922.34 无头浏览器、临时独立上下文，从文章列表点击卡片。只替换 navigator.clipboard 的写入行为与写入回执，不读取或授权系统剪贴板；封禁 execCommand，未发送系统复制快捷键。正文框选使用真实鼠标拖拽、键盘 Ctrl+A；这些操作只选中文本，不会复制。没有用户数据、部署或线上访问。对于内置文章不更改目录数据；边界用例仅给目录注入合成内容，使用同一阅读页、解析/高亮、按钮与路由。私人范围通过实际编辑、预览、保存、转读流程核查，数据均为隔离的合成字串。

**基线。** 独立从 owner commit 5077a4b39f2dfbb69a8754e0df47a48636ef3cae（tree efcdcf1bc1cc7c103c3f5d078f554dd97180e760，dist tree 804381b8b562dbc28e839197d1ccf44ec9edfa86）git archive 提取。六篇原样公开内置文章都没有代码块。两种宽度下，同一份合成公开文章有八个块，没有逐块复制控件。且高亮后 U+00A0 在 DOM 里确实变为 U+0020，取 code.textContent 并不忠于代码。baseline.json 保存所有分发文件的哈希、手写 payload 预期值的哈希、复制按钮计数、阅读选区与旧章节链接。未将“可能漏选”说成已有用户数据损失。

**候选真正的用户入口。** 无目录注入，在文章列表打开内置《LoRA 聚合中的一个矩阵问题》，320 像素用 Space、1280 像素用鼠标。实际捕获六行可执行 Python 所对应的完整字串，227 个 UTF-16 单元、6 个 LF、最后一个字符为 LF，UTF-8 SHA-256 为 2d1b56710b8183a78008f34b6ed4748160ae6f9c271617f96709e14fc90a1ef2。代码标量例子的两个结果也可独立验算：(1×4 + 3×2)/2 = 5，[(1+3)/2] × [(4+2)/2] = 6。没有把这一内置示例当作覆盖各种特殊字符的用例。

**合成边界与检查目标。**
- 八个 payload 由独立脚本显式定义，不从待测 DOM 反推出正确答案：两个只在一处不同的多行 Python、含 U+00A0/中文/emoji 的引用嵌套 JS、列表中的非高亮围栏、缩进块、空块、12,160 字符长行、EOF 未闭围栏且没有尾换行。包括首/尾空行、尾空格、制表符、字面 HTML 特殊字符及实体文本。两种宽度逐块比对实际写入参数；真实 Tab 次序、Enter/Space/点击；正常文选范围和公式保持。检查的是 Markdown 的逻辑代码内容，不是原始 Markdown 文件字节保真；文件 CRLF/CR 会规范化，列表前缀、围栏和结构性缩进不属于代码。
- 旧 point-dg 第二节精确片段 post/point-dg/s1-585e193c13c7deea 与包含新按钮的合成文章旧键 post/round26-copy-lab/s1-96dd002d7a9f65bf 均仍定位原题。长行在自身滚动，页面无横向溢出；原跨正文程序化选区 252 UTF-16 单元，按钮与反馈没有进入其中。
- 拒绝、缺接口、同步抛错或无确认 Promise 的 API 不得报成功。手选框只含目标块、readonly、准确全选。代码→代码、章节→代码、代码→章节及代码→换页章节，前次未决时只允许一次写入；延迟回执不得把当前或旧控件误标成功；下一次独立手势可成功。
- 额外用例覆盖本地 Prism 缺失、160 个短块、整篇排版预算回退、行内代码/MathML、私人笔记阅读/实时预览、未保存文章草稿预览。无需新增远端请求或后台服务。
- 真鼠标跨正文选取以及真实 Ctrl+A 在写入未决时执行，再拒绝写入。首个候选虽不抢鼠标焦点，但手选框在正文中增行；中间版虽保住鼠标拖选，却让 Ctrl+A 从 631 字变成 227 字的代码选区。first-candidate.json 保留独立观察及中间版哈希；不能只用 activeElement 判定读者是否开始了其他选择。

**复跑。** Python 3、Playwright、可启动的 Chromium；从本目录运行（环境变量 BROWSER 为可执行文件，DIST 为待验收 dist 目录，BASE_DIST 为基线的 git archive 输出内 dist）。所有临时服务只绑定 127.0.0.1，控件测试只用隔离替身，所有负控均在临时分发副本上执行，不改仓库产品文件。

    PYTHONDONTWRITEBYTECODE=1 python review.py --base --dist "$BASE_DIST" --chrome "$BROWSER" --out before.json
    PYTHONDONTWRITEBYTECODE=1 python review.py --dist "$DIST" --chrome "$BROWSER" --out after.json
    PYTHONDONTWRITEBYTECODE=1 python controls.py --dist "$DIST" --chrome "$BROWSER" --out negative.json

**边界。** 未使用 Windows Edge、实体移动设备、系统剪贴板或读屏软件；不据此承诺真实浏览器一定获得剪贴板权限，也不把本地精确字串写入替身当作实际系统剪贴板端到端测试。

## 最终复核结果

22/22 个独立浏览器场景通过；22 项中已包含上面的内置、合成、回退和隐私分组，不另外累加。两个宽度下真实拖选从开始到迟到拒绝、重试后均逐字相同。Ctrl+A 的所有选中字符在迟到拒绝前后逐字相同；再激活原按钮才进入全选代码的手选框，且不会重复发起写入。代码块成功路径在窄屏（259 px）与桌面（717 px）预格式区中均局部横滚；页面无横向溢出。原有 Node 渲染测试另行运行 10/10，通过不代表另做了全站回归。

10/10 个单点负控均被预定独立断言检出，含错误块、浮动空白、Prism 的 NBSP 损失、手选取错来源、不共享忙锁、跨组件回执过期、无承诺误报、迟到拒绝污染鼠标或 Ctrl+A 选区、私人预览错误启用。每种只在临时副本注入。完整记录：candidate.json / controls.json；两个结果的全部 dist 文件摘要与最终工作树一致。

冻结产品 SHA-256：

- app.js: b5c8f94d541371990894b9a64270a1f25db9f72e7558e9d01fbc402d4ca19d84
- note-render.js: 9847539fbfb00f793adb809ff4f0ec4017197ec4412074aaf14cd2c22d395270
- note-render.css: ef7ebed73866c24358eb7dca7c44a42c0f0686d2277d6ab57e94bd46bbc75dda
- reading-chapters.js: a4cc0718d3b74faa42be64501feb4744d71fe20e766152a599225b91d84043bd

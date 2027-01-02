# #39 / Windows Edge 壁纸像素与排版流量：开发验证

基线 `f5299d6f75ddb6156e4dfa4a2d3dcccd110febc2`（树 `4a08fc2a4761578976ccbc10ef5d0f631b50262d`）。候选测试 `32ba8da4d72f1b20295613e0bd2ef05ca5bea91c`（含像素修订 `5c84bf9`）。两版的产品 `dist` 树均为 `2fea0fb29c62d8cb028a4d46d15dec8db498ee23`。没有修改站点、路由、外观、实际字体/壁纸请求、缓存、存储或发布行为；全部本地合成读者资料。

## 真人 Windows 反馈，不是本轮 Linux 实验

[原反馈](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8303845115)：固定旧版 ad9e878，Windows 无头 Edge 159.0.4402.78。Node 75/75；组合 43/55，其中笔记链接及流量 13/13，引用 11/11。导出用例归类的浏览器内部事件为空，**未证明**重现过更早的 Edge UI 内部事件。11 项 night 门槛失败；320、1280 暗色在额外诊断截图中都只有局部 (3,79) 红通道差 1；320 的参考 (32,34,63) 与页面 (33,34,63)。另有 320 浅色排版 26 !== 25，单跑通过，原日志没有记录多出的 URL 或 initiator。此前另一次[完整 Ubuntu CI](https://github.com/despaoy/zhixing-blog/actions/runs/53278180528/job/164994495997) 444/444（75+363+6），不是 Windows 成绩或本修订 CI。

## 壁纸门槛：比真实像素，不比 PNG 封装

保持开屏状态文字、CSS 设置及计算后的 URL、已完成的具体壁纸资源、与真站 CSS 视口一致的独立参考页和无遮挡边栏。两端的 PNG 都按真实格式解码为 RGBA：必须各为 4×128、精确 2048 个通道字节且全不透明。只允许整个窗口最多 **一个像素的一个 RGB 通道偏 1**；无先验坐标或颜色通道要求；不是百分比、总误差、感知差距或平均数。其余 511 像素必须逐通道相等。不以静默若干毫秒、解码完成、单纯样式名或超时本身判断已绘制。

- `wall-pixels.test.cjs` 使用报告中的确切坐标/RGB；第二个像素、第二个通道、幅值 2、alpha、错误尺寸或数据长度等都被拒绝。`png-control.cjs` 从两份**真实编码不同**的合成 PNG 解码后再比较；见同目录 JSONL。这不是拿到了 Windows 原始截图。
- 浏览器用例把实际的 sakura 字节作为 night 响应，先与独立 sakura 参考匹配以证明错误壁纸确已绘制；再核对 night，真实边栏被拒绝。
- 原有 CSS 响应阻塞、detached Image 已解码仍未绘制、晚开始的原生恢复以及 pending/settled 两种切换触发 GET 的负控保留。没有在任意等待后放行。

## 26 !== 25：归因手段及可重复反例

排版四组共用一个从真实启动完成（含实际绘制、已知请求均结束）返回的游标。初始私有存储快照/滚动/控件/剪贴板/最终快照全在游标之后；不重置、不忽略重复 URL 或 GET 或静态资源。每一步只在测试进程内记录阶段，不向页面插入等待。上下文的全部 request-start 仍是断言依据；可选输出 `READING_TYPE_TRACE=1`，不设置时一旦多请求也输出。显示合成站点已知路径、方法、类型、上下文来源/接收阶段，并列保留页面 CDP 发起方脚本/样式路径与行号（可得时）及 Resource Timing 的 initiatorType/开端时刻。Resource Timing 不会记录未完成、非页面的所有请求；没有信息不能当没有请求。对时间相近且同路径的启动保留独立序列，不猜一一对应。时间相对首阶段，可能为负。未知 URL 只分类，不输出查询、任意目标或内容。

- 原态真实 Linux Chromium 320 浅：一般可见 manga 管线 css、sakura 恢复 img；启动时已有这两笔，后续真实排版和静读动作没有发出额外请求。不能以 Linux 无复现为旧 Windows 的因果结论。
- 受控例不是对历史 Edge 单次失败的归因。先拖住真正的 wall.js，让页面可用，再在操作前释放；仅此对照把 detached Image 设为 CORS，使原生 img 和真实 CSS 请求在请求事件中分开。已绘制、初始请求完成后，真实行距和静读控件都不触发请求；随后只给下一次行距 change 注入同路径 GET。正常两个启动恢复为 img / css（后者 /manga.css），新起请求为行距动作的 fetch，确实被同一个零新增守卫拒绝。即便同样能制造 25→26，也不能说历史 Windows +1 就是这条 GET。不因猜测改产品或设白名单。

## 本地组合与重复运行

Node 24.24.0、Playwright 1.62.1、Linux Chromium 151.0.7922.34 无头 shell，使用固定旧版 ad9e878 的 dist；仅证据中的测试资料。独立负控时间以相应文件记录为准，不能当站点端到端性能。

- Node 全套 77/77（原 75 + 像素边界 2），见 `unit.txt`。
- `three-consecutive-type-runs.txt`：冻结版连续启动三轮；每轮真实 320 浅、320 暗、受控迟到+同路径注入各一次，每轮 3/3，无失败/跳过。每轮两组未注入均 24→24；行距 change 负控均 25→26 且被严格拒绝。重复检查不计为更多独立用例。

- `acceptance-group-1.txt`：冻结版沿用 Windows 组合的筛选条件，57 项（旧 55 + 错壁纸与行距归因两项）。**56/57**：壁纸和排版均通过，既有笔记/流量 13/13；另一个既有引用回退测试在第 176 行等待 `#articlePrintSheet header` 7 秒超时，该测试文件与基线 blob `dd0eb4d92aaed3c417246ba9be19d8c11f48cfff` 完全相同。原 SHA 新进程独测通过（`print-fallback-isolated.tap`）。一次单跑不抹去组合失败，并非已证明负载、站点还是既有夹具导致，不调整或放宽打印断言。保留原始结果，只把本机 checkout 路径替换为占位符。

### Windows 复测

固定同一旧版 ad9e878，在同一终端运行（PowerShell）。`CHROMIUM_PATH` 指本机无头 Edge 可执行文件；沿用既有 `LEGACY_DIST` 指向验证过的旧版 dist。保留所有 TAP 结果，而非只报最后单例。全程本机合成资料。

```powershell
$env:READING_TYPE_TRACE="1"
node --test tests/*.test.cjs
node --test --test-reporter=tap --test-name-pattern="^bibliography:|^note links:|^note link traffic:|^reading appearance:|^reading appearance traffic:|^reading type:|^reading excerpt:|^search context:|^search traffic guard:" tests/app.test.browser.cjs
```

若 320 浅色非注入用例仍有 +1，请对照该用例的 `request trace`：已知路径、method/type、source/owner、initiatorType 和阶段。新请求若在就绪前是正常恢复，与就绪后真的来自控件必须分开；未知来源、未知阶段仍是失败，不能放行。没有可比的原始 Windows 请求明细，也未在本环境实跑 Windows、实体设备、系统打印或读屏器。

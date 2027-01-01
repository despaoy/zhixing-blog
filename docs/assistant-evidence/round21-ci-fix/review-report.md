# 独立审查：#21 精确远程 CI 的旧 file 入口用例

远程失败版本 75196b50ec2f34a2086614bd63d083e1127cfab9（tree 2b64e1fa65ed003b01ff9e491519a5cbf1e14a28）；主协调报告 run 53073731719 / job 164347001983。独立 git archive 展开 dist tests，以 Chromium headless-shell 151.0.7922.34 / Playwright 1.62.1 在仅合成资料、空白 browser contexts 内实测。没有写用户本机文件、真实笔记、账号、部署或联网存储。

## 不同于猜测的根因证据

1. 精确旧用例单独启动5次都通过（review-baseline-five.log）；这说明单次绿灯不足以处理远程偶发问题。
2. 原版未改任何测试或产品，用三个 topic-filter 原用例组合启动四个新进程。第3个进程的旧 file 用例在同一个 .empty waitFor 处实测 30s timeout（review-baseline-combined.log），另外三个进程绿。远程同型故障已在本机复现。
3. 在独立临时树中对原版测试仅加浏览器初始化/事件/原始存储诊断，不改变产品文件、真实 file 路径、另外一页的存储写入或后续断言。一个浏览器内32个隔离 contexts，31通过、1在 .empty 失败（review-repeat-file.log；归纳见 review-repro-summary.json）。成功场景：第2个页面在 seed 前已有934 UTF-16字符的 notes 和同一壁纸设置；写入3篇后的本页读取正确，原页面收到真实事件、新值可读；UI变为0条、保留过期标签。失败场景：两个 file 文档在 seed 前均为 null，于是旧测试分别初始化了两个存储区；写入者实际保存3篇，但原页面仍有旧4篇、无 storage 事件，UI合理保留旧1条结果。**没有共享区变化可供产品监听器处理**。这是浏览器实际 file 存储范围与旧夹具假设不一致，不是仅将等待延长即可解决。在远程那一具体失败没有获知浏览器存储诊断，因此只说同型故障/本机证据，不声称已逐字恢复远程 event trace。
4. 开发初版尝试改为 file opener 也不可作为稳定前提：冻结 393fd36a… 的前2个独立新进程通过，第3个 related popup 的原始未种子 notes 仍为 null（review-opener-candidate-five.log，review-opener-frozen.sha256）。已拒绝和反馈。该中间版即使曾跑通39个跨轮场景、4个真实错误副本，也不能抵消这个失败。另一个比较探针18个上下文中 about:blank 与 srcdoc 各16轮观察到可信事件；2轮读取方 raw 已变但350ms观察窗口内无 event，真正同路径 file popup 还在独立区（review-inherited-file-probe.log）。仅把短观察窗口解释为“未观察”，不宣称浏览器永不派发这些事件。不引入宽松的浏览器安全开关或伪造 StorageEvent。

## 保持业务断言的边界

已有 README 明确 file 存储范围由浏览器决定。不得把一个存储区的私人数据复制到另一未知区来"修复"测试。相反，真实 file 路径的过期 tag、筛选与历史恢复要有确定性覆盖；真正标准同源 HTTP 的两页同步用原生事件完整验证，且另测 file 实际存储区行为。原始公开隔离、选中标签、0结果、清空、无新网络请求断言不放松；不通过延长 sleep 或重试到某个特定浏览器配置获得假绿灯。

独立 user-route 脚本 review-file-ui.cjs 在两个宽度4/4通过，使用**现有未改的 dist**。file 单页通过笔记管理器真实删除，浏览器 Back 保留旧标签为“已无记录”、0结果；返回焦点标题且标签控件仍可 Tab、可见，再清空得到仅剩2篇，公开6篇且不泄露其他笔记。HTTP 为两个独立真实 app 页，使用笔记管理器真实删除，未派发假事件，精确验证可信 storage 事件、跨页实际原始存储值、原选择和焦点不动。种子只写首个实际 fixture 页面，保留旧记录扩展字段；写者没有重新种子。两种入口均从首导航前完整监测固定壁纸的静态启动14资源，交互额外请求0。不将 file 单页历史返回描述为跨标签页同步证明（review-real-ui.log）。

限制：默认 Chrome headless 本机 file/http、合成浏览器资料；不能推广到 Safari/Firefox、真实用户浏览器或系统权限。本轮不是新产品功能，无独立产品补丁。实际 file 两个独立入口不保证同一区；不扩大私有数据边界。

## 标签用例修订候选冻版与验收

- 独立冻结 test SHA-256 52d55fb55e51298a6b1515e9b881b2395c44070c40cd07b334818d66238a5de6；产品 dist 基线 tree ce97336e19b4f2415c7de70f7e6d008c4664ea4c，和原样归档逐文件比对一致。未修改产品。相关哈希在 review-frozen.sha256 与 review-dist.sha256。
- 细审最终测试：真实 file 单页用真实删除/Back 无条件覆盖业务；真实同源 HTTP 另一个独立 app 页必须共享首种 notes 并收到可信事件，无 capability fallback。两者都保留原有 UI 断言并加强清空后剩余记录/焦点。原 file 两页进一步测量真实存储边界，而没有静默放宽：共享且收到事件必须通过原即时 UI、原筛选与焦点断言，并记录 app handler 之后渲染状态；孤立存储写者只写不同的独立合成 fixture，验证两向互不污染，原页通过自身真实删除再验证过期 tag 流程。若实际共享 raw 已变但 1500ms 内未观察 native event，只验证显式导航/Back 后正确读取；不称即时同步，迟到且仍作用在原选中笔记列表的事件也必须正确刷新。
- 冻版终测独立五个新 Node+Chromium 进程：25/25 通过（每进程五个 topic-filter），其中 file 4 次可信共享事件、1 次证实隔离；HTTP 5 次全部原生事件。没有自然碰到最终用例的“共享 bytes 但短窗未观测事件”分支，不能宣称实测自然重现该分支（review-candidate-five.log）。
- 该分支另做受控验证：冻结候选复制到临时树，仅对测试加入 file storage capture-phase 监听器，从 app 与正式观察器之前截断**浏览器实际 Trusted StorageEvent**，不手工派发事件、不改产品。6/6 真实 contexts 通过（5 个实际共享区截获原生事件、正式观察器未收到，显式导航/Back恢复过期标签状态；另1个实际隔离区）。这是受控缺失事件注入，不是自然浏览器故障复现。完整输出 review-capability-control.log。
- 4 个真实产品错误版本均被冻结测试拒绝：忽略私人 storage handler 导致 HTTP 原 .empty 30s timeout；去掉过期标签选项导致 file-history 与 HTTP 失败；公用私有标签词库导致旧两宽 scope 测试失败；交互重新请求合法同路径静态资源导致网络监测失败（review-negative.log）。临时副本用完删除。特别是 HTTP 不接受“共享但无事件”作为通过条件；原即时同步回归可被检测。
- 独立跨轮实际 Chromium 40/40（journal history、entry scope、wall sync、search context/traffic、topic filter、read later）通过，见 review-cross-round.log。各轮均为合成数据，覆盖 #4/#19/#20/#21 及既有入口/壁纸约束。
- 结论：最终测试按实际浏览器边界区分原假设，保留全部产品可实现的旧行为制约，并新增确定性 file 用户路径和强 HTTP 跨页回归；没有靠延时、盲目重试、跨区域复制或放弃原断言求绿。不存在已复现未处理阻塞。

### 复跑说明

在仓库根目录，Playwright 模块可解析，并将 CHROMIUM_PATH 指向兼容 Chromium 可执行文件。归档或临时目录也需设置可解析的 NODE_PATH（若其父目录没有 node_modules）。以下命令只使用合成数据：

    OUT=docs/assistant-evidence/round21-ci-fix
    BASE=$(mktemp -d)
    git archive 75196b50ec2f34a2086614bd63d083e1127cfab9 dist tests | tar -xf - -C "$BASE"
    node --test --test-name-pattern 'topic filter:' "$BASE/tests/app.test.browser.cjs"
    REPEAT=32 node "$OUT/review-file-event-probe.cjs" "$BASE/tests" "$BASE/dist"
    sha256sum -c "$OUT/review-frozen.sha256"
    sha256sum -c "$OUT/review-dist.sha256"
    for i in 1 2 3 4 5; do node --test --test-name-pattern 'topic filter:' tests/app.test.browser.cjs || break; done
    node --test --test-name-pattern 'journal list|entry scope|wall sync|search context|search traffic guard|topic filter|read later' tests/app.test.browser.cjs
    node "$OUT/review-file-ui.cjs" dist both 320
    node "$OUT/review-file-ui.cjs" dist both 1280
    node "$OUT/review-controls.cjs" .
    node "$OUT/review-capability-control.cjs" .

历史失败复现依赖 Chromium 实际选择独立 file 存储区，并非每次失败；复跑未失败不能否定已记录的真实失败。受控 fallback 脚本至少需要六次实际 file contexts 中有一个共享区；如均孤立，会诚实报告无共享区覆盖而不是冒称分支完成。没有更改部署、真实用户数据、产品文件或开发方测试。未提交、未推送。

## 扩展再审：#21 file 收藏 reload 同样受浏览器实际存储范围限制

在标签用例修订后的跨测试过程中又观测到旧 #21 file reload 的同型故障，不应把整个存储区不可见当成只丢收藏。未修改产品 dist。

### 独立旧版红绿实证

- 同一初始归档的旧 file reload 用例单独五个新进程全绿，见 review-reload-old-five.log。
- 只增加旧测试注册次数（不改测试体、初始化、timeout、断言或网络检查）的16个真实上下文：15绿1红，红的第3次在刷新后等待原收藏链接时实际8秒超时（review-reload-old-repeat.log）。
- 独立诊断精确旧用例：24个真实上下文，22绿2红。仅在临时副本增加 pre-seed 存储与 UI 观测，并为诊断缩短等待；上述未改测试 body 的8秒失败独立成立。两个诊断失败中刷新前实际五键均有已注册值（notes、草稿、壁纸、收藏、主题），书架有 rwkv-key；reload 新文档任何 fixture/app 写入前五键全为 null。旧 fixture 由于 wall 为空重种 notes/草稿/wall，旧 notes/draft 看似恢复，而收藏键没有种子，造成假象。这不能证明旧收藏单独丢失，也不证明原先存储域仍留在浏览器何处。见 review-reload-probe.log 与 review-reload-summary.json。
- 静态检查 product 无整体清理旧 store 的页面退出逻辑；候选实际记录跨文档应用存储操作，无异常 clear 或早先旧记录写入。用浏览器真实 pre-boot 值判定，而非靠收藏链接是否出现猜测原因。

### reload 域阶段的联合冻结验证（中间版）

- topic-filter 测试保持 52d55fb55e51298a6b1515e9b881b2395c44070c40cd07b334818d66238a5de6；read-later 测试 SHA-256 c4a3b3dcbefa7ff02ce2cb61b7a11f42226925128e6a88f82ff4b76814c9172b。共同冻结清单 review-final-frozen.sha256。全产品 dist SHA 清单与基线一致。
- 确认新 file 用例并非跳过旧加/删/返回：真实文件首页键盘添加、打开阅读页取消、返回书架0、回首页再加、原 notes/draft 精确不变，全部在 reload 前无条件检查。记录五键真实内容和跨文档写操作。新文档任何 fixture/app 写之前亲自读取五键；若任何一键可读，**全部旧值必须逐字相等**，真实收藏必须恢复、可键盘移除，旧 notes/draft 仍精确。仅五键全不可见才允许新空存储路径；验证真实空书架、notes/draft/bookmark 均为 null，不重种它们也不假冒恢复，无额外应用删除/写入。为固定壁纸监测仅测试夹具可在新 scope 初始化 auto:false，旧主题同值初始化仍独立计入基线。HTTP 两宽原刷新用例无条件要求恢复，不用 file capability 降级。
- 最终候选18个实际 Chromium file contexts：18/18，15次自然保留全部旧键并恢复收藏，3次自然全部不可见且正确不伪恢复。每次均先实测 file 同文档完整保存/阅读/取消/返回/再保存。测试体完全不改，仅增加注册次数（review-reload-final-repeat.log）。
- 最终联合冻结五个新进程各9个用例，45/45（旧标签和新 file 路径、HTTP 两宽的实际刷新、孤儿清理；file reload 此处自然3次全部恢复、2次五键都不可见）。各 file 流程网络监测仍从初次导航前开始，逐文档真实静态启动，关闭自动壁纸，交互0请求；不追加产品权限或网络。（review-reload-final-five.log）
- 独立故障对照（review-reload-controls.log）：真实 product mutation 仅 reload 忽略已存 ID，在无条件 HTTP 原用例中8秒失败；product mutation reload 主动删除收藏，file 跨文档写入审计拒绝；在6个临时 file contexts 中，仅当实际有原五键时受控删掉 bookmark 后再进行正式 pre-boot snapshot，4个命中部分缺失均被严格原值断言拒绝，余2个为自然整域不可见（不将它们算为部分缺失控制命中）；受控清空临时合成存储后保持正确新空路径通过，恢复旧夹具的 notes/draft 重种错误立即失败。后两项是受控情况，不是自然丢域发生率。

### 使用限制与复跑

未保证 file URL 下任意重新加载或独立页面能访问同一存储域；这取决于浏览器而非收藏功能可随意合并的跨区数据。不能因新文档全空断定旧资料永久删除或必然存在于某处。需要可靠固定入口与跨页同步，使用受支持浏览器的固定本机 HTTP origin；不宣称保障所有浏览器实际存储策略。测试中没有自动恢复用户数据，没有账号/服务器/部署行为。

    OUT=docs/assistant-evidence/round21-ci-fix
    sha256sum -c "$OUT/review-final-frozen.sha256"
    sha256sum -c "$OUT/review-dist.sha256"
    node "$OUT/review-reload-repeat.cjs" "$BASE" 16
    REPEAT=24 node "$OUT/review-reload-probe.cjs" "$BASE/tests" "$BASE/dist"
    node "$OUT/review-reload-repeat.cjs" . 18
    for i in 1 2 3 4 5; do node --test --test-name-pattern 'read later: (local file|real keyboard|stale removed)|topic filter:' tests/app.test.browser.cjs || break; done
    node "$OUT/review-reload-controls.cjs" .

所有异常测试都在临时合成浏览器资料中进行；控制脚本中的临时清空仅是故障注入，绝非对真实存储的操作。原始浏览器偶发症状靠自然实际样本证明，不由故障注入冒充。产品文件、共享开发测试和交接未由独立审查直接改动。

## 同文档测试同步屏障：521d4c2a 版本

c4a3b3dc 中间版虽在独立五冷45/45、18次 file reload 和跨轮40/40 通过（review-reload-final-cross-round.log），开发的更长实际运行仍捕捉一例新的测试同步问题。加入同文档“先储存、从书架打开再取消”步骤后，通用 a[href] 可以在 hash 已经变为 #later、但浏览器尚未派发 hashchange 并渲染新书架时，匹配原首页同 ID 的卡片。此时实际从的是尚未卸载的首页链接，并不真的从书架阅读，回链预期 #later 不成立。新用例必须在导航后等到实际书架 heading 获得焦点、URL 为 #later、书架容器内对应链接存在，并显式断言阅读页返回链接是 #later。没有放宽任何收藏/存储/隐私/网络断言。

独立冻结开发新 read-later SHA-256 521d4c2a813c12af8bfee8bfb5a0847bea32956f12c893e22590d818173f71d8（topic-filter 52d55fb5 不变，dist完全不变），清单 review-route-final-frozen.sha256。独立受控实验复制原/新实际测试到临时树，仅在 test init 延迟首个 native #later 的 hashchange handler 1200ms；保留产品文件、实际键盘动作和测试断言。旧用例两组均真实8秒焦点等待失败，点击时 hash=#later，但 home=true/shelf=false，真正回链为 #articles；新版两组通过，点击时 home=false/shelf=true，真正回链为 #later，含实际自然全键恢复与全键不可见各一组。完整 trace review-route-delay-control.log。这是明确的受控时序对照，不宣称其为第二组独立自然复现；开发已有自然时序红记录。

最新冻结版重做 reload controls：HTTP 故意忽略实际已存 ID 和 file 擅自删收藏均被拒；6次受控部分缺失中5次实际命中（保留其他键、只删收藏），5次都被严格原值断言拒绝，另1次自然全域不可见不算部分缺失；受控全域空路径正确，伪造 notes/draft 重种被拒，详 review-route-final-reload-controls.log。

此处候选仍仅是 test fixture/等待条件变化，不改变 app 实际逻辑。用户对真实 file 浏览器存储范围的限制同前。不把条件判断用于 HTTP、不跨存储域搬运私人数据、不延长正常产品测试等待或靠重试掩盖缺陷。

### 最新联合冻版结论

521d4c2a + 52d55fb5 的最新独立五新进程联合回归 45/45（review-route-final-five.log），五组自然 file reload 均全部保留，五组 file 双页均观测共享原生事件，五组 HTTP 均标准同源共享事件；不把这5轮冒称自然覆盖全域不可见。随后不改最新测试体、仅重复注册的18个实际 file contexts 全部通过（review-route-final-repeat.log），自然17次五键全部恢复、1次五键 pre-boot 都不可见且无伪恢复。连同最新 controlled route 2旧红2新绿及最新 reload 故障对照，该联合候选覆盖了真实 file 路径的两类自然结果和正确等待实际书架渲染。前一阶段 topic 的双页自然隔离/共享和受控未观测事件证据仍适用于同一未改的 topic 测试；产品完全相同。最新主 checkout 两 testcase SHA 与独立冻结清单已核对一致。无已知阻塞；完整全量 CI 结果由主协调另行核验，不由此专项结果代替。

最新复跑：

    OUT=docs/assistant-evidence/round21-ci-fix
    sha256sum -c "$OUT/review-route-final-frozen.sha256"
    node "$OUT/review-reload-repeat.cjs" . 18
    for i in 1 2 3 4 5; do node --test --test-name-pattern 'read later: (local file|real keyboard|stale removed)|topic filter:' tests/app.test.browser.cjs || break; done
    node "$OUT/review-reload-controls.cjs" .

route delay 对照需要 c4a3b3dc 与 521d4c2a 两个完整临时 dist/tests 冻结树作为脚本 review-route-delay-control.cjs 的两个参数；全产品无需变化。证据清单 review-evidence.sha256 包含所有独立阶段日志及报告，未提交、未推送或部署。

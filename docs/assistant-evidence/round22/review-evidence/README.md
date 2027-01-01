# #22 独立复核：分别看存储原串、可信事件、实际按钮与观察器

**范围。** Linux x64，Node 24.24.0、Playwright 1.62.1、Google Chrome for Testing headless shell 151.0.7922.34。Git 归档交接输入 `356d4c375d940d5c8e0e349fce43d31c7acd93bb`（tree `f718adc99770a7577f87d369bdae55474033f6e8`），未用其他回合的工作副本代替基线。用 SHA-256 核对 `dist/` 的全部 26 个文件（`dist-same.sha256`）；候选应用与基线逐字节相同，改动是双页用例，不是用户书架数据或写入协议。Windows Edge 159、实体设备及原用户编译环境在本机均不可验证；没有原失败时的字节串、事件、锁或帧时间线。**无法回推那个 8 秒究竟发生在哪一层；不能声称修复过丢收藏，不能把同时编译说成根因。**

### 1. 原入口与双页实测

- **原始断言未插桩**：旧版两页用例用 5 个新的 Node/Chromium 进程运行，5/5；用户给出的完整正则用 1 个新进程运行，28/28；见 `baseline-cold-*.tap`、`baseline-targeted.tap`。应用与测试原始哈希见 `baseline-source.txt`。
- **独立探针** `probe.cjs` 用实际 HTTP 页面、真实鼠标 click、原生 Web Locks 与原生 localStorage；没有手发 StorageEvent、写 DOM 或强制重载。保存页与接收页同源；不同的测试 URL 参数只用来查清事件的源页面。加入书架的是随站点交付的两个演示文章 ID（A=`point-dg`、B=`rwkv-key`）；本机私人笔记和草稿仅为隔离临时合成记录。正常路径不替换 app.js，按 SHA-256 检验所有启动响应的内容。
- **门控并发**：点击前先真实持有同名锁；两页均真实点击，实测 1 个持有者、2 个待处理请求及 2 个不同 clientId 后才解锁。并行提交的 5 轮里，首阶段真实取得锁并写入的顺序 P→Q 两次、Q→P 三次；另明确指定 P/Q、Q/P 提交顺序各测一轮。每轮先测不同 ID 并发加、同 ID 并发删，再测同 ID 并发加。各阶段在本轮锁的等待者和持有者均清空后验证结果，防止第一次写入的瞬间状态被当成最终成功。
- 7 轮 × 3 阶段全部收敛；**每轮共 4 次写、4 个可信对端通知**：不同 ID 的两个集合元素需 2 次写，双删与双加各只应产生 1 次写。收到的真实事件均 `isTrusted`、`storageArea===localStorage`、来源为相反页面。每次都核对两页原串/集合、两个按钮的 aria、可见动作文字与无障碍名称；私有两库原串不变，除启动已有的主题写之外无旁写。
- 每次新建页面之前即记录网络，壁纸固定 `auto:false`。每页逐项核对 14 个同源启动 GET（文档、2 CSS、10 JS、漫画壁纸）；无请求体、响应完成、资源类型和内容哈希符合预期。正常交互阶段请求为 0，故意再取相同壁纸的对照必须报错。记录在 `baseline-verified.json`，含受控模式、真实队列、回调内读/写、原生事件、属性变化和最终状态。显示 `visibilityState=visible` 不等于桌面窗口在前台；这里不把它写成真实隐藏标签。
- **不仅是两个活标签读到同一份缓存。** `reopen.cjs` 在隔离的持久配置里从空书架开始，真实并发点击 A、B；记录双方的原串与可信通知后，正常关闭整个 Chromium。新启动的另一 Chromium 进程使用同一配置、同源，**应用脚本运行前**即读到完全相同的 `["point-dg","rwkv-key"]`；实际书架显示两篇，各页启动后的交互均无额外请求。首次两页和重开页均核实完整的 14 个启动 GET。见 `reopen.json`。验证的是正常退出/重开，不是断电、异常退出或文件系统耐久性承诺。

### 2. 同样超时，不是同一原因

`scheduling-final.json`：两个独立 Chromium 受控实验用相同真实保存操作（Q 加入 B、P 接收）与 8000ms 上限，同时运行旧 rAF 属性判断和候选的相同 ID/属性 attached 判断。没有修改收藏生产处理函数。

- **仅停 P 合成帧**：显式 beginFrame 控制，启动和壁纸加载完成后停止发帧，在 B=false 时启动观察；P 普通任务仍能执行。Q 写入后，P 收到可信事件：两页已有相同原串且 B=true。本轮独立观测在 716ms 已读到两页真实 DOM 正确；旧观察器只采样 1 次、8107ms 超时，候选断言在 1132ms 通过。测得的时间只描述该次实验，不是用户设备的性能。这个对照证明**能**有等待误报，不证明 Windows 的那一次就是这样。
- **阻塞 P 原生事件任务**：另一次仅暂停 P 的 Chromium 虚拟时间，Q 继续正常运行。8 秒检测点，双方读存储均已含 B，Q 显示 true，P 未收到事件且仍显示 false。旧/新判断分别在 8019ms/8005ms 超时；解除控制后观察到真正的事件，P 才变 true。这个阶段**确实还没刷新**，不能因为存储正确就把超时算通过。虚拟时间是人为控制，不能称为后台真实调度策略。
- **接口误用实测**：真实空队列下，旧 `waitForFunction(async k => (await navigator.locks.query()).pending...===2)` 正常给出值为 false 的 handle；它本身不能证明两个写者排过队。与对端 UI 超时是两件事。候选在 Node 侧检查已解析的快照。
- **额外边界**：该 headless 目标接受 lifecycle frozen/active 命令，但未见该标签发出 freeze/resume 或 visibilitychange；不以发出命令冒充真正冻结、恢复或前后台实测。上述两组实际可区分的对照依赖的是其观测到的帧/事件/DOM，而不是这个命令。

### 3. 负控和复跑

- 独立探针在原应用副本验证 5/5 个故障会被拒绝：第二个集合写丢失（真实原串缺一条）；阻止 P 的事件进入应用（P 的 aria 真的没变）；把同 ID 的目标状态误改成盲切（双删反向加回）；只改错可见动作标签（aria 仍对也不能算成功）；相同壁纸额外 GET（不能因路径相同而放行）。这些是不同的测试故障，不是发现了五个产品缺陷。
- 冻结候选 `9e5eea6268704772fbabe331ac59fc13fd1631fe9ec5bfdde47e4e85fff8feb8` 的单项五个新进程 **5/5**，按用户原完整正则独立合跑 **28/28**。真实候选的源与日志见 `candidate-source.txt`、`candidate-cold-*.tap`、`candidate-targeted.tap`。实际候选的 6 个一次只改一处的负控在全新临时副本运行，`mutants.py` 同时要求**原测试失败**和**符合该变体的失败阶段/诊断**，不把安装或启动失败算“检出”。6/6 按预期检出：仅存一个 ID；两 ID 已存但忽略事件导致 P 的 B=false；两次取消竟再加回 A；正确集合但空操作多出一次 setItem；门锁只等到 1 个写者；同壁纸额外 GET。各项的实际代码/脚本 SHA、队列和两页最终状态见 `candidate-mutants.json`、`mutant-*.tap`。
- 五次单项是五个新进程，独立探针与变体不是把 28 项官方定向套数重复计数。没有测新一轮远端 CI、真实 Windows/DWM 或手机，没有把本机结果当作用户验收。

从仓库根目录运行（本机须已安装 Node 24、Playwright 和对应 Chromium；`NODE_PATH`、`CHROMIUM_PATH` 指向本机实际安装）：

```sh
R=docs/assistant-evidence/round22/review-evidence
BASE=$(mktemp -d)
git archive 356d4c375d940d5c8e0e349fce43d31c7acd93bb dist tests | tar -x -C "$BASE"
node "$R/probe.cjs" "$BASE/dist" /tmp/zx22-locks.json 'natural*5,pq,qp,lose-write,ignore-event,blind-toggle,bad-label,extra-traffic'
node "$R/probe.cjs" "$BASE/dist" /tmp/zx22-scheduling.json 'async-check,frame-only,blocked-receiver,freeze'
node "$R/reopen.cjs" dist /tmp/zx22-reopen.json
OUT=$(mktemp -d)
python3 "$R/mutants.py" . "$OUT"
P='^topic filter:|^search traffic guard:|^read later:|^journal list, keyboard focus|^search context:|^studio search: 320px|^a directly opened article'
node --test --test-name-pattern="$P" tests/app.test.browser.cjs
for i in 1 2 3 4 5; do node --test --test-name-pattern='^read later: real two-tab' tests/app.test.browser.cjs || break; done
```

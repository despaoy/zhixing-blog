# #22 第二次独立复核：Windows 报告的真实收藏丢项

## 结论与可追溯版本

这次不是只有观察器误报。用户在 Windows x64 / Edge 159.0.4402.78 / Node 24，实际看到两个 queued writer 分别写 singleton、彼此收到原生事件、最后共同读到一个 ID；另一次同 ID 操作重复 setItem。以用户本地记录为数据损失证据，不能因先前 Linux 或远端 CI 通过而否认。无需假定负载是原因。

当前浅克隆反馈提交为 `1417cc1307286a67b46aa1959471b08928c04bbb`，raw commit parent `6bd4e0cdd8aeb9c8ac85eed3aaa08fc0493130bd`；主代理从 GitHub 核对该提交只修改反馈文档。独立从反馈 commit 归档 dist、tests 至临时目录；其 dist tree `ce97336e19b4f2415c7de70f7e6d008c4664ea4c`、app SHA `4232bdd4977a08ed8e36a8a46bfaa48b1e35a3ca16499d6ca83391ae3a7d1f0f` 与上轮冻档相同，定向测试 SHA `9e5eea6268704772fbabe331ac59fc13fd1631fe9ec5bfdde47e4e85fff8feb8` 亦相同。未声称本地拥有 parent 的 Git 对象。见 `source-baseline.txt`。

最终候选单独拷贝到临时目录，核对：

- `dist/app.js` SHA-256：`5d75ff5616c782406f71c973a993f6a784083dcf6c79064c48ca1314fdc8702e`
- `tests/read-later.browser-cases.cjs` SHA-256：`0c741c064f5aeaad2e81b5f499490a5bd142af2c595b796a846e26eaec1f76fc`
- 完整文件哈希见 `source-final.txt`。

独立按用户原整套正则重跑最终实物，加入新覆盖后 **35/35**（保留旧 28 项，新增 7 项），见 `final-targeted.tap`。这不是全量 CI 或真实 Windows 复验。

测试环境为 Linux、Node 24.24.0、Playwright 1.62.1、Google Chrome for Testing 151.0.7922.34 headless shell。使用随站点交付公开示例文章 ID，私人笔记、草稿均为合成数据。**没有 Windows/Edge 159 运行环境**；这里不声称复现未经人为控制的 Windows 浏览器内部缓存失效，也不声称用户原先丢失的收藏已恢复。

## 基线红：真实存储写入、真实通知，控制第二写者看见过时读取

`stale-model.cjs` → `baseline-model.json`；在实际 Chromium HTTP 页面进行 6/6 个受控重现：

- 用户两个真实点击后，独立等待一把持有锁、两个待处理锁请求、两个不同客户端。分别指定 P/Q 或 Q/P 加入顺序。
- **仅对第二个真正得到锁的业务 callback 的 v1 getItem 返回先前的串**。同时调用浏览器真正 getItem 记录它实际已更新的字节。不是伪造 storage event，没有改 setItem/removeItem，没有改 app.js。
- 不同 ID 两加：两种次序都真实写了两个 singleton、双方各收到可信原生通知；两页最终都只读到第二个写者的一个 ID。这个受控模型与用户反馈的失败形状一致。
- 同 ID 双加/双删：两种次序，每次都调用两次 setItem（第二次未改变原生 bytes，因此只有一次原生对页通知）。基线原本的「end state 而非 blind toggle」逻辑仍被过时读破坏。
- 这里证明旧架构对 stale read 脆弱，不推断具体 Edge 缓存内部实现。旧 Web Locks 保护回调秩序，不保证两个渲染器的 localStorage cache 具有事务型 read-after-write 可见性。

## 候选设计审查

以单个 IndexedDB 记录 `zx-read-later-v2 / shelf / ids` 为权威集合。真实 readwrite transaction 内读取、检查目标状态、只在改变时 put；等待 native `complete` 才报告变更/发通知。继续保留 Web Locks 兼容/门控边界，但事务才是持久化层不丢项保证。通知内容固定 `changed`，不携带 ID；收到通知只读事务，读取代数防止过时回调覆盖新结果。正常恢复靠新的读取，不凭 event payload 更新集合。

迁移边界：被动阅读通过中止只读 open 的首次 upgrade，不持久化收藏 schema/记录；首次有效改动导入验证过的 v1 原串；成功提交后才尝试移除旧串；初次事务 abort 可留下空 schema，但没有 ID 记录、没有逻辑提交，旧串原样保存。已有权威记录（含空数组）从不回退到旧数组。这也避免清理失败残留旧串时复活书签。坏旧串和坏权威记录均 fail closed。旧版本脚本同时写 v1 并不能由跨 API 机制原子迁移，README 要求先关闭/重新加载旧版页面；这是明确兼容边界，不是已经修复混合版本写者。

## 最终候选独立实测

`candidate-browser.cjs` → `final-concurrency.json`（10 项）、`final-boundary.json`（16 项），全部 26/26。另增强重开单测见 `final-restart-process.json`，属于同一场景的复核，不重复计数。

|类别|具体断言|
|---|---|
|不同 ID + 同 ID|P→Q、Q→P，各测空 legacy 和已有 C 两种起始状态；第二页旧 LS 读被强制为最初旧串。真实一门锁+两写者排队；等所有相关锁完成才检查。不同 ID 本轮 exact 2 次 committed put，同 ID 双删、双加、双删 B each exact 1 次，无多余 put 尝试；每次独立打开真实 readonly 事务读 authority，核对全部 aria 值/实际按钮文字；一 commit 一固定字符串通知，时间在事务 complete 后。|
|事务独立性|故意绕过 Web Locks 协调器，仅使回调并发；原生 IDB 交易仍产生两次完整提交且 A/B/C 并存。该对照不是产品允许缺锁，产品在缺锁时禁止写。|
|迁移|正常迁移；故意让 removeItem 拒绝；清失效 ID，移除最后一个书签，保存明确空数组；重新注入旧串后进目录也不复活。只读初始无 shelf DB。|
|异常保护|旧串已损坏、启动后才损坏、已迁移权威记录被测试写入错误形状、缺整套 IDB API、缺 Web Locks；公开文章可正常阅读，原位数据未被自动覆盖。原壁纸模块在 IDB 整体不可用时会有既有自定义壁纸告警，不当成收藏新故障。|
|真实 rollback|让原生 put request success 后立即 abort 真实 transaction：首次失败旧串保留，空 schema 中没有收藏记录；已迁移失败 authority 字节结构完全不变；没有成功回执。|
|通知与时序|在既已正常迁移状态下抑制发送端真实 BC 通知；对页显示 B=false、真实事务读 authority 已有 B；真实进入书架或 focus 恢复触发重新读取，接收页 0 写。focus 这一组配合 bringToFront + 合成 focus 事件，明确不是实机后台调度复现。另持有一个已完成旧读取的 JS oncomplete 回调，另一页真正写入 B、新读显示 B=true 后释放旧读，仍保持 B=true。|
|导航/焦点|待锁后已经离开页面的旧意图不提交；真实远端增/删保持当前书架链接或合法邻居焦点；read failure→Back 恢复原链接；延迟补齐时用户真的 Tab away 不抢焦点；遗漏通知时缓存邻居 C 而实际选中 A 已恢复，Back 后聚焦正确的 A。两个较早修订的独立失败记录 `regression-route-back-delay.json`、`regression-return-stale-neighbor.json`，最终重跑均转通过。|
|隐私/读操作|从私人笔记到私人详情、草稿箱、草稿编辑的独立路线无一个 shelf DB open；私人内容/草稿从不生成收藏按钮。每个 HTTP fixture 核对两个私库原串与初始相同。没有旧 v1 写回（仅测试的故障注入写例外），没有未授权旁库写。|
|file 与重开|真实 file:// 当前测试页加入、取消、再次加入，刷新后此次观察到 IDB 记录保留，真实书架恢复。不同浏览器/存储作用域未实测，不推出普遍 file 持久性。另临时持久 profile，正常关闭整个 Chromium 并启动另一 PID（实测 62→164），同一配置同源真实读回同一 IDB 记录，实际书架恢复；不是断电耐久性保证。|

每次隔离 context 创建后、应用导航前开始监测请求，并固定壁纸 `auto:false`；逐请求核对启动类型、GET、无 body、成功响应结束和真实 wallpaper 装载；交互阶段不允许额外请求。独立 26 个正常/故障保护场景都未观察到交互额外请求或未处理页面错误。

## 八个单点负控（全部真实最终版本的隔离副本）

`mutants.py` → `mutation-summary.json` 和 `mutation-*.json`。对 5d75ff56 冻结 app 每次只改一个锚点，实际浏览器正常启动，8/8 在目标断言处失败，不计安装或启动错误：

1. 丢第二个集合 put。
2. 放弃 transactional read、重新用旧 legacy RMW。
3. 按当前值盲切同 ID，而非应用明确意图。
4. no-op 也 put。
5. 忽略变更通知。
6. commit 之前就删旧串（事务被中止后旧数据丢失）。
7. 空记录误认作未迁移，重新导入已退役旧串。
8. 移除异步读取 epoch，过时回调覆盖新界面。

生产及候选正式 tests 未受这些独立变体改写；无提交、推送或部署。

## 复跑

从仓库根目录，已安装 Node24 / Playwright/Chrome，设本机 `NODE_PATH` 与 `CHROMIUM_PATH`。基线若拥有完整 Git 历史使用原反馈父提交归档；在本次浅克隆使用经核对只改反馈的 commit。

```sh
R=docs/assistant-evidence/round22-fix/independent
BASE=$(mktemp -d)
git archive 1417cc1307286a67b46aa1959471b08928c04bbb dist tests | tar -x -C "$BASE"
node "$R/stale-model.cjs" "$BASE/dist" /tmp/zx22-base.json
node "$R/candidate-browser.cjs" dist /tmp/zx22-concurrency.json 'normal-pq,normal-qp,empty-pq,empty-qp,bypass-lock,restore,migration,cleanup-fail,abort-first,abort-later'
node "$R/candidate-browser.cjs" dist /tmp/zx22-boundary.json 'legacy-invalid,db-invalid,invalid-after-boot,no-idb,no-lock,missing-event,missing-event-nav,delayed-read,navigate,focus,private,passive-private,route-back-delay,route-tab-away,return-stale-neighbor,file'
OUT=$(mktemp -d)
python3 "$R/mutants.py" . "$OUT"
P='^topic filter:|^search traffic guard:|^read later:|^journal list, keyboard focus|^search context:|^studio search: 320px|^a directly opened article'
node --test --test-name-pattern="$P" tests/app.test.browser.cjs
```

实机验收仍须用户 Windows Edge 冷进程与原合跑命令；尤其核对两次 singleton 不再出现、同 ID 无重复 commit、最新 IDB 记录跨正常退出保存。不能从 Linux 代替 Windows 结果；要保留用户之前的数据备份，已经丢失的 ID 无法由新事务找回。

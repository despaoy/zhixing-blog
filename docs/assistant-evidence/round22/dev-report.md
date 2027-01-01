# #22 双页收藏：开发复验

基线 HEAD `356d4c375d940d5c8e0e349fce43d31c7acd93bb`（仅在 #21 修订后补交反馈），tree `f718adc99770a7577f87d369bdae55474033f6e8`。使用 Node 24.24.0、Playwright 1.62.1、Linux Chromium headless shell 151.0.7922.34；空白浏览器资料和合成文章/私人笔记/草稿，固定环回 HTTP。同一轮用户 Windows Edge 159 首次合跑 27/28、其后单跑五次及合跑复验均过；原失败没有逐事件记录。没有将 Windows 并行编译定为成因，也没有证据表明那一次的收藏已经落盘或确实丢失。

## 从实际失败条件区分三件事

1. **旧用例自然跑不出同一失败。** 精确原命令 28/28；只增加旧并发测试的注册次数、不修改其测试体或超时，16 个独立 context 的相同测试 16/16。另 6 个带观测的真实双页用例在默认帧调度下通过，记录了实际 exclusive grant、写入前后 JSON、原生 storage（可信、来自 localStorage）、两页按钮 DOM、document.visibilityState/hasFocus。观测会增加执行耗时，不能用这组数据逆推 Windows 的时间线。原始数据在 `dev-lab/base-suite.log`、`base-repeat.log` 和 `native-v2.log`。
2. **开闸条件本来就有假阳性。** 旧 `waitForFunction(async ...)` 并没有检查返回 handle 表示的布尔结果。在这一精确 Playwright 版本，用一个始终 resolve false 的 async 谓词实测能立即完成、handle 为 false（`promise-probe.json`）。程序检查的是 Promise 对象是否 truthy，然后将它兑现为返回值。测试若没有检查该返回值，不能证明确实排进了两个请求。仅在诊断副本中将 Q 真正提交第一把 Web Lock 请求推迟 900 ms，用 p/q 两个真实点击。旧用例 2/2 在真实查询仅 1 held + 1 pending 时开闸，整项却通过；候选 2/2 守住同一把 gate，实际观察 1+1 后继续等到 1+2（两个不同 client），其余原断言也通过。表明旧覆盖有漏洞，并不等于该漏洞造成 Windows 超时。见 `queue-old.log`、`queue-new.log`。
3. **状态已变，等下一帧却可报红。** 只在受控诊断中，对第一个 Chromium 页使用 CDP 的真实 BeginFrameControl。照常交付帧并完成首页资源和点击；在两写者入队、释放测试 gate 后，短时延后 Q 已获得的第一把真实排他锁的回调，并先暂停 P 的合成帧。先看到 P 的 B 未选中，再让 Q 的真实回调执行；不构造 StorageEvent、不中断 JS 任务、不改 dist。P 和 Q 最终均读到 A+B，双方相关按钮的四个 aria-pressed 都为 true，两页收到对应的 isTrusted=true 且 storageArea===localStorage 的原生事件，真实锁已清。P 特设的下一帧探针在检查期间是 0。旧等待 3/3 在原 8000 ms 超时，候选 3/3 用相同 DOM 条件在 P 无新帧时完成（`frame-old-final.log` / `frame-new-final.log`）。该探针专测首个竞态及原有合并/私有/零新增请求断言；后续相同 ID、书架焦点的完整操作另用默认真实帧调度的完整测试跑。两个 headless 文档可都报告 visible；这是**可控帧交错**，不是实体 Windows 后台页模拟，也不是自然失败频率或真实显示器像素验证。

## 仅改这一个双页用例

- 以与原来相同的 8000 ms 为上限，Node 端等待实际异步 locks.query 返回并断言：同名 exclusive 锁 1 个持有者、2 个排队者、两个排队 clientId 均非空且不同，持 gate 的 P 也在队列里；关闸至条件得到实证。在失败诊断中保留最后一份查询和实际 UI/存储，不把 Promise 或一次固定 sleep 当检测。
- P.B、Q.A 等原等待改为定位精确 ID + 相同 aria-pressed 值的**附着节点**，而非按 RAF 采样谓词；原标题、列表、焦点、点击操作不变，不唤醒/切前台，不通过 reload 或手工 refresh 救测试。
- 同时核验两页的真实 JSON 和四个 aria-pressed；逐笔匹配彼此可信同源 localStorage 事件的 exact oldValue/newValue、source URL 及真正发生的 setItem，验证第一笔可由任一页先写。相同 ID 并发**取消和添加**每次都只产生一次存储操作，另一个请求无操作，然后回到原本的书架焦点场景。未缩小公开/私人隔离或请求拦截，未新增用户访问记录。业务 dist tree `ce97336e19b4f2415c7de70f7e6d008c4664ea4c` 不变。

## 冻结复验和故障对照

候选只改 `tests/read-later.browser-cases.cjs`（SHA-256 `9e5eea6268704772fbabe331ac59fc13fd1631fe9ec5bfdde47e4e85fff8feb8`）。原 28 项合跑 **28/28**，含 #19/#20、file/HTTP、键盘焦点与网络守卫，完整结果 `dev-lab/frozen-28.log`。另起五个新 Node + Chromium 进程，冻结并发用例 **5/5**，无跳过/取消（`dev-lab/frozen-five-cold.log`）。该次合跑 file reload 五键保留，不代表浏览器保证每次保留。

- 各自在临时产品副本实跑：① 将本应在锁内的读移到点击时，两个 writer 都写了一次，却最终均只见 A，被原合并断言拒绝（`fault-lost.log`）。② 把同 ID 无变化也改成重复 setItem，真实最终字节和按钮表面都正确，仍因多写一次 2≠1 被候选拒绝（`fault-noop.log`）。前一轮重复写负控进程曾因无完成输出主动停止，未记为命中；采用相同负控单项新进程实得上述结果。未延长原任何产品测试等待。
- 另外两个仅供诊断的早期控帧用例未纳入通过计数：最早一版缺少 shell 所需的 compositor-stage 参数，测试未走到观测点；另一版确认修订观察器在停帧时成功，但继续在人为控制 compositor 的环境里运行之后的真实点击，点击稳定性等待超时。最终帧探针范围明确截止于**原首个并发合并断言**，其后完整用户路径依靠未改变帧调度的真交互验收，不把单阶段 3/3 记成完整三轮并发用例。
- 原始日志仅规整行末空白/终端颜色，未改计数或诊断值。正式工作树无产品修改，未提交、发布或部署。

## 复跑

在仓库根目录，预先可解析 playwright@1.62.1，可选 `CHROMIUM_PATH` 指向相同版本的 Chromium（frames 诊断专用支持 BeginFrameControl 的 headless shell）。仅 Node 24 和浏览器测试期间使用这些依赖。用临时目录复跑，不需要账号：

```sh
O=docs/assistant-evidence/round22/dev-lab
BASE=$(mktemp -d)
git archive 356d4c375d940d5c8e0e349fce43d31c7acd93bb dist tests | tar -xf - -C "$BASE"
sha256sum -c "$O/frozen.sha256"
node "$O/promise-probe.cjs"
node "$O/frame-probe.cjs" "$BASE" natural 6
node "$O/frame-probe.cjs" "$BASE" queue 2
node "$O/frame-probe.cjs" . queue 2
node "$O/frame-probe.cjs" "$BASE" frames 3 # 预期原 DOM 等待报红
node "$O/frame-probe.cjs" . frames 3
node "$O/faults.cjs" .
node --test --test-name-pattern='^topic filter:|^search traffic guard:|^read later:|^journal list, keyboard focus|^search context:|^studio search: 320px|^a directly opened article' tests/app.test.browser.cjs
for n in 1 2 3 4 5; do
 node --test --test-name-pattern='^read later: real two-tab queued' tests/app.test.browser.cjs || exit 1
done
```

Linux 测试不能认证 Windows Edge 真后台、实体手机或系统磁盘持久性。若 Windows 原命令再失败，日志会保留开闸前最后一组锁、原生事件/字节、两页实际 DOM 与可见状态，可据此区分未进队/丢写、事件未到/到而未更新或 DOM 已更新但观察器无进展，而非仅据超时猜测。

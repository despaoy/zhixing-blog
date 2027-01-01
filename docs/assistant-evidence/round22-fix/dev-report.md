# #22 Windows 第二轮：从测试误报修订转到业务事务修复

## 精确基线和证据界限

工作基线 `1417cc1307286a67b46aa1959471b08928c04bbb`（owner 补交反馈，tree `f3e6bab514bc2fb88624c8bd0a11ae869a8f23d7`），旧业务 SHA-256 `4232bdd4977a08ed8e36a8a46bfaa48b1e35a3ca16499d6ca83391ae3a7d1f0f`，旧测试 `9e5eea6268704772fbabe331ac59fc13fd1631fe9ec5bfdde47e4e85fff8feb8` 与 #22 测试修订一致。

用户 [Windows 第二轮反馈](https://github.com/despaoy/zhixing-blog/issues/22#issuecomment-8272136705) 是新证据：真实 Edge 159/Windows x64/Node24，在锁门已经验证两个不同客户端排队后，两者各自实际写了只有一个 ID 的数组，而且都收到对方真实 storage 事件，最终两页同样只剩一个 ID；另一轮同 ID 意图重复写了两次。这是业务数据丢项及幂等失效，不能再解释为只缺后续 animation frame。仍不能证明哪个进程何时缓存了哪个值，也不能认定并行编译是成因。

代码审查：之前的全数组 read/modify/write 虽在 Web Locks 的请求内，但 localStorage 跨多个 agent 的交互没有可依赖的跨进程读写同步保证（[HTML Web Storage](https://html.spec.whatwg.org/multipage/webstorage.html)）；锁的排他性不等于 renderer 的副本已刷新。相反，同一对象库重叠的 IndexedDB readwrite transactions 必须遵循事务调度约束，后续读写事务获得先前重叠事务的提交结果（[IndexedDB transaction scheduling](https://w3c.github.io/IndexedDB/#transaction-scheduling)）。这是选用标准事务原语的依据，不是恢复了那次 Edge 的内部 trace。

本轮开发使用 Node 24.24.0 / Playwright 1.62.1 / Linux Chromium headless shell 151.0.7922.34。仅合成文章、合成私有/草稿和独立空浏览器资料；本机静态 HTTP 与真实 file 入口；没有访问真实用户收藏或对外同步。

### 独立可控复现：旧业务确实受旧读快照影响

`dev/stale-baseline.cjs` 在基线全文件副本执行原真实双页 UI 并发用例；只在真实锁 callback 内人为让指定 legacy key 的 getItem 返回开闸前的旧值（实际锁、实际 setItem、真实原生 storage、按钮渲染和原 8 秒约束全部保留）。真实查询先确认 gate + 第一写者，再确认 1 held / 2 pending 不同 client，开闸执行。在两种写入顺序下旧版分别出现：

| 第一个写者 | P 读取/写入 | Q 读取/写入 | 两页最终 raw | 可信/同 storageArea 事件（双方） | 原测试 |
| --- | --- | --- | --- | --- | --- |
| P | null / [A] | null / [B] | [B] | 都有，第二写覆盖第一写 | 8s 红 |
| Q | null / [A] | null / [B] | [A] | 都有，第二写覆盖第一写 | 8s 红 |

两次 held/pending 最终均为空；旧事件准确地包含 null→首项，以及首项→次项。最终按钮与已被覆盖的真实存储相符，等待缺失 ID 的原断言失败。完整数据 `dev/old-stale.log`；与用户事件形状相符，但这是**故障模型注入**，不是声称本机自然发生 Edge 同一缓存事件。旧第一轮的自然跑绿和控帧诊断继续作为独立历史证据，不能用来否认新的 Windows 真实丢项。

## 产品变化

- 只改 `dist/app.js` 中稍后阅读的读、写、跨页刷新和相应焦点。仍保留旧 Web Locks 安全边界（缺锁只读）及 lock 名，但一致性**由 IndexedDB transaction 而不是锁保护 localStorage 缓存**。
- 新库 `zx-read-later-v2`，对象库 `shelf`，唯一记录键 `ids`，值合法的无重复非空字符串 ID 数组。readwrite transaction 的 get success callback 内基于真实当前记录执行已请求的最终 membership；只在集合变化时 put。严格 durability 提示，成功提示和原生消息只在 tx complete 后发。空数组是权威记录而不是删记录；不存标题、正文、浏览行为或历史。
- 纯读：不存在新库时故意 abort 初始 upgrade，不为浏览创建数据库或记录。已有合法 v1 时先读、不迁移；仅首次**改变收藏**并且新库尚没有记录时导入旧数组。只有事务成功后，才在旧 raw 仍相同的情况下尝试清理；清理失败不使已提交的 IDB 回滚，旧 raw 继续保留但不作为真值。之后无论新集合是否为空都不再读旧数组。旧数据破损、新库未来/异常 shape、IDB 读取/写入失败均保守停止修改，无 localStorage 不安全回退。明确要求升级前关闭/刷新仍执行旧代码的页面，不能通过两个不同存储协议安全协调旧写者；不承诺恢复先前已经丢掉的 ID。
- BroadcastChannel 只广播常量 `changed`，不发 ID，不做持久化信号写，也不代替事务。本页、另一页真正读取本机库；live notification 未到时，重新导航或页面激活/恢复重新核验。异步读取使用请求 epoch、当前 visit 和真实挂载确认，旧结果不覆盖新视图。书架重绘保留同 ID 或邻近控件；从读页返回时若暂时无目标或先恢复到了邻邻卡片，后续读取仅在用户仍聚焦那个具体 fallback 时恢复原目标，用户移焦后不抢焦。
- 未新增脚本请求、服务器接口、访问统计、外部依赖或跨存储区复制。file 入口的 IndexedDB 与 localStorage 的存储域由浏览器决定，分别测量；HTTP 同源严格要求同域共同保存和重开读回。正常关闭/重开不是系统断电耐久保证。README 补充迁移/恢复边界。

## 证据与验收

旧 12 项稍后阅读测试的 UI/键盘/路由/合并/隐私/网络/误触发/旧库损坏/配额/无锁/真实文件入口意义保留。旧对 localStorage 数组的断言改成实际新 IDB 独立 readonly transaction 的原始记录、旧 raw 精确检查与事务回调审计：真实 readwrite 的 get/put attempt/complete 分别观测，非 put 的 add/delete/clear 也是不期望操作；每一笔真实通知只允许在对应 complete 之后，两个独立 observer 都核对原生可信通知，消息只有常量；两写者的真实 Web Locks 排队断言不删，且每阶段等到所有真实请求都结清。

新真实 tests：
- 两种有序交错，保持第一个写者 P/Q 的真实先后顺序，并对旧 legacy getter 使用上述 stale 模型。候选两页实际第一/第二写读取分别 null→[A] / null→[B]，put 的真实数组顺序分别 [A]→[A,B]、[B]→[B,A]。不是先显示两个按钮再等猜测的数据收敛；独立事务从两页都读到合并数组。重复同 ID 添加或取消每阶段两个真实 readwrite get，但只有第一次实际 put/commit/notify，不产生额外写入。
- 第一次真 put request success 后人为 abort 整个真实 transaction：旧 v1 原样，新记录未提交、失败状态真实显示。解除故障后正常提交；另注入旧 key 清理拒绝，仍成功保留新唯一真值，取消最后 ID 得到真实 []，reload 与第二新页均为空，残留 v1 不复活。
- 实际先成功迁移再暂时阻断 IDB open；公开文章可读但收藏不可写，恢复后回到书架原链接得到焦点，数据仍完整。未知/坏 IDB value 即使有合法 v1 也禁止回退，原异常值原样。
- 控制丢失广播：真实后续导航读回已持久化状态且不补写。另一用例从原已保存 A 进阅读页，P 实际取消 A，Q reader 收到取消；P 实际再加 A 但丢广播，Q 仍显示未收藏，Back 时第一次同步会选缓存 B，真实事务补读后准确恢复 A link 焦点。
- file 同文档无条件键盘加→书架→取消→返回→再加；reload 前独立探针分别判断全部旧 LS keys 与整个 DB/record，不允许 LS 原范围仍可见但收藏单独消失、DB 存在但 record 丢失；如果 DB 仍可读，即使另一套 LS scope 不可见，也必须确实恢复 ID 并可取消，不能伪造旧笔记。此次冻结实际两套皆保留，原文件操作完整通过。HTTP 同源无此范围降级。

冻结版 `dev/frozen.sha256`：app `5d75ff5616c782406f71c973a993f6a784083dcf6c79064c48ca1314fdc8702e`，test `0c741c064f5aeaad2e81b5f499490a5bd142af2c595b796a846e26eaec1f76fc`，专项 **19/19**（`dev/frozen-19.log`），含原 12 及新增 7。另五次真实冷启动，每个新 Node + Chromium 进程三项（自然两页并发、P先旧读模型、Q先旧读模型），冻结 SHA 逐轮核验，合计 **15/15**，无失败、跳过、取消（`dev/five-cold.log`）。前两轮中间版不能替代此版；`initial-18.log`、`ordered-candidate.log`、跨最后一次焦点修改的 `intermediate-cold-incomplete.log` 都是中间候选，不计入最终版成绩。`restart.cjs` 三次真实 persistent Chromium launch、正常关闭同一资料，在固定 loopback 地址：旧 `rwkv-key` + 两页真实加 `point-dg` / `lora` 后三项均持久化，重开全部三项原序；取消 `point-dg` 再正常关闭重开仍另外两项。旧 key 已退休、原私人/草稿字节不变、交互请求0（`dev/restart.json`）。

负控开发副本把权威事务 get 重新替换为 legacy getter，原生产交互经 P-first 受控旧读模型精确红（`dev/negative-legacy.log`）。开发的连续变体 runner 第二种重复 put 进入外层 70s 注入实验进程截止时间但没有完成测试输出（`negative-initial.log`），单独重启尝试停止，不计为命中；另两类不能据开发过程称已通过。独立审查另有实际负控矩阵。保留可复跑源，不将非断言失败当成测试捕获。

## 复跑

```sh
O=docs/assistant-evidence/round22-fix/dev
BASE=$(mktemp -d)
git archive 1417cc1307286a67b46aa1959471b08928c04bbb dist tests | tar -xf - -C "$BASE"
sha256sum -c "$O/frozen.sha256"
node "$O/stale-baseline.cjs" "$BASE" # 预期旧原断言红
node --test --test-name-pattern='^read later:' tests/app.test.browser.cjs
for n in 1 2 3 4 5; do
 node --test --test-name-pattern='^read later: real two-tab' tests/app.test.browser.cjs || exit 1
done
node "$O/restart.cjs" dist
for fault in legacy-authority-instead-of-transaction write-no-op delete-authoritative-empty; do
 node "$O/negative.cjs" . "$fault" || exit 1
done
```

在可解析 Playwright 1.62.1 的 Node 24 仓库根运行，必要时设置 CHROMIUM_PATH。源码及日志只包含合成数据。Linux Chromium 不等于实际 Edge 159 的 Windows 后台调度或实体手机。组合故障中（返书架缓存先选邻卡且该次补读再失败），后续恢复可能保留标题焦点，未单独验证该嵌套条件；不当作已复现的问题，也不宣称覆盖全部故障组合。根方负责完整回归和正式交付；开发未提交、推送或部署。

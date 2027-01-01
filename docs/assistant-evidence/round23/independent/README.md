# 独立复核 · #23

反馈基线 ad9e87889af92df8cd8299418b0446e15c789783，Git 树 494d72936a99a2c068f6a34031166044623eb039。候选业务文件逐项摘要见 release.sha256。Linux x86-64，Chrome for Testing 151.0.7922.34（headless shell），Node 24.24.0。只使用合成标题、正文、字段、文件及临时浏览器资料；没有访问用户资料。

| 同源 HTTP 双页、真实写入 | 基线原生读取 | 基线仅第二位写者旧读 | 候选原生读取 | 候选相同旧读对照 |
|---|---:|---:|---:|---:|
| 私人笔记，三种组合 × 两种顺序 | 6/6 | 0/6 | 6/6 | 6/6 |
| 文章草稿，同上 | 6/6 | 0/6 | 6/6 | 6/6 |

- **两份独立正文。** 基线中两方均完成保存，但旧读覆盖先写者，刷新和进程重开仍缺项。候选保存两份新稿和原先那条不同 ID 记录。
- **同原稿编辑。** 旧读能绕过原有本条版本检查。候选只提交首位写者，另一方原文留在可恢复的表单，没有新的成功回执。文章 revision 只增加 1。
- **编辑和已批准的备份导入。** 备份由一个原有 ID 和一个新增 ID 组成。候选两项均保留；先编辑时报告 1 新增 + 1 冲突，先导入时报告 1 新增 + 1 重复。
- 原生读取在本机该矩阵中没有自然发生丢稿。「0/6」是**受控旧缓存假设**下通过判据的次数，不是 Windows/Edge 的故障发生率。已有 Windows #22 证据是“稍后阅读”，不是 #23 Windows 复现。

## 怎样判断真的保存，而不只是显示成功

第三页持有 Web Lock，两个写者分别用界面按钮/文件控件提交。Node 重复查询浏览器原生锁管理器，等第一个、再等两个不同 clientId 确实处于 pending，再释放，交叉验证相反顺序。旧读条件只冻结第二个写者在真实原生锁回调中读取这一项 localStorage 时的返回值，**不伪造写入、事件、IDB 结果或成功回执**。原生读取组没有冻结，两组均控制排队顺序，不能估计无调度干预的复现率。

独立读取真正 IDB 记录及旧 localStorage，不调用应用读函数。比较完整正文、扩展字段和版本；确认两个原页面各自刷新后字节一致。每个用例关闭整个 Chromium 进程，再以**同一临时用户资料、同一 HTTP 源**重启动一个新进程，核对原始序列化文本、打开每篇实际编辑器，点击导出并读取真实下载。笔记仍为数组；文章仍为版本 1 的七字段格式。另一库原始数据不变。

单独监听交互带来的请求。已迁移记录的跨页可见性独立验证：未聚焦的观察者只收到 changed，无 storage/focus 事件、无网络请求、无标题/正文广播，公开目录不出现私人标题。快速切换后旧表单无写入，回退可继续编辑原文字。

## 失败、恢复与负控

- 每库 15 项，共 30 项：损坏的旧/新数据、孤立 UTF-16 代理项精确保全、缺权威记录、未来数据库版本、模拟 IDB 访问禁止、通过 DevTools 实际约束原点配额、在原生 put 成功后主动中止首次/已有事务、提交后旧副本清理被拒绝、排队后取消、暂离编辑器的冲突与切换锁支持。单独以可读旧库 + 更新的权威数据核对：读取被拒时只可下载明确标旧的原始副本，不得当作最新版本，也不能写回覆盖。无锁笔记仍是单页确认，文章拒写。
- 七个隔离负控：用旧源代替权威记录、分别跳过两类同记录检查、导入丢弃已有文章、提交前清理、把已中止事务报告为成功、隐去清理失败。要求对应的完整性/回执断言失败；启动错误或单纯超时不算检测成功。负控均在临时复制中进行。
- 另外原样运行开发套件新增的两个完整 32 MiB 可恢复边界用例，均通过，见 aggregate.tap；这两项与全量 CI 用例有重叠，不相加。
- 未运行 Windows/Edge、Safari、Firefox 或手机；不是浏览器崩溃/断电、跨机同步或混用已加载旧脚本的写者测试。每个旧标签页先保存/另存并刷新再升级；不能由这些结果推断真实旧数据是否曾丢失或将其恢复。

## 复跑与核对

提供本机 Playwright、Node、Chromium 与 Python，设置 NODE_PATH / CHROMIUM_PATH。每次使用新的空结果文件。以下命令在本目录运行：

    node matrix.cjs /path/to/dist both notes notes.jsonl
    node matrix.cjs /path/to/dist both articles articles.jsonl
    node faults.cjs /path/to/dist faults-notes.jsonl notes
    node faults.cjs /path/to/dist faults-articles.jsonl articles
    node route-notify.cjs /path/to/dist routes.jsonl
    python mutants.py /path/to/dist /path/to/this/evidence > mutants.jsonl
    python verify-evidence.py

baseline-{notes,articles}.jsonl 与 release-{notes,articles}.jsonl 保存各顺序结果；release-faults-*.jsonl 是异常和能力切换，release-routes.jsonl 是通知/路由，release-mutants.jsonl 是负控。verify-evidence.py 核对所交付全部原始结果。

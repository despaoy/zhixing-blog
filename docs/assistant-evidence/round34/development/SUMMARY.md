# #34 开发侧核验（均为合成稿件）

- 基准 `c3167ae70fdbfeacee6c836c13e70c892a16b339`（tree `2a332212fd787adc028cd2ba2dcb5a3acf159e28`）。产品 `a94bb37bbe2ae5375ddb45167a515d42dad4a389`。Node 24.24.0、Playwright 1.62.1、Linux Chromium headless shell 151.0.7922.34。并非 Windows Edge、移动设备、屏幕阅读器或生产线上验收。
- 基准：`baseline-check.cjs` 对基准 dist 运行，数据见 `baseline-result.json`。新建稿件，真实第二页保存后尝试比较与普通保存；另一页从 IndexedDB 删除后再试。两次差异窗口均没有另存按钮，只能“返回继续编辑”；普通保存均拒绝，原 ID 分别保留另一个版本或保持缺失。
- 实现：比较窗口依据#33规则显示「本页载入原稿 → 当前待保存版本」，不冒充库内最新版。完整差异及可读的陈旧来源方可另存。确认携带比较时的四个待保留字段、来源 ID 和当时观察的整条权威记录（删除为 null）。同一个草稿 Web Lock、同一 IDB 读写事务内复核来源，其他文章有更新则保留。只新增，生成策略排除来源 ID（即使已删）及所有已占用 ID；碰撞重试最多 16 次。普通编辑保留扩展字段，独立稿仅含原有七个可备份字段，revision 从 1 起。库容量上限及失败处理同现有保存路径。提交完成后才转到新稿、显示编号；编号也见草稿箱/备份。
- 兼容：复用更改事务、权威数据读取、输入暂存、Markdown 下载和整库 JSON 导入/导出；无新增依赖、草稿库、持久回执、剪贴板调用或对外通信。无须迁移已存稿件。只比较可观测到的版本；不是历史日志，不追踪两个核验点之间变更又原样还原的过程。
- 复跑（仓库根）：`node --test tests/*.test.cjs`；`CHROMIUM_PATH=/path/to/chrome-headless-shell LEGACY_DIST=/path/to/ad9e878/dist node --test --test-name-pattern='^article fork:' tests/app.test.browser.cjs`。同一环境运行整套使用 `node --test tests/app.test.browser.cjs`。基线探针需保存隔离的基准 dist（`git archive <baseline> dist`）；从仓库根可用 `BASELINE_DIST=/path/to/c3167ae/dist CHROMIUM_PATH=/path/to/chrome-headless-shell node /path/to/baseline-check.cjs`。其中的删除仅是另一 renderer 对真实 DB 的测试操作（产品没有删除按钮），不代表新增删除功能。
- 故障口径：实际两页编辑 / Web Locks 等待 / IDB 提交 / 本机文件下载与空配置导入；使用测试配置替换随机 ID、屏蔽 Web Locks、模拟仅扩展字段变化；配额通过 Chromium DevTools 原生限额触发；非真实磁盘耗尽。

- 已运行 `node --test tests/*.test.cjs`：66/66 无跳过，见 `unit.log`。首次开发注册运行保留在 `registered.log`：产品断言均走通，但测试初始化对空白页试图读取 localStorage，清理钩子因 SecurityError 失败，不能报作通过。修正只在环回测试页初始化，继续断言所有 pageerror 均为零，无放宽限时。
- 最终注册 `f79f28f26308e938b4d5412b93d8aacbe3ef6cf4`，新增 Chromium **8/8**（0 跳过，108.2 s）。`final.log` 与 `results.json` 含逐项结果、回执和摘要；320/1280 两条主路径都只增加 1 次 IDB 提交、无请求，备份→空浏览器配置恢复为 3/2 条原样记录。真实配额 abort 的 `IDBTransaction.error.name=QuotaExceededError`，解除限制后成功。没有把开发定向结果冒充完整 CI。

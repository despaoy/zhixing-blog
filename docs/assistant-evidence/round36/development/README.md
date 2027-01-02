# #36 本地开发验证（仅合成稿件）

## 对照与实现边界
- 原版：`e48aa84dfb7afec7482ff40cbaa9458f790c4267`。实际进编辑器保留 1 份历史，再用旧文章备份导出、在空配置导入，只还原 1 篇草稿、0 份历史；下载恰有七个草稿字段，不含历史备注，版本窗口没有独立的文件导入口。见 `baseline.cjs` / `baseline.log`。
- 产品：`d3ee060c00f7ff5323d14b2a469091b79644cef5`。复用现有版本窗口、不可变行格式、跨页文章锁、IDB 同事务核对/写入与导航撤回机制；未引入新运行时库、新数据库、网络端点或公开入口。独立 JSON 以 `zx.articlelog.v1` 作唯一键，行保留所有字段；紧凑空封套在存储与文件中都是 23 字节，已填满的旧版本库仍能导出后导回。字段和元数据按值核对（对象键顺序不影响等价）；这个文件不是签名或加密格式。
- 测试及浏览器注册：`8f188bb8544be15855ff3f224d81dffcb7d0960b`。测试夹具收尾提交 `0ba610abc4d4fd5caf1c1fa098618d4378024f79` 确保先关闭进程再清理临时资料目录（未在 Windows 实机上宣称通过）。只新增 1 个用例文件和 1 行注册，不改变旧测试、测试等待时间及 CI 设置。Node 24.24.0、Playwright 1.62.1、Linux x64 Chromium 151.0.7922.34 headless shell。源文件哈希见清单。

## 关键结果
- 两套真实持久化浏览器资料：A 编辑并保留同名异源历史，在查询只命中一份时导出全部；B 核对容量/份数后导入，关闭整个浏览器进程并重开，从历史明确恢复独立草稿。B 中原有同名稿不动，原稿来源编号不被重新分配，四字段与保留时完全相同（包括 BOM、CR、CRLF、孤立 UTF-16 单元）。检查发表/网络、草稿七字段、私人笔记、过滤、窄屏。独立的源稿删除演练 `deleted-source.cjs` 拿到真实手动快照后，以测试夹具让原稿从原库消失，才导出并在新资料导入/恢复；既不复活旧编号也不覆盖另一篇同名稿。
- 完全重复时原始存储字符串（连原有排版都在）不改；同 ID 内容不同整批拒绝，其他可新增记录也不写。导入时跨页重核；另一页同时新增的无关记录保留，变为相同记录则不重复写，变为冲突、预览中重复的记录却消失时不写任何行。可以取消选择、点取消、Esc 或快速离开再后退，排队中的操作不复活。损坏/无效输入及不同用途文件拒绝。
- 一份合法的完整历史文件实测 33,554,432 字节，导入后再导出字节一致，同一测试中分别拒绝 33,554,433 字节文件和合并后刚好多 1 字节的整库；未删除旧记录。此边界是序列化 UTF-8 字节而非本机磁盘使用量。
- 原始 `targeted-initial-warm-quota.log` 保留一次测试设置失败：刚写过的 Chromium 存储分区在 CDP 改为 1 字节后仍真的提交了新增行；`quota-probe.cjs` 直接读取已提交的两行核实，未把该情形当作“验证了配额拒绝”。修正的是测试夹具，不是产品：关闭并重开原来的持久浏览器配置，实际写事务在原生配额下中止，旧库逐字节不变；解除配额后重新预览才成功。正式用例只监听真实 transaction 的 complete/abort 事件，并断言 `QuotaExceededError`，不模拟失败。
- `node.log` 为全部 66 项 Node 单测；`targeted-final.log` 为 7 项新增浏览器用例、9 项 #35、4 项直接相关的旧稿备份/分叉/真实旧客户端用例。组合运行使用 8f188bb 的测试源码；`final-profile-cleanup.log` 在 0ba610a 的同一产品上重跑两项受收尾顺序影响的持久配置用例。前期失败的 warm run 不与最终通过数相加。手头没有实测原生 Windows/Edge、实体手机、系统输入法、辅助读屏；未使用真实个人数据，未部署、未把内容上传到站点。

## 重跑
在仓库根目录，安装仓库 CI 固定的 Playwright 测试依赖，设置 `CHROMIUM_PATH`（如用 Playwright 自带浏览器可略）、`LEGACY_DIST` 指向 `ad9e87889af92df8cd8299418b0446e15c789783` 的 dist 目录。然后执行：

```sh
node --test tests/*.test.cjs
node --test --test-name-pattern='history backup|article versions:|article backup: actual JSON|article backup: rechecks actual Web Lock|article legacy: genuine pre-transaction|article fork: ID collision' tests/app.test.browser.cjs
```

独立运行旧版对照脚本时，把 `BASELINE_DIST` 指到归档的旧版 dist；另两份额外演练脚本使用 `CANDIDATE_CHECKOUT` 指向当前检出目录，确保 Node 能找到测试依赖。脚本仅在一次性回环地址和临时浏览器资料内运行。

# #24 Windows 配额测试修订：先准备两库，再令真正的导入事务失败

用户报告（6aa25cf）：产品 e91e269 对应 Node 56/56、远程 295/295，Windows Edge 159.0.4402.78 定向 50/51。旧文章配额用例在 `install → writeRaw` 期间就发生 QuotaExceededError：它先限制原点配额为 256 KiB，再尝试创建初始权威数据库，尚未到文章导入。因此不能据此判定文章丢失或确认导入失败保护。测试也不能把种库阶段的失败算作通过。

此次只修改测试，不修改 dist 的业务程序。文章用例仍名为 `article legacy: real quota abort and missing locks preserve both snapshots; retry restores only the eligible old ID`。

1. 临时独立持久资料，不限制初始配额。建立当前权威记录和单独旧键后，通过原生 IndexedDB 与 Web Storage 读回并逐字验证。本机私簿 marker 同样验证隔离。
2. 关闭整个浏览器进程（不仅换页面或 context），冷启动同一临时资料，重新分别读回两库并比较。浏览器不会继续借用上个进程未使用的配额预留。
3. 实际下载旧版 JSON 备份，校验七字段与原文；旧稿含 3,133,786 字节的真实合成旧库数据（确定性 SHAKE256 不可压缩正文，低于 Web Storage 限制）。使用浏览器 DevTools `Storage.overrideQuotaForOrigin` 设置真实配额 1 字节，并通过 `Storage.getUsageAndQuota` 验证 overrideActive 及 quota。
4. 在限制生效后仍能读取导入预览（预计新增 1、重复 0、冲突 1），两库内容不变。真实 UI 点击确认后检查原生只读事件监听：实际读写事务必须以 `QuotaExceededError` abort，不能 complete。监听器调用原生 transaction 并返回原对象，既不篡改结果也不主动中止事务，不注入任何配额异常。
5. 界面须提示空间不足，精确两个旧/新原始值和私簿 marker 仍相同。解除配额限制，另测缺 Web Locks 拒绝且没有新写入事务，两库仍完好。刷新恢复锁功能，同一个已下载文件重选并确认只补入唯一旧稿，当前同 ID 原文及扩展字段保留、旧键逐字未变。
6. 使用临时资料，测试结束清理该目录，不接触真实用户数据。本测试不跳过失败或使用模拟配额、也不减少旧有断言。

复跑：

```sh
CHROMIUM_PATH=/path/to/actual/executable node --test \
  --test-name-pattern='^article legacy: real quota' tests/app.test.browser.cjs
```

Windows 可使用原反馈所指定的 Edge 可执行文件环境变量（PowerShell 设置 `$env:CHROMIUM_PATH`）。此目录的本地测试结果须按浏览器具体版本及系统区分；Linux 实测不是 Windows 原问题的复验。

## 本轮实际执行

- Linux Google Chrome for Testing/Chromium headless shell 151.0.7922.34 (Playwright 1.62.1、Node 24.24)：三次独立冷启动运行全部 3/3；每次均由点击确认导入触发真实 `QuotaExceededError` abort，确认为两库均未丢字、恢复后仅新增 1 篇。三个日志中的 fixture SHA256 相同。
- 本地获取并核对微软官方下载索引 SHA256 的 Linux Edge 159.0.4402.72，执行原用例及修订组合用例时，均在 Edge 启动阶段因环境禁止进程 singleton 的 socket() 失败，应用未载入；允许升级权限后重试仍然发生同一系统限制。相关摘录 `edge-*-blocked.txt`。不是配额失败复现，也不是通过，不能替代用户 Windows Edge 159.0.4402.78 实机复测。
- 初次三轮冷启动使用脚本 0909a56d…；独立审查指出成功文案若只匹配篇数，有理论上先匹配预览的可能。修订为完整 `导入完成（按最新草稿核对）：新增 1 篇，重复 0 篇，冲突 1 篇` 后，最终脚本 c1069c96… 额外独立冷启动 1/1（`chromium-final.txt`）。原有原生事务及实际两库逐字对比均不变。
- 未调整笔记配额测试；该用例本轮 Linux Chromium 单跑 1/1（`chromium-notes-unchanged.txt`）。
- Chromium 定向组合 38/38（文章备份 8、原文章事务 8、笔记事务 12、笔记恢复 5、文章恢复 5；未设置 LEGACY_DIST，因此未包含另两个真实旧客户端测试）。此组合在 0909a56d… 脚本上启动；唯一随后更改的是上文已单跑确认的最终成功文案等待，不影响其他 37 项测试及业务程序。

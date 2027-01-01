# #24 Windows 配额复测阻塞：独立验证

依据用户记录：基线 e91e269 的 Windows x64 Edge 159.0.4402.78 在设置 256 KiB 限额后，初始安装权威数据的 writeRaw 就触发 QuotaExceededError，实际导入按钮尚未按下。该故障不证明导入丢稿或失败处理有误。

本地完整证据使用 owner 反馈后树 `6aa25cf671f66634bd4d10e3c92370c9e89f6210` / `a326c70d9ba6f171f8f0c31f1feb0f02551053bc`。所有内容均为合成文本，无外部资料。本轮生产代码未改。

## 本机复核

Chrome for Testing 151.0.7922.34 Linux x64（非 Windows）：

- 原 owner 代码的定向测试在独立五个 Node 进程 5/5 通过。较紧凑的本机初始 DB 能成功建立，不能把它误作 Windows 初始化成功。
- 上一版设置配额的两种位置均有陷阱。独立探针设置真实 origin 上限、通过真实界面导入：在**已持有写额度的热进程**把上限改为 1 字节，2/2 实际完成导入（不是浏览器自动阻止）；在小库第一次创建前设置 256 KiB，本机 2/2 实际导入拒绝，但 owner Windows 证据恰恰是第一阶段初始化失败。
- 修正办法：先在无限额的临时资料中完成并核验两份原文，关闭整个浏览器，再以同一资料、同一入口重开，再设真正的 1 字节限额。独立探针 2/2 观察到 write 事务中的 put-success 之后，**事务 abort，error.name=QuotaExceededError**。这是实测回滚，不是注入异常或把个别 put 成功当成 durable 写入。
- 独立探针权威原文 235 字节、旧原文约 3.2 MB（SHAKE256 合成高熵数据）。冷重开后两份原文、旧 JSON 实际下载均与独立预期逐字节相同；预览显示新增 1 / 冲突 1；配额拒绝后两份原文保持；解除配额、临时模拟缺 Web Locks 时按真实导入入口被产品拒绝，观察到零原生写事务；正常刷新恢复锁后同文件成功提交，只新增 1，保留原有同 ID 当前稿、权威扩展字段、旧副本和另一类私人笔记原文。
- 修订版仓库精确测试：仅等待成功回执的最后一处加强前（SHA 0909a56d）5/5；最终冻结 SHA c1069c96（含完整「导入完成」等待）独立三次冷启动 3/3。每次初始权威原文 263 字节、旧原文 3,133,786 字节，CDP 限额 1，真实事务仅 abort QuotaExceededError，实际重试后 2 条。
- 充分配额反向对照（64 MiB）2/2 真实完成导入；这不能被判成配额故障。测试的反向对照还在临时副本内去掉冷重启、将配额变成 64 MiB、去掉旧副本并验证：最终冻结测试再次 3/3 拒绝这些负控；前两类实际出现 native complete 而失败于应有错误，第三类在初始就绪断言失败。未修改产品/交付测试。

## 引擎范围限制

Linux Microsoft Edge 159.0.4402.72 软件包实际存在并读取到版本，但该环境要求创建的 process singleton 本地 socket 在 Playwright 正常和一次针对性提升权限的执行中均被底层环境拒绝；没有进入任何真实 UI 阶段。详见 edge-blocked.txt。**未完成 Edge 复验，更未完成 Windows 复验。** 用户 Windows 的独立失败仍须以修订版同环境重新验证，不能用 Chrome151 的结果替代物理 Windows 的验收。

## 重跑

预备同仓库代码静态 dist、Python Playwright、Chromium 和 Node Playwright。
独立真实浏览器探针：

```sh
python quota_rehearsal.py /path/to/dist chromium /path/to/chrome-headless-shell cold 2
python quota_rehearsal.py /path/to/dist chromium /path/to/chrome-headless-shell warm 2
python quota_rehearsal.py /path/to/dist chromium /path/to/chrome-headless-shell precap 2
python quota_rehearsal.py /path/to/dist chromium /path/to/chrome-headless-shell ample 2
```

可在支持真实 Microsoft Edge 进程的环境替换引擎标签、可执行文件，脚本在不发生实际配额中止时会使 cold 场景失败（而不模拟出通过结果）。实际仓库定向测试见原入口：

```sh
node --test --test-name-pattern="^article legacy: real quota" tests/app.test.browser.cjs
python negative_controls.py /path/to/repo
```

不使用用户主浏览器资料，均使用临时测试浏览器。产品及最终测试文件摘要见 candidate.sha256。本轮不确认浏览器配额机制线上保证，只验证真实失败/恢复流程。

# 第16轮 · 文章草稿单篇 Markdown 交付

任务 [#16](https://github.com/despaoy/zhixing-blog/issues/16)，代码基线 `ec3eb3e0a26b47b53a425293ce4a8a01bef4c54c`；最新用户反馈 `909d20997075f61bb178c1e9660f0d9deab9e82b` 只补前一轮 CI 核验，不改产品。功能及回归 [1062d98](https://github.com/despaoy/zhixing-blog/commit/1062d985703d90a36e7f81ad063fc68a51f8a933)。

## 使用方式与技术决策

1. 打开「文章草稿箱」中的目标稿（同名看摘要/正文），或者新建尚未保存的草稿；编辑页点击「导出当前正文（Markdown）」。正文为当前编辑版本，标题只用作建议文件名；不添加标题行、摘要或分类，不从全库按标题重新查找。当前表单可继续写，未保存离开保护继续生效。
2. 复用既有 `source()`（正文未改仍用已存精确 CRLF/混合换行）和无存储耦合的 Blob 下载；有正文编辑时保留浏览器文本框的 LF、首尾空白和末尾换行状态。UTF-8 无 BOM；孤立代理项无法无损编码则明确拒绝，不静默替换。新稿、缺安全写锁导致保存被拒也可导出。排队保存期间沿用禁用表单按钮规则，结束后可继续。
3. 文件名清理 Windows 禁用标点/控制符、前后点与空格、保留设备名（含 COM/LPT 上标、扩展名）、按 UTF-8 180B 完整码点限制，留出扩展名/重名后缀空间。文件名由浏览器最终处理，网页显示建议名；不保证两个同名文件在磁盘上自动不覆盖，提示分别另存。
4. 未保存/陈旧编辑版本及同标题不同 ID 均导出眼前源文，不写文章库，不携带其他稿件/私人笔记/壁纸；与全库 JSON 原备份兼容。首次候选真实下载时触发 Navigation API `navigate`，旧 JSON 导入预览误取消；红测已保存。只忽略有 downloadRequest 的下载通知，真实离页/历史返回/reload/pagehide 仍撤回旧操作；下载不会应用待确认导入。

## 实测材料与复跑

- [开发验证](DEV-VERIFICATION.md)（Astra/xhigh），两视口 1280×800/320×800，最终7新增 + 1旧队列离开回归 8/8；21 个真实下载的 UTF-8 文件完整逐字节验证，物理下载动作而非仅 Blob 模拟，正文 28/206/232 字节等及同名各版本 SHA 与测试日志；改标题仍206B。首次候选预览红测与修复后全通过均保留。
- [独立验证](independent/README.md)（Astra/ultra），32个真实下载，独立 Pandoc GFM/TeX读取公式、围栏、表格与硬换行，408007B 超渲染预算正文仍完整，同ID私人笔记与457882B真实合成壁纸隔离、跨页冲突/草稿停放/排队保存/JSON预览真实导航与重载控制均通过。无外站访问、无真实资料、无站点发布。本机 Chromium，不是 Windows 原生下载、实体手机或外部编辑器 GUI 验收。
- 浏览器对带 ZWJ 标题实际 suggestedFilename 可能变化，成功提示明示建议名，以下载列表为准。不承诺各 Markdown 渲染器表现相同；源文件字节是保障。

```bash
node --check dist/article-studio.js
node --check dist/article-backup.js
node --test tests/*.test.cjs
node --test --test-name-pattern='^article markdown:' tests/app.test.browser.cjs
node --test tests/app.test.browser.cjs
python -B tests/browser_smoke.py
```

安装开发依赖与指定 Chromium 路径见项目 README。测试用新浏览器资料与合成数据。

## 最终完整回归

冻结后 Linux、Node 24.24.0、Chrome Headless Shell 151.0.7922.34、Playwright Node 1.62.1 / Python 1.62.0、Python 3.12.16：**206/206**（[55 单元](unit-final.log)、[145 真实浏览器](browser.log) 含新增7、[6 Python全站](python.log)），0 失败/跳过；JS 语法与 Git diff 检查通过。浏览器完整运行约702.2秒，包含真实渲染/并发/下载测试，不是页面时延。初次 Python 全站在多代理与 C++ 交叉编译并发负载时 5 项在 Page.goto 的 5000ms 既定期限超时；[原日志](python-shared-load.log)保留（只匿名化机器路径）。待同机编译结束后同一冻结版本、不调整期限或断言，串行重跑 6/6。上述定向与独审测试不是206额外叠加项。精确最终产品/测试散列见 `fingerprints.txt`；远程精确协作分支 CI 提交后另行核验。

# 第 16 轮开发验证：单篇文章 Markdown

测试限定为临时 Chromium 浏览器资料、仓库静态文件、合成文章/笔记；不访问在线站点、真实资料或外部编辑器。实测环境为 Linux、Node 24.24.0、Playwright 1.62.1、Chrome for Testing Headless Shell 151.0.7922.34。在 1280 × 800 与 320 × 800 的视口通过网页按钮下载；不是 Windows/Edge 或实体手机实测，也不保证所有编辑器使用同一排版引擎。

## 基线

[原版检查脚本](baseline.cjs) 在 `ec3eb3e0a26b47b53a425293ce4a8a01bef4c54c` 的两份全新 file:// 资料中，从「文章草稿」新建、保存、下载、再编辑。两档宽度均无单篇 Markdown 按钮；实际旧下载是含 `zhixing.article-drafts` 信封的已保存库 JSON；再改正文后，旧按钮提示先保存，没有新的下载。[原始结果](baseline.log)。后续用户提交 `909d209` 只改交接反馈，两版 dist 相同。

有 Node/Playwright 和相容的 Chromium 后，在仓库根目录可复现：

```sh
# 可选：export CHROMIUM_PATH=/path/to/chrome-headless-shell
old=$(mktemp -d)
git archive ec3eb3e0a26b47b53a425293ce4a8a01bef4c54c dist | tar -x -C "$old"
node docs/assistant-evidence/round16/baseline.cjs "$old/dist"
node --test --test-name-pattern='^article markdown:|^article backup: cancelling or leaving' tests/app.test.browser.cjs
```

## 怎样判断“无损”和“不串稿”

- [正式测试](../../../tests/article-markdown.browser-cases.cjs) 在回环 HTTP 中从主导航进入，选择两个标题完全相同、摘要不同的草稿。每次监听 Playwright 的真实 download 事件，调用 `saveAs` 保存到不同临时目录，再比较完整文件与预期正文的 UTF-8 字节。不是拦截 Blob、浏览器截屏或预览文本比较。两档宽度均检查按钮在视口内、页面无水平溢出。
- 第一份同名正文为 28 字节；第二份 206 字节：中文、emoji、行内和块 LaTeX、围栏代码与制表缩进、表格、CRLF/LF/单 CR 混合、尾部空格且无末尾换行。仅改标题得到另一建议文件名，正文仍是同一 206 字节；改正文后是独立的 232 字节，保留文本框的 LF 和末尾空行。原库、私人笔记、当前编辑框与冲突提示分别核对。窄屏与桌面输出的同一版本有相同 SHA-256。
- 新建草稿、缺 Web Locks 拒绝保存后也能导出；文件名用当前标题。实测无标题、仅点/空格、Windows 设备名、含子扩展的设备名、上标设备号、九种非法标点、超长中文与 emoji 截断边界。下载文件以 UTF-8 严格可复用；网页给的是**建议**文件名，浏览器/用户可改名。测试分别保存同名稿，不依赖或承诺系统同名冲突策略。
- 另一标签保存不同版本后，当前页导出的仍是自己眼前的改稿，另一份已保存版本没被覆盖。测试还覆盖空正文与非空纯空白正文的区别，以及拒绝将无效 UTF-16 孤立代理项悄悄替换成 U+FFFD。导出不加 BOM、标题或末尾换行。真实浏览器离开提示仍可选择留页；单篇导出本身不会弹离开提示。所有文件请求限制为本机环回 GET。
- 候选实测：JSON 导入预览中点下载时，Chromium 也发 Navigation API 的 `navigate`（带 `downloadRequest`），虽然文档未离开。原监听误取消导入；[失败断言](import-preview.red.log) 精确区分“正确下载但预览已消失”。现仅忽略这种下载通知，实际离开、历史导航和 pagehide 仍会撤回待执行的导入。最终用例同时确认单篇导出不提交 JSON，预览及份数不变，只有手动确认后才导入，并再跑既有离开排队导入保护。
- [初版有针对性的 5 项](targeted.log) 仅早期检查；[最终定向日志](final-targeted.log) 和[冻结文件散列](fingerprints-dev.txt)用于复核交付版。各次运行包含重叠用例，不累加为独立覆盖数。

最终定向 **8/8** 通过（本轮 7 个，另 1 个为既有撤回保护），无跳过或取消。7 个新用例合计 **21 次**单篇 Markdown 下载均真实落盘逐字节比较；SHA-256 在日志逐份列出。此数字不含原版两份 JSON，也不叠加中间候选或独立评审的下载。

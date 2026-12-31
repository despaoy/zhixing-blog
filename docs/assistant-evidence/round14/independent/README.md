# 知行札记 #14 独立复核

基线 `2f6d193ce1f23b8ffc632abd5d550c95e205f231` 独立解包，最终版在第二个副本覆盖冻结的 3 个展示层文件（[SHA-256](production.sha256)）。未改开发目录；所有操作使用临时本机服务器、隔离 Chromium 资料和人工合成数据。Linux、Node 24.24.0／Playwright 1.62.1／Chrome for Testing Headless Shell 151.0.7922.34。

- **三入口×11组输入 + 三组跨操作断言**：[旧版观察](independent-baseline.json)与[最终版观察](independent-final.json)。分别用 131071/131072/131073 单元正文、127/128/129 式和含末尾 LF 的 11999/12000/12001 单元代码；实际比较私人笔记实时预览、保存后的阅读页及文章草稿阅读对话框内的派生 DOM，并检查原文/备份。131072 → 131073 整篇切换；末式或长代码的局部降级不影响其余内容。宽行内式、行间式和代码都有独立滚动区；全页宽度未超出 320 CSS 像素。
- **真实输入与末态**：两种编辑器分别执行三次原生 Ctrl+V/Z（只提前观察第一次超限的呈现），每次监听到真实 `insertFromPaste`/`historyUndo`；再次等待后源值和渲染标题、公式都仍对应最后短稿。不将一次运行的毫秒数解释为性能基准。
- **核对降级原因，不只查 CSS 类**：[额外的触屏模式观测](status-final.json)，320px、无需悬停，12 次记录。公式与代码同时越线时，唯一可见的状态段在正文外，三入口都说明两个原因。反复切回正常或清空都不会留下提示。没有对缺库故障谎报超限。审查了冻结版本，未改变原有数值与计数条件。
- **往返**：正文带生僻字、emoji、空格和尾部哨兵；文件从常规页面真实下载并在干净资料中分别选择文件导入，跨类型误选不落盘。已存 CRLF 正文仅改标题时逐 UTF-16 单元一致（新粘贴时浏览器可把 CRLF 转为 LF）。[针对性实测](variants-final.json)与[基线对照](variants-base.json)另外使用同一浏览器下的两个本机 HTTP 端口；无隐式迁移，手工迁移后两份重新导出的 JSON 分别逐字节等于原文件，原入口内容不变。
- **边界与降级**：4097 单元长单式只退该式；复杂分隔符可先于正文长度触发 96 Ki 共享扫描预算；未知语言、非法 TeX、缺失本地渲染入口都没有被错报成该类限额。
- **限制**：只代表所列输入及该 Chromium 的桌面/触屏模式；不代替实体触屏、读屏器实际播报、低端机流畅度、Windows Edge、Firefox 或 Safari。基线首轮有 3 个超长输入超出测试驱动自设的 6 秒操作等待，及因该超时未产生备份的一组依赖检查；将驱动等待调到 45 秒后，对相同基线和输入重跑均通过。没有变更网站预算。

## 复跑

先准备可从此目录加载的 Playwright 1.62.1 与 Chromium，并设置 `CHROMIUM_PATH`。将 `SITE` 指向待测项目根目录（其中应有 `dist/`）。脚本只向显式指定的报告路径写 JSON；站点文件不改动。

```sh
# 最终版（具备本轮可见说明）
EXPECT_STATUS=1 node audit.cjs "$SITE" independent-final.json
EXPECT_STATUS=1 node variants.cjs "$SITE" variants-final.json
node status.cjs "$SITE" status-final.json

# 原版（移除具体提示的正向断言，原样记录原来可见的文字）
node audit.cjs "$BASE" independent-baseline.json
node variants.cjs "$BASE" variants-base.json
```

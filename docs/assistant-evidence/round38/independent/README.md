# #38 书目引用 · 独立验收

测试只使用合成文本和隔离浏览器配置。原版：`48eed584d324c402247d274ba2c7c2c6a617c2f7`。第一候选：`005d989bc39167985a4b57406a188845323f9387`；本次最终复核产品：`9939f90101574c612279fdf3a8e771ee18e8c409`。Linux Chromium Headless Shell 151.0.7922.34 + Playwright 1.62.1；A4 由真实 Page.printToPDF 生成，关闭浏览器页眉页脚；Poppler 提取文本，PyMuPDF 检查物理字边界并栅格化。未验 Windows 原生 Edge、实体手机、读屏器、打印对话框、纸张印刷或线上部署。

- **原版实页复现**：320px 公开正文、未保存稿预览均原样显示显式标记，没有往返或缺失/重复核对。旧版其他 Markdown 链接检查、章节链接及其导航和 A4 打印均不是书目索引。
- **36 个交互/隔离检查点，320 和 1280px**（`ui.json`）：第二次点击同一 ID 回到第二个引用。键盘到达目标后再按 Tab 一次是返回操作；往返恢复同一个 DOM 控件及先前屏幕位置。未改变 hash/历史、之前的章节链接及 Back 阅读进度。另一文章包含同名标识但不同参考条目；只有另一篇定义的 ID，在本篇仍报缺失。缺失、重复以及大小写不一致均没有启用错误链接。代码、公式、转义、链接标签/图片不生成跳转。未保存预览关闭后原文、逆向选区和文本框偏移不变；普通文章、历史版本、私人笔记、其他草稿均未混入，审计窗口无请求或存储写入。单篇 9,693 字节 MD 导出 → 全新配置确认导入 → 再导出，SHA-256 相同，且再次准确往返。
- **发现并回归的偏差**：初版 320px 公开稿顶部链接完整可见或部分可见时，真实鼠标激活后键盘返回发生 -5/-16 CSS px 偏移（`edges-initial-005d989.json`）；新版本六个公开/预览、顶部/底部边缘实测均 0 px（`edges.json`）。
- **真实旧稿兼容**（`legacy.json`）：在原版页面原生导入带 UTF-8 BOM、混合 CRLF/LF 的 9,755 字节文件。保持同一浏览器来源和原生草稿库，升级后同 ID 从 0 个引用控件变为 3 个，原稿及旧/新原生导出逐字节一致；私人笔记中的相同源文本仍是文字。
- **A4 双份**（`pdf-audit.json`、`paper-{PUBLICA,DRAFT}.{pdf,png}`）：公开与未发布各 4 页，50 段标记逐一/逐次出现；两处正文引用与唯一条目标识都为 [Shared38]，另一书目及缺失/重复标注对应，空白页/字边界越界/另一稿哨兵均未见。草稿明确标为未发布。PDF 是静态的对应标志，不声称可在 PDF 里往返。
- **额外边界**（`supplemental.json`）：拒绝的 URL/引用式定义、裸 URI 等共 9 个伪标记不算引用；1,025 个标记、超长原文以及可选扩展文件未载入时不冒称核对通过。
- **6 个受控错误均被真实浏览器观测检出**（`mutations.json`）：强制回第一处、重复取末项、跨文章共享索引、二次文本替换污染代码/公式、增加历史项、草稿定位写入本机存储。只在独立测试服务器内存替换版本，不是对产品的修改。

## 复跑
将本目录中的脚本复制到临时目录。在该目录下准备旧版 `old/dist` 和新版 `fixed/dist`（分别执行 `git -C "$REVIEW_REPO" archive <提交> dist | tar -x -C old`、同理到 fixed；先建立目标目录）。已安装依赖的机器设置 `REVIEW_REPO` 至检出仓库，`NODE_PATH` 至包含 `playwright` 的 node_modules，`CHROMIUM_PATH` 至兼容 Chromium，`REVIEW_DIST=$PWD/fixed/dist`、`REVIEW_OUT=$PWD/results`；创建 results。运行 `node baseline.cjs`、`node verify.cjs`、`node edges.cjs`、`node legacy.cjs`、`node mutants.cjs`、`node supplemental.cjs`；最后 `python paper.py results`。字体使用 Noto CJK，同一源码的 PDF 二进制可能因打印时间/环境不同而变；本次提交包含实际验收文件的指纹。

## 最终追加词法修订复核

最终冻结产品：`4a512c598f1777fbc3569b37b6028b2219090ebe`。本轮 36 点实页、6 个边缘、旧稿、PDF 和 6 个故障变体的完整证据来自上一冻结版本 `9939f90101574c612279fdf3a8e771ee18e8c409`，没有将其冒称逐项重跑最终提交。两个冻结 dist 的唯一差异是 article-bibliography.js 中裸 URI 判别的作用范围（Pending Markdown 原文）；渲染之后的交互、纸面及持久化代码一致。

- `token-boundaries.json`：同一临时稿的 320px Chromium 实际预览，代码/粗体/公式/斜体/链接结束边界及普通标记共 6 个合法引用，上一版本错误地只识别 2 个；最终版本全部识别并原位回焦。真实裸 URI 路径及查询中的 4 个伪标记保留原写法；代码、公式、链接标签和链接目标内部 4 个伪标记仍不进入索引。无外部请求/脚本错误。
- `render-equivalence.json`：独立 VM 载入冻结版真实 vendored Markdown-it、KaTeX 和 Prism，原有 7 组语料分别以交互、纸面、私人笔记方式渲染。两冻结版共 21 份 HTML、标题源行位置、代码块原文、渲染反馈及文献索引元数据逐字节一致（含上轮实际打印的两个长文样本、旧稿 BOM/混合换行、URI 防护、过量标记降级）。无大套件重复运行或同提交 PDF 冒称。
- 定向复跑：将上一冻结版 dist 放到 fixed/dist、最终冻结版 dist 放到 final4-dist/dist，也可设 `REVIEW_BEFORE`、`REVIEW_DIST`、`REVIEW_OUT`。以 `node token-boundaries.cjs` 运行浏览器对照、`node render-equivalence.cjs` 逐字节确认旧证据涉及渲染结果。

Windows 原生复测仍是独立验收事项。

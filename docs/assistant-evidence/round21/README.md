# 第21轮 · 本机公开文章稍后阅读
基线 5a5f80ef91e60c2487844ee84350556e8b5b00a2；验证中所有者补录 CI 文档 06f246bafac886521737f14f08c48e152ce9431e，已接续新父提交；前后树仅 ASSISTANT_FEEDBACK.md 不同，五份冻结产品/测试 SHA256 一致。产品 71280f96e5e407ec871b36bdd585c02eb923f7c0。

- 真实 gpt-6.2-astra/ultra 两代理分别开发与独立审查。原版两宽无收藏入口；新列表卡片与阅读页可主动加/取消公开文章，单独 #later 书架。按 ID 而非标题，唯一新增键只存选中的公开 ID 集合，无访问日志或身份。锁内重读、显式清理下架、失败不覆盖原值，缺 Web Locks 只读；不混入私人笔记/草稿，不改既有备份。
- [开发验证](dev-check.md)：冻结版12/12新增浏览器，本机 HTTP 双宽及实际 file:// 320px，交互零新增请求；跨 #19/#20/#21 定向22/22。独立验证20/20，8种故障均检出，[独审报告](review-report.md)。早期长书架最后项移除后返回焦点在屏外（−6787/−2971px），修复后相邻29篇焦点可见（421/409px）；全空也可回标题。
- 主代理首次完整真实 browser 183/185，两个失败均是原旧 journal 用例最后一个 Tab 原预期直接下一卡，实际焦点为同级新收藏按钮：href null。开发及独审另实测原基线2/2、原断言配新产品0/2，先前所有原滚动、过滤、链接、历史断言均通过。对原测试只新增第一次 Tab 必须是 current entry-12 的 BUTTON、ID、aria-pressed及同级 link 精确身份；保留第二次 Tab 下一卡 entry-13 及所有原断言。新产品不变，修订测试旧2+新12=14/14，独审2/2，focus-visible、scrollY 保持。
- 最终根全量冻结 **246/246**：55 Node＋185 Chromium（新增12）＋6 Python，0失败/跳过/取消，所有JS语法及产品/测试哈希复核通过。日志 root-unit.log、root-browser.log、root-python.log。旧全量、负控、初版日志均保留，避免把后续通过当作首次结果。
- 四份日志中仅将工作目录绝对前缀替换为仓库相对路径，原始日志哈希保留 root-original-log-sha256.txt。无真实用户资料或网络部署。Windows Edge、Safari/Firefox、实体手机及读屏尚未实测。真实 HTTP Chromium 和开发 file:// 已检查，不能外推所有浏览器。

复跑（先安装 CI 指定 Playwright/Chromium）：

```sh
node --test tests/*.test.cjs
node --test --test-name-pattern='^read later:|^journal list, keyboard focus' tests/app.test.browser.cjs
node --test tests/app.test.browser.cjs
python -B tests/browser_smoke.py
sha256sum -c docs/assistant-evidence/round21/root-frozen.sha
```
独立复跑见 review-report.md。

证据打包另去除失败日志的空白行尾及独审脚本一处无语义尾空格，清单已更新。

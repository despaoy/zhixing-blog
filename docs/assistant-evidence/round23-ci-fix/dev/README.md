# #23 · CI 深链接刷新修订

基线为已交付精确树 `6d3ec394bc8f798d41c5adbeefcd489a2f0e1716` / `8c2b6402fa1c094ae8899ad75b6b6764d4519b81`。远程原结果为 Node 56、Python 6 通过，Chromium 216/217；直接打开公开文章并刷新用例等待 `.article-title` 超时。本目录只记录本地复现和修订后的测量，未冒充 Windows/Edge 或远程 CI。

## 现象与复现

在 Linux 无头 Chromium 151.0.7922.34 上，每次新建隔离上下文，不拦截请求、不中断存储、不等待编译负载，执行原测试顺序：访问首页 → `goto(…/#post/point-dg)` → 不做中间检查，立即 reload → 等待文章标题 → 原返回链接。

- 精确旧业务文件，45 次中 40 次通过、5 次失败；失败记录的 `goto` 已返回，但浏览器报告的 URL 仍是首页，实际上 reload 的也是首页。另有含阶段诊断日志的独立旧版 28 次，23 次通过、5 次失败，均重新加载首页、无页面脚本异常、首页笔记读取已结束。远程 CI 未留下该 URL 轨迹，**不能断言远程超时每次都属于这一原因**。
- 修订业务文件以原来立即 reload 的次序重跑 45 次，45 次通过。永久回归还增强了检查：先确认目标地址和特定标题，再 reload；刷新后再次确认标题、返回链接目标、公开目录标题和六篇文章。另用新空文档直接访问深链接。

## 修订

全部静态公开路由（已知公开文章、公开目录等）立即挂载，不等待私人笔记数据库。原有笔记损坏或访问异常的诊断仍独立执行，但返回后必须核对当前视图和读序号，不得重画或导航公开内容。私人笔记 ID 必须等权威事务记录；私人笔记库和文章草稿仍保留 #23 原事务、迁移与防冲突实现。等待私人记录时，如当前地址与路由序号不变但原生 Navigation entry key 改变，重新读取并完成当前入口，而不是让「正在打开」永远留在页面。

## 受控反证

- 用另一个真实浏览器标签页持续发出 IDB 请求，持有真正的私人笔记 readwrite 事务；旧版无法打开冷文档公开文章。新版在同一私人事务仍未释放时直接打开、刷新、返回公开目录；之后解除事务，等待记录的只读完成事件，原公开标题节点与焦点不被异步诊断重置，私人哨兵未进入公开内容，权威原记录未改。
- 私人笔记与文章草稿各用真实同源数据库。持有真实写事务，等新编辑路由发起实际只读请求后，用原生 history.pushState 改变同地址入口 key（不发 hashchange、不模拟浏览器 API）。旧版两例在释放事务后都无法挂载表单；新版两例以正确权威正文挂载，原记录不变。
- 为快速判定受控旧版三例红灯，独立临时测试副本的 locator 超时设 2500 ms；永久原测试的超时不增加。旧 0/3，新版最终专测 5/5（原两种深链接及三例受控）；既有隐私隔离、快切、历史返回、损坏恢复等相关定向 12/12；Node 56/56。

永久测试位于 `tests/app.test.browser.cjs`。所有输入均为合成数据，环回服务器仅提供静态资源。复现实验脚本 `reload-probe.cjs` 的短诊断测试不是改变永久测试标准。重跑方式：

    CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round23-ci-fix/dev/reload-probe.cjs dist 45 original
    CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round23-ci-fix/dev/reload-probe.cjs dist 20 confirmed
    CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round23-ci-fix/dev/reload-probe.cjs dist 20 cold

完整站点套件、Python、独立反证和远程 CI 由总交接记录另行列出；此开发机未进行 Windows Edge、实体手机验证。

# #21 远端回归：#20 的真实文件双页夹具

## 基线与现象

- 远端 CI 精确提交 `75196b50ec2f34a2086614bd63d083e1127cfab9`，tree `2b64e1fa65ed003b01ff9e491519a5cbf1e14a28`，run 53073731719 / job 164347001983。由根协调者复核的结果：Node55、Python6，Chromium184/185；本轮12项通过，既有 #20 文件双页用例在原 L150 等待 `.empty` 超时。
- Linux 真实 Chrome 151.0.7922.34 + Playwright 1.62.1，10次新进程原封不动运行旧定向用例均通过（`dev-cold-baseline.log`）。所以不能把简单重跑当作问题解决。
- 审查 #21 产品的 storage 监听：若事件来自 `zx-drafts` 且接收路由是 #notebook，仍走 #20 原有 reloadDrafts → refreshTagOptions → renderList 分支，#21 收藏键与路由新增分支不拦截它。

## 真浏览器诊断：为什么旧夹具可随机失败

`dev-file-probe.cjs` 保持生产源码不变，创建同一 Playwright 浏览器上下文里的两个真实 file 文档，模拟旧 fixture 在每页 initial getItem 为 null 时各自种子。只记录实际读写、原生 storage 事件和所选 tag 的卡数。为提高观察率，本探针仅等待实际壁纸状态后打开第二页；其**诊断用** `.empty` 上限为2秒，并未修改旧/新回归测试的30秒默认超时。

`dev-file-probe.log`：16组独立文件页中3组真实红、13组绿。红的3组第二页第一次读 `zx-drafts` 都是 null，独立重新种入同样内容，删除后 writer 见新字节，reader 仍旧字节、0 个 native storage event、1 个旧命中；不是接收事件后 app 忽视了它。绿的13组第二页初读见第一个页面的 raw，并且接收真实事件时读到新字节，列表变0。独立审核者随后用完整旧用例32组实测，在第32组重现完全相同的 `.empty` 红态。CI 没有上述探针，不能声明远端具体失败内部时序已知或 Chromium 源码中何时产生了隔离。

`dev-file-opener-probe.log`：只将第二页改成实际 file reader 中 `window.open(location.href,'_blank')`，初步24组观察均共享原始数据、接收到事件并将结果归零，第二页初读未出现 null。首候选因此曾使用 opener + 严格 preflight；开发者5个冷进程各23项通过（`dev-opener-five-incomplete-assumption.log`）；然而独立审核第3个冷进程仍观察到了 **file 第二页实际 raw=null**，开发者的另一个负控副本也恰好遇到此情况（`dev-negative-actual.log`）。这推翻了 opener 必共享的假设，第一候选并未交付。继承 about:blank/srcdoc 的独立额外探针亦曾观察到共享 raw 变化、但350ms内未观察到 native event，不能排除迟到事件，也不能拿继承文档当 file 正控。

独立文件 URL 的 localStorage 范围由浏览器实现决定；不能默认不同 file 页一定共享，也不能借别的来源强行桥接用户私人数据。

## 最终测试修订（无产品字节变化）

将 `tests/topic-filter.browser-cases.cjs` 中旧3项扩为5项（新增真实文件单页与标准同源 HTTP 跨页）；随后还根据另一个实际红态强化了既有 `read-later` 文件 reload 夹具，见下节。

- 旧 context-wide init 会在每个文件页尝试种子，使两个隔离区域表面具有相同内容，也可能错误访问 about:blank。本次只给第一个实际 file 文档安排笔记种子，任何文件页都只显式固定壁纸 `auto:false`。请求与真实 storage 观察器从首文档导航前安装。原探针是独立诊断，不进入候选正常测试。
- **真实 file 单页无条件验收**：用户在 #notebook 选合成专属标签，打开写笔记管理界面的实际删除按钮并接受真实确认，浏览器 Back 恢复原标签筛选；显示已无记录、0篇，键盘清空后余3篇且得到搜索输入框焦点，公开仍6篇且无私人标记。此操作不需要浏览器向自己发送跨页 storage event，也不伪造事件。
- **独立同源 HTTP 双页无条件验收**：第二页须读到第一份种子，通过普通浏览器的实际 localStorage 写入触发原生事件，由第一个页面的真实 app 更新。原 `.empty` wait、仍选已失效标签、显示“已无记录”、零卡、焦点、清空后词表/剩余卡、公开/私人隔离及最终原始字节的断言仍在；同时核对 `isTrusted=true`、`storageArea===localStorage`、来源 URL、删除前后的 exact raw JSON，并观察 app handler 执行后的渲染状态。不允许跳过、降为刷新、放宽原超时或捕获产品失败后称通过。
- **真实 file 双页能力分支**：仍打开两个真实独立的 file 文档。第二页不会重种笔记。从其初读值、后续真实写入产生的可信事件和第一页面实际字节区分三种结果，不重试到共享。
  - `shared-event`：若另一页真共享且事件到达，执行原跨页的所有断言，和 HTTP 一样严格，不能用导航遮掩不更新。
  - `shared-bytes-event-not-observed-in-window`：若 byte 已共同更新、在1500ms的**诊断事件观察**窗口内未观察到事件，则明确记录并以实际导航返回验证最新数据及筛选，不宣称即时跨页 UI 刷新。另观察器捕捉 app storage handler 之后状态，晚到事件若发生在 notebook 仍选原标签时必须得到 0 结果及原标签。
  - `isolated`：若独立 file 文档无法共享原始库，另一页只写不同的可辨别合成笔记，验证两页原始数据不串、无假事件、第一页面原选择/焦点/旧结果不被错误清空；第一页面随后真实删除并返回，另一页的独立字节仍然完整。没有把失去共享的两份笔记库当共享测试成功。

上述所有用户操作发生在**各个**实际启动屏障结束后。每次真实文档加载都核对静态请求路径/资源类型/GET/体/成功完成和真实壁纸；未对白名单放行后续任何交互请求。所有交互期间严格零新增，前后私有字节/URL 检查保留，新增两页错误收集。

产品 dist tree `ce97336e19b4f2415c7de70f7e6d008c4664ea4c` 字节完全不变，`git diff -- dist` 为空；冻结测试见 `dev-frozen.sha256`。

### #21 文件 reload 的同类初始存储歧义（实测新增）

在上述标签测试候选的跨轮第2个新进程，#20 的各项均通过，但原 #21 file 保存→刷新→恢复用例在原 L157 等待收藏文章链接超时（`dev-scope-only-cross-round.log`）。不得把这一相似表象归因于未调查的产品逻辑。

保持产品不变的 `dev-file-reload-probe.cjs`，实际 file #home 透过原生键盘收藏、进入书架确认文章可见，读取 prior 的五个真实键，然后真实 reload 同一页面。新的 init 先采集 `zx-drafts`、`zx-article-drafts-v1`、`zx-wall-state`、`zx-read-later-v1`、`zx-theme`，再执行旧 fixture 的基线种子操作。24次真实观测：20次全部键保留、收藏恢复；4次（轮次4、9、13、22）五个旧键在任何种子或 app 脚本之前**全部 null**，原本有收藏的书架变空。旧夹具重新填入 notes/draft/wall 会掩盖整域不可见而表现为只丢收藏。不能据此断言不可访问的原库是否永久删除，也不声称具体 CI/Windows 一定如此。

最终修订既有 #21 file 用例（不增加测试数、不改 HTTP 稳定同源刷新验收）：

- 在同一真实文件文档中真实键盘收藏→书架→阅读→取消→Back 到空书架，必须无条件通过；再实际收藏并确认真实存储、私有和草稿原始 bytes，之后才测试 document reload。
- 从每次 bootstrap 的任何 fixture 写前记录五个旧键；跨文档记录 app 实际对 notes、draft、收藏的写/删及任何 clear 调用，防止应用清空库冒充“浏览器范围不可见”。
- 仅当五个 prior 值**全**为 null，明确记录新的文档看不到旧 app store。不得重种原 notes/draft/收藏，不得显示旧收藏；只为 #19 启动固定 wallpaper auto:false，原 store 在哪里/是否持久化未获证明。
- 若任何旧键可见，五个实际旧值**全须精确一致**，书架实际恢复并按键取消。任何 bookmark-only 丢失、部分恢复或意外 storage 写/clear 都不能退化为“文件范围不同”而通过。HTTP 的两宽恢复仍无条件要求原收藏 ID。

- 增强后的同文件单页收藏-阅读-取消流程在一次跨轮进程中又暴露了**夹具自己的同 href 路由竞态**：按「稍后阅读」后只等通用文章链接，旧首页也有相同链接；原 L185 期待书架返回标题的焦点超时。自然36次真实按键探针（`dev-file-route-probe.log`）第17轮捕捉到 URL 已为 #later、实际 DOM 仍 home=true/shelf=false 时激活链接，读页回链为 #articles，返回正确地不属于没挂载的书架。另实际延迟 #later hashchange handler 的独立受控旧流程2/2红，改为等书架标题实际聚焦和 scoped shelf link 后2/2绿（`dev-file-route-gated-*.log`）。只加强用户入口等待为 `#laterHeading` + 实际 hash + `#laterEntries a`，读页明确核对回链 #later；旧返回焦点和所有存储断言仍在。新精确 file 定向5/5，其中3组真实恢复、2组实际整域不可见（`dev-file-route-fixed-five.log`）。

## 复验

真实入口及候选冻结复验：

最终冻结副本（源码与共享哈希一致）五个真正新进程，#19/#20/#21 各24项合计120/120，0失败/取消/跳过。具体 `dev-final-cross-five.log`；五组真实 file 跨页共享且收到事件，五组 HTTP 同源跨页也均收到可信事件；五组真实 file reload 中3组五键恢复、2组五键在任何脚本前全不可见，明确分类且无重种。另独立同源 HTTP 停用 product storage handler，在可信事件到达后原 `.empty` 30秒精确红；file 无可见事件的独立控制模拟3/3走显式返回分支；bookmark-only 部分 store 缺失控制3/3拒绝，beforeunload 主动全清空控制捕捉实际 clear 并拒绝（`dev-controls.md`）。既有未改 #7 file save/reload 定向另5个新进程5/5，并未观察到相同红态，未扩改。

```sh
sha256sum -c docs/assistant-evidence/round21-ci-fix/dev-frozen.sha256
CHROMIUM_PATH=/path/to/chromium node --test --test-name-pattern='^topic filter:' tests/app.test.browser.cjs
# 5 轮新的进程及浏览器资料，不续用之前的 profile
for n in 1 2 3 4 5; do
 CHROMIUM_PATH=/path/to/chromium node --test --test-name-pattern='^search context:|^search traffic guard:|^topic filter:|^read later:' tests/app.test.browser.cjs || exit 1
done
# 未改动产品下的因果探针；两个真实 file 文档的作用域失配不要求每次出现
CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round21-ci-fix/dev-file-probe.cjs dist 16
CHROMIUM_PATH=/path/to/chromium node docs/assistant-evidence/round21-ci-fix/dev-file-probe.cjs dist 24 opener
```

所有测试仅合成资料、真实文件和环回 HTTP。无账号、对外请求、真实用户笔记或发布操作。不保证文件 URL 在不同浏览器配置、独立打开的标签页、文件路径或 Windows Edge 上共享存储与即时事件；需要稳定跨页使用优先建议固定的环回地址。不同存储范围不会自动迁移数据。仍需远端与用户环境复验。

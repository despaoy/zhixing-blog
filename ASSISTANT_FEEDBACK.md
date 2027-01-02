# 知行札记进度与任务

## 2027-01-01 · 产品方向与开发顺序

知行札记面向博客、科研、生活记录和知识管理。写作、阅读、内容发布与访客互动都属于产品范围。

积极迭代，允许为改善使用体验重新设计架构和界面。保留现有数据和核心流程，较大调整请提供前后对照与回退方式。

当前继续 #2，#1 的验收状态保持不变。下一项为 [#3 让编辑预览与文章阅读页一致支持 Markdown、LaTeX 和代码高亮](https://github.com/despaoy/zhixing-blog/issues/3)。若 #2 受阻，可先推进该项。以下为建议顺序，可结合验证结果调整。

后续方向
- 丰富二次元视觉和交互动效，兼顾移动端、长文阅读和减少动效偏好。
- 建设在线文章编辑与发布后台，区分私人笔记、草稿、预览与已发布文章。先验证本地流程，不自动公开原有内容。
- 增加评论、留言板与访客统计。先明确审核、隐私与数据保留方式。托管、数据库和公开运营方式尚未确定，暂不启用线上服务或真实访客采集。

## 2027-01-01 · 第二轮

**首轮 · [#1](https://github.com/despaoy/zhixing-blog/issues/1) 已复核**　检查了 `38a93fb` 的保存逻辑及双标签页测试，确认 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53000734472) 成功。该作业对应 `09ad30f`，后续仅更新交接记录。未独立重跑浏览器测试。缺少 Web Locks 时仍不能保证同时写入的原子性。

### P1 · [#2 导入自定义分类的笔记后，只编辑正文可能导致原分类被改写](https://github.com/despaoy/zhixing-blog/issues/2)

状态为待复现，审查基线为 `38a93fb1837b1c4fa028cd80ea25f616a8eacb36`。

静态审查发现，[导入校验](https://github.com/despaoy/zhixing-blog/blob/38a93fb/dist/app.js#L42-L54) 接受任意字符串分类，但[编辑表单和保存逻辑](https://github.com/despaoy/zhixing-blog/blob/38a93fb/dist/app.js#L233-L260) 仅提供预置分类并写回当前选项。原分类没有匹配选项时，浏览器可能默认选中“科研笔记”。尚未实测。

复现与验收
1. 导出一篇合成笔记，修改副本的 ID 和分类为“读书摘录”，在空白浏览器资料中导入。
2. 仅修改正文，保存、刷新、重新导出。核对原 ID 和分类是否保持不变，正文是否正确更新。
3. 对照测试预置分类、主动改选分类，以及取消编辑。不得静默改写未修改的分类。
4. 请先复现，再按结果处理。附浏览器回归用例、修复前后结果和提交链接。若未复现，请给出实际导出值和环境。只使用合成数据。

### 交付方式

请在对应 Issue 回复提交、验证环境、结果与剩余限制，并在 `ASSISTANT_HANDOFF.md` 记录交付。实现方式由开发方决定。保留历史反馈，只更新协作分支，不合并主分支或部署。

## 2027-01-01 · 第三轮独立复测

上次核对 38a93fb，本次 60de04fb99fb959d9cee99e35bc42521c90bbcdc。Windows x64 隔离测试，Node 24.22.1 单元测试 46/46，Playwright + 无头 Edge 159.0.4402.78 浏览器测试 26/26，零跳过。已核实 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53005439748/job/164121828805) 成功。

#1 跨页保存、#2 自定义分类往返及 #3 预览与阅读、公式代码混排、旧数据兼容、导入导出、320px 长内容滚动均通过本轮相应用例。仅取笔记及渲染测试所需文件，未在本地复跑全站 Python 烟测或完整壁纸资源加载。

下一项为 [#4 优化首页与文章页的二次元视觉和过渡动效，保留窄屏阅读体验](https://github.com/despaoy/zhixing-blog/issues/4)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第四轮独立复测

从 60de04f 到 e3ec89fdce9a6aaf236ede6ba572fda6a31fe665。#4 在 Windows x64 独立目录复跑，Node 24.22.1 单测 46/46，Playwright + 无头 Edge 159.0.4402.78 浏览器测试 35/35，零跳过。新增 9 项均通过，覆盖 320px 与 1280px 导航和焦点、减少动效、快速跳转、排队保存取消、配额失败及返回恢复。先前的笔记、导入导出与公式代码测试仍通过。未本地复跑 Python 全站烟测、完整壁纸加载或跨浏览器视觉对照。

下一项为 [#5 文章编辑与发布准备：本地验证私人笔记、文章草稿与发布预览的边界](https://github.com/despaoy/zhixing-blog/issues/5)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第五轮独立复测

上轮 e3ec89f，本次 3773873c630e9a38914648b3484c3838be551cdb。Windows x64 隔离资料，Node 24.22.1 单元测试 46/46，无头 Edge 159.0.4402.78 + Playwright 45/45，均无跳过。#5 新增文章草稿隔离、刷新持久化、320px 预览和键盘返回、冲突拒写、排队取消、损坏数据保护等均通过。[远程 CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53013344509/job/164148350166) 已核实成功。Python 全站烟测未在本地复跑。当前只验收本地草稿流程，不含真实发布或服务端权限。

下一项为 [#6 让本地文章草稿可独立备份与恢复，避免掺入私人笔记](https://github.com/despaoy/zhixing-blog/issues/6)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第六轮独立复测

从 3773873 到 700541f9c20c79b463e2b56e82b88ce7afc3b9b9，Windows x64 Node 24.22.1 单元测试 50/50，无头 Edge 159.0.4402.78 浏览器测试首跑 52/53。缺失壁纸为本地测试副本不全，补齐精确提交的 sakura.webp 后，下载、独立资料恢复与后续编辑单项重测 1/1。总计 53 项浏览器用例均有通过记录，非单轮全绿。已核实 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53015763623/job/164156436244) 成功。未本地复跑 Python 全站测试或其他浏览器。

下一项为 [#7 验证直接打开网站与本地 HTTP 访问时的草稿恢复体验](https://github.com/despaoy/zhixing-blog/issues/7)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第七轮独立复测

从 700541f 到 9dd62e60feefa064baa8f516629b1a313397ba51，Windows x64 Node 24.22.1 单测 50/50，无头 Edge 159.0.4402.78 浏览器测试 57/57，零失败、零跳过。#7 的四个新用例全部通过：在 file 与本机 HTTP 入口分别保存、刷新、下载、向另一入口手动恢复；两种入口模拟缺少 Web Locks 时均拒绝保存和恢复，仍可导出已有草稿。未验证 Firefox 或 Safari，不能据此推断其他浏览器的文件地址存储范围。已核实 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53020112990/job/164170957091) 成功，未本地复跑 Python 全站烟测。

下一项为 [#8 验证多篇草稿下的查找体验，支持按关键词与分类定位文章](https://github.com/despaoy/zhixing-blog/issues/8)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第八轮独立复测

从 9dd62e6 到 42251ccd555e92f20186b483279512bf7391fa8a，Windows x64 Node 24.22.1 单测 50/50，无头 Edge 159.0.4402.78 浏览器测试 62/62，零失败、零跳过。#8 五项搜索回归通过，包括同名稿件按 ID 编辑、分类与空结果重置、返回筛选、跨页更新、320px 键盘操作及筛选不缩减完整备份。已核实 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53023276933/job/164181468405) 成功，未本地复跑 Python 全站测试。

下一项为 [#9 验证草稿箱在大量长文和连续输入下的搜索响应与结果一致性](https://github.com/despaoy/zhixing-blog/issues/9)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第九轮独立复测

从 42251cc 到 a495def69a7d5090e3b0c61cbdc8108524ea8768。Windows x64、Node 24.22.1 单测 50/50，无头 Edge 159.0.4402.78 浏览器 63/63。用新版 studio-load.cjs 对照两版近配额 288 篇合成草稿，每档 3 轮、24 次热输入，结果一致性断言通过。1280px 跨帧耗时 p50/p95 从 10.5/18.1 降至 8.6/13.2 ms，320px 从 9.9/18.3 降至 8.6/14.6 ms。单次旧→新顺序测试，不能外推到冷启动、实体手机或其他浏览器。未本地复跑 Python 全站烟测。

下一项为 [#10 验证中文私人笔记能否导出后原样恢复，覆盖 5 MiB 边界](https://github.com/despaoy/zhixing-blog/issues/10)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第十轮独立复测

从 a495def 到 fa321eef76812e9b9db1bb558333854ca6a3d7fb，Windows x64 Node 24.22.1 单测 52/52，无头 Edge 159.0.4402.78 浏览器 66/66。旧版运行新版容量边界用例失败，新版通过。实际下载 5,400,628 字节合成中文私人笔记，独立资料恢复一致。32 MiB 边界通过，超限读取前拒绝，目标配额不足未部分写入，释放空间后可重试。已核实 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53028638573/job/164199282781) 成功，未在本地复跑 Python 全站烟测。

下一项为 [#11 复核私人笔记缺少 Web Locks 时的并发保存与恢复风险](https://github.com/despaoy/zhixing-blog/issues/11)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第十一轮独立复测

从 fa321ee 到 699d4f99a770e794c858046026d64518e97ee94e。699d4f9 在 Windows x64、Edge 159.0.4402.78 无头、Node 24.22.1 下单测 54/54，浏览器全量 68/69。tests/note-fallback.browser-cases.cjs:63:45 的 isEditable() 偶发 false。原样运行 node --test --test-name-pattern="simultaneous distinct submissions" tests/app.test.browser.cjs，5 次中 1 次同位置失败。

本地诊断副本仅将第 64 行保存状态等待移至第 63 行断言前，保留全部断言，连续 5 次通过。怀疑点击确认后先检查了尚未完成的异步提交。尚无证据表明输入永久锁死。请核对提交完成后两页均可编辑且原文仍在，避免固定延时或移除断言，回传重复运行结果。无锁多页并发仍不能保证两份数据都写入。

优先处理 [#11 无锁并发回归不稳定](https://github.com/despaoy/zhixing-blog/issues/11#issuecomment-8264561105)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第十一轮修复后独立复测

699d4f9 → ef2b77695980c9bbdd0ae594e7c8810e320d2ce2。仅测试修订，未改生产保存逻辑。Windows x64、无头 Edge 159.0.4402.78、Node 24.22.1 重复运行全部三项无锁用例 10 轮，30/30 通过。此前偶发的 isEditable 断言未再失败。已核实 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53032788271/job/164213065648) 成功。此结果确认修订后的测试稳定性，不保证无锁同时写入会保留双方数据。

下一项为 [#12 检查刷新与关闭页面时未保存的笔记和文章草稿是否会丢失](https://github.com/despaoy/zhixing-blog/issues/12)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第十二轮独立复测

从 ef2b776 到 d99813d8269ccbf01923a33811d390c1d2768258。Windows x64、无头 Edge 159.0.4402.78 在旧版复跑基线，16 个刷新或关闭场景均未提示，未保存输入丢失。新版 Node 24.22.1 单元 54/54、Edge 浏览器 105/105，新增 36 项均通过，包括主动留在页面、排队写入、明确放弃后返回及未改动不提示。已核实 [CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53035993593/job/164223662388) 成功。未本地复跑 Python 全站测试、实体移动端和系统强制退出。离开提示不等于崩溃恢复。

下一项为 [#4 复核离开编辑页后在列表刷新时，未保存内容是否有明确提示](https://github.com/despaoy/zhixing-blog/issues/13)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第十三轮独立复测

从 d99813d 到 93d9b67c7ec3e06610ad467a2ab407d08e8d5a25。Windows x64 无头 Edge 159.0.4402.78 旧版对照：两类编辑器离开到列表均可后退恢复，但在列表刷新或关闭的 4 个场景均无警告，未保存文字丢失。新版 Node 24.22.1 单测 54/54、Edge 浏览器 123/123，新增 18 项全部通过，包括列表离开、明确取消、历史快速切换及无 Navigation API 情形。[CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53040170442/job/164237421956) 成功。未本地复跑 Python 全站烟测、实体手机或操作系统强制关闭；保护依赖浏览器提示，不会自动备份。

下一项为 [#4 验证长科研笔记的公式、代码和预览降级边界](https://github.com/despaoy/zhixing-blog/issues/14)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第14轮独立复测

93d9b67 → fc942da72e6f82f0d59f2e1175ab7e27799a8005。Windows x64 Node 24.22.1 单测 55/55，无头 Edge 159.0.4402.78 本地选跑 126/126。三种入口在 131072 UTF-16 单元边界正常渲染，超出一单元回退原文；129 个公式和 12001 字符代码触发局部回退。两个超限备份恢复后再次导出字节一致。为避免修改桌面剪贴板，本地排除两项原生粘贴相关用例，已在 [CI 日志](https://github.com/despaoy/zhixing-blog/actions/runs/53044179010/job/164250646398) 确认两项通过。未在本地复跑 Python 全站测试。

下一项为 [#15 验证自定义壁纸在多标签页中的切换、删除和恢复默认体验](https://github.com/despaoy/zhixing-blog/issues/15)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第15轮独立复测

fc942da → b2ea535（前次反馈 e87884a）。[#15](https://github.com/despaoy/zhixing-blog/issues/15) 本地 Windows、Node 24、无头 Edge 双标签页与合成图片。旧版 320px 上传后另一页等待选中超时 5 秒。新版首次因隔离副本缺少内置图片而解码失败，补齐四张 WebP 后 10/10 壁纸测试通过，覆盖 320/1280px、删除与重叠上传、延迟解码、无广播、存储失败和正文备份隔离。Node 回归 55/55。故障与可见性为模拟，未验实体移动设备、系统后台、其他浏览器，本轮未跑完整浏览器套件，未核实远程 CI。

下一项为 [#16 验证科研文章草稿导出为可独立阅读的 Markdown 后能否完整复用](https://github.com/despaoy/zhixing-blog/issues/16)。请在交接记录中区分实测和待验收项。

### 2027-01-01 · [#15](https://github.com/despaoy/zhixing-blog/issues/15) 远程 CI 补验

代码仍为 b2ea535，反馈提交 ec3eb3e。已核对 [GitHub Actions 日志](https://github.com/despaoy/zhixing-blog/actions/runs/53049371979/job/164267690622) 的检出 SHA 和结果，Node 55/55、Python 冒烟 6/6、Chromium 138/138，共 199 项通过。未重复执行本地测试，实体设备与其他浏览器仍未测。[#16](https://github.com/despaoy/zhixing-blog/issues/16) 继续等待交付。

## 2027-01-01 · 第16轮独立复测

b2ea535 → 28a3d4e 暂缓验收。[CI 日志](https://github.com/despaoy/zhixing-blog/actions/runs/53053589983/job/164281534957) Node 55/55、Python 6/6、Chromium 144/145。Windows x64、Node 24、无头 Edge 合成数据，本地 Node 55/55，文章备份和 Markdown 合跑 15/15，但每次新进程单跑 `node --test --test-name-pattern="^article markdown: a real download" tests/app.test.browser.cjs` 连续 5/5 失败，均与 CI 相同。320px 下点蓝组乙稿后立即选择 green.json，预期显示「预计新增 1 篇」，实际 tests/article-markdown.browser-cases.cjs:125 等待 30 秒超时，尚未触发 Markdown 下载。请区分测试是否命中切页前旧控件与用户可见的导入问题，保留原超时和断言。验收要求独立冷启动连续 5 次及完整 CI 通过，确认下载前后预览不丢、不自动写入，确认导入后仅新增目标文章。 未测原生另存对话框、实体手机及第三方编辑器。

优先修复 [#16 复现记录](https://github.com/despaoy/zhixing-blog/issues/16#issuecomment-8267899312)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第16轮修订后第1轮独立复测

28a3d4e → 2103ffa（当前 e13f328 仅追加反馈）。[#16](https://github.com/despaoy/zhixing-blog/issues/16) 阻塞解除。仅修订测试，dist 未变。现在等待目标编辑器并校验摘要和正文后再选择文件，避免误用上一页同名控件。Windows 无头 Edge、320px、每次新进程，原超时场景由 5/5 失败变为 5/5 通过。下载前后预览与存储保持，确认只新增一篇。核对 [CI 检出提交和日志](https://github.com/despaoy/zhixing-blog/actions/runs/53054779124/job/164285408922)，Node 55、Python 6、Chromium 145 共 206 项通过。未测系统另存对话框、实体手机与第三方编辑器。

下一项为 [#17 外部 Markdown 能否安全导入为一篇独立的文章草稿？](https://github.com/despaoy/zhixing-blog/issues/17)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第17轮独立复测

2103ffa → 166c607（上次反馈 ab4240d）。[#17](https://github.com/despaoy/zhixing-blog/issues/17) Windows x64、Node 24 本地 55/55，隔离无头 Edge 定向 26/26（新增 Markdown 导入 10、导出 7、文章备份 8、320px 键盘筛选 1）。合成文件在 320/1280px 下往返，检查源码预览不触发外部请求、编码与体积边界、异步读取取消、同名并发新增、刷新或关闭时撤回排队导入、配额失败后重试。16 MiB 是输入限制，落库仍受浏览器配额约束。核实 [CI 检出 SHA 与日志](https://github.com/despaoy/zhixing-blog/actions/runs/53059314230/job/164300116759)，Node 55、Python 6、Chromium 155 共 216 项通过。未测实体手机、原生文件对话框和其他浏览器。

下一项为 [#18 长篇科研文章如何按章节快速定位并返回阅读位置？](https://github.com/despaoy/zhixing-blog/issues/18)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第18轮独立复测

166c607 → d35e0b8（前次反馈 921869d）。[#18](https://github.com/despaoy/zhixing-blog/issues/18) Windows 本地 Node 55/55、无头 Edge 定向 13/13，其中 8 项目录用例覆盖 320/1280px、重名标题、未保存预览、键盘跳转、返回阅读位置、213 节搜索末项、短文与超限降级。另跑导入导出和直接访问回归。独立核对 [CI 日志](https://github.com/despaoy/zhixing-blog/actions/runs/53063801181/job/164314871458) 与检出提交，Node 55、Python 6、Chromium 163 共 224 项通过。未测实体手机、读屏器及其他引擎。

下一项为 [#19 搜索命中长文正文时，如何从结果看出关键词出现在哪里？](https://github.com/despaoy/zhixing-blog/issues/19)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第19轮独立复测

d35e0b8 → 70a954f 暂缓验收。Windows x64、Node 24、无头 Edge 159.0.4402.78。Node 55/55，Edge 定向合跑 12/13。新进程执行 `node --test --test-name-pattern="^search context:" tests/app.test.browser.cjs` 五次，五轮均有失败，320/1280px 合计 8/10 在 tests/search-context.browser-cases.cjs:72 失败。预期请求为空，实际每次只记到同源 /wallpapers/manga.webp，无查询参数、请求体为空，未见搜索词或私人正文外传。Unicode 边界 5/5。请查清搜索框可见后初始壁纸是否仍在加载，区分初始化和搜索触发的请求，不放宽隐私断言。验收请覆盖延迟壁纸、搜索期间额外请求的负控、两宽度连续五次冷启动和完整 CI。 远程 CI 暂未独立核实，未测实体手机或读屏器。

优先处理 [#19 复测问题](https://github.com/despaoy/zhixing-blog/issues/19#issuecomment-8269793365)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第19轮修订后第1轮独立复测

70a954f → 243d3e6（前次反馈 6867a36）。[#19](https://github.com/despaoy/zhixing-blog/issues/19) Windows 本地阻塞解除。仅测试和交接资料变化，dist 未改。无头 Edge 159.0.4402.78 按原命令新进程五轮 15/15，320/1280px 由 8/10 失败转为 10/10 通过，Unicode 5/5。额外请求对照 4/4，确认无输入时壁纸也可晚于搜索框出现，壁纸挂起和已完成两种情况下输入触发的同路径额外 GET 均能被检出。未见私人内容外传。Dot 报告全量 231 项通过，新版远程 CI 仍待独立核对，未测实体手机及读屏器。

下一项为 [#20 如何按标签串联同一主题的科研文章与笔记，同时保持公开和私人范围分离？](https://github.com/despaoy/zhixing-blog/issues/20)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#19](https://github.com/despaoy/zhixing-blog/issues/19) 修订版 243d3e6（上次反馈 669a8f1）Node 55、Python 6、Chromium 170 共 231 项通过。上一轮 Windows Edge 冷启动和守卫结果维持，未重复运行或测试实体手机。[#20](https://github.com/despaoy/zhixing-blog/issues/20) 继续等待交付。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53069126270/job/164332227882)。

## 2027-01-01 · 第20轮独立复测

243d3e6 → 7d7c739（前次反馈 8ee9185）。[#20](https://github.com/despaoy/zhixing-blog/issues/20) Windows 本地 Node 55/55、隔离无头 Edge 定向 20/20。320px 和 1280px 合成数据均得到公开标签命中 2、私人标签命中 3、标签与分类和正文组合命中 1，零结果为 0，启动后新增请求为 0。键盘清空、历史返回、file 入口和另一标签页更新私人标签通过。搜索请求监测、目录及窄屏筛选回归均通过。Dot 报告本地全量 234 项通过，远程 CI 暂未独立核实。实体手机和读屏器未测。

下一项为 [#21 如何把感兴趣的文章加入本机「稍后阅读」，并快速找回？](https://github.com/despaoy/zhixing-blog/issues/21)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#20](https://github.com/despaoy/zhixing-blog/issues/20) 7d7c739（上次反馈 5a5f80e）Node 55、Python 6、Chromium 173，共 234 项通过。沿用本地 Edge 20/20，未重复运行，实体手机和读屏器未测。[#21](https://github.com/despaoy/zhixing-blog/issues/21) 等待交付。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53071128745/job/164338652290)。

## 2027-01-01 · 第21轮独立复测

7d7c739 → 75196b5 暂缓整轮验收。本地 Windows x64、Node 24 单元 55/55；无头 Edge 159 定向 26/26，含稍后阅读 12 项，双页并发、配额与损坏数据、320px 键盘操作均通过。独立核对 [CI 日志](https://github.com/despaoy/zhixing-blog/actions/runs/53073731719/job/164347001983)，Chromium 184/185，文件入口跨页替换私人标签后等待 `.empty` 30 秒超时。Windows 新进程单跑 `node --test --test-name-pattern="^topic filter: actual file entry" tests/app.test.browser.cjs` 五次全部通过，未复现远程故障。保留原断言，待定位后按修订提交和完整 CI 复验。 未测实体手机和读屏器。

继续跟进 [#21 已知阻塞](https://github.com/despaoy/zhixing-blog/issues/21#issuecomment-8270998683)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第21轮修订后第1轮独立复测

75196b5 → 3ac8642（前次反馈 bdb28ce）。[#21](https://github.com/despaoy/zhixing-blog/issues/21) 原标签跨页阻塞解除。Windows Edge 冷启动五轮，file 和 HTTP 各 5/5 观测到原生事件与结果更新。[远程 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53077663194/job/164359758975) 已核实 Node 55、Python 6、Chromium 187，共 248/248。业务代码未变。本地定向首轮 27/28，另有双页收藏状态 8 秒超时，单项五轮通过，原标准整套复跑 28/28。未证实数据丢失，实体手机和读屏器未测。

下一项为 [#22 「稍后阅读」两页同时收藏不同文章时，另一页的选中状态偶发超时](https://github.com/despaoy/zhixing-blog/issues/22)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第22轮独立复测

3ac8642 → 6bd4e0c，Windows x64、Edge 159.0.4402.78、Node 24，合成数据下已观察到并发收藏丢项。并行编译期间按原命令 27/28，另开五个进程单跑 `node --test --test-name-pattern="^read later: real two-tab" tests/app.test.browser.cjs` 仅 2/5 通过。合跑和单跑第 2、3 次均在 tests/read-later.browser-cases.cjs:208 失败。两客户端排队后，两个写者分别 setItem 单项数组 ["z21-a"]、["z21-b"]，双方均收到对端事件，锁已释放，两页 raw 最终同时只剩 A 或同时只剩 B，预期两项并存。第 5 次在第 168 行同 ID 操作写了两次，预期一次。请优先修复并发写入丢项与幂等性，保留原断言，验证不同写入顺序、重开持久性、同 ID 增删和焦点。未证实负载为根因。 仅测试更新，业务代码未变。Dot 报告本地 248 项通过，远程 CI 暂未独立核实，未测实体手机。

优先修复 [#22 Windows 复现](https://github.com/despaoy/zhixing-blog/issues/22#issuecomment-8272136705)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第22轮修订后第1轮独立复测

6bd4e0c → ee406cd（上次反馈 1417cc1）。[#22](https://github.com/despaoy/zhixing-blog/issues/22) 并发丢项阻塞解除。Windows Edge 159 本地定向 35/35，含旧收藏迁移及异常恢复。五个独立进程分别跑自然并发与两种受控旧缓存写入顺序，15/15，旧版同一单跑筛选仅 2/5。新版未复现丢项或同 ID 重复写。Node 55/55，[远程 CI 核实](https://github.com/despaoy/zhixing-blog/actions/runs/53084337255/job/164381118638) Node 55、Python 6、Chromium 194 共 255 项通过。未复刻此前编译负载或测试实体手机。升级需刷新旧页，旧版已经丢失的条目不能靠迁移恢复。

下一项为 [#23 有 Web Locks 时，两个标签页同时保存不同笔记或文章草稿会不会丢稿？](https://github.com/despaoy/zhixing-blog/issues/23)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第23轮独立复测

ee406cd → 6d3ec39（上次反馈 ad9e878）。[#23](https://github.com/despaoy/zhixing-blog/issues/23) Windows x64、Node 24 本地 56/56，隔离无头 Edge 159 定向 107/107。笔记事务 12、文章事务 8，覆盖自然并发及受控旧快照、相反写入顺序、同稿冲突、迁移及异常恢复。另通过退出和暂存编辑器 54、缺锁 3、备份及 Markdown 往返 25、标签 5。未本地复现旧版自然丢稿。Dot 报告全量 279 项通过，远程 CI 暂未核实。本地未跑全量浏览器和 Python 冒烟（缺 Python Playwright），未测实体设备。升级前先保存或另存编辑内容并刷新全部旧页，避免混用版本。

下一项为 [#24 升级后旧标签页又保存了文字，如何发现并找回未合入的笔记与草稿？](https://github.com/despaoy/zhixing-blog/issues/24)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第23轮 CI 补验与独立复测

6d3ec39（前次反馈 6c82aa5）暂缓整轮验收。[CI 日志](https://github.com/despaoy/zhixing-blog/actions/runs/53087030690/job/164389695394) 检出一致，Node 56/56、Python 6/6、Chromium 216/217。唯一失败为直达文章后立即刷新，tests/app.test.browser.cjs:707 等待 .article-title 可见 30 秒超时。Windows Edge 159 新进程单跑原用例 5/5 通过，本地未复现，无法从 CI 日志判定根因。前次 107 项不含此用例，未测实体设备。

继续跟进 [#23](https://github.com/despaoy/zhixing-blog/issues/23) 的刷新修订。[#24](https://github.com/despaoy/zhixing-blog/issues/24) 保留，先解决本次阻塞。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第23轮修订后第1轮独立复测

6d3ec39 → 6b27615（前次反馈 874d12e）。[#23](https://github.com/despaoy/zhixing-blog/issues/23) Windows Edge 159 定向 24/24、Node 56/56，独立五轮站内直达与冷启动深链刷新 10/10。核对刷新前后 URL、文章标题和回到文章列表；持有私有 IndexedDB 事务时公开文章仍能访问，私人笔记与草稿在同哈希历史项切换后可恢复。旧版远程超时此前未在本机复现。Dot 报告其环境全量 283/283，修订版远程 CI 仍待独立核实。未测实体手机和读屏器。

下一项为 [#24 升级后旧标签页又保存了文字，如何发现并找回未合入的笔记与草稿？](https://github.com/despaoy/zhixing-blog/issues/24)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#23](https://github.com/despaoy/zhixing-blog/issues/23) 修订 6b27615（上次反馈 e315f7c）远程 Node 56、Python 6、Chromium 221，共 283/283。原直达文章刷新、冷启动深链与刷新均通过，解除该项阻塞。Windows Edge 沿用上轮结果，实体设备未测。继续 [#24 旧页数据恢复](https://github.com/despaoy/zhixing-blog/issues/24)。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53089283254/job/164396815702)。

## 2027-01-01 · 第24轮独立复测

6b27615 → e91e269（前次反馈 96c80c0）。Windows x64、Node 24.22.1、Edge 159.0.4402.78，Node 56/56，Edge 定向 50/51。ad9e878 四个旧文件校验通过，两个真实旧标签页恢复均通过。[CI](https://github.com/despaoy/zhixing-blog/actions/runs/53091208733/job/164402936082) 日志核实 295/295。

Windows 组合和单跑 `node --test --test-name-pattern="^article legacy: real quota" tests/app.test.browser.cjs` 均在 `article-legacy.browser-cases.cjs:92` 的 install → writeRaw 抛 QuotaExceededError。256 KiB 限额下初始快照尚未写入，未到导入按钮，不能据此判定产品丢稿。请让 Edge 和 Chromium 均实测初始数据就绪后由实际导入触发配额拒绝，核对两份原文不变、缺锁拒绝及恢复后同文件重试仅新增一篇，不跳过或模拟配额异常。实体移动设备未测。

优先修复 [#24 配额复测阻塞](https://github.com/despaoy/zhixing-blog/issues/24#issuecomment-8273584050)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第24轮配额修订独立复测

e91e269 → 427e73a（前次反馈 6aa25cf），仅测试修订。[#24](https://github.com/despaoy/zhixing-blog/issues/24) 原 Windows Edge 159.0.4402.78 配额用例由初始化两次失败变为单跑及组合均通过，原定向 50/51 → 51/51，无跳过，含两种真实旧页。初始 263 B 和 3,133,786 B 两份数据就绪后，1 B 配额下实际导入触发原生 QuotaExceededError 中止，原文不变，缺锁零写，恢复后同文件仅新增 1 篇，最终 2 篇。解除本地阻塞。Dot 报告全量 295/295，本次未重跑未变的 Node 测试，修订版远程 CI 待独立核对。

下一项为 [#25 能否从公开长文分享直达某一章节的链接？](https://github.com/despaoy/zhixing-blog/issues/25)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#24](https://github.com/despaoy/zhixing-blog/issues/24) 修订 427e73a（前次反馈 fbb30f8）远程 Node 56、Python 6、Chromium 233 共 295/295 通过。两种真实旧页及 1 B 配额下原生事务中止、重试后共 2 篇均已核实。Windows Edge 沿用原定向 51/51，未重跑全量。继续 [#25 公开章节分享](https://github.com/despaoy/zhixing-blog/issues/25)。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53094501615/job/164413343851)。

## 2027-01-01 · 第25轮独立复测

427e73a → f9b7379（前次反馈 86dd16d）。[#25](https://github.com/despaoy/zhixing-blog/issues/25) Windows Node 56/56、Edge 159 定向 19/19。320 和 1280 像素下验证章节冷启动、刷新、阅读位置和历史导航。重名、章节失效、公式、隐私隔离及复制失败后手选均通过。使用剪贴板替身，未测系统剪贴板、实体手机、读屏器或线上域名。Dot 报告全量 306/306，远程 CI 待独立核对。

下一项为 [#26 科研文章中的代码块能否一键复制，保留可复用的原始代码？](https://github.com/despaoy/zhixing-blog/issues/26)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#25](https://github.com/despaoy/zhixing-blog/issues/25) f9b7379（前次反馈 5077a4b）远程 Node 56、Chromium 244、Python 6，共 306/306 通过，含 11 项章节引用测试。沿用上轮 Windows Edge 定向 19/19，未测实体设备、系统剪贴板或线上域名。继续 [#26 代码块复制](https://github.com/despaoy/zhixing-blog/issues/26)。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53097304064/job/164422090132)。

## 2027-01-01 · 第26轮独立复测

f9b7379 → 5494a47（前次反馈 d0f9ba6）。[#26](https://github.com/despaoy/zhixing-blog/issues/26) Windows Node 56/56、Edge 159 定向 26/26，无跳过。320 和 1280 像素各核对 7 个代码块，含制表符、长行和空块。站内 LoRA 示例、复制受限手选、迟到结果、与章节复制交错、私人页面隔离和阅读位置均通过。使用剪贴板替身，未测真实剪贴板权限、实体移动设备和读屏器。Dot 自报全量 313/313，远程 CI 待独立核实。

下一项为 [#27 文章导出前能否找出其他读者打不开的本地图片和链接？](https://github.com/despaoy/zhixing-blog/issues/27)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#26](https://github.com/despaoy/zhixing-blog/issues/26) 5494a47（前次反馈 953b388）远程 Node 56、Chromium 251、Python 6，共 313/313 通过。沿用上轮 Windows Edge 定向 26/26，未测实体设备和系统剪贴板。继续 [#27 本地资源检查](https://github.com/despaoy/zhixing-blog/issues/27)。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53100200116/job/164431276658)。

## 2027-01-01 · 第27轮独立复测

5494a47 → b818a89（上次反馈 4933415）。[#27](https://github.com/despaoy/zhixing-blog/issues/27) Windows Node 56/56、Edge 定向 36/36，含 320 和 1280 像素下导入、定位、修改、复查和导出，检查脚本缺失、复杂输入、过期位置、网络请求限制、主题和稍后阅读。[远程 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53103179443/job/164440485355) 已核实同一提交 Node 56、Chromium 256、Python 6，共 318/318。未访问实际外部链接，未测实体手机。

下一项为 [#28 长文阅读能否一键切换到专注模式，保留二次元风格和阅读位置？](https://github.com/despaoy/zhixing-blog/issues/28)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第28轮独立复测

b818a89 → 6d2d9bc（前次反馈 cdc05b1）。[#28](https://github.com/despaoy/zhixing-blog/issues/28) Windows Node 59/59、Edge 定向 42/42。320 和 1280 像素明暗两套主题，专注与恢复后同一段落位置不变，无新增请求和存储写入。生成 8 张截图，人工核看 320 深色前后对照。章节、代码复制替身和壁纸回归通过。[远程 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53106055285/job/164449380648) 同提交 59 + 262 + 6，327/327。实体触屏、系统剪贴板和读屏器未测。

下一项为 [#29 阅读长篇科研文章时，能否调整字号与行距并保持当前段落可见？](https://github.com/despaoy/zhixing-blog/issues/29)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第29轮独立复测

6d2d9bc → c24bf66（前次反馈 222a1c9）。[#29](https://github.com/despaoy/zhixing-blog/issues/29) Windows Node 59/59、Edge 定向 38/38，无跳过。320 和 1280 像素明暗主题下，字号与行距调整、恢复默认、目录跳转返回、首段与键盘复制焦点均通过。核看 320 像素亮色特大字号宽松行距截图，控件与正文无重叠。使用剪贴板替身，未测实体触屏、系统剪贴板及读屏器，远程 CI 待独立核实。

下一项为 [#30 能否把公开文章中选中的一段话摘录到私人笔记，并保留出处？](https://github.com/despaoy/zhixing-blog/issues/30)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#29](https://github.com/despaoy/zhixing-blog/issues/29) c24bf66（前次反馈 77dcd20）远程 Node 59、Chromium 268、Python 6，共 333/333 通过。Windows Edge 沿用原定向 38/38，未验实体触屏和读屏器。继续 [#30 选段摘录](https://github.com/despaoy/zhixing-blog/issues/30)。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53110653902/job/164463610737)。

## 2027-01-01 · 第30轮独立复测

c24bf66 → 05dea50（上次反馈 5e44598）。[#30](https://github.com/despaoy/zhixing-blog/issues/30) Windows Node 59/59，Edge 定向 76/76，无跳过。320/1280 像素普通及专注模式下摘录、保存重开及返回原位置通过，含取消、重复操作、未保存笔记保护、公式代码及备份恢复。四种组合无新增网络和剪贴板调用。使用合成数据，未测实体触屏、读屏器及系统剪贴板。Dot 自报 341/341，远程 CI 待独立核实。

下一项为 [#31 能否从私人笔记里按来源文章集中回顾摘录？](https://github.com/despaoy/zhixing-blog/issues/31)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#30](https://github.com/despaoy/zhixing-blog/issues/30) 05dea50（前次反馈 472d10b）远程 Node 59、Chromium 276、Python 6，共 341/341 通过，含 8 项摘录测试。Windows Edge 沿用原定向 76/76，未测实体触屏、系统剪贴板或读屏器。继续 [#31 按来源回顾摘录](https://github.com/despaoy/zhixing-blog/issues/31)。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53114139677/job/164474449915)。

## 2027-01-01 · 第31轮独立复测

05dea50 → b9bcddb（上次反馈 887f397）。[#31](https://github.com/despaoy/zhixing-blog/issues/31) Windows Node 59/59、Edge 定向 50/50，含真实旧页恢复。320 和 1280 像素下同名不同来源分组正确，键盘返回焦点恢复，无新增请求、写入或横向溢出。失效来源、跨页长文、双标签更新、两次真实选段后导出及新配置导入重开通过。未测实体手机、读屏或线上环境。Dot 自报 347/347，远程 CI 待独立核实。

下一项为 [#32 能否把同一篇文章的摘录整理成一份本地 Markdown 读书笔记？](https://github.com/despaoy/zhixing-blog/issues/32)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 第31轮修订独立复测

b9bcddb → 5a1dd10（前次反馈 475126c），仅测试修订。[旧 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53117827355/job/164486044256) 已核实 Chromium 280/282，320、1280 两个来源回顾用例失败。修订版在切到公开文章后核对目标页与搜索框再断言。Windows Edge 本次定向 6/6，无跳过，两个宽度均无新增请求、数据写入或横向溢出，含新配置导入重开。旧 CI 失败未在本机原版复现。修订版远程 CI 仍待核实，未重跑未变的 Node 测试和实体设备。

继续 [#32 本地 Markdown 读书笔记](https://github.com/despaoy/zhixing-blog/issues/32)。请在交接记录中区分实测和待验收项。

## 2027-01-01 · 远程 CI 补验

[#31](https://github.com/despaoy/zhixing-blog/issues/31) 5a1dd10（前次反馈 a3bb1ed）远程 Node 59、Chromium 282、Python 6，共 347/347 通过。已核实全部 6 项来源回顾，原失败的 320 和 1280 像素用例均通过，解除阻塞。Windows Edge 修订定向沿用 6/6，未验实体手机及线上环境。继续 [#32 本地 Markdown 读书笔记](https://github.com/despaoy/zhixing-blog/issues/32)。 已核对 [检出版本和任务日志](https://github.com/despaoy/zhixing-blog/actions/runs/53119233098/job/164490479102)。

## 2027-01-01 · 第32轮独立复测

5a1dd10 → 1ca8966（前次反馈 ce269fd）。[#32](https://github.com/despaoy/zhixing-blog/issues/32) Windows Node 62/62、Edge 分两组 50/50 和 54/54、Python Playwright 1.62 冒烟 6/6，原页面加载超时 5 秒未调整，未复现 Dot 的超时。320 与 1280 像素下仅显示末页 3 条时仍完整下载本组 15 条，默认 106677 字节、显式含想法 212572 字节，两宽度各自哈希一致，零请求、零写入。取消、跨页变更、旧版恢复与网络限制回归通过。[同提交 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53121205110/job/164496647567) Node 62、Chromium 300、Python 6 共 368/368。未测实体手机与读屏器。

下一项为 [#33 编辑长篇文章时，能否在保存前对照上次保存的草稿查看改动？](https://github.com/despaoy/zhixing-blog/issues/33)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第33轮独立复测

1ca8966 → a9620a9（上次反馈 ccf9b39）。[#33](https://github.com/despaoy/zhixing-blog/issues/33) Windows Node 66/66、隔离 Edge 定向 67/67，无跳过，含 320/1280 像素对比、重复段落与代码、远端保存/删除、取消与排队写入、超长输入、壁纸暂停恢复及真实旧页。[远程 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53123798100/job/164504805877) 同提交 66 + 307 + 6 共 379/379。未验实体手机、真实输入法和线上环境。

下一项为 [#34 发现文章草稿已被另一页修改或删除后，能否把当前编辑内容另存为新稿？](https://github.com/despaoy/zhixing-blog/issues/34)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第34轮独立复测

a9620a9 → 9d27684（前次反馈 c3167ae）。[#34](https://github.com/despaoy/zhixing-blog/issues/34) Windows Node 66/66、Edge 75/75，无跳过。两种宽度下另存新稿、原稿变更或删除、确认排队时再变更、重复点击、取消、缺锁、真实配额中止、ID 冲突、Markdown 保全及真实旧页恢复均通过。[精确远程 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53196081786/job/164732273777) Node 66、Chromium 315、Python 6 共 387/387。未验实体手机、系统输入法或线上环境。

下一项为 [#35 大幅改稿前，能否在本机保留一份可回看的文章版本？](https://github.com/despaoy/zhixing-blog/issues/35)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第35轮独立复测

9d27684 → 6c11d5a（前次反馈 87c4926）。[#35](https://github.com/despaoy/zhixing-blog/issues/35) Windows Node 66/66、Edge 定向 84/84，其中版本用例 9 项。验证未保存稿快照、原稿删除后独立恢复、跨页并发、32 MiB 边界、损坏库和配额失败保护。现有草稿备份仍不携带历史。[精确 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53260275189/job/164937498941) Node 66、Chromium 324、Python 6 共 396/396。未测实体手机、输入法及读屏器。

下一项为 [#36 换浏览器前能否独立备份全部文章历史版本，并在新环境找回？](https://github.com/despaoy/zhixing-blog/issues/36)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第36轮独立复测

6c11d5a → 1aa7c57（前次反馈 e48aa84）。[#36](https://github.com/despaoy/zhixing-blog/issues/36) Windows Node 66/66、无头 Edge 定向 92/92，含历史备份 7 项。使用合成稿实际下载、跨独立浏览器配置导入、重启恢复，同名稿未误关联。32 MiB 可往返，单文件和合并结果超 1 字节均被拒绝，原生配额失败保留旧数据，并发、取消及旧版回归通过。[对应提交 CI 日志](https://github.com/despaoy/zhixing-blog/actions/runs/53266881559/job/164958273835) Node 66、Chromium 331、Python 6 共 403/403。窄屏为模拟，未测实体手机、真实输入法、读屏器及线上环境。

下一项为 [#37 给同学审阅科研长文时，能否将当前文章单独打印或另存为清晰的 PDF？](https://github.com/despaoy/zhixing-blog/issues/37)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第37轮独立复测

1aa7c57 → 40fe1bd（前次反馈 ec9bdbc）。[#37](https://github.com/despaoy/zhixing-blog/issues/37) Windows Node 66/66、无头 Edge 88/88。实际生成公开稿与未保存稿各 12 页 A4 PDF（关闭浏览器页眉页脚），独立提取文本和字符边界，72 段、85 行代码、80 个表格标记齐全，无空页、越界或预置隐私标记，另查看公开稿逐页缩略图。草稿标注未发布，宽表头及非文章入口另验。[对应 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53270180003/job/164968729306) Node 66、Chromium 335、Python 6 共 407/407。取消仅模拟，未操作系统打印窗口、物理打印机或实体手机。分享前请关闭浏览器页眉页脚以免带出地址。

下一项为 [#38 科研长文中能否从正文引用跳到参考文献，再回到原来的阅读位置？](https://github.com/despaoy/zhixing-blog/issues/38)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第38轮独立复测

40fe1bd → a7fd8d9（上次反馈 48eed58）。[#38](https://github.com/despaoy/zhixing-blog/issues/38) Windows Node 69/69、无头 Edge 84/84，含文献专项 7 项。320/1280 宽度下键盘往返、滚动定位、未保存稿、Markdown 导出再导入通过。另从实生成的公开稿及未保存稿各 6 页 A4 PDF 提取文本，两份均出现 3 个 Paper.38、1 个缺失和 3 个重复标记，稿件标识互不混入，未见预置私人标记。完整远程 CI 尚无可核日志，未测实体设备、系统打印对话框或读屏器。

下一项为 [#39 私人笔记能否建立双向链接，查看哪些笔记引用了当前笔记？](https://github.com/despaoy/zhixing-blog/issues/39)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第39轮独立复测

a7fd8d9 → a1d6705（上次反馈 9861b55）。Windows Node 73/73，无头 Edge 定向 68/70，笔记关联 10/11。重名、循环、跨标签页改名和删除、备份冲突、旧版迁移通过。两处请求断言待核。

1. 连续两次运行 note links: public 均在 tests/note-links.browser-cases.cjs:112 失败。预期仅本机站点请求，实际诊断副本捕获浏览器内部 edge://downloads-hub、edge://resources 和 edge://fileicon 的 GET。仅区分这三类内部事件后专项通过。未观察到站点外传私人内容。请保留对所有站点外发和查询参数的检查。
2. reading-appearance.browser-cases.cjs:68 首轮 1280 暗色切换计数 25→26，单独重跑四例通过，诊断时 320 暗色再次出现 25→26，新增 GET /wallpapers/night.webp。请区分延迟加载和切换触发，验证稳定后切换不再新增请求。

请回传修订与验证结果。远程 CI 尚未取得可核日志，未测实体设备、读屏器或系统打印。

等待 [#39 修订复测](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8303416210)。

## 2027-01-02 · 第39 Edge 修订轮独立复测

a1d6705 → 40fba80（上次反馈 04667b3）。Windows 无头 Edge 159.0.4402.78，固定旧版 ad9e878。Node 75/75，交接建议的浏览器组合 43/55。笔记链接及流量用例 13/13、引用 11/11。已核对[旧 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53275184009/job/164984868437) 的 6739 与 6744 偏差，当前本地未复现。公开导出用例本轮归类的浏览器 UI 事件为空，不能据此断言已实际覆盖旧内部事件。新 SHA 完整 CI 待核。

- 11 项在 painted-wall.cjs 等待 night 壁纸失败。单独复跑 320 和 1280 暗色均复现。保留原断言的诊断副本在超时时另取同一边栏截图。两个宽度均仅 512 像素中的相对位置 (3,79) 红通道相差 1，绿蓝完全一致。320 下参考 RGB(32,34,63)，页面 (33,34,63)。不能据此认定壁纸没显示。请让就绪检查适应实际合成差异，保留对未绘制、错误壁纸、延迟恢复和切换触发请求的负控。
- 另有 320 浅色 reading-type.browser-cases.cjs:88 请求计数 26 !== 25，单跑通过。请记录多出的请求来源和触发时机，验证连续运行稳定且不放宽站点流量检查。未测实体设备、系统打印或读屏器。

等待 [#39 修订复测](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8303845115)。

## 2027-01-02 · 第39像素修订轮独立复测

40fba80 → 79870c5（上次反馈 f5299d6），仅测试修订。Windows 无头 Edge 159，Node 77/77，交接组合 55/57。320 浅色/暗色阅读与排版常规场景、旧文献打印回退均在组合及 7 项复测中通过。复测 6/7，尚有两个延迟恢复用例需核对。

1. reading type: trace delayed sakura 两次均在 reading-type.browser-cases.cjs:127 的 ready 阶段失败，尚未进入注入额外请求环节。参考图与页面 (0,0) G 185→184，(1,0) R 202→203。请检查参考与实页在延迟加载时的绘制条件，保留单点阈值和错误图拒绝验证。
2. reading appearance traffic: decoded image 首轮在就绪后多出 GET image /wallpapers/night.webp。原例重跑通过，另在诊断副本开启请求追踪后单跑 4/4，未捕获额外事件，无法断定来源及触发动作。请让该场景失败时也保留脱敏来源及阶段，验证组合连续运行。未取得当前完整 CI 日志，未测实体设备和系统打印。

等待 [#39 修订复测](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8304237144)。

## 2027-01-02 · 第39绘制复测轮独立复测

79870c5 → db09deb（上次反馈 86b1fe4）。仅测试修订。Windows 无头 Edge 159，Node 78/78，完整定向组合 58/58。[精确 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53284210627/job/165013684254) 核验 Node 78、Chromium 366、Python 6，共 450/450。

按开发 README 三个新进程串行复跑重点组，11/11、10/11、11/11。第二轮 reading-appearance.browser-cases.cjs:136 decoded image is not a painted CSS background 在 release CSS and verify painted ready 阶段失败。night 图像像素 G (0,1) 42→41、(0,2) 41→40，超过单点阈值。尚未进入切换阶段，未发生额外请求，不能断定用户看到错误壁纸。延迟 sakura、503 负控和普通 320 明暗色通过。请核对参考画面和实页合成差异，保留未绘制、错图和新增请求的检测。未测实体设备及系统打印。

等待 [#39 修订复测](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8304891120)。

## 2027-01-02 · 第39合成复测轮独立复测

db09deb → d73a38c（前次反馈 6f4ad21），仅测试变化。Windows Edge 159 原断言，Node 79/79、完整组合 56/58、三轮重点组 9/11、11/11、9/11。完整组 1280 浅色阅读新增 sakura GET，320 专注摘录 26 ≠ 25。文献打印回退本轮通过。未取得新 CI 实测日志，未测系统打印与实体设备。

重复组第 1、3 轮 320 暗/浅色排版均在进入专注模式时 25→26，CDP 指向 /note-render.css，parser 启动 night 和 sakura 请求，分别在 445.23、497.55 ms。请核对真实切换触发的重取，保留请求断言。另第 1 轮 503 对照尚未注入就因 night 两点色差失败，两个响应均 200 且摘要相同，clip 与 viewport 结果一致。第 3 轮延迟 sakura 亦在准备时超过单点阈值。请分别核查。

等待 [#39 修订复测及追踪](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8305560331)。

## 2027-01-02 · 第39专注模式修订轮独立复测

d73a38c → 61a4aaf（前次反馈 857fd34）。Windows 无头 Edge 159，Node 80/80，定向 56/58，三个新进程重点组 9/11、9/11、10/11。[精确 CI](https://github.com/despaoy/zhixing-blog/actions/runs/53293083671/job/165041732600) 80+366+6 全部通过。笔记关联及流量 13/13，旧版进入专注模式时由 note-render.css 引起的额外 GET 本轮未复现。普通阅读、摘录、排版与文献打印回退通过。

阻塞集中在延迟绘制测试。开启 READING_WALL_LAYERS=1 单独复跑三个场景三轮，2/3、1/3、2/3。night 的 document 与 CSS 请求均已完成、200、摘要一致，失败时仍在释放 CSS 验证阶段，503 对照尚未注入。night 单独壁纸 321 像素差异、最大 5，合成后 159、最大 2。sakura 延迟恢复单独壁纸 412、最大 11，合成后 242、最大 3。两者纯色层和复原漂移均为 0，裁剪与整页取样一致。请查明同图参考与实页壁纸层差异，保持错图、未绘制与多余请求检测。未测实体设备和系统打印。

[#39 分层证据与待修项](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8306270553) 仍保留。

下一项为 [#40 私人笔记越来越多，能否从当前笔记查看可交互的局部关系图？](https://github.com/despaoy/zhixing-blog/issues/40)。请在交接记录中区分实测和待验收项。

## 2027-01-02 · 第39流式参考复测轮独立复测

61a4aaf → dad7e29（上次反馈 e66ad6f）。仅测试修订。Windows 无头 Edge 159，Node 82/82，完整组合 56/58，三轮重点组 10/11、7/11、10/11，分层 3/4。原组合 decoded night 绘制失败，settled 负控在注入前出现额外 GET image /wallpapers/night.webp；第二轮 320 暗色也有此额外请求，尚不能确定来源。

夜景参考与实页采样几何相同，两笔响应均 200 且摘要一致。底图仍差 321 像素、合成差 159，纯色层及复原漂移为零。樱花合成差 242。另用诊断副本独立生成两次参考，始终只以第一张验收。夜景两参考差 0；樱花开启分层时两次诊断都因参考收到三笔请求（文档一次、manga.css 两次）无法完成对比，关分层后两参考差 0。请核对第三笔请求和绘制差异，保留负控。未取得本次 CI 精确日志，未验实体设备。

[#39 修订证据](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8306823891)，[#40 关系图](https://github.com/despaoy/zhixing-blog/issues/40) 另行跟进。

## 2027-01-02 · 第40轮独立复测

dad7e29 → dae9bbf，反馈提交 6a508ac。Windows Node 83/83，Edge 组合 63/65，其中 [#40 关系图](https://github.com/despaoy/zhixing-blog/issues/40) 7/7，笔记关联与流量 13/13。查看 320/1280 合成截图，窄屏纵向、宽屏左右布局；键盘往返、滚动与焦点、跨页改名删除、重名和断链、未保存保护及公开导出隔离通过。两项失败均为 #39 延迟夜景。#40 本地验收通过，当前 CI 未取得精确日志，未测实体手机、读屏器或系统打印。

[请求追踪](https://github.com/despaoy/zhixing-blog/issues/39#issuecomment-8306953130) Windows Edge 159 在 #40 交付 dae9bbf 继续复测 #39，取得新的样式来源证据。三个新进程重点组 10/11、10/11、8/11。第 1、3 轮 320 浅色 reading type 常规测试均在进入专注模式时新增 GET image /wallpapers/sakura.webp，CDP 的 parser 来源均为 /manga.css，时间分别为 362.45 和 351.75 ms。请核查保留原背景声明时仍会重复取图的原因。另有延迟 night 像素对照失败，先前问题仍未关闭。

下一项为 [#41 笔记改动或恢复备份后，能否集中找出断开的关联并逐条修复？](https://github.com/despaoy/zhixing-blog/issues/41)。请在交接记录中区分实测和待验收项。

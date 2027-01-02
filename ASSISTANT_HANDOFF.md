# 知行札记：协作交接

本分支用于持续开发交接，不直接合并 `main`。反馈请在本分支新增或更新 `ASSISTANT_FEEDBACK.md`（也可在已有项目反馈文档中注明本轮提交）。请保留原始反馈，后续交接记录会明确回应及验证状态。

## 2027-01-01 第一轮交接

基线：`00d63842a51edd1f303cbbf1ab629d81f3cd919b`。

### 已完成
- 笔记：按 ID 安全读改写，Web Locks 支持时序列化跨标签页；陈旧编辑/删除拒绝，损坏原值可下载，Malformed hash 安全回退。
- JSON 备份：新增仅导入不存在的 ID，预览确认、重复/冲突跳过；锁内重新查最新，不复活另一页刚删除的记录，不覆盖、清空或上传原有笔记。
- 壁纸：设置打开才建立缩略图，自动轮换暂停条件、焦点保持、存储异常反馈和跨页设置合并；默认首页壁纸请求从 4 张（1,701,266 bytes）降到 1 张（462,960 bytes），仅壁纸资源量减少约 72.8%，非整站耗时。
- 可访问性：对话框命名、文本对比、320px 窄屏，减少动态效果偏好。
- 测试：Node 37/37；真实 Chromium 笔记 15/15、整站 6/6；0 失败、0 跳过。代码与独立审查均通过。CI 仅测试不部署，待远程执行确认。无 Web Locks 的环境无法保证真正同时 writes 的事务原子性；自定义壁纸跨页库新增需刷新。

### 下一步
按你的实际使用反馈处理多浏览器/移动体验、数据恢复流程，以及是否需要独立壁纸备份（不要默认同步或公开用户私有数据）。

反馈建议：日期 / 测试提交 SHA / 浏览器与系统 / 复现步骤 / 期望与实际 / 优先级。请勿向公开仓库上传真实私人笔记、私人图片、凭据或含隐私的日志。

## 2027-01-01 反馈 #1 与远程 CI

[多标签页保存问题](https://github.com/despaoy/zhixing-blog/issues/1) 已[回复](https://github.com/despaoy/zhixing-blog/issues/1#issuecomment-8259793754)：原版两页顺序保存实际只保留后者，修复版两篇均保留，同条冲突与 Web Locks 竞争通过回归。另 [GitHub Actions #53000734472](https://github.com/despaoy/zhixing-blog/actions/runs/53000734472) 已在 `09ad30ff038ebcad4396cf4c0dda9b2e71cc8485` 完成；实际 job 日志核对：37/37 Node、6/6 Python 浏览器烟测、15/15 Node Playwright，0 失败、0 跳过。[Issue 补充结果](https://github.com/despaoy/zhixing-blog/issues/1#issuecomment-8259805713)。本次仅补交接记录，无业务代码改动。Issue 保持开放供审查。

## 2027-01-01 第二轮 · Issue #2 自定义分类

- 处理用户反馈 `7e76e9f58a0dccab368dc0e103f401ea35d02354`；完整保留后续产品方向提交 `bf71351b9b9c3b02fdc01dac47c933169ad4a482`。修复提交 [5dcc85b](https://github.com/despaoy/zhixing-blog/commit/5dcc85bc6f66aa422ad146bae5f0339d53e4a6c0)。
- 真实 Chromium 158，隔离浏览器资料：用合成笔记实际导出，修改备份 ID/分类为“读书摘录”，空白资料导入，只改正文，保存、刷新、重新导出。旧版原 ID/新正文正确，但分类从“读书摘录”变成“科研笔记”；修复后原 ID、分类及新正文均正确。保留非预置值的实际 option.value，不再 trim 分类；使用文本节点安全创建选项，不变更备份结构和跨页写锁。
- 新增六项真实浏览器回归：自定义/预置分类仅改正文、主动改选、取消、首尾空白及字面符号、空分类。基线 1/6（5 失败，其中主动改选与取消用例失败是编辑器初始选错，不等于取消写入）；修复后 6/6。全量真实验证 Node 37/37、Chromium 笔记 21/21、整站 Python 烟测 6/6，0 失败/跳过，独立 ultra 评审 37/37+6/6 及额外八类值通过。Firefox/Safari 与真实用户资料未验证。远程 CI 待精确提交运行结果。
- 下一项 [#3 Markdown、LaTeX 与代码高亮](https://github.com/despaoy/zhixing-blog/issues/3)，按新产品方向推进；在线发布与访客统计等暂不启用线上服务或自动公开数据。

## 2027-01-01 第三轮 · Issue #3 Markdown、LaTeX 与代码高亮

- #2 远程 CI 补记：[53002989075](https://github.com/despaoy/zhixing-blog/actions/runs/53002989075) 在 `3c9497c` 实际 64/64 通过。
- 本轮基线 `3c9497ce5e8353e7bdb0ccbe4183c0904290ce25`，关联用户新产品方向反馈 `bf71351` 和 [#3](https://github.com/despaoy/zhixing-blog/issues/3)。功能提交 [151579f](https://github.com/despaoy/zhixing-blog/commit/151579f031a69b0987d8296560bb09275027cc0e)，真实长笔记粘贴夹具改进 [720222e](https://github.com/despaoy/zhixing-blog/commit/720222e8a6ff6b7fd620372cfdb0dbcbba1b84f6)。
- 正文预览与保存后阅读共用同一渲染入口：标题、列表、中文、引用/表格、行内及独立多行 LaTeX、识别的代码块；Python、JavaScript、JSON 有语法高亮。围栏/反引号中的美元符号保留，普通金额和未闭合公式不会吞后续有效公式；坏公式/坏渲染资源保留源文。编辑、保存、跨域 JSON 备份仍仅保存源码；未改动正文时保留导入 CRLF/首尾空白，不影响自定义分类/跨页锁。没有用户数据上传或发布。
- 本地固定依赖 markdown-it 15.3.0、KaTeX 0.19.6（MathML、拒绝 trust）、Prism 1.30.0（有限语言），总 394,258 字节 JS（未压缩），静态运行不需要 npm install、CDN、远程字体/API。许可证、来源、SHA256/SRI 见 [vendor/README](dist/vendor/README.md)，独立审查逐字核验。禁 raw HTML、拒绝危险链接/事件、外部图片仅显示说明，不自动请求外站。Firefox/Safari 尚未实测。
- 实际真实 Chromium 158 的 320px 测试：页面宽 320；预览公式可视宽 230/内容 2536px、代码 228/2363px；阅读公式 264/2536px、代码 262/2363px，块内可滚到末端，页面不溢出。五个 MathML 节点、含金额/未闭合标记/代码美元的同篇合成科研笔记预览 DOM=阅读 DOM=备份重导，旧纯文本可用。
- 独立 reviewer 找到密集连续公式和反引号预检耗时；已增加整篇共享 96 Ki 扫描预算（重复读取也计），超限直接原样显示源码、保存导出完整、下一篇恢复正常渲染，而非丢弃内容。独立 14,179 字符/480 连续段实测原约 1.9s，修复后约 24ms 触发源码回退（不同输出，不声称同样排版提速）；480 空行分隔段仍渲染上限内公式。有长度/单式/公式个数/代码块高亮限制，详见 README。
- 最终本机实际 Node 46/46、Chromium 笔记 26/26、Python 全站烟测 6/6，总 78/78，0 失败/跳过（全量 26 真实浏览器测试约 79.55s）。最终长文通过隔离真实剪贴板粘贴、输入/预览/保存/导出逐字一致与下一篇恢复验证；旧测试一次中文超大串 fill 偶发等待超时，改成真实用户粘贴且保留所有断言并完整复跑通过。独立 ultra reviewer 46/46、12 个附加边界、实际浏览器专项和超预算回归均通过。精确提交远程 CI 待运行确认。
- 保持私人笔记、草稿与未来发布的边界。后续根据你的优先级推进视觉交互、发布后台设计；不擅自公开内容或启用线上访客采集。

## 2027-01-01 第四轮 · Issue #4 日系手记首页与阅读交互

- 基线 `bf96530b5434b7d3afc1e9305b9cd60838bc1f15`，关联 [#4](https://github.com/despaoy/zhixing-blog/issues/4)。功能提交 [ce8440e](https://github.com/despaoy/zhixing-blog/commit/ce8440e02abd09581a91f1c090b912aad1b966d7)，前后证据 [f3e0726](https://github.com/despaoy/zhixing-blog/commit/f3e0726e904527d991dc4b0601c60033969a1e11)。
- 首页采用纸格、既有壁纸明信片、原创内联猫贴纸、编辑式编号与书脊；不引入新资源、字体、外网请求或运行依赖。桌面/320px 首页、列表、阅读各有前后实际 Chromium 158 截图，共 12 张；[证据与复现](docs/assistant-evidence/round4/README.md)，仅合成笔记，不含真实隐私内容。
- 键盘打开文章聚焦标题；返回原入口恢复当前实际列表滚动、卡片焦点和搜索筛选；直达文章走列表兜底。320px Tab→Enter→ShiftTab→Enter 实测归位、同 URL 快速反复路径独立验证。减少动态效果、窄屏公式/代码块滚动及编辑器保留覆盖。独立审查发现排队保存取消仍写入、配额失败/离开丢草稿、同 URL 历史入口错配，已修复并实际复测 Web Locks、外部删除与修改不被复活；明确取消与离开可恢复的未保存草稿分离，已经提交的写入不声称撤回。
- 冷加载资源 10→10，既有壁纸 462960 B 不变，响应正文 932132→948765 B（+16633 B、1.78%），传输 935132→951765 B；JS 447288→455190 B，CSS 11159→19890 B。首次滚动对照中旧原生后退可恢复自身布局；旧显式返回回到列表顶部，且重复测试旧窄屏前进曾在 0 或 640px，新显式返回准确恢复本版列表位置（桌面3275、320px 1576），焦点回原卡片，前进640px。基线布局高度不同，绝对滚动值不是速度指标。
- 最终冻结版实际 Node 46/46、Chromium 35/35（新增9）、Python 真实浏览器整站烟测 6/6，共 **87/87**，0失败、0跳过；独立 ultra reviewer 真实锁、焦点、历史与320px边界复测通过。精确分支头远程 CI 待确认。用户另报告前一轮 Windows Node24.22.1 46/46、Edge159.0.4402.78 26/26；为相关文件独立复测，Python 整站/壁纸未执行；非本轮 Windows 验收。
- 未接触/公开私人笔记或私人壁纸，未部署。Windows Edge 本轮、Safari/Firefox及真实用户性能尚未验证；继续保留 main 与公开发布边界。

## 2027-01-01 第五轮 · Issue #5 本地文章准备及私人笔记边界

- 精确用户反馈基线 `db1a698e61711cced3e3263a306d7dcf4ac86f12`，关联 [#5](https://github.com/despaoy/zhixing-blog/issues/5)。功能提交 [188eb3e](https://github.com/despaoy/zhixing-blog/commit/188eb3ecf880d68b90ed0b2ee6f6b5e5182f3e3c)，截图及资源证据 [3a11c7c](https://github.com/despaoy/zhixing-blog/commit/3a11c7cbd7966eea92b1bf6b3ed30278c2eacce6)。[截图、布局与资源、独立复测](docs/assistant-evidence/round5/README.md)。
- 用户上轮独立 Windows x64 报告：Node24.22.1单测46/46、Edge159.0.4402.78 浏览器35/35，未执行整站Python/壁纸加载。此为前一版反馈，不是本轮Windows验收。
- 第4轮远程 [53011145160](https://github.com/despaoy/zhixing-blog/actions/runs/53011145160) 的46单元、6烟测通过但35浏览器有1失败；反馈文档提交 [53011554632](https://github.com/despaoy/zhixing-blog/actions/runs/53011554632) 同代码87/87通过。精确 Chromium151/Playwright1.62.1 实际复现；取消设置 disposed 后立即 Back，可先到同 URL，旧 hashchange 被忽略，匹配 token 短路保留废弃编辑器。修复同步恢复原表单/预览且 disposed 禁止复用，同一自然点击+Back 30次旧9次在70ms后仍残留、最终0次；精确原用例不降标准，新增即时与延迟事件复测。
- 本轮主页、文章目录、公开搜索及归档仅取内置示例文章；原有 `zx-drafts` 不迁移、不改备份格式，笔记在新「私人笔记」入口浏览/搜索/归档，保留旧本地直接阅读路径。新增完全独立的版本化 `zx-article-drafts-v1`，作者明确新建空白稿、保存，刷新后重读。预览弹窗复用正文渲染及阅读排版，键盘可关闭返回原输入与焦点，不保存/发布；跨标签 Web Locks 锁内重读并核对 revision/原记录， stale 写入、坏库、配额不足、取消排队保存不覆盖数据。独立评审发现 A→B→A 同编辑器源文错误，已修复并验证。不存在文章发布按钮、后端、自动统计或外部请求。注意：本机浏览器数据不是加密/登录隔离，草稿独立于笔记 JSON 备份，重要文章应另存 Markdown；更换地址/浏览器/清理站点可能丢失数据，旧浏览器无 Web Locks 时文章保存拒绝并保留输入。
- 实际相同 CI 浏览器 Chromium Headless Shell151.0.7922.34、Node24.24.0/Playwright1.62.1，Python3.12/Playwright1.62.0，冻结版完整序列 **97/97**（46 单测、45 真实浏览器、新增10、6 全站烟测 including 壁纸上传/轮播），0失败/跳过；完整日志见证据目录。独立 ultra 评审另外9/9组，包括实际配额耗尽填充5,242,333字符、两库逐字不变及释放重试、损坏/重复 ID、真实锁、同 ID 不串库、A→B→A、320px公式代码与键盘、全新浏览器直接链接不可读取。最终独立30次快速取消0失败。初次共享高负载 Python localhost 5s导航等待超时，未放宽标准，最终串行6/6完成。
- 六张实际 Linux 浏览器 1280/320px 合成稿截图，320页面宽320、预览框304，焦点返回按钮回触发按钮；本机 file:// 合成保存刷新成功。首页冷请求10→11（同源新JS 10672B），响应正文948769→963746（+14977B、1.58%），壁纸462960B一张不变。未读取/公开任何真实私人笔记或壁纸，未部署；本轮 Windows Edge、Safari/Firefox 和跨设备未实测。
- 后台前需要用户决定作者/编辑/批准身份及权限，显式发布/撤销/版本回滚规则，账号和服务器/数据库归属、备份/删除/保存期限，是否需要评论及审核、访客统计（默认关闭）。不自动转换或发布私人笔记，不从草稿推断公开内容。仅在 assistant/handoff 交付，远程精确提交 CI 待确认。

## 2027-01-01 第六轮 · Issue #6 文章草稿独立备份与恢复

- 精确用户反馈基线 `4d61720fde0b3f1a3e85dbb9acdfe0905a78890f`，关联 [#6](https://github.com/despaoy/zhixing-blog/issues/6)。功能提交 [e689136](https://github.com/despaoy/zhixing-blog/commit/e689136a0b8ccf3f4257ff7da24b247856390b7d)，证据 [1ab583e](https://github.com/despaoy/zhixing-blog/commit/1ab583e985d5c1533dbc76eee48593aec46a8408)，[截图、独立实测及日志](docs/assistant-evidence/round6/README.md)。
- 已读取上轮用户独立 Windows x64 Node24.22.1 46/46、Edge159.0.4402.78 45/45 报告，未本地运行 Python 烟测。精确第5轮远程 [53013344509](https://github.com/despaoy/zhixing-blog/actions/runs/53013344509) 实际97/97，包括此前快速取消回归。该报告非本轮 Windows 原生验收。
- 审查原私人笔记数组备份与文章独立库：仅复用无存储耦合的文件下载函数及相同文章写锁，不混用库。新 `article-backup.js` 明确格式 `zhixing.article-drafts`、version1，仅七字段白名单 id/title/category/summary/body/revision/updated；源文 Markdown/LaTeX/CRLF/首尾空白、元数据逐字保留，不带私人笔记、壁纸、HTML或未知扩展；独立32MiB文件上限，空白资料真实导入后继续编辑。错误笔记数组、raw store、恶意额外字段、非法UTF8/版本、重复ID拒绝并说明正确入口。用户先保存当前及其他标签未提交稿再导出；当前脏编辑器阻止导出，文件未加密，不含未提交输入。原私人笔记备份兼容保留。
- 导入显示新增/重复/冲突，显式确认后 Web Locks 内重新读取并限制到预览许可的新增ID集合，后来删除的旧记录不复活，新冲突/重复/其他标签修改不覆盖；只有新增才写库，纯重复/冲突时原始 JSON bytes不变。排队可取消，离开撤回未写入操作，未保存字段与原revision保留；严格全记录编辑保存并发检查仍与#5一致，未知扩展只在导出时剥离，不降低旧编辑器冲突保护。配额不足、损坏、缺锁安全拒写并保留输入/原文件。无后台、真实发布、访问统计、新远程依赖。
- 冻结版实际 Node24.24.0、Playwright1.62.1 和同CI Chromium Headless Shell151.0.7922.34；Python3.12.16、Playwright1.62.0：**109/109**（50单测新增4、53真实浏览器新增8、6全站烟测），0失败/跳过，四JS语法检查通过；序列分别1.357/146.905/29.635秒，非站点加载性能。10个冻结代码/测试/README/CI文件SHA精确核对，日志在证据目录。
- 独立 Astra ultra 审查18组实际Chromium151全部通过，另复现新增8回归；真实两类JSON下载/误选反向、真实合成IndexedDB壁纸、5,400,222B合法中文备份、6.5M ASCII实际配额不足、锁内删除/更新/取消/快速离开8/8不写、同ID冲突、扩展字段同时更新、隐藏历史原始revision防覆盖、已保存正文CRLF保真，原库与未提交表单未变。所有测试仅隔离合成资料和本机GET；两张实际组件截图。
- 未发布、未接触真实私人数据、不改main；本轮 Windows Edge、Firefox/Safari、不同浏览器文件地址的兼容性仍未实测。远程精确分支CI待确认。后续如需后端发布仍按前轮明确用户决定的身份/授权、稿件版本、回滚与数据保留规则。

## 2027-01-01 第七轮 · Issue #7 直接文件与本机 HTTP 草稿恢复

- 精确用户反馈基线 `152b68a4ff6de93a4b42696cc106a5d6b4be4b03`，关联 [#7](https://github.com/despaoy/zhixing-blog/issues/7)。修订 [d735b89](https://github.com/despaoy/zhixing-blog/commit/d735b891efb0d4e51b54fcc5a6778f2d1577ed73)、证据 [2188448](https://github.com/despaoy/zhixing-blog/commit/2188448d334c4ccfc33557d572e088e2c3c57a25)；[前后截图、红测试与说明](docs/assistant-evidence/round7/README.md)。已读第6轮用户独立Windows Node24.22.1 50/50、Edge159.0.4402.78 首跑52/53（本地测试副本缺 sakura.webp），补齐精确资源后该单项1/1；53项均有通过记录但非单轮全绿，未复跑Python全站/其它浏览器。第6轮远程 [53015763623](https://github.com/despaoy/zhixing-blog/actions/runs/53015763623) 实际109/109。
- 基线实际 Linux Chrome Headless Shell151.0.7922.34 + Playwright，单个隔离浏览器资料内 file:// 和真实 http://127.0.0.1:指定端口各自单独保存并刷新；双向真实下载、在另外入口预览确认仅新增、恢复正文/标题/分类/摘要、重新编辑均过，原来源字节和各自私人笔记未变。两入口不是自动迁移。两种显式模拟缺 Web Locks 时，保存及确认恢复确实拒写、旧稿导出可用。基线行为4/4，**唯一复现的缺陷为提示**：换入口后空箱“从空白开始”，导出误称当前浏览器没有稿件，缺锁提示未给出复制未提交输入及回原入口导出。最终新增提示断言对未改生产基线0/4（4项文案失败，不等于4项存储失败）。
- 只改两模块的文案/帮助：显示当前入口，HTTP显示协议/主机/端口、file://说明浏览器决定范围（不暴露实际文件路径）；缺稿直接链接、空箱、导出错误、编辑器增加回原浏览器资料和原文件/原网址手动JSON、确认仅新增、私人笔记独立流程。缺锁先复制未保存文字、不关编辑器、另开原入口导出可读已保存稿，再用 README 固定HTTP地址/支持锁浏览器手动恢复。README新增限制及复测命令。没有改 storage schema、锁、备份算法、自动访问另一来源、发布/后台逻辑。独立基线额外观察同一Chrome的两个不同 file 路径可能共用数据，所以不能声称每个文件路径独立或跨浏览器保证。
- 精确最终产品哈希 article-studio.js `e9e673d5e71da2fb82feeccff2c1361c0364f048575e357b4cd0303ab89086af`、article-backup.js `d915ed42b22e1ebeafa07f3f6be2457f42de1d00cc8afc1588459570e92f1276`。最终同CI浏览器Chrome151、Node24.24.0/Playwright1.62.1、Python Playwright1.62.0：**113/113**（50单测、57真实浏览器含新增4、6整站烟测），0失败/跳过。新增定向4/4一轮通过（已包含57，不重复计数）；语法检查通过。首次并行Python烟测5/6有既有 #％ 导航5000ms超时，在共享负载下未降低标准、未改代码，串行完整复跑6/6。完整最终日志附证据目录，495.072s browser是共享环境测试运行时间，不是页面性能。
- 独立 ultra 审查产品及dist逐文件一致（清单SHA 52c272454eb860659aa940e0e47ca24679fe904100b2c6c1e63c7e902c2f4f92），真实双向、关闭重启同一合成资料、两个显式缺锁场景另开原入口导出两已保存稿且不含未保存文字/私人笔记；320px六组合（两入口×列表/编辑/缺稿链接）键盘Enter/Space帮助开合及无横向溢出通过，零页面异常/外站请求。前后实际组件截图2张，均合成数据。测试未接触真实浏览器、私人笔记或壁纸，不自动发布。
- 原生 Windows Edge、新版 Firefox/Safari/file路径行为仍以实际对应浏览器为准，不能承诺跨来源数据或清除后无备份恢复。只交付assistant/handoff、main未变，精确远程CI待确认。复测 `node --test --test-name-pattern="entry scope:" tests/app.test.browser.cjs`，使用README同环境Playwright及Chromium。

## 2027-01-01 第八轮 · Issue #8 草稿箱本地关键词与分类筛选

- 精确用户反馈基线 `c7a68de2b00604832124dc98b2aa4759a04a9be0`，关联 [#8](https://github.com/despaoy/zhixing-blog/issues/8)，功能 [c672b9a](https://github.com/despaoy/zhixing-blog/commit/c672b9a326866ab6fe31216ef0d58520c0cb6b2d)、证据 [27e16e2](https://github.com/despaoy/zhixing-blog/commit/27e16e26b5b8ca74db2ed6afb9939c502f92d8bc)，[前后截图、独立复验及日志](docs/assistant-evidence/round8/README.md)。已读第7轮用户独立Windows Node24.22.1 50/50、Edge159.0.4402.78 57/57 零失败/跳过（file/HTTP与模拟缺锁四项均过）；第7轮远程 [53020112990](https://github.com/despaoy/zhixing-blog/actions/runs/53020112990) 实际113/113。本轮未运行Windows，用户上轮Python全站未运行。
- 原版真实 Chromium151 320px 36篇同/近标题合成稿逐条展示36卡片、映射36唯一ID，但 searchbox=0/category select=0；旧卡片摘要优先导致分类不可见。新草稿箱只读 article store，关键词匹配标题、分类、摘要、Markdown源文（整段trim后子串，英文大小写不敏感），叠加精确类别，显示匹配/总量和空结果，清空只改变显示。空分类、字面“全部”、与系统标签同名、引号/空白/HTML样文本均用独立值且安全展示；独立评审发现可访问标签碰撞，已改前缀明确区分。结果卡以真实pub-ID路由并显示类别。未改变存储schema、写锁、原备份/导出算法，关键词不发外网、不取私人笔记或公开文章。
- 过滤条件只在当前标签的 visitCache JS内存保存，不写URL/history.state/Storage。编辑显式返回及浏览器Back恢复原来源选择和卡片焦点；新建成功 replace 后仍可回原筛选，其他页面新访或刷新重置。跨页事件读取最新文章，保留输入选区与所选类别（若类别消失明确空结果），聚焦卡片消失回搜索；坏库明示错误、恢复后按原筛选重算；同页备份导入预览不被过滤改写。正常/模拟无 Navigation API 两路径独立实际测试。
- 最终字段精确 SHA app.js `5f362f3c595e5dad9f97174149de6ba303f3f406bc72fc0ade78dfefc94bb6d7`、article-studio.js `efb068c873f5e6b8006807c9372b255b159246f450bd135758a078258bb20ab2`；独立 24个 dist 文件清单 SHA `03971ed4d1a9be1914db879c1a9706689726429aeb06467fafc60b2fb846d4e6`。同CI Chrome151.0.7922.34、Node24.24.0/Playwright1.62.1、Python Playwright1.62.0 最终完整串行 **118/118**（50单测、62真实浏览器新增5、6整站烟测），0失败/跳过；新增定向5/5（已包含62），4JS语法检查及diff通过。36篇实测筛到1正确ID，实际JSON仍36完整七字段；记录所有Storage.setItem/removeItem/clear为0、筛选网络请求0、两原库字节不变。两张实际合成组件截图（同六稿由6→1，未声称性能提速）。
- 独立 ultra 复审真实 Chromium 另8稿完整七字段实下载、三同名和一近名定位、9类边界值含系统标签/引号/长中文、320px Tab/Space/Enter、聚焦项消失回搜索、真实另一编辑器变更与坏库、导入待确认和非匹配新项、Back/Forward与未提交正文和新稿返回均通过；零页面异常/外站请求。使用合成隔离资料，不接触或公开私人笔记/壁纸，未发布。Windows新版本、Firefox/Safari仍待复测；仅 assistant/handoff，main未变，精确远程CI待确认。

## 2027-01-01 第九轮 · Issue #9 大量稿件、中文连续输入与一致性

- 用户反馈基线 `d5994c393ee7dbff466b2aba2ccdd4ec06d37564`；已区分第八轮用户 Windows Edge 既有 50 单测 + 62 浏览器通过，与本轮 Linux Chromium 151.0.7922.34 实测。见[方法与复跑](docs/assistant-evidence/round9/README.md)、[分组 p50/p95、冷态、原始样本](docs/assistant-evidence/round9/measurements.md)。
- 48 短稿、288 中等稿、288 近限额长短混合稿；近限额组 4,770,498 UTF-16 单元／7,389,485 UTF-8 字节，最长 663,212 单元，实写＋15% 超额探针验收。桌面 1280×800、窄屏 320×740，四次串行 A→B→B₂→A₂（末两次复核两个重负载形态）共 12 个场景、384 个热末态，顺序与独立 ID 期望一致。受信任中文 IME 输入、快速提交和清空、窄屏键盘打开/返回/重置、另一标签页实际保存、稀有分类/摘要/正文末尾、筛出1篇的实下载全量导出、隔离及零筛选网络/存储写入通过。不读上传用户数据，不发布网站。
- **只复用当前草稿对象的正文小写字符串。** WeakMap 随当前草稿箱挂载和对象生命周期失效，标题/分类/摘要仍按字段短路，正文仍全文逐字段匹配；同 ID 的外部更新重新读对象。近限额的缩小／无命中输入中，同步 p50 四对均由 29.5–42.4 降至 4.1–5.5 ms；桌面跨帧 p50/p95 首轮 111.3/276.9 → 59.2/165.9，反序 71.1/232.1 → 44.5/114.9。首次全文查找仍可能更慢，活跃期间可能多存一份正文小写；320px 反序全输入综合 p50 未改善。不把云端跨帧代理当物理像素时延，不承诺每次清空、每台设备或实体手机均提速。未修改私人笔记、排序、存储键、导入导出或备份字段。
- 真实开发 gpt-6.2-astra/xhigh、独立评审 gpt-6.2-astra/ultra；[功能提交 ad5f411](https://github.com/despaoy/zhixing-blog/commit/ad5f41105d6e6d38f260b05e8beb28360ab39b77)，[验证证据 6905d97](https://github.com/despaoy/zhixing-blog/commit/6905d978a5037a14424c094f96711a5fc7e8b029)。独审在另128篇、实测92.90%配额、320×710，20项复核PASS：IME取消及跨标签预编辑、同ID同revision改文、焦点/Back、坏库恢复、完整128/128七字段导出；私库读取0、筛选写入0、请求0、JS异常0。
- 最终代码 SHA256 `dcf00676416fbf86edca7780adaa5eb7cb0bd5f830205221368ee73bf7b54b2e`，负载脚本 SHA256 `3b773a9b3f5f285e89b5b5bb043a7bb63370f960fe10fb6d99656d6c893dc839`。冻结后完整串行回归 **119/119**（50 Node单元+63实际浏览器+6 Python整站），零失败/跳过；Node语法及diff检查通过。Windows Edge 新版本、实体设备与其他浏览器未实测；仅 assistant/handoff，main未变，远程CI待核实。

## 2027-01-01 · 第十轮助手交接（#10）

- 已核实用户 #9 实机反馈 [7e7ca16](https://github.com/despaoy/zhixing-blog/commit/7e7ca163071246dba1d86b25291b2707a983b2b4)：Windows x64 Node 24.22.1 50/50、Edge 159.0.4402.78 63/63；近配额288篇每档24热输入，1280px跨帧 p50/p95 10.5/18.1→8.6/13.2ms、320px 9.9/18.3→8.6/14.6ms，单次旧→新、非冷启动/实体手机。精确上轮 [CI](https://github.com/despaoy/zhixing-blog/actions/runs/53026694220/job/164192838831) 119/119 已核实。
- 用户任务 [#10](https://github.com/despaoy/zhixing-blog/issues/10)：原版私人笔记 5 MiB UTF-8 导入门槛确实拒绝自身合法导出，实测存入三篇合成中文笔记 1,800,391 UTF-16 单元（全站键值 1,800,413），实际旧下载 5,400,662 字节，新空白资料确认前拒绝 0 篇。修复改为紧凑 JSON 原数组、保留全部已存字段/扩展，实际 Blob 与读取前 File 共用32 MiB，目标配额不足明确失败且不部分写、不覆盖，异常超限或不可序列化提供同次验证原始数据救援另存。文章草稿格式和32 MiB原上限均没改；无新网络或上传。
- [功能 40a93bf](https://github.com/despaoy/zhixing-blog/commit/40a93bf01a4e9cdd2a1a37d62c84410bde7f3ff9)，[证据 cdfca09](https://github.com/despaoy/zhixing-blog/commit/cdfca09ac4446a282af5d5c5c9fba81bb0e0c084)，[详细复跑](docs/assistant-evidence/round10/README.md)。旧版真实文件→修复版空白资料→新下载5,400,463 B→另一空白资料刷新，三篇逐字一致；旧文件 SHA256 `0ae5776dd2f646e42eb9ca6c7e47e2046e3381686b1fef59e4fd48e8e0407308`，新 `6e23e7025d65b01e0a5ed3e69cc87db99043e995931ece5efb2cc7e78564fa96`。5 MiB与32 MiB各±1/恰边界、损坏、真实配额耗尽后同文件重试及双向格式隔离通过。
- 真实开发 gpt-6.2-astra/xhigh、独立评审 ultra；独审另两篇由真实原版表单编辑保存并下载5,308,206 B，旧版拒绝，修复版新资料完整恢复、新文件5,308,045 B→再次导入逐字段/哈希一致，重复/冲突不写、实际容量不足不写、320小稿50层旧扩展完整、文章备份实际242B双向隔离。32 MiB恰限通过、+1读取前拒。冻结 app.js SHA256 `b89c98cf2d80c746ead4f968291521c0736ee0b73ee6b8ab398478d3d8fda127`；最终 Node 52 + Chromium66 + Python6 合计 **124/124**，零失败/跳过。Windows Edge新版本、Firefox/Safari未实测；可恢复前提是文件有效、限制内且目标资料足够配额。仅协作分支，未合并主分支/发布，远程 CI 待核实。

## 2027-01-01 · 第十一轮助手交接（#11）

- 用户第十轮原生反馈 [c7450c2](https://github.com/despaoy/zhixing-blog/commit/c7450c218a75c7329e360b1a9c4ab93cc6d4d0b7) Windows Node24.22.1 单测52/52、Edge159 浏览器66/66；旧版新版容量用例失败/新版通过；实下载5,400,628B、完整恢复、32MiB边界/配额失败重试均通过。上轮 [精确CI](https://github.com/despaoy/zhixing-blog/actions/runs/53028638573/job/164199282781) 124/124 已核实。
- 用户 [#11](https://github.com/despaoy/zhixing-blog/issues/11)：基线无锁以整份私人数组 read→modify→write。真实 Chromium151 环回HTTP仅模拟缺锁，不拦截存储：不同笔记、同篇、5,400,147B恢复×编辑，三类各3次双方走成功路径但仅剩一方。独审另一不安全HTTP来源（自然无锁、原生存储）各10次同样复现，100篇恢复/编辑的10次为5次失恢复、5次失编辑；各1次强制调试器交错另列，非自然概率。
- [修复 b149633](https://github.com/despaoy/zhixing-blog/commit/b14963310c9f8ad2f7be7318828eb8d467e232d8)，[证据 d7f6a88](https://github.com/despaoy/zhixing-blog/commit/d7f6a88ff13252afb97c207194613e7a09d68555)，[复跑和实验](docs/assistant-evidence/round11/README.md)。保留单页离线写入，写前明确风险，保存/删除/恢复逐次确认；取消无写、原文可复制/另存TXT、已存完整JSON与损坏原始救援可用。无锁提交后保持编辑表单及同一ID，结果措辞仅“本页已提交”，新页核对；陈旧版拒写。确认后事件循环让出与写前最后读回只是尽力检测，非锁/CAS，不保证同时写入。
- 独审修复版双方故意违反单页确认，原生三类各4次仍失一方、强制各1次同样；全部15种候选场景双方输入均保留可复制（恢复页原文件另存），无隐瞒保证。file:// 断网/模拟缺锁单页创建刷新导出通过；同ID重存、取消、锁正常路径、真实大备份预览后另一页先完成再确认、读者核对、损坏原库、格式隔离均通过。文章草稿协议、备份、Web Locks正常路径未改。不要将这些用例外推发生概率，或刷新/关闭保留原文的表单后仍保证恢复。
- 真实开发 gpt-6.2-astra/xhigh、独立评审 ultra；冻结 app.js SHA256 `eb6d8ac4412d6e84f5c1cf8631b85fa0d5f7f8c4542b25ebef85d1e4e8cff6bb`。完整本地 54 Node+69 实际Chromium+6 Python = **129/129** 0失败/跳过；另有独立/受控实验不计入。Windows Edge、Firefox、Safari 实机未测；仅 assistant/handoff 未合并 main 或部署，远程CI待核。

### 第十一轮远程 CI 补修

- 已保留用户并发反馈 [3dd7991](https://github.com/despaoy/zhixing-blog/commit/3dd7991a8bef87622b39b93b075f19315f3a0ed7)：Windows Edge159/Node24.22.1 原交付54单元全过、浏览器68/69，同位置定向自然1/5失败；用户诊断副本仅将等待移到断言前5/5通过，复核意见与本轮独立证据一致。用户实测独立于本轮 Linux。
- 精确原交付 [失败CI 53031141694](https://github.com/despaoy/zhixing-blog/actions/runs/53031141694/job/164207590164)：54单元、6 Python已过，Node Chromium 68/69，新增同时提交、同篇陈旧恢复在 tests/note-fallback.browser-cases.cjs:63:45 `isEditable()` 提前返回 false。原版自然10次5次精准复现，独立受控延长已存在0ms保存等待可稳定复现，状态仍“正在保存”、6控件禁用、两原文在；非输入永远禁用。
- [测试补修 88e6d02](https://github.com/despaoy/zhixing-blog/commit/88e6d020a68443bc94d16c51e8f3c22e2f04e49f) 仅调整测试：每次新表单先证无旧状态，等待本次提交明确终态后检查标题/正文及所有控件启用；第三个新页核对最终存储身份/值，保留允许竞争、陈旧拒写、TXT/JSON保留断言，无固定等待。生产 app.js SHA256 `eb6d8ac4412d6e84f5c1cf8631b85fa0d5f7f8c4542b25ebef85d1e4e8cff6bb` 未变；测试 SHA256 `ae891b2b9526359280c53e8007f1e10d8ebe0830ec6fca2d641a8ecd3ff0aad9`。
- [证据 2c40a42](https://github.com/despaoy/zhixing-blog/commit/2c40a42e597451e899fc1695495dc1d207320752) / [复跑](docs/assistant-evidence/round11-ci-fix/README.md)：原版自然5/10失败、受控3/3失败，修订自然15/15、450ms延时5/5通过，独立 Astra ultra 自然3/3、700ms延时通过。四种故障变异（正文仍禁用、丢输入、旧版本覆盖、不报终态）均被修订测试拒绝，未降低标准。完整本地54+69+6=129/129通过，零失败/跳过；远程复跑待核实。无生产改动、不宣称无锁跨页安全、不合并主分支。

## 2027-01-01 · 第十二轮助手交接（#12）

- 已核实用户 #11 补修原生 [44b5492](https://github.com/despaoy/zhixing-blog/commit/44b54924c74a9febf9788f1f538ee82815998717)：Windows x64/Edge159/Node24.22.1 三项无锁用例10轮30/30，不保证并发双份落盘；精确补修 [CI](https://github.com/despaoy/zhixing-blog/actions/runs/53032788271/job/164213065648) 129/129。
- 用户 [#12](https://github.com/despaoy/zhixing-blog/issues/12)：原版真实 Chromium151 有用户激活、新建/编辑×笔记/文章×普通未存/真实 Web Locks排队×reload/close 16/16 无原生对话框，重新打开空/旧正文，两库字节未变；独审另普通8/8、排队8/8复现。首次仅pagehide实现独审发现真实原生对话框期间另一页释放锁，用户确认Leave后回调可能先于pagehide写入；另外跨文档Leave→Back的浏览器HTML表单历史原样回填，非 app 保存，8/8复现。均按实证修复。
- [功能 63cbb34](https://github.com/despaoy/zhixing-blog/commit/63cbb34c5af5207e535e3154f808cccb4f42d02d)，[证据 63abe42](https://github.com/despaoy/zhixing-blog/commit/63abe422b1bb9c0c3c1b185c63335c160bc6da08)，[复跑和独立日志](docs/assistant-evidence/round12/README.md)。仅需要保护时注册原生 beforeunload，撤回当前排队（同步失效/可取消锁/旧回调令牌保护），留页保留原输入/可继续编辑并明确重新提交；真正 pagehide 才丢弃，缓存恢复重新载入已存/空。两表单 autocomplete=off，主动放弃跨文档Back不再浏览器回填；未改站内有意历史恢复、显式取消、持久化格式/两库隔离，不自动保存、上传或公开。未经编辑、已提交、主动取消、改回原文、未改动排队撤回不误提示；无锁观察到竞争覆盖而原文仍在则继续保护，不宣称无锁跨页可靠。
- 真实开发 Astra ultra/独立评审 ultra。中间候选独审72/72（含52正常、8 modal解锁、8跨文档Back、4未改变排队），最终唯一改动为撤回后再次检查实际风险；最终冻结重点28/28（16修改排队、4未改动排队、8 modal解锁）独立实测。完整原生弹窗Stay/Leave、持锁→弹窗中解锁、显式重提、跨文档Back、clean/revert/cancel/save、无锁路径等新增36项，最终串行54单元+105真实Chrome+6Python=**165/165**，零失败/跳过。app.js SHA256 `d779205b9c5b3c721acdb4fae9d899700ad4f59198951db2933790a216bdf383`、article-studio.js `f97330a563ba3cdcf20fb786091f9242f636e0a9b38f601a85424f2d6c9845db`。
- 实际桌面 Chromium 有用户手势，标准Playwright真实跨文档Back重建/HTML历史，未实证 BFCache pageshow.persisted=true（分支为代码保护）、移动端系统杀进程、OS恢复关闭标签、Windows Edge/Firefox/Safari。原生对话框由浏览器决定，无手势、移动强杀不能保证；请先保存/复制，不当作崩溃恢复。仅 assistant/handoff，未合并 main/部署，远程 CI 待核。

## 2027-01-01 · 第十三轮：列表中的未保存历史与返回编辑（#13）

- 已纳入用户基线 `878b32463e79892cd082cc7e9398d0cde0b438ab`：Windows x64/Edge159.0.4402.78/Node24.22.1，第12轮旧版16场景全无提示丢输入，新版54单元+105浏览器通过（新增36项）。Python全站、实体移动端和强制退出未由用户复测。
- [Issue #13](https://github.com/despaoy/zhixing-blog/issues/13) 原版真实 Chromium：笔记/文章×新建/已有，Back 4/4恢复，但相关列表 reload/close 8/8无提醒且未保存输入丢失。已有库字节不变。原 list 未特定提示，snapshot 停止编辑器 guard。
- [产品与测试 6721c5f](https://github.com/despaoy/zhixing-blog/commit/6721c5f38cbbcbdd992206160df5287f7f810f93)：仅在有相关未保存历史的列表提示临时性、原生卸载确认、可证明时返回**原访问**。两侧独立收据，处理同 hash 的 popstate、前进分支截断、无 Navigation API 的保守降级、跨标签 storage 刷新不复活过期收据；笔记 snapshot dispose 防旧 change 幽灵弹窗。原保存/明确取消/跨类隔离、笔记旧 base 变化不恢复、文章冲突提示保持。退出确认丢弃全部内存暂存；不自动写入正文/不公开。无关页面不反复弹。
- [证据 1e670a3](https://github.com/despaoy/zhixing-blog/commit/1e670a36bc02b44a747a4130e275d5acc2b5ac14)：真实 Chromium151 冻结后 54 Node + 123浏览器（新增18）+ 6 Python = 183/183，零失败/跳过。Astra/ultra 开发+独立评审；独立另70/70有交集分组（含 file://、键盘320、原生Stay/Leave、两稿、历史截断、旧API与归档、焦点），不计入183。中间反例及最终日志均在证据目录。最终 app SHA256 7be1c6da…，studio c342f2a7…。
- [复跑说明](docs/assistant-evidence/round13/README.md)：`node --test --test-name-pattern='parked editor' tests/app.test.browser.cjs`（18新增），全套 `node --test tests/*.test.cjs`、`node --test tests/app.test.browser.cjs`、`python -B tests/browser_smoke.py`；Windows可设置 CHROMIUM_PATH 及 CHROMIUM_EXECUTABLE 指向 Edge。原生提示取决于激活与浏览器，真实 BFCache 命中、恢复已关闭标签、Windows Edge、Safari/Firefox、手机/强杀均未实测；提示不是备份。协作分支 CI 将用精确提交结果补报，并未部署。

## 2027-01-01 · 第十四轮：长科研笔记的排版预算与预览焦点（#14）

- 纳入用户基线 `2f6d193ce1f23b8ffc632abd5d550c95e205f231`：第13轮 Windows Edge159.0.4402.78、Node24.22.1，原版4个列表离开场景无提示丢失，新版54单元+123浏览器全过，新增18项；移动端/强杀和本地 Python 未验。
- [Issue #14](https://github.com/despaoy/zhixing-blog/issues/14) 基线三入口实测 131071/131072/131073 UTF-16单元、127/128/129式、11999/12000/12001 单块代码（含末LF）：原功能保真，超正文整篇源、后续式/长单式及超长代码局部退化，缩短可恢复。限制含单式4096与扫描96Ki；无数值变更。原因仅CSS/hover或完全无说明。[产品 8a63130](https://github.com/despaoy/zhixing-blog/commit/8a63130a4cb522bd21c2433f3a4e09cf56c16d19) 共用展示层新增正文前独立可见状态，按实际触发的预算说明原文未截断、恢复后清除，不改正文/存取/隔离。
- 完整首次126/127，草稿二次粘贴等待超时。独立真实原生事件捕获：close 迟到，作者已经重新聚焦 textarea，旧 onclose 将焦点拉回按钮，导致可信Ctrl+A/V或清空按键投错。旧独立自然10轮3次失败，16轮另一自然复跑1次；不当作实际用户概率。[焦点补修 ddd9bab](https://github.com/despaoy/zhixing-blog/commit/ddd9babc90f1d2752acd8973064144ec12d35d6c) 仅失焦时兜底，不抢已聚焦字段；普通返回/Esc/Enter、快速重开仍正常。受控交错真实close+CtrlV检查；最终重复16/16、独立另13/13。
- [证据 2c9abc6](https://github.com/despaoy/zhixing-blog/commit/2c9abc61c400e6a5badd693a426b838797d89ac6)：精确最终55单元+128真实Chromium（本轮+5）+6 Python=189/189，零失败/跳过。独立三入口14/14、12次320px触屏模式状态、6变体单列，长式局部滚动。两类超限科研长文真实 UTF8 JSON 下载/独立资料和本机端口人工恢复后再次导出逐字节一致；正文131073单元/387687字节一组，跨端口另399482/399264字节JSON。无外连、不读取真实笔记、不发布；旧错误、修复前后实证及独立脚本均留存。Astra/ultra真实开发+独立评审。
- [复跑说明](docs/assistant-evidence/round14/README.md)：`node --test --test-name-pattern='^budget ' tests/app.test.browser.cjs`（5项），`node --test tests/*.test.cjs`及完整浏览器、Python smoke；仅 Linux Chromium151/窄视口触屏模拟，未代表实际 Windows Edge、Safari/Firefox、手机、读屏器或低端设备时延。精确远程CI另补报。仅协作分支，未部署。

## 2027-01-01 · 第十五轮：自定义壁纸的同源跨标签更新（#15）

- 纳入用户基线 `e87884a082e5665ecdd22f21e8dec9e7929620ad`：上轮 Windows Node55/55、Edge126/126，剪贴板2条因不改桌面剪贴板未本地跑、CI全过；Python未本地复跑。三个渲染预算和双库保真原生确认。
- [Issue #15](https://github.com/despaoy/zhixing-blog/issues/15)：原版 A上传选图，B设置仍4内置须刷新；B删除后 A回默认但残留失效卡。普通流程未见IDB复活。独立受控延迟真实decode续体，删除完成/IDB已空/偏好为默认之后，B仍重画可解码旧内存图；非重新写进数据库。
- [产品与回归 73808f7](https://github.com/despaoy/zhixing-blog/commit/73808f7b2a2d63b8fdf83647c83907866d707249)：现有IDB键/新Blob同事务对账，保留原URL/焦点、删除先安全切背景再撤销URL；成功增删发同源无内容通知，打开/恢复/设置事件复查。无通知能力时重开/切回，不承诺闲置页即时同步。失败读取保留库、旧偏好；删除已提交而偏好写失败时不复活，显式点漫画手账恢复默认。迟到恢复和本地选择版本校验。无数据格式或原资源上限变更。
- [证据 517d7f4](https://github.com/despaoy/zhixing-blog/commit/517d7f4bdd9eb212f73064c3a40555789397fc78)：最终4语法、55单元+6 Python+138真实Chromium（新增10）=199/199，无失败跳过。两位真实Astra/ultra；独立两宽度主流程2/2 + 十边界10/10，合并探针重跑10/10，315回环HTTP全GET200，无外部/上传/非GET。320/1280开发各45同源GET；原新冷12/页，默认462960B，静态文件旧995433→999168B(+3735 wall.js)，首次设置均加3内置。两个非空合成正文库与正式分开备份不变。测试驱动AX ✓定位/事件闸门红灯、修订和原版关键红灯均留档；非产品错误，未降低断言。
- [复跑](docs/assistant-evidence/round15/README.md)，`node --test --test-name-pattern='^wall sync:' tests/app.test.browser.cjs`。真Chromium151同源/合成隔离；受控失败注入、解码顺序、禁BC、可见性模拟不等于真实设备。Windows Edge、Safari/Firefox、实体移动、系统后台未验；全量本机863.728s受资源影响、非性能或CI时长。精确CI另补，仅协作未部署。

## 2027-01-01 · 第十六轮：科研文章的单篇 Markdown 源稿导出（#16）

- 纳入用户反馈 `ec3eb3e0a26b47b53a425293ce4a8a01bef4c54c` 与补验 `909d20997075f61bb178c1e9660f0d9deab9e82b`：#15 Windows Node24 / 无头Edge 壁纸10/10及单测55/55（补齐四内置WebP后），正式远程CI实际199/199；用户已独立核验日志，未本机重跑全套、实体手机/系统后台未测。新反馈只改文档。
- [Issue #16](https://github.com/despaoy/zhixing-blog/issues/16)：旧版桌面/320px均无单篇源稿下载，真实JSON是整库，脏编辑器拒导。现从目标ID编辑页「导出当前正文（Markdown）」导出 **眼前的这一篇**，含未保存修改，标题仅为建议文件名，原正文不添加标题/元数据、HTML、BOM或补换行。不按同名查其他稿、不写或发布；未改正文时保留存储混合CRLF，改正文保留文本框LF/首尾空格。Windows非法标点、设备名、长标题等清理和长度余量；实际浏览器可改名，重名分别另存。无效UTF-16明确拒绝而不替换，缺锁拒绝保存后也可下载；JSON备份仍要求保存。
- [产品与回归 1062d98](https://github.com/despaoy/zhixing-blog/commit/1062d985703d90a36e7f81ad063fc68a51f8a933)：复用当前source()/Blob下载；独立红测首次候选点击真实下载产生Navigation API downloadRequest、原JSON导入预览误清除，已仅忽略下载事件，真实离开、快速Back/reload仍撤回队列；预览与确认写入相互独立。ZWJ标题实际文件名与建议名可能不同，提示已变为以浏览器记录为准。
- [证据 5c5a9a2](https://github.com/despaoy/zhixing-blog/commit/5c5a9a20d0132f4382cc749ce215b5402e4a7f2f)：真实Astra/xhigh开发与Astra/ultra独审，1280/320px开发21份真实下载逐字节（28/206/232B不同稿和编辑版本）；独审另32份、Pandoc读出公式/围栏/表格/硬换行，408007B超排版上限仍完整、同ID私人笔记和457882B壁纸隔离。冻结JS SHA256 studio a44d5273…、backup 9e72594e…；[完整指纹、红绿日志和复跑](docs/assistant-evidence/round16/README.md)。
- 最终 Node24.24、Chromium151.0.7922.34、Playwright1.62.1/1.62.0 **206/206**（55单元、145真实浏览器含7新增、6 Python全站）；0失败/跳过，语法及diff通过。早期并行编译/浏览器高负载下Python 5项 Page.goto 5000ms超时，如实保留日志；同冻结版未改变期限或断言、编译结束后串行重跑6/6；完整浏览器702.2s不是页面时延。Windows原生另存、实体设备、其他GUI编辑器尚未验收，Pandoc仅说明第三方解析。仅协作分支，不改main、不发布，精确远程CI待核实。

### 第16轮远程 CI 时序补修

- 原精确 CI [53053589983 / 164281534957](https://github.com/despaoy/zhixing-blog/actions/runs/53053589983/job/164281534957) 检出 28a3d4e：Node55及Python6通过，浏览器144/145，唯一失败在新增用例选择 JSON 后等待“预计新增 1 篇”30秒超时，尚未下载 Markdown。保留失败记录，不直接重跑碰运气。
- [测试补修 4d44f0e](https://github.com/despaoy/zhixing-blog/commit/4d44f0e28f636f6ce8f5439ce94f7af283b3a639)：列表与编辑均有 #articleImport，hash变化可能先于目标 DOM 挂载，旧 locator 可选旧 input。等待精确稿件URL、独有正文、核对摘要/正文，再将 input/status/apply 均限定编辑器；失败输出实际状态。未调超时、删断言或改生产。
- [证据 bf1e7df](https://github.com/despaoy/zhixing-blog/commit/bf1e7df1bbae79eca56dd26543a4d5557c659c4b)：独审原顺序6次自然复跑有1次同30s超时、无下载，两库不变；保留同一真实 isTrusted hashchange 回调的受控红绿：旧input收文件后目标页无预览，限定编辑器后21B开发/206B独审实下载、预览保留、首次明确确认才新增；最终测试 SHA 3aa58cde… 定向3/3。不是远程内部事件直接观测或失败率估计。产品 dist 与28a3d4e逐文件无差，精确新分支完整 CI 另核；[复跑记录](docs/assistant-evidence/round16-ci-fix/README.md)。

## 2027-01-01 · 第十七轮：单篇 Markdown 本机导入（#17）

- 纳入用户基线 `ab4240d5f8b949fcb500d2ad94bdf6d86de4f78b`：#16仅修测试后Windows Edge320px新进程5/5、远程206/206，用户确认阻塞解除；没有实测系统另存或实体移动。
- [Issue #17](https://github.com/despaoy/zhixing-blog/issues/17)：旧版桌面/窄屏仅整库JSON，真实.md误选报非JSON。新草稿箱「导入单篇 Markdown」文件名、字节、可改标题、只读源码核对，确认才按既有锁内新ID仅新增，保留同名/未存输入/私簿/壁纸及旧库扩展。不上传/发布，标题只建议，分类摘要空。不执行HTML/脚本或自动请求链接/图片。UTF-8合法1..16MiB文件字节，保留已有BOM/CRLF/LF/CR/空白、emoji；拒绝空文件、非法编码、NUL/DEL/不支持控制字符、超限。约16384 UTF16单元分段不截断，原始字符串保存，16MiB非配额保证；错误原件/预览可恢复。
- [产品8a7764a](https://github.com/despaoy/zhixing-blog/commit/8a7764a62748d549d17eac9ecf369f448916122d)：早期独立真实beforeunload弹窗+别页释锁，reload/close×Stay/Leave均错误1→2；分离预览及pending attempt，离开尝试同步撤回未写请求；Stay需手动重确认、真离开清理，已成功保存不倒退。晚读/失败/取消、并发仅新增、缺锁/配额/坏库均验。Root全量发现原筛选键盘Tab失序，原测试未改， [布局补修6087cdd](https://github.com/despaoy/zhixing-blog/commit/6087cdd807179efaad8155f73f9e27d26108707f) 将入口置列表后，原Tab保留，独立两宽真FileChooser/键盘验证。早期极速取消后立刻Enter一次无事件，正常Tab/Space两宽成功，不宣称系统原生 chooser。
- [证据 ba90404](https://github.com/despaoy/zhixing-blog/commit/ba904048574a5f3b849c003a5d70a8daa6498cb9)：Astra/xhigh开发&ultra独审；实际384B合成复杂稿双宽真实往返SHA同、1.17MB多段；独审28命名流程，595B及 #16旧版实际导出1,423,136B到另一新窄屏资料，32段核对再真实下载同SHA28de5976…；16MiB±1与真实配额重试、原生退出四组、私库旧稿隔离。旧版红、补修后原+新增11/11真实浏览器。精确 studio SHA ccb641fb…、import4b947deb…；完整复跑与限制 [报告](docs/assistant-evidence/round17/README.md)。
- 最终 Node24.24/Chromium151.0.7922.34/Playwright1.62.1/1.62.0 **216/216**（55单测、6Python、155Chromium含新增10），0失败/跳过；完整浏览器677.184s非页面耗时。旧Tab失败中断的日志保留；修复后全套从头跑，无弱化。未测Windows本机、实体手机、第三方GUI或其他浏览器，不保证所有超限/无效/#16特殊文件无条件导入；只协作分支，不改main、不发布，远程精确CI待核。

## 2027-01-01 · 第十八轮：长篇研究文章章节导航（#18）

- 纳入用户基线 `921869db797cdc87a981d70ef2b0839a5801629e`：#17 本机Windows Node55/55、无头Edge定向26/26（导入10、导出7、文章备份8、窄屏键盘1），远程216/216；实体手机、原生文件对话框、其他浏览器未测。
- [Issue #18](https://github.com/despaoy/zhixing-blog/issues/18)：实测原版文章阅读页与草稿阅读预览都虽可渲染真实标题，却无目录/锚定；阅读、预览和历史恢复原功能保留。不是将草稿发布到公共阅读页。
- [功能 d7fc340](https://github.com/despaoy/zhixing-blog/commit/d7fc340554b8c0d81e8167625bde841089e4d785)：从安全Markdown渲染的真实h1–h6按顺序取元素引用，不另解析源文本，不将章节名/正文/位置写到URL与存储。同名按序号和层级区分，行内公式仅取一次TeX，代码保留字样，围栏/缩进伪标题不进入目录。仅默认折叠入口，<2有效标题或≤3标题且源码≤240 UTF-16不加目录；>40节按40项分页/可搜全部。全篇超富排版预算仍完整显示原文并说明无目录，不扩大原安全/性能预算。
- 真实文档滚动或草稿模态滚动，跳转按当时顶栏高度定位真实标题/焦点；“返回跳转前”回最近一次展开目录时的位置（单步、同一渲染），不改变前进/后退。首版两个实际问题：窄屏Tab自动滚动导致回跳偏移；分页末组按钮禁用使焦点丢失闭合。均修复，补回归。
- [开发及独立证据 cf61bf8](https://github.com/despaoy/zhixing-blog/commit/cf61bf8b1716bf6cacc20531e8280c78911ddf2f)：两位真实Astra/ultra；定向8/8，含实际本地Markdown导入、修改未保存后返回、两宽度+320×320放大字体、末节、213章分页与搜索。独审公开阅读临时内存合成与实际导入预览、320/1280两个同名真实节点焦点命中，距顶栏7.55–8.48 CSS px、无横向溢出；目录操作滚动0→111/335→0，正常历史/未保存恢复。41节末组首组、短稿/源文降级、同名负向对照通过；本地file:也验证原生Back/Forward。无真实稿件或外部请求。
- [根集成日志](docs/assistant-evidence/round18/integration/README.md)：最终冻版Node55/55、Python6/6、Chromium163/163合计224/224。两次先前Python导航5s超时留档，未降低标准；基线6/6与冻版6/6串序复跑成功。完整dist哈希与独立快照一致。远程CI待进一步核对；非Windows/实体手机/读屏及其他引擎，不发布或合并main。

## 2027-01-01 · 第十九轮：结果卡显示正文命中片段（#19）

- 纳入用户基线 `97ef71f7dc044c225190227f88db2353ddb47878`：#18 Windows Node55/55、Edge定向13/13，精确远程224/224；未测实体移动、读屏与其他引擎。
- [Issue #19](https://github.com/despaoy/zhixing-blog/issues/19) 两范围两个视口旧版真实复现：正文可搜索但结果只显示无关摘要，0高亮。正文确有完整字面命中才显示首处相关片段；元数据/字段空格拼接命中而正文不命中仍显示原摘要。清空还原。保持既有无trim、小写、字段拼接筛选、分类顺序、卡片/历史/返回焦点；不改归档或草稿箱。
- [功能 c6e40d8](https://github.com/despaoy/zhixing-blog/commit/c6e40d8a737bc531cc7cbacd5862588cc3c6da0d)：正文原字形、公式/代码/字面HTML仅作文字节点+固定mark，既不渲染片段为HTML/Markdown、不发请求、也不写URL/历史或存储。左32/命中64/右48 UTF-16预算，超长提示，防止拆代理对/现代字素。按对象弱引用内存索引，不在公开/私有范围按ID共享；特殊小写长度变化按约1024单元稀疏索引回原文，避免全字索引。首版31/45连续换行导致片段高2021px，修复为空白正常折叠后26px；不扩大匹配预算/不切实际查询。
- [开发与独立证据 e238fb2](https://github.com/despaoy/zhixing-blog/commit/e238fb2211df5902c7e898a367b3eb2e9dc9c7a4)：两位实际Astra/ultra；开发新增3+旧键盘2=5/5，合成106万UTF-16单位、40次热查询同步11.4ms（单次观察非移动性能）；四张320/1280合成卡片截图。独审每宽度旧11/21、首候选20/21、最终21/21，共42/42，file入口实表单流程2/2；同卡恢复旧摘要的负控两宽度仅预期项失败。原字面中文、大小写、İ扩展、Greek sigma、emoji、超长、符号及密集空行；合成私有标记不进公开列表/URL/请求，搜索时原数据不写。独审高亮浅/深对比8.93/5.39仅对应合成测量，不代表全站认证。
- [最终根集成](docs/assistant-evidence/round19/integration/README.md)：Node55/55、Python6/6、Chromium166/166，共227/227；旧的新增测试调试时限变动导致第一次运行主动中止，最终冻结源码/测试全量从头跑过，日志保留。远程CI待核对；仅云端无头Chromium与本机文件入口/环回，未测实际Windows/实体手机/辅助技术，无发布或合并。

### 2027-01-01 · 第十九轮复测阻塞修订

- 纳入用户反馈 `6867a360f641d9ffddb8230eb686acd3635c4357`，[复测问题](https://github.com/despaoy/zhixing-blog/issues/19#issuecomment-8269793365)：Windows Edge五次冷进程共8/10的320/1280用例因原第72行记录同源无参无体manga.webp而失败，Unicode5/5。旧 [远程CI 53066478175](https://github.com/despaoy/zhixing-blog/actions/runs/53066478175/job/164323602810) 确切70a954f的227/227另行核实，不等于用户验收。
- [仅测试修订 d2ad991](https://github.com/despaoy/zhixing-blog/commit/d2ad991ffb7737cca4c552d121f37b88216ea493)：独立实证未输入且搜索框可见时wall.js初始化可发起同路径GET，真实受控旧断言两宽度精准2/2红；另实际延迟HTTP响应证明搜索框可见但初始化尚未完成。测试从创建页前监听上下文，预置合成资料且固定壁纸停轮播；核验启动精确静态GET、资源类型/无查询体/成功响应，确认真实壁纸状态/CSS/响应完成后执行原搜索，严格零新增，不白名单任何搜索期URL。加载中实际输入/匹配另测，在原响应阻塞时同样零新增，放行至稳定之间为启动静态核验，不声称可因果判断任意延迟请求。原隐私、URL、存储、正文等断言和超时不改，dist tree逐字节不变 `1d62f731b3fb02641741979fa476f763b3ba1dae`。
- [开发/独立证据 7ecc14f](https://github.com/despaoy/zhixing-blog/commit/7ecc14f73e81d780a2ab4f8feadf84598c7b76e3)：实际Astra/ultra两位各五冷进程15/15（两宽度10/10+Unicode5/5），4/4守卫实跑；刻意同路径无参GET（含实际image）在挂起/完成两态均触发原零请求断言；独立五类额外请求×两态10/10均准确检出，旧/新同一门控旧2/2红新2/2绿。真实环回Chrome，不能替代Windows原initiator或用户复测。
- [根完整回归](docs/assistant-evidence/round19-cold-fix/integration/README.md)：最终Node55/55、Python6/6、Chromium170/170共231/231；首版全量因补了加载中守卫主动中止，最终重新完整跑，记录保留。远程新CI待查；请再在Windows新进程跑五轮 `node --test --test-name-pattern="^search context:" tests/app.test.browser.cjs` 与 `^search traffic guard:` 控制，确认阻塞解除。仅协作分支，无主分支或发布。

## 2027-01-01 · 第二十轮：公开与私人独立标签筛选（#20）

- 纳入所有者反馈 669a8f1、8ee9185：#19修订 243d3e6 在 Windows Edge 新进程5轮15/15、额外请求守卫4/4；远程精确 CI 53069126270 有 55+170+6=231/231，双方已独立核对。新增反馈仅文档，保留在此次提交基线。
- [Issue #20](https://github.com/despaoy/zhixing-blog/issues/20)：旧搜索把标签、正文等拼接搜索，实际「点云」同时命中近名或仅正文出现的文章；标签不可操作。新列表原生选择器精确标签过滤，与分类/字面关键词取交集；不限标签只清标签，清空筛选清三项。阅读标签跳到同一范围的全部同标签新列表，原历史、条件、焦点及返回不丢，卡片仍是一个链接。标签原数据不改；显示去重/空白，真实 #全部标签 区别哨兵；别页删除唯一命中仍显示失效选择与0条，不自动变全量。仅内存保存条件，URL无标签，history.state仍只有不透明 zxVisit。未更改备份格式或新增网络服务。
- [产品与回归 3e04736](https://github.com/despaoy/zhixing-blog/commit/3e047367cb6eefbd055a3929ace73c1dda0aee6e)：真实 gpt-6.2-astra/ultra 开发、独立评审；两宽度开发合成同名公开2私人3、三条件交集1，3/3；独审实际原版全文查询公开2私人4，新精确公开1私人3，私人3→2→1；独审16/16、4种故障×2宽8/8被捕获，包括请求泄漏、混域标签、历史丢失与错误子串匹配；实际旧备份导入导出、编辑器三标签、跨页和冷启动公开内容与数量不变。
- [证据 84d426f](https://github.com/despaoy/zhixing-blog/commit/84d426fb64cf9512316301b8c569b8ebb4907403)：冻结版全部 **234/234**（Node55、Chromium173、Python6，0失败/跳过/取消），新增3。首次全量主动停止，因新增测试固定壁纸与启动屏障待加强；最终审计静态启动请求、响应结束后交互零新增请求，不放宽守卫。产品与已测源四份SHA256在用户文档追加后仍一致。复跑：`node --test --test-name-pattern='^topic filter:' tests/app.test.browser.cjs`；[证据及完整命令](docs/assistant-evidence/round20/README.md)。
- 待验收：远程精确 CI 和 Windows Edge、实体手机/读屏器；没有声称认证隔离、在线发布或性能量化。只操作协作分支，主分支保持不变。

## 2027-01-01 · 第二十一轮：公开文章本机稍后阅读（#21）

- 纳入所有者反馈 5a5f80e、06f246b：#20 Windows Node55/55、Edge定向20/20，精确远程CI 234/234，用户已核对；未测实体设备/读屏。本轮开始后所有者仅追加反馈文档，已经快进接续并复核源哈希。
- [Issue #21](https://github.com/despaoy/zhixing-blog/issues/21)：原版真实两宽无收藏操作。新增列表、归档和阅读页公开文章的加入/取消；原整卡仍链接，按钮合法同级，独立稍后阅读入口，仅按公开ID保存主动选择集，不记录访问时间、设备、历史，无服务器。Web Locks内重读和幂等意图；缺锁只读，不覆盖损坏或拒绝读取/写入的存储。下架ID不会解析私人/草稿或链接，除非显式清理不删除。原笔记、草稿、壁纸及备份格式不变。返回恢复标签/分类/搜索及精确原链接焦点。
- [产品/回归 71280f9](https://github.com/despaoy/zhixing-blog/commit/71280f96e5e407ec871b36bdd585c02eb923f7c0)：两名真实gpt-6.2-astra/ultra；开发新增12/12，#19+#20+#21定向22/22；独审20/20及8/8错误负控。独审发现长书架取消末项后返回标题焦点在屏外（−6787/−2971px），修复后相邻29篇焦点可见（421/409px）。两宽同名不同ID、四种真实锁内跨页组合、存储不可用、下架显式清理、无新增请求和旧数据逐字节验证。
- [证据 c6a2822](https://github.com/despaoy/zhixing-blog/commit/c6a28228c9baaba7150b5f82a3856eca386c06f1)：首全量183/185，独审复现仅两个旧Tab最后一步（下一卡 href null，因为新增同级书签按钮）；原版2/2，原断言配新产品0/2，原滚动/筛选/历史恢复全部保留，新增精确首Tab当前ID收藏BUTTON、二次Tab下一卡，独立复验通过；产品不改。最终55 Node+185 Chromium+6 Python=**246/246**，零失败/跳过/取消。严格启动请求屏障、两宽及实际本机file://；[复跑及证据](docs/assistant-evidence/round21/README.md)。
- Windows复查命令：`node --test --test-name-pattern="^read later:|^journal list, keyboard focus" tests/app.test.browser.cjs`。远程精确CI另核，真实Windows Edge、其他浏览器、实体手机/读屏未测。只更新协作分支，未部署。

### #21 远程 CI 文件入口回归修订

- [精确CI53073731719/job164347001983](https://github.com/despaoy/zhixing-blog/actions/runs/53073731719/job/164347001983)：75196b5 Node55、Python6通过，Chromium184/185；新增12全过，旧#20 file双页 .empty 等待30s失败。纳入用户 bdb28cee：原版Windows Edge定向26/26、旧file独立五轮5/5，用户暂缓整轮验收。
- [测试/README eebc044](https://github.com/despaoy/zhixing-blog/commit/eebc044b1ce23d37cf1c838b42a361dcb950247e)：真实旧组合第3轮同30s红，开发16次3隔离、独审32次1隔离（另一页自种旧库，写入后原页旧bytes+0真实事件）；opener也在独审第三轮实际不共享，拒绝中间候选。文件同文档选标签→真实删除→Back→失效标签/0/清空/隐私无条件，HTTP固定同源两独立页原全套和可信原生事件无条件；file两页另实测三类能力，共享事件必须原全断言，隔离证实两库不串，有限窗口共享bytes无事件仅明确导航，不能假称即时更新。远程原日志无诊断，不声称已知具体内部原因。
- #21原file reload另实测24次4例（独审24次2例）在任何种子/app脚本前全部5旧键不可见，旧夹具重种部分值制造仅收藏丢失现象；最终同文档加/取消/返回无条件，任一旧键存在即要求5键全部精确恢复，只有全不可见验证真实空书架、无错误写入/重种，不能推断旧库删除或仍存在。HTTP两宽原刷新硬断言不变。另真实36次1例 hash 已#later但旧首页同href仍在，错误进入原卡，受控2旧红2新绿，最终等待实际书架标题/焦点+限定链接和回链#later。无延长正常UI超时、伪造事件或放宽原保护。README明确file浏览器存储范围不保证；固定本机HTTP地址且换入口不自动迁移。
- [证据 a25dcaa](https://github.com/despaoy/zhixing-blog/commit/a25dcaa0b29df86f310ee939f59dfae330505d68)：两真实Astra/ultra开发与独审；最后冻结topic52d55fb5、read-later521d4c2a，开发五新进程120/120跨轮；独审五冷45/45，额外18/18含自然全键不可见，旧新路由2/2红绿、受控无事件、部分丢失/擅自clear/重种/忽略真实HTTP事件均检出。保存原失败及两次根中间停止而非算成功。最终全量 **248/248**（55+187+6，零失败/跳过/取消），全部产品dist tree ce97336e原样。复跑 `node --test --test-name-pattern="^topic filter:|^read later:|^search context:|^search traffic guard:" tests/app.test.browser.cjs`；[完整证据](docs/assistant-evidence/round21-ci-fix/README.md)。新版远程CI和Windows待验，无线上部署。

## 2027-01-01 · 第二十二轮：双页并发收藏的状态与等待（#22）

- 纳入所有者356d4c3：#21修订Windows file及HTTP各五轮观测到原生事件、CI248/248；新报告同一28项定向在并行编译时27/28，read-later:149 等P.B aria=true 8s；单项5/5和编译结束后整套28/28。未证实当时丢数据或并行编译因果。
- [Issue #22](https://github.com/despaoy/zhixing-blog/issues/22)：旧原样28/28、自然重复16/16、独审冷5/5，不能重现Windows实际自然失败。真实受控仅停P合成帧，保留实际双页点击、排他锁、真实写与可信storage事件：两页字节/四按钮已正确、旧8s仍失败（开发3红→新3绿）。独审受控716ms DOM已对、新1132ms通过、旧8107ms一采样超时；另阻塞接收页真实任务时已存但P未见事件/按钮false，新旧均8s失败，释放后才更新。Windows原因未证实、非实际桌面后台仿真。
- [测试 651b794](https://github.com/despaoy/zhixing-blog/commit/651b794c88d26f34ce054f5352961f52c71e12fb)：原async predicate实测false handle也返回，延后Q真实提交时旧2/2仅1 held+1 pending就开闸；新2/2真等1+2不同client。8s精确ID/aria attached不依赖帧；Node已解析真实锁快照，全验双方raw/四按钮、逐笔真实setItem/对端可信event的源URL及exact old/new；同ID双加和双删各单写，保留书架焦点/隐私/零额外请求。业务dist完全不改（ce97336e）。
- [证据 e39bcba](https://github.com/despaoy/zhixing-blog/commit/e39bcba697d4ce27e3a7a340dfcc260a96a8e89a)：两真实Astra/ultra。开发和独审各28/28与五冷5/5；独审6/6真实候选故障及5/5独立观测负控；真实两种加锁次序，正常关闭重开浏览器另一进程启动前两篇原值仍在（非断电承诺）。根最终全量 **248/248**（55+187+6），0失败/取消/跳过，JS语法/冻结源一致；实际重压浏览器654s非性能断言，原file刷新能力分支未改。复跑用户原定向 `node --test --test-name-pattern="^topic filter:|^search traffic guard:|^read later:|^journal list, keyboard focus|^search context:|^studio search: 320px|^a directly opened article" tests/app.test.browser.cjs`；[完整证据与独立复跑](docs/assistant-evidence/round22/README.md)。Windows实际偶发成因仍待确认，精确CI待核；不发布。

### #22 Windows 第二轮：修复真实并发写入丢项与幂等失效

- 新所有者反馈 `1417cc1307286a67b46aa1959471b08928c04bbb` / [Windows 实测](https://github.com/despaoy/zhixing-blog/issues/22#issuecomment-8272136705)：旧修订6bd4e0c精确远程CI53081640254绿色，但Windows x64 Edge159/Node24合跑27/28、并发单项五冷2/5。两个真实排队写分别存单项数组、双方都收到对端事件、最终均只有A或B；另同ID重复写2次。**实际业务数据丢失**，不能用先前控帧误报解释或归因并行编译。
- 根因设计：Web Locks只排序callback，不保证各renderer的localStorage缓存一致；[HTML Web Storage](https://html.spec.whatwg.org/multipage/webstorage.html) 并无跨agent锁保证；[IndexedDB 事务调度](https://w3c.github.io/IndexedDB/#transaction-scheduling) 使后继重叠读写事务见此前提交。开发基线两种顺序真实点击、锁、写、原生storage事件，**仅控制第二写者陈旧读取**，真实丢项+两次8s红；独审6/6故障形状（含同ID两次写），非自然复现Windows内部时序。负载因果仍未知。
- [业务修复与回归 30f4ee8](https://github.com/despaoy/zhixing-blog/commit/30f4ee882243e9f01373f49584de1cdfa68d7776)：专用 IndexedDB 单记录在真正读写事务内get最新集合、应用明确加/删意图、仅变化put；tx complete才报成功。空集合留权威空数组防复活；旧v1仅首次有效变更导入，提交成功后才尝试清理仍相同旧串，提交失败保留原字节，无不安全LS回退；畸形、未来版本、缺锁、事务失败安全停止。仍保留实际两Web Locks客户端排队的原诊断；两页实际只读事务、逐次真实读→put→commit及跨页可信通知、原四按钮、同ID增删各一提交、焦点及0请求/隐私全部验证。BroadcastChannel只发常量通知，漏通知由真实导航/激活重核，过时异步读不覆盖较新状态。现有私人笔记、草稿、壁纸、备份格式不改。
- 两真实 gpt-6.2-astra/ultra；开发最终专项19/19、五个新Node/Chromium进程×自然及固定两顺序15/15；独审26/26、8/8确切错误变体目标检出、原正则扩至35/35。真实持久profile正常关闭、新浏览器进程重开已提交数据/预先旧数据迁移结果一致，旧数据已被覆盖的ID无法恢复，不是断电承诺。独审中间发现异步暂不可读返回、漏通知先聚焦邻卡两个焦点边界，最终实证修复且不抢用户转移的焦点。另开发未完成的负控尝试保留为中间日志、不计成绩。
- 根冻结全量 **255/255**（Node55、Chromium194、Python6，0失败/跳过/取消）；启动后纯交互零网络，文件入口此次LS/IDB保存均恢复。首次全量因焦点边界修正主动停止，不计成功；最终JS语法、源文件SHA一致。详见[开发证据](docs/assistant-evidence/round22-fix/dev-report.md)、[独立审查](docs/assistant-evidence/round22-fix/independent/README.md)、root三份全量日志。
- **升级前关闭或重新加载所有运行旧脚本的标签页**，不要旧新两协议并行写；固定同浏览器资料及同源HTTP。file://两类存储的范围分别受浏览器决定，不跨范围迁移。复跑 `node --test --test-name-pattern="^topic filter:|^search traffic guard:|^read later:|^journal list, keyboard focus|^search context:|^studio search: 320px|^a directly opened article" tests/app.test.browser.cjs`，另建议五个独立进程跑 `node --test --test-name-pattern="^read later: real two-tab" tests/app.test.browser.cjs`。真实 Edge159/Windows仍待验收；仅更新协作分支，不发布。

## 2027-01-01 · 第二十三轮：私人笔记与文章草稿的真实事务保存（#23）

- 纳入用户 `ad9e87889af92df8cd8299418b0446e15c789783`：#22 第二次修订 Windows Edge159 35/35、五进程15/15，旧单项2/5；CI255/255。新[#23](https://github.com/despaoy/zhixing-blog/issues/23) 要验证有真实Web Locks时两类写作整库旧缓存覆盖，而非此前缺锁的单页模式。
- 原两库锁内读取整份localStorage并写回；[HTML Web Storage](https://html.spec.whatwg.org/multipage/webstorage.html) 未定义多agent进程缓存一致性，互斥任务不代表实时读。独审三真实组合（独立新增/同稿编辑/编辑与批准导入）×两顺序×两库；Linux Chromium原生读取12/12未自然失败；只令第二写者真实授锁后的读取返回旧串、保留真实锁/写/原生事件，旧完整性0/12，覆盖先保存稿或错误双成功。真实关闭后新进程仍缺内容；不声称#23已在Windows自然复现或证明负载因果。
- [产品及回归 725c1f0](https://github.com/despaoy/zhixing-blog/commit/725c1f00ea6f085d2a734542414bb9931dc2454b)：两类独立IDB单记录事务、实际同一事务内读/校验/变更，提交回执后才成功。保留外层真实锁和冲突规则，笔记无锁仍单页确认但事务可用才写，文章缺锁仍拒绝。不双写；首次有效变更与迁移原JSON同一事务，成功才清理完全相同旧键，坏数据、取消及写失败不迁移，残留旧串仅标明原始恢复副本，权威空记录不复活。跨页仅常量changed信号，重读实际库；异步路由代次与同步卸载防私有内容滞留、陈旧编辑器派发；暂离笔记发生同稿冲突仍保留旧输入/原版本，不允许复活或覆盖。备份仍笔记数组/文章v1七字段原格式，完整新写≤32MiB UTF-8，精确边界、+1拒绝保留原库及源/输入；异常超限原始数据可救援，孤立UTF-16通过原代码单元二进制下载。无网络同步，文章Markdown单文件仍16MiB。
- 四真实 gpt-6.2-astra：笔记与共用事务 ultra、文章 ultra、独立审查 ultra、跨模块集成回归 xhigh。开发笔记15/15（12新+3缺锁），文章8/8及专用单测5/5。独审同源两真实client排队，实际DB读取/完整正文/版本/两页刷新、新Chromium进程同资料复开/逐篇编辑与实际JSON下载：候选24/24（原生与旧读对照），故障、恢复、缺锁、停放输入30/30，真实仅changed和过时代次4/4，7/7单点故障负控。原始两库真实配额（DevTools 1B）、实际put后中止、畸形/未来/缺记录、中止清理、取消均保原数据或输入。三个真实阻塞路由隐私回归及去保护的三负控；不是重复累计全量。
- 最终冻结全量 **279/279**（Node56、Chromium217、Python6，0失败/跳过/取消）。旧55+194+6，新增1单测+23浏览器。以实际权威IDB只读事务/测试写及原旧存储迁移见证替代旧localStorage数据断言；VM为应用层模拟而非持久化证据；实际两client等待均读取已解析原生队列，不将Promise真假当结果。严格原启动/交互请求、真实键盘/焦点、file://能力分离及HTTP同源原断言保留。产物源哈希/完整日志与[独审](docs/assistant-evidence/round23/independent/README.md)、[集成](docs/assistant-evidence/round23/integration/README.md)、开发证据均在round23。
- 升级请先保存/另存眼前文字，关闭或刷新所有旧版脚本页；不可混用两代写者，旧版已覆盖丢失内容不能恢复。Windows原生Edge159/实体手机仍待验证；复跑 `node --test --test-name-pattern="^notes transaction:|^article transaction:|^private notes without locks:|^editor exit:|^parked editor:" tests/app.test.browser.cjs` 并完整 `node --test tests/*.test.cjs`、`node --test tests/app.test.browser.cjs`、`python -B tests/browser_smoke.py`。仅协作分支，不部署。

### #23 远程 CI 直达文章刷新修订

- 纳入所有者 `874d12eb38530b691ef463faf154e5cfe87918be`：Windows Node56/56、Edge159 定向107/107（未含本用例），原直接刷新单项五冷5/5。旧远程[CI 53087030690/job164389695394](https://github.com/despaoy/zhixing-blog/actions/runs/53087030690/job/164389695394) 精确6d3ec39：Node56/Python6通过，Chromium216/217；唯一旧用例 app.test.browser.cjs:707 .article-title 30s超时，未通过整轮验收。
- 开发原不加故障的goto(fragment)后立即reload 40/45、候选45/45；独审原无trace30/40、有被动trace29/35，候选分别40/40、35/35。原16个自然标题超时均最终首页`/`、无JS错误；其中有trace六次均 goto 返回仍`/`，一条真实fragment event在goto返回后、随后reload回`/`。真实复现与远程症状一致，远程无URL/事件日志，**不认定其唯一成因**。实际先确认文章URL/标题再reload，旧新独审各25/25。本轮原断言完整保留，另加真正冷导航深链接，不增30s超时或补写hash。
- [代码及回归 7c9221b](https://github.com/despaoy/zhixing-blog/commit/7c9221b52aea7980b7783f7fe87173895a145834)：另有真实产品边界：实际私有IDB读写事务被持有使旧公有文章挂起；预检期间原生同hash历史entry改变且无hashchange，旧守卫丢弃旧读却未重发，停在正在打开。新静态公开路由立即挂载、不等待私有IO；仅独立受代次守卫的旧数据诊断可更新提示，不重新挂载公开文章或泄露旧控件；私有笔记/文章preflight仍可信且entry变更重新核对。不得把受控故障直接认定远程原因。原私有同步卸载、停放编辑、事务/备份保留。
- 两真实Astra/ultra复查：开发新5/5永久重点、确认导航20/20、冷直达20/20、受控旧0/3→新3/3；独审旧2/9→新9/9（实际IDB持锁、同hash原生状态/Back、跨域卸载与停放、延迟损坏提示和过时诊断）、5/5负控、#23两库三种旧读事务重开/真实备份6/6。详见[独审](docs/assistant-evidence/round23-ci-fix/independent/README.md)、开发及根证据。
- 根最终精确冻结 **283/283**（Node56+Chromium221+Python6；0失败/跳过/取消），实际完整浏览器494s含其他并行负载，非性能保证。未改IDB持久化、备份格式、数据/网络边界；dist/app.js SHA36cf3042、test ae706451。Windows Edge实际新修订/远程CI仍待验。#24保留，先解决本轮；未部署、仅协作分支。

## 2027-01-01 · 第二十四轮：发现遗留旧标签页所写的不同副本（#24）

- 纳入所有者 `96c80c02fbde25136f29d19aa522e23e2876115b`：#23 直达修订 Windows Edge159定向24/24、五轮10/10及Node56/56；新精确远程[CI53089283254/job164396815702](https://github.com/despaoy/zhixing-blog/actions/runs/53089283254/job/164396815702) 56+221+6=283/283，阻塞已解除。先完成#23后交付本轮。
- [Issue #24](https://github.com/despaoy/zhixing-blog/issues/24) 使用精确旧pre-transaction `ad9e87889af92df8cd8299418b0446e15c789783` (dist tree425e7ba8) 真旧页面同一浏览器同源，在新版真正迁移/条件清理后再用旧表单真实保存、旧备份真实还原共同ID，再新页编辑，形成两份各2条、旧独有/新独有/同ID不同各1。旧#23只能提示旧副本尚在，不提供完整分离备份；实际刷新/进程重开两份仍存在。不是伪造旧WebStorage写，不假设凭空重建删除记录，不能推断所有混用历史。
- [产品与回归 3217178](https://github.com/despaoy/zhixing-blog/commit/3217178edbc4a208ec1496e897639baaec829354)：两类恢复区域只在私人编辑/草稿范围。独立实际读取 canonical IDB 与旧localStorage、显示原始字节是否同一及按ID差异（格式排版≠同ID记录内容冲突）；缺库/损坏/读阻断区分，旧副本永不是当前真值。分别下载当前/旧原始（逐字节；孤立UTF-16救援）和合法可导入备份，下载前重新核对避免过时内容。用户用已有仅新增JSON导入，确认前不写，独有新增、同ID冲突跳过；旧笔记正文只读复制另建独立ID，旧文章选中另存Markdown后仍须人工确认新稿（分类/摘要另对照JSON），不自动改旧正文。真实2→3→4条复验，旧原文及现有三记录均保留。暂停旧页写入，不清理差异旧串，即使相同亦无自动清理。#23首次成功迁移时完全相同旧串的条件退休保留；本轮不扩展成跨库原子快照或长期混用同步。
- 三真实Astra/ultra。开发笔记18/18（原12+新6含真旧）、文章22/22（原事务/备份16+新6含真旧）；独审旧2/2缺恢复、候选真实两流程2/2，独立边界24/24、4/4故障负控；真实旧页再次写/错过原生通知、进程重开、实际CDP容量失败保全两库/解除后重试、损坏/孤立UTF-16、原始下载与实际存储逐字核对，交互HTTP请求0。主体注入0，个别边界故障明确受控，不用真实用户文字。无法还原在观察前已覆盖或删除的版本、未保存而关闭的表单，权威库完全清除则无法辨别曾迁移；下载文件本身含私人文字，自己保护。
- 原根全量232/233因稍后阅读旧测试等待通用href，可能命中上一页面同链接后新书架计数仍0；独审自然30/30未再发，实际IDB持读受控5/5复现旧通用链接在旧列表成功→书架0→释放后正确1，权威记录始终正确、单写不增加。修正仅等待已挂载书架及其内同一href，原1篇/缺通知/0额外写/隐私与请求断言全保留，不放宽、不改该产品、不认定唯一自然根因。最终冻结根 **295/295**（Node56、Chromium233、Python6，0失败/跳过/取消）；实际 LEGACY_DIST 固定旧提交两真实旧页测试均执行；CI新增固定旧版本 checkout 及实际浏览器测试，四旧文件Git blob核验；并不新增网站运行依赖。
- Windows原生 Edge159及此轮远程CI仍待验；复跑 `node --test --test-name-pattern="^legacy note recovery:|^article legacy:|^notes transaction:|^article transaction:|^read later: missed live notification" tests/app.test.browser.cjs`。需运行两个真旧用例：设置 LEGACY_DIST 到精确旧提交 dist 目录，否则本地会明确跳过真旧页；CI强制运行。完整[独审](docs/assistant-evidence/round24/independent/README.md)、开发与根证据；仅协作分支，不发布。

### #24 Windows 配额夹具修订

- 纳入所有者 `6aa25cf671f66634bd4d10e3c92370c9e89f6210` / [Windows复测](https://github.com/despaoy/zhixing-blog/issues/24#issuecomment-8273584050)：e91e269精确CI295/295，Windows Node56/56、Edge159.0.4402.78定向50/51，两个真旧页恢复都通过；仅article-legacy:92 install→writeRaw在256KiB预限额初始化时即抛QuotaExceededError，没点击实际导入，**不证明产品丢稿**。
- [测试修订 842824a](https://github.com/despaoy/zhixing-blog/commit/842824a742dc5a8bf660c785e317ad80dccc55ca)，产品dist tree e41af1a2逐字节不变。先无限额建立真实263B权威、3,133,786B高熵合成旧原串和独立私人标记，核对/实际旧备份下载，正常关闭整个临时浏览器进程；同资料同源冷重开先再核对两原样，再真实CDP origin quota=1，按实际文件导入/预览/确认。独立记录原生事务必须 abort(error.name=QuotaExceededError)，不能以prepare失败或单个put成功当真实拒绝；两原串和私库不变、保留冲突输入，取消和缺锁无新事务；解除限额、恢复锁后**同文件**真实提交，精确完成回执新增1/重复0/冲突1、最终2条且旧副本原样。没有替代存储/mock异常/跳过、未增等待上限。
- 两真实Astra/ultra。原旧Chrome本机5/5（与Windows初始化失败不同），修订开发冷3/3中间及最终1/1；独审最终同SHA c1069c96 / suite b0af6adc 三冷3/3，原生冷探针2/2真实put-success后abort、热进程限1B依然真实提交2/2（不可算故障验证），充足限额64MiB提交2/2；最终3/3故意错误夹具检出（不冷启动/充足限额实际提交、少旧原文初始就绪不实）。原笔记配额单项本机1/1。开发38项相关定向中间版及精确最终单项通过。
- 根冻结 **295/295**（56+233+6，真实两旧页执行，0失败/跳过/取消）；实际导入事务原生abort QuotaExceededError/同文件重试两条，原始中间全量因精确成功回执加强主动停止、不计成功。完整浏览器724.9s含同步构建，非产品延迟。Linux实际官方Edge159.0.4402.72软件包SHA验证、version已读，正常及针对隔离测试提升权限的尝试均在浏览器进程启动本地socket被环境拒绝，**未运行任何Edge业务测试，更未Windows验收**；不模拟或绕过，不声称两个引擎已过。请原Windows环境复跑 `node --test --test-name-pattern="^article legacy: real quota" tests/app.test.browser.cjs` 及原定向；仍等精确CI及Windows。详见[独审](docs/assistant-evidence/round24-quota-fix/independent/README.md)和开发、根证据。未部署，仅协作分支。

## 2027-01-01 · 第二十五轮：公开文章章节引用与阅读进度（#25）

- 纳入用户反馈 `fbb30f8787db6e384fc3ddba333e2efcb9a20c54` 及后续 `86dd16d94aa775f6374530ff60a02725aa51e70b`（均仅更新反馈）。#24 修订原 Windows Edge 159.0.4402.78 定向 **51/51**、两种真实旧页以及真实导入原生配额中止后重试通过；Windows 没有重跑全量。精确[远程 CI 53094501615](https://github.com/despaoy/zhixing-blog/actions/runs/53094501615) 日志复核 56 Node + 233 Chromium + 6 Python = 295/295，0失败/跳过，真实两旧页、1 B 冷启动限制与事务 abort、原文不变及最终2篇。解除 #24 阻塞。
- [Issue #25](https://github.com/despaoy/zhixing-blog/issues/25) 原基线六篇内置公开正文均无小标题；合成公开同名长稿目录仅就地跳转，地址及历史不变、复制按钮0，带章节后缀打开错误首页。没有另建解析器/后端。
- [实现及回归 055d763](https://github.com/despaoy/zhixing-blog/commit/055d763c19a6ee826ed2532b700fe113e3d45561) dist树 `804381b8b562dbc28e839197d1ccf44ec9edfa86`：原有 point-dg 三段添加实际小标题，保留文章ID和原正文；公开长文复用真实目录，短篇有标题时轻量引用。三段式 #post/<公开ID>/<章节键> 仅匹配公开目录；旧两段路由、私笔记/草稿目录仍原本地模式，无复制动作。首候选以显示文本建键，独审发现同 TeX 在 MathML 与原文回退的两端误报失效；修订从同一已有 Markdown heading_open token 原文行界绑定真实标题及章节源码切片，键与公式显示无关。插入/重排无关节保留原节链接；编辑目标标题/本节原文、移除或不可区分同名同文改稿则保守回到原文并提示；完全相同节只绑定原版本及组内出现序，非永久作者语义ID、防碰撞签名。源码回退没有目录也可回正确文章。
- 新开及刷新明确优先引用章节，标题焦点及实际 sticky 几何；前进/后退恢复各历史项实际阅读位置，不重置继续读的进度。复制不改哈希、历史或存储。HTTP(S) 仅保留实际部署子路径、公开文章ID与短键，剔除查询/凭据；file 仅站内片段、不暴露本机路径；没有私人正文/检索词/草稿/阅读位置。只在当前 Promise 成功时报告已复制；拒绝/缺失/抛错/不确认及前请求迟到均可选中文本手动复制，旧结果不冒充新结果。没有读真实剪贴板或部署。
- 两真实 Astra（开发/独审 ultra），开发实际隔离 Chromium 151.0.7922.34 定向11/11（320/1280标题净距7.6/7.3px），纯序号负控1/1检出；独审核心16/16、5/5故意退化，以真实点云文章入口及合成同名长稿验证内容身份、公式跨模式、历史、失效、隐私、手工和迟到回执，原始同名插入/调换/删除仍不误绑。独审 320px 阅读 6445→6840，后退恢复6840，再退普通项460，刷新引用6445；复制实际存储0写。初版跨公式缺陷与短等候超时均保留记录；不把前后差异当实体手机性能。见[开发](docs/assistant-evidence/round25/development/README.md)及[独审](docs/assistant-evidence/round25/independent/README.md)。
- 根精确冻结 dist树和6源/测试文件SHA，完整本地 **306/306**（Node56 + Chromium244 + Python6，0失败/跳过/取消）；两真实旧页使用固定ad9e878的dist，#24原生配额再次真实abort且重试2篇；11条章节用例全过，进度及公式跨端、私域和原目录回归保持。686.2s 浏览器全量耗时含并行审查/环境用时，非产品速度。测试在临时隔离浏览器与合成数据，无真实日常剪贴板；Windows Edge、实体移动设备、读屏及线上实际域名未测，待用户原环境复测 `node --test --test-name-pattern="^chapter citations:|^reading chapters:" tests/app.test.browser.cjs`。远程精确CI待核对。仅协作分支未部署。

## 2027-01-01 · 第二十六轮：公开文章逐块复制可复用原始代码（#26）

- 纳入所有者 `5077a4b39f2dfbb69a8754e0df47a48636ef3cae` 及补验 `d0f9ba6a2db82f3f5cb748f8a6d8e408f190c87d`（均仅更新反馈）。#25 Windows Node56/56、Edge159 定向19/19，真实章节/公式/320与1280/失效/历史/手动路径皆过；精确[CI 53097304064/job164422090132](https://github.com/despaoy/zhixing-blog/actions/runs/53097304064/job/164422090132) 56+244+6=306/306，0失败/跳过/取消，11章节及两真实旧页、真实配额中止均过。未验系统剪贴板/实体设备或线上域名。
- [Issue #26](https://github.com/despaoy/zhixing-blog/issues/26)：旧基线真实内置六篇均无代码块；注入合成公开样稿在真实读者页有高亮围栏却0复制控件，独审证实Prism显示将U+00A0变普通空格，不能用其DOM textContent做精确原码。
- [实现与回归 89a6d90](https://github.com/despaoy/zhixing-blog/commit/89a6d9050f2b7aa9a3e8b907d2941b2e59f97b72) dist树 `0865120cc561692baffd0116cf86f2182e7b936e`：在同一次已有Markdown渲染，从实际 fence/code_block token.content 取得本块代码，不再解析、取高亮DOM或拼UI。按实际pre/code对应；计数不配不猜，不复制其它段落、HTML标记、语言标记或围栏。保留解析后代码本身的tab/空格/空行/中文/实体字面值/NBSP/长行/末尾LF，未闭围栏原无末尾LF也不补；Markdown本来CRLF/CR→LF、剥结构缩进/容器前缀，非源档逐字节备份。原公开LoRA文章末尾加6行无依赖标量示例（无旧章键），原文/ID不变，真实提取Python运行输出5.0、6.0。
- 代码块外固定按钮，320/1280窄屏与键盘，长行仍块内横向滚动；手选只读原码，权限拒绝/缺少接口/同步抛错/无可确认Promise皆不误报。章节引用/代码共享单写入通道，已经挂起的写不能取消，新手势不隐式排队；旧结果不得确认新块/跨功能/换路由。独审两次实际发现迟到拒绝鼠标选区增加一枚换行、Ctrl+A全页选区在按钮仍焦点时被手选替换；最终手选UI不扰动已经离开控件的正文选区，先检查非折叠相交Selection，下一次明确操作才选手选原码。320/1280整页631 UTF-16、43 LF前后逐字一样，再激活227字/6 LF代码，未重复写；鼠标拖选也精准一致。原章节键、公式/预算/正文选择仍保留；私笔记、草稿预览、行内码及整篇源码降级无新自动复制入口。无网络、剪贴板读取或部署。
- 两真实Astra（开发/独审ultra）：开发最终真实Chromium定向7/7，4/4负控（旧无入口、DOM丢NBSP、修剪手选末尾、复制错首块）检出；独审22/22、10/10单点变异、原渲染Node10/10，实际公开LoRA入口与隔离边界分别验。证据[开发](docs/assistant-evidence/round26/development/README.md)及[独审](docs/assistant-evidence/round26/independent/README.md)。根中间全量因代码/测试修订和本地rebase可能重写服务文件主动中止，不计成功；最终使用独立Git archive冻结源/测试。
- 根最终独立归档完整 **313/313**（Node56 + Chromium251 + Python6，0失败/跳过/取消），冻结6文件SHA前后一致；两真实旧页及此前真实配额中止、11章节与7代码用例全过，562.6s全量耗时非产品速度。用户Windows复测 `node --test --test-name-pattern="^code copy:|^chapter citations:|^reading chapters:" tests/app.test.browser.cjs`；系统日常剪贴板未触碰，Windows Edge、实体移动设备、读屏器、线上权限未验，远程精确CI待核对。仅协作分支未部署。

## 2027-01-01 · 第二十七轮：公开前检查草稿中的本地引用（#27）

- 纳入所有者 `953b388088fe4b80217fbbce3bb22be7f71bbc66` 及补验 `4933415e7e43c4df6dfe59597307f366de609b56`：#26 Windows Node56/56、Edge159 定向26/26（双宽7代码块、权限受限/迟到/章节交错/私域/进度），未验日用剪贴板、实体设备/读屏。精确[CI 53100200116/job164431276658](https://github.com/despaoy/zhixing-blog/actions/runs/53100200116/job/164431276658)日志56+251+6=313/313，0失败/跳过/取消，两真实旧页、7代码及真实配额中止均通过。
- [Issue #27](https://github.com/despaoy/zhixing-blog/issues/27)：旧真实双宽导入861B科研合成稿、无检查/导航入口；原安全预览仅3个HTTPS（含回环内网），本机/相对/锚点/定义不可从预览判定。原MD/JSON正文一致的能力保持。
- [实现与回归 6925107](https://github.com/despaoy/zhixing-blog/commit/69251070e6b4381d83b5eb2984875805bba98275) dist树 `2938f50562fbf932ad3c9f8ee13223b7710cb358`：仅 #compose 的「检查正文引用」，针对当前编辑框（含未保存），复用锁定本地Markdown-it语法/公式阻断，独立实例只parse，不render、不放宽公开预览链接策略。按实际语法/源码映射识别链接/图片/引用定义及用法（重复未生效定义标明、显式缺定义待核），忽略围栏/行内/缩进代码、公式、纯文本路径及HTML属性。Windows盘符/UNC/file/浏览器会话/回环等明确本地；相对/根路径、页内锚点、内网或未知协议/地址人工核对；普通HTTPS只是写法，无可达/公开权限保证，正规化IPv4与IPv6映射及DNS区分。去重不是按显示标题或地址，同一地址不同处有独立定位。定义位置经原源与token地图核验；不可靠/超限不猜。报告文本节点，无目标可点击链接，不访问网络/本机引用文件，不读额外附件。
- 结果用textarea实际UTF16选区，重复/引用定义分别跳、窄屏真实折行和内部滚动；编辑或访问代次变化旧位置失效。131,072单元/400处等预算、坏编码/不可靠复杂语法明确本次未完成，不宣称零问题，仍可导出。分析器资源缺失时有不可用提示，原编辑、保存、预览、MD导出及已保存JSON备份独立保持；无自动改稿/保存、报告入库或公开目录。不会上传/发布。
- 两真实Astra（开发/独审 ultra）：开发实际Chromium定向5/5、3/3负控，320/1280定位19处源码及定义、5折行点各宽真实内滚可见，缺脚本保存/双导出通过。独审真实 HTTP双宽及file://320三条端到端，双宽各14补充=28、8/8独立负控检出（偷写存储/读合成File/发请求/错同地址/错定义等）。报告15处本地/人工/HTTPS=4/10/1，编辑第一重复地址后复查4/9/2；原始861B含BOM/CRLF逐字节MD下载，未保存845B修订原文导出，已保存JSON仍861B、不含私人记录。383行位置滚动0→5260→10538；实际观察网络/文件API/存储写均0。无系统日常数据、真实Windows Edge或实体移动/读屏、目标可达性证书。证据[开发](docs/assistant-evidence/round27/development/README.md)、[独审](docs/assistant-evidence/round27/independent/README.md)。
- 根初次独立归档全量实际 **Node56/56、Python6/6，Browser226/256**，30失败全部精确为三组冷启动资源表中缺新增 `article-reference-check.js`，不是零流量断言后的新产品网络。保留首轮失败/原SHA与发布证据路径标准化说明。随后[测试-only f795c7e](https://github.com/despaoy/zhixing-blog/commit/f795c7eae05e77203530efb77d403e2a07a6044a) 仅三个严格启动表各增一精确 script 路径，不改请求类型/方法/body/响应、quiet/私域/零新请求/旧负控；产品dist/新增测试SHA完全不变。受影响31/31全部实跑（含原两真实同路径GET触发的检测负控），独审旧表代表0/3→新版3/3、两负控2/2，之中查到实际触发而非声称请求被阻断。两轮实际按测试标题去重为226+31−1=256/256（重合原已过pending负控），合计Node56+Chromium256+Python6 = **318/318分组覆盖，不是一次最终全量单跑**，旧首次实际失败已列清；两真实旧页、此前配额、5新检查用例全过。最终精确远程CI待核对。原Windows复测 `node --test --test-name-pattern="^reference preflight:|^search context:|^search traffic guard:|^topic filter:|^read later:" tests/app.test.browser.cjs`；真实资源可达/Windows Edge/实体手机未验，未部署。仅协作分支。

## 2027-01-01 · 第二十八轮：临时专注阅读（#28）

- 纳入所有者 `cdc05b1248fc946d7115cdad5dfcf825f63aeedc`：#27 Windows Node56/56、Edge定向36/36，精确远程 [CI318/318](https://github.com/despaoy/zhixing-blog/actions/runs/53103179443/job/164440485355) 已核对56+256+6，零失败/跳过。未访问外部链接或实体手机。
- [Issue #28](https://github.com/despaoy/zhixing-blog/issues/28) 原版阅读页已有纸面、目录、章节分享、代码复制，四种明暗/宽度均无专注入口；仅遮壁纸还会让原轮播在后台持久化新选择。[实现及测试 5146266](https://github.com/despaoy/zhixing-blog/commit/51462666682d611f3df506f053a5eba2f04c4f65)，dist tree `f313aa002ec89aae98cd45c9b3688df465f49743`：复用现有 sticky 阅读工具栏的「专注阅读」/「恢复外观」原生按钮，没有章节目录或全文纯文本降级也可切换。绘制层以同主题实色遮住复杂壁纸，纸面/装饰静化，不改正文节点、行宽、文章源、章节定位、历史、外观设置或壁纸 URL；键盘 Enter/Space、320宽工具栏稳定，减少动效时退出不重播动画。状态仅当前阅读挂载有效，离开或刷新、因私人笔记更新重建阅读页时恢复普通。
- 当前标签页轮播临时暂停，退出重新按原间隔计时；进入前在途解码即使在快速退出后成功也不能覆盖原选择，另一标签明确改变的壁纸仍权威（不回写旧值）。不新增运行时资源/脚本/依赖/端点/存储键。四组开关期间同源和外部网络请求均0、localStorage/IDB写入0、合成私库字节不变；私人文章仍没有公开章节分享，草稿编辑器/预览未新增开关。剪贴板权限测试使用替身而非真实系统剪贴板。
- 两真实 Astra/ultra（开发及独审）。开发明暗站内既有壁纸320/1280四组同段落 top 144.11/102.81px 三态不变；8张全视口PNG [截图对照](docs/assistant-evidence/round28/development/README.md)。独审通过10/10，另外真实设置入口上传两类复杂合成壁纸，4组字符 y=210.8125/211.0625 三态相同，目录跳转/返回、公开章节跨页、复制原代码/拒绝手选、返回时晚到通知、同一筛选列表、轮播35秒虚拟时钟/在途竞态/跨标签、短文及完整纯文本降级。4/4故意错误检出，12张无损WebP [三态对照及测量](docs/assistant-evidence/round28/independent/README.md)，初次窄屏圆角10–11个抗锯齿像素差1–2色阶，非正文/布局差异，最终四组比较区0差异，不夸大为任意平台逐像素相同。开发&独审文件见 [证据提交 7f818ea](https://github.com/despaoy/zhixing-blog/commit/7f818ea5cf1b1b5d0ab2713cdf0b46c7e7345554)。
- 根从冻结产品/测试精确归档执行完整 **327/327**（Node59、Chromium262、Python6；0失败/跳过/取消），所有新增6浏览器与3单元、真实旧页、真实配额、网络同路径 GET 反例原样通过；JS语法检查通过，源码冻结SHA复核。全浏览器426.8s含并行测试/编译，不是用户界面时延。证据 [root](docs/assistant-evidence/round28/root/)；Windows Edge 原生、实体手机、真实系统剪贴板/读屏器及远程CI尚待验证。Windows可定向 `node --test --test-name-pattern="^reading appearance:|^reading chapters:|^chapter share:|^code copy:|^wall sync:" tests/app.test.browser.cjs` 并运行 `node --test tests/*.test.cjs`，截图环境变量 `READING_APPEARANCE_SCREENSHOTS` 指向空目录。仅协作分支，不部署。

## 2027-01-01 · 第二十九轮：阅读字号、行距及语义阅读位置（#29）

- 纳入所有者 `222a1c92d36483515735cc14529fbf991868f580`：#28 Windows Node59/59、Edge42/42，真实四组段落位置稳定、无请求/存储写入、人工核看深色截图。精确 CI [327/327](https://github.com/despaoy/zhixing-blog/actions/runs/53106055285/job/164449380648)，59+262+6；未测实体触屏/读屏/系统剪贴板。
- [Issue #29](https://github.com/despaoy/zhixing-blog/issues/29) 原版有目录/专注但无排版控制，目录回跳保存绝对scrollY，字体重排后会落错。产品 [fb4babc](https://github.com/despaoy/zhixing-blog/commit/fb4babc897c923102f192eb4ce169487d555c847) 加「排版」折叠面板：小/标准/大/特大（14/原16/19/22px），紧凑/标准/宽松（段落行高1.55/原1.9/2.25）；恢复默认移除覆盖而非硬编码另一套CSS。正文标题/代码/行距随选择，长公式、代码各子区域可横滚而不撑整页。普通与专注共享、无需额外脚本/依赖/远程资源或存储键，仅当前挂载阅读有效，退出/重载恢复默认。原正文节点不重渲染，不改笔记、草稿、壁纸、历史或分享地址；短文、超过预算全文纯文本亦能调。原生键盘面板可展开/关闭、选择/复位。
- 利用**真实可见字符/已渲染块相对工具栏位置**作瞬态锚点；同位置连续调节复用同一字符，用户主动滚动/宽度变化才重新取样。目录返回存原语义锚点及排版标识，变化后不复播旧scrollY；未变化保留原像素位置和焦点。首候选独审发现首屏尚未吸顶的已可见段落被面板推离，以及320/1280反向Tab到正文链接、正向Tab到代码复制按钮虽获焦但实际被吸顶层遮挡。[边界修订 c87d50d](https://github.com/despaoy/zhixing-blog/commit/c87d50d5d4ca4eeeeff868c6e75513bd128e11c4) 对已可见首屏行保持屏幕位置，正文交互控件被遮时仅对仍获焦目标作一帧校正，未用全局滚动样式。最终 dist tree `47f1730e084fbe37e925cc67e761de48de2a888b`。
- 两真实Astra/ultra。开发最终6/6：320段中同字符 scrollY8471→17814→8471，1280 3574→7019→3574；首屏682.61→682.73（旧791.73已离视口），键盘复制按钮真实命中并字节一致；旧25项中间版回归另列，不与最终全量重复计数。独审13/13、8/8故障注入，4视口主题×2模式48次极值调整、8恢复。首屏682.6→683.0→682.7→682.6均实际命中；320/1280反向Tab链接从y14.84/15.08被遮→176.84/102.08可见，真实长公式/长代码独立横滚、章节、复制/拒绝迟到不夺焦、152,499字符纯文本、未保存校样无新阅读控件。公开与私人阅读开关不增加请求/存储写入；四开发组合0请求/存储访问，原私库、壁纸、源字节及历史未变。11张合成截图及完整证据 [e411896](https://github.com/despaoy/zhixing-blog/commit/e411896ac341b786895f72b6875b22efd2755e74)，[开发](docs/assistant-evidence/round29/development/README.md)、[独审](docs/assistant-evidence/round29/independent/README.md)。
- 根首候选完整测试主动停止（Node59过、Python冒烟中未完成，不计为全套通过），修订冻结后从不可变归档单次完整 **333/333**（Node59、Chromium268、Python6；0失败/跳过/取消）。JS语法检查通过，源SHA前后核验；原真实旧页、配额和严格网络负控保留，6个新排版UI全部运行。浏览器1006.66s为共享云测试整套时长，非交互延迟。Windows建议 `node --test --test-name-pattern="^reading type:|^reading appearance:|^reading chapters:|^chapter share:|^code copy:" tests/app.test.browser.cjs` 与 `node --test tests/*.test.cjs`。实体手机、Windows Edge、真实系统剪贴板/读屏器及本次远程CI尚待验证。仅协作分支、未部署。

## 2027-01-01 · 第三十轮：公开文章选段摘录到私人笔记（#30）

- 纳入所有者 `77dcd2060de1a7d29834644c17507d4e3d0216b8` 与 CI 文档补验 `5e44598cb67b0d61544f52c18e349e781c224af3`（仅反馈文档，根完整测试从独立不可变归档进行；重新衔接后 dist/test SHA完全一致）。#29 Windows Node59/59、Edge38/38、[精确CI333/333](https://github.com/despaoy/zhixing-blog/actions/runs/53110653902/job/164463610737) 59+268+6，已核实，实体/系统剪贴板/读屏未测。
- [Issue #30](https://github.com/despaoy/zhixing-blog/issues/30) 原版可选中文但没有摘录入口，普通写笔记无来源。产品 [914b993](https://github.com/despaoy/zhixing-blog/commit/914b993906291abea26784ea185058999233ee30)：仅公开正文非空同范围原生选区，点「摘录」或Alt+Shift+N才开启新私人编辑访问；可编辑标题/想法，所选内容用普通文本节点原样显示，非插入HTML或解释Markdown。**浏览器实际渲染选中文字**（包括部分中文/跨段间隔/代码Tab，不重建文章原始 Markdown 或 TeX 字节，不拼隐藏注释/工具控件/链接目标）。笔记可选扩展 `excerpt:{v:1,articleId,title,text}`，只在私人笔记范围识别并显示，来源从当前公开目录的稳定ID生成#post链接；失效/未知来源只显示留存原文，无外链，陌生扩展保持原数据可导出。无新启动资源、网络端点、剪贴板、公开搜索内容，URL/history只保原有访问标识与本机随机笔记ID，不含选区/想法。未动草稿、壁纸或稍后阅读储存。
- 保存才由既有IDB/CAS事务新建ID、合并/检查备份体积；新摘录本身算脏稿，不要求填写想法才保存。连续操作不重复提交，取消/排队撤回/跨标签页并发不覆盖原稿；会截断含未保存输入的前进历史时拒绝并提示，已停放后向编辑仅自己的访问恢复，未知历史能力保守。显式取消清除本次内容，Forward不复活；原阅读访问保存瞬态字符位置/排版/专注并恢复（不写私文入history），如果精确返回不可达明确区分已保存/未回到原处，不另开历史分支。缺Web Locks沿原显式确认，拒绝零写，保存留可核对输入，TXT救援含引文/出处/想法、JSON保留完整扩展；第29轮真旧客户端读该笔记时不展示新引文，但实测改想法后原ID/引文字段未丢，新版可见，不推广到任意旧版/外部编辑器。
- 两真实Astra/ultra。开发冻结8/8新注册，320/1280普通/专注四组中文跨段相对栏同字符23.66/24.03/23.50/23.38px前后精确相同，各旧1条+新1、连续提交零额外写、0新增网络/剪贴板；原生光标浏览真实Shift方向键选“域泛化的”及禁Navigation API、真同源上一版编辑/reopen/JSON与TXT通过。独审21/21、7/7故障注入，实际鼠标跨段拖选、键盘、同名两篇按公开ID、跨页并发、锁排队取消、保护前进/后向脏编辑、真代码/MathML字面内容、提交后Forward不新增、延迟拒绝返回且只有1条；320 scroll2795→2795、1280 1569→1569、特大宽松+Back/Forward6207→6207。证据及3张合成截图 [f039b07](https://github.com/despaoy/zhixing-blog/commit/f039b07d6af237685278ee6ca1888b41f868562f)，[开发](docs/assistant-evidence/round30/development/README.md)、[独审](docs/assistant-evidence/round30/independent/README.md)。最终dist tree `2fba0d7abb3947d2a21faa4e379c5a2072270da2` 与冻结ed2c618实际测试逐文件相同，保留用户后续反馈文档。
- 根单次完整 **341/341**（Node59、Chromium276、Python6；0失败/跳过/取消），真实新8/8与旧真实配额/两旧客户端/网络负控等运行；JS语法及冻结SHA一致。共享云完整浏览器1100.69s非产品响应时延。Windows Edge建议 `node --test --test-name-pattern="^reading excerpt:|^reading appearance:|^reading type:|^reading chapters:|^chapter citations:|^code copy:|^parked editor:|^notes transaction:" tests/app.test.browser.cjs` 与原单元 `node --test tests/*.test.cjs`（若全量真旧用例须提供LEGACY_DIST）。实体/系统剪贴板/读屏、Windows本机与远程CI尚待。仅协作分支，不部署。私人笔记本地保存不等于加密或跨设备同步。

## 2027-01-01 · 第三十一轮：按来源回顾私人摘录（#31）

- 纳入所有者 `472d10bc8c82a266bf555c40a6abfc45ac4cabec` 与 CI 补验 `887f39787d53f6101db39b68f7f6a5bdaec14ce0`（仅反馈文档；代码树与原owner相同）。#30 Windows Node59/59、Edge76/76、精确 [CI341/341](https://github.com/despaoy/zhixing-blog/actions/runs/53114139677/job/164474449915) 59+276+6，原8新增测试均实际执行。未验实体/读屏/系统剪贴板。
- [Issue #31](https://github.com/despaoy/zhixing-blog/issues/31) 原版只能逐篇打开私人笔记查看原摘录，没有来源回顾。新 [实现 bfeb35f](https://github.com/despaoy/zhixing-blog/commit/bfeb35fdff504a774ace533b7d1545b11859957a)：仅 #notebook 内「按来源回顾摘录」折叠独立面板，按已存v1稳定articleId分组而不是显示篇名；同名不同ID分别列，同一ID改名合组同时每笔显示摘录时标题。来源缺失/下架/未知版本均只保原文提示，不能凭标题、URL 或笔记ID推断；有效公开目录ID才生成原文链接，标签只含公开路由ID。损坏/陌生扩展仍留原笔记与备份；不能验证任意人为伪造的已知ID是否真出处（没有签名/历史目录证据）。普通笔记及原分类/标签/检索不受分组筛选影响。回顾为只读内存 visit，组/页选择不写链接或存储；仅展开才构组，选择组后每页≤12条，超32Ki字符单条按需展开全文及想法，不截断实际内容。文本节点而非解析陌生引用为Markdown/网络资源，不将私摘录/数量附在公开页面或搜索/链接/网络。
- 首候选独审在第2页展开长摘录、键盘焦点时另一标签新增无关普通笔记，会重建当前行/收起/丢焦。[修订 4460f08](https://github.com/despaoy/zhixing-blog/commit/4460f0801f48ed64a9f16b4babf7ad9cbee3f136) 在同来源页按实际笔记ID保留展开与焦点；更新/删除当前项无可恢复则回来源选择，不漂到相似条目；跨标签数据仍以权威库为准。原文返回恢复正确组/页及原文链接焦点；历史两个相同URL访问各自状态。最终dist tree `3e6fc3ea7f530aef4cd2a6ee2d7002850bb672a8`。
- 两真实Astra/ultra。开发冻结定向14/14（新6+原#30 8），真实 file:// 原需逐页2条→三笔中集中2条、返回焦点正确、0请求/横溢、私库字节原样；合成备份实际下载→空资料恢复重开。独审15/15（14主+1整段公开DOM）及5/5负控；同名两ID/同ID旧标题、真实摘录后下架、未知字段和坏库拒写、两标签重排/删末项不误选、权威IDB与旧副本冲突，25条12/12/1全部可达，长引文57,032B/想法5,872B保全文。2,660B真实备份导入重开逐字节一致，七个公开表面完整HTML/文本/链接空库与含私摘录相同；0额外写/网络，无公开数量。实测另一页加入普通笔记后仍在第2页展开，焦点SUMMARY；删本条回来源选择。截图及证据 [1bd504f](https://github.com/despaoy/zhixing-blog/commit/1bd504fde667831e9982b780d14f581e32d39884)，[开发](docs/assistant-evidence/round31/development/README.md)、[独审](docs/assistant-evidence/round31/independent/README.md)。
- 根中间首候选完整测试在独审焦点缺陷后主动停止（原Node59，Python冒烟中，未计完整成功）；修订后从不可变冻结归档单次完整 **347/347**（Node59、Chromium282、Python6，0失败/跳过/取消），六项新source review和旧真旧页/真实配额/网络守卫原样通过。JS语法及冻结源SHA一致；共享云1150.38s全套时长非网站速度。Windows可定向 `node --test --test-name-pattern="^excerpt review:|^reading excerpt:|^notes transaction:|^legacy note recovery:|^parked editor:" tests/app.test.browser.cjs` + `node --test tests/*.test.cjs`，真实旧用例需LEGACY_DIST。当前Windows Edge/实体/读屏/线上及远程CI待验，未部署，仅协作分支。

### #31 远程 CI 异步路由挂载等待修订

- 纳入所有者 `475126c43ee4600b71d9c6c4942823e011341ad5`：原 b9bcddb Windows Node59/59、Edge定向50/50（真实旧页恢复、320/1280、分组、返回焦点、备份重开、双标签），未测实体手机/读屏/线上。原候选精确 [CI53117827355](https://github.com/despaoy/zhixing-blog/actions/runs/53117827355/job/164486044256) Node59/59、Python6/6、浏览器280/282，两个 320/1280 用例在旧测试62行读到“0 篇笔记”而非“0 篇文章”；失败须保留，不能以本地常规347/347替代。
- [仅测试修订 e62606d](https://github.com/despaoy/zhixing-blog/commit/e62606d2248f8e36b4fdf64e5210cf070a4212c7)：hashchange异步，两个列表复用#search/#count，原点击后未等目标挂载就操作旧搜索框，原循环等任一h2也不能证明目标页已挂载。现用精确hash、目标唯一h2/搜索框语义、显式校验公开初始8条（合成2+内置6）及空公域筛选；用私有词搜索仍必须0篇文章、0卡片、0摘录私有DOM；其他各目标页显式等待、重开/跨页也等对应挂载。原全部断言保留，未放宽、未引入固定等待；生产 dist 28/28文件SHA不变。真实导航过程可暂有旧页DOM直至事件处理，不能声称URL变更瞬间即完成挂载；公开实际挂载后未发现跨域结果/写或传输。
- 开发三次六项定向18/18，精确原版在同真实hashchange延迟夹具下0/2复现CI字面，修订2/2。真实持有IDB事务期间公开articles正常挂载、studio等待占位、私人控件0、释放后完成，原库不变、额外请求0。独立实际导航10/10；原自然2/2（不夸自然复现）、同受控1s延迟原0/2、修订2/2，另修订自然2/2，两种故意隐私泄露各2/2检出（全目录混入与仅搜索时泄露）。公开正确挂载后私有DOM样本0、额外请求/写入0。详细[开发实证](docs/assistant-evidence/round31/retest-development/README.md)、[独立复验](docs/assistant-evidence/round31/retest-independent/README.md)、[原CI失败](docs/assistant-evidence/round31/retest-root/failed-ci.md)。根已重跑Node59/59与Python6/6，完整浏览器另跑中，修订版精确远程CI待确认。Windows原本通过是用户的原版实测，修订测试尚非新Windows执行。
- 保留所有者下一项 [#32](https://github.com/despaoy/zhixing-blog/issues/32)；待本轮验证后继续。仅协作分支，未合并/发布。

## 2027-01-01 · 第三十二轮：同来源摘录导出本地 Markdown（#32）

- 纳入所有者 `a3bb1ed`、`ce269fd`：#31 正式修订 [CI53119233098](https://github.com/despaoy/zhixing-blog/actions/runs/53119233098/job/164490479102) 精确检出5a1dd10，Node59/Chromium282/Python6=347/347、无跳过/取消/失败，6项来源回顾全部通过，原失败320/1280皆过。owner修订Windows Edge6/6，原版Node59/59与Edge50/50另列，不重复计数；未验实体设备和线上。根冗余本地修订版运行到213浏览器通过时因精确远程已全过、腾出共享环境而停止，不算本地全量通过。解除#31阻塞。
- [Issue #32](https://github.com/despaoy/zhixing-blog/issues/32) 与 [产品51c4ff5](https://github.com/despaoy/zhixing-blog/commit/51c4ff5b1b506640f8f96fd809e016a08eea825c)：原真实浏览器13条同源可翻第2页但无导出入口。重用#31按稳定确切来源键分组（缺失/未来版本单条保留，不按标题猜），在私人来源回顾点「导出本组摘录（Markdown）」先只读权威库、显示来源、全部条数及首末样本、转发隐私提示；默认不带私人想法，必须本次明确勾选；固定安全文件名。无论当前分页都完整取全组，不含其他来源、普通笔记、用户自拟标题/摘要/标签/日期、内部ID等元数据。保留当前及摘录时篇名，来源无法核对明确标记，不生成内部链接；引用本身的任意字面仍保留。标题、引文和明确勾选的想法均使用长度大于内容符号串的安全Markdown围栏、UTF8原文字节和换行，链接/HTML不转活跃资源；非法孤立UTF16拒绝无损转换，不篡改原库。
- 点击确认再读取 noteStore 真正只读权威快照，按组精确比较记录ID、次序、来源、引文及保存内容，不依赖广播或当前页DOM；变化则取消旧确认和想法选择、提示重新核对，无关普通笔记更新不污染范围。切换来源、折叠、离页、取消后即使排队IDB读完成也不迟发下载；失败保原笔记，不回退旧库，复用本地Blob下载、异常亦回收URL。下载只称已发起，用户可从下载记录核对。无持久写入、上传/发布，不能代表外部编辑器的安全配置。
- 两真实Astra ultra（开发/独审）。开发实际文件15条跨页（可见3），两宽默认106677B、勾选212572B，逐字节/Markdown解析、真实存储无通知增删改/同数换ID/编辑别页/失败、0写/额外请求；Node62/62，新增18+旧#31六项定向24/24，7/7负控。约33.4MB引文Node边界完整保留、70001符号围栏，非浏览器性能。独审27条12/12/3，默认92480B/55栏、显式想法94011B/82栏，11/11真实浏览器、7/7负控；两tab真实修改、语义身份、原文本身含ID不丢、原生IDB排队取消、异常下载/清理通过，0额外请求/写。见[开发](docs/assistant-evidence/round32/development/README.md)、[独审](docs/assistant-evidence/round32/independent/README.md)及真实320/1280浏览器合成截图。冻结产品app.js cb6c835d、export.js 649c0c96、index 61528cb2、CSS bb26375b，产品不变。
- [精确静态登记0971696](https://github.com/despaoy/zhixing-blog/commit/0971696ab45353008ed5ea371b89f89da262844a) 仅为新增一个本地脚本补4个冷启动白名单和语法命令（同源精确静态资源，方法/body/query/任何交互新请求及隐私守卫未放宽），实际51/51受影响旧网络回归含2个同路径GET负控通过；独审逐字节逆变换原断言不改。根Node62/62与语法实际过。开发首次Python 5/6（#% 导航5000ms超时），根归档第一次5/6（首页 goto 5000ms超时），共享环境有并行构建/浏览器，不能以此断言产品原因或算全量通过；两次原诊断保留、未降低标准。本轮精确远程完整CI及根低负载重试待验。Windows 复测推荐 `node --test --test-name-pattern="^excerpt export |^excerpt review:|^reading excerpt:|^notes transaction:|^legacy note recovery:" tests/app.test.browser.cjs`、全部Node单测（实际62）；固定旧版LEGACY_DIST，核实际下载Markdown。无Windows/实体触屏/读屏/线上本次自行实测；仅协作分支，不部署。

## 2027-01-01 · 第三十三轮：本地草稿保存前的修改对照（#33）

- 纳入所有者 `ccf9b392780b3ecc49884d08303d92cd3823b02a`：#32 Windows Node62/62、Edge两组50/50及54/54、Python6/6（原5秒超时未调整，未复现旧共享环境导航超时）；320/1280末页3条仍导全15，默认106677B/显式想法212572B，两宽哈希一致、零请求/持久写。精确远程 [CI53121205110](https://github.com/despaoy/zhixing-blog/actions/runs/53121205110/job/164496647567) 62+300+6=368/368、全18新增过；根低负载复跑烟测6/6。原重复本地归档在精确远程已全过后手动停止（105浏览器通过，未称本地完整），已保留先前两次timeout诊断。#32解除阻塞，未验实体手机/读屏。
- [Issue #33](https://github.com/despaoy/zhixing-blog/issues/33) / [实现913c321](https://github.com/despaoy/zhixing-blog/commit/913c3213246a8e62a7982069bc468d05b3538a21)：旧浏览器只有当前稿阅读预览，无载入原稿与未保存稿差异。编辑器按钮「对照未保存修改」打开本机只读模态，用原加载的完整基准与当前真正候选比较（标题trim，正文source()同保存；未改正文保持原CRLF，不将仅元数据误算全文）。标题/分类/摘要分别列出；正文源码按行匹配，显示新增、删除、修改及原/现行号和LF/CRLF/CR/无末换行、空/仅空白行，公式/缩进/HTML/链接纯字面，不触发Markdown资源。在重复行可能有多种等价对齐时不声称识别段落移位，差异区的删除/新增按先后配对为修改。每侧每字段至131072 UTF16、正文4096行，去相同首尾后至100万 LCS Uint16 格（矩阵2MB，不是浏览器总量），32条/页；超过界限或非法孤立代理字符明确拒绝、不展示不完整结果。无新存储或发布。
- 比较只读真正IDB/合法pre-migration权威，比较整记录（含未来字段），外页保存/删除、无通知同revision更改也显示旧基准非最新版，不更新载入基准或覆盖；原 CAS 保存仍拒冲突。原输入、反向选区、滚动、焦点、原生Undo、脏历史返回基准与位置保留，取消/失败/关闭/排队读晚回均无写，组合输入/排队保存时不误开。原JSON仅已保存七字段和add-only恢复、Markdown原字节不改；可选模块缺失仍可编辑/导出。真实身份用ID，不按标题猜。
- 独立初测长时间模态仍有既有壁纸自动计时请求/写偏好，按用户零请求边界修订 [5cd250b](https://github.com/despaoy/zhixing-blog/commit/5cd250b2d2b02b3844e6c0051ef84f670924aca6)：比较期间临时暂停auto、使先前在途decode结果失效，不改变持久偏好或正常quiet阅读；退出/Esc/Back/离页后恢复原timer，不承诺撤销已发网络请求。开发默认30s虚拟时钟实测旧0/1→新1/1，独审10s真实墙钟旧资产模态请求+写→新版0，Esc/Back恢复，快速开关迟到decode不写（实测4/4）。
- 二真实Astra ultra。开发最终Node66/66，注册7/7（320/1280中文、共同前120行、重复、2元数据/+2−1改2；空白新稿66项32/32/2，混合行尾、实际另页写/读队列、备份/恢复、计时器），289组合重建及6/6故意错误检出。独审14/14主体（800独立行序/UTF8/LCS重构，16,468→16,518B稿、3元数据/+3−2改3），另1/1脏历史、4/4原生时钟/在途解码（含旧资产负控）、8/8固定性能形状、10/10故障变异；320/1280无横向溢出，反向选区及滚动复原，真实浏览器合成IME和Undo，旧/新两库与所有输入字节。精确999×999异源中位45.6ms、重复62.7ms（9次Linux测算，不是手机/整页延迟），999编辑32页、256列表后代。见[开发](docs/assistant-evidence/round33/development/README.md)、[独审](docs/assistant-evidence/round33/independent/README.md)及合成源码对照截图。新脚本精确登记4处旧启动资源白名单与CI语法，不放宽同源/方法/额外请求，40份旧测试逐字审核。
- 根冻结最终 app模块 SHA：article-compare ae00b8e5、studio 4689a016、wall a08a8668、manga b0cee727、index fd3cbf2f；所有15项功能/注册及说明哈希一致。最终归档语法、Node66/66、Python6/6实跑；全浏览器和精确远程CI运行中，初版64单测后发现壁纸问题停止，不能算初版全量。Windows请在固定 LEGACY_DIST 下跑 `node --test --test-name-pattern="^article compare:|^parked editor:|^article editor:|^editor exit:|^legacy note recovery:" tests/app.test.browser.cjs` 和 `node --test tests/*.test.cjs`。Windows Edge、实体输入法/手机/线上未验，未发布，仅协作分支。

## 2027-01-02 · 第三十四轮：冲突草稿另存独立新稿（#34）

- 纳入所有者 `c3167ae70fdbfeacee6c836c13e70c892a16b339` 的第33轮反馈（仅文档变化）：Windows Node66/66、隔离 Edge67/67；[精确远程379/379](https://github.com/despaoy/zhixing-blog/actions/runs/53123798100/job/164504805877)。上述是上轮结果。
- [Issue #34](https://github.com/despaoy/zhixing-blog/issues/34) 基线在另一页保存或删除后只能拒绝普通保存、导出 Markdown；原对照无独立新稿入口。新 [产品提交](https://github.com/despaoy/zhixing-blog/commit/36eb6b2e7028f846456ab38491071d09e40d935a) 仅为完整差异且已观察原稿陈旧提供明确「确认另存为独立新稿」，冻结四字段、原ID与整条已核对数据（删除为null）。同稿库Web Lock、同一IDB事务比对源数据（含扩展字段），二变拒绝；其他记录保持，生成新编号排除来源及占用ID，16次碰撞失败保留输入。原稿保持当前版本或缺失，独立稿从rev1开始、仅现有七字段；事务完成后回执+打开新稿，草稿箱按本机编号区分同名。对照不是他页最新版，不自动合并，也未新增全历史日志；两个可见核验点之间改回同状态不能查明中间过程。
- [正式注册测试](https://github.com/despaoy/zhixing-blog/commit/b34741781150d9282d21e10ae782d8abaa7c24b0) 8/8 Chromium，节点66/66；独审23/23（14核心+9补充，不叠加注册测试），3/3确定性负控、1个浏览器行为负控；5个额外浏览器负控初始加载/解析失败未计检出。原5秒阈值下320重跑通过、独审真旧页1867137字节1B原生配额中止后原始SHA不变且Markdown可导出，解除后仅新增一篇；自然不安全HTTP无Web Locks时零写。原生put成功到complete间点击返回未假报撤销，真实队列重复确认仅1笔写，Esc/返回取消零写，独立备份恢复3/2篇。320与1280无横溢、同名通过本机编号区分、私人笔记原始字节不变、确认中0网络请求、公开入口无法读取新增ID。开发初次after失败来自测试about:blank访问 localStorage（只修正测试初始化，保留严谨断言）。
- 两位真实 gpt-6.2-astra/ultra；根冻结产品与注册测试归档，JS语法及Node66/66，旧基线Node66/Python6，证据 [开发](docs/assistant-evidence/round34/development/SUMMARY.md)、[独立](docs/assistant-evidence/round34/independent/REVIEW.md)、[根](docs/assistant-evidence/round34/root/baseline.txt)。新提交完整远程CI待验（预计66 Node +315 Chromium +6 Python，不预报通过）。Windows 请固定LEGACY_DIST并跑 `node --test --test-name-pattern="^article fork:|^article compare:|^parked editor:|^article editor:|^editor exit:|^legacy note recovery:" tests/app.test.browser.cjs` 与原单元；未验Windows Edge、实体手机、实体IME、线上。仅协作分支，未部署。

## 2027-01-02 · 第三十五轮：主动保留本机文章版本（#35）

- 纳入所有者 `87c49269b8c9c32d95abe562fe16016deeefa160` 反馈（仅文档）：#34 Windows Node66/66、Edge75/75、[精确CI387/387](https://github.com/despaoy/zhixing-blog/actions/runs/53196081786/job/164732273777)，未验实体/IME/线上。本轮不是重复申报旧测试。
- [Issue #35](https://github.com/despaoy/zhixing-blog/issues/35) 原版 compose/studio 均无版本入口；两页真实 v7→v8 普通保存，重开/七字段备份只保留v8，无法回看旧正文。新增 [产品](https://github.com/despaoy/zhixing-blog/commit/429cb4f40e7e1be3c3eb5027ccbd6eceedc775cc)：「本机版本 · 保留与回看」，显式确认保存**本页编辑框当前四字段**（含未保存内容，标题不trim、未改正文保留原换行/BOM）；附版本ID、源原稿ID/载入修订、新建时间、可选备注200字符，独立懒创建IDB、共享文章Web Lock及原事务，原稿与其他库不改。未曾保存的来源为空；按时间倒序、日期/备注/标题/编号检索、同名按稳定ID区别，原稿删除可从草稿箱全部版本回看。每份/整库显示 UTF-8 JSON 字节（整库32MiB，与已保存草稿备份限额分开；真实磁盘另计），拒绝超过或异常数据，不淘汰、覆盖、合并或静默清理。**原七字段JSON不包含版本库/备注/时间**，可直接下载所选版本正文Markdown，或明确恢复独立稿后随现有 JSON 导出；暂无单独历史整库导出或删除版本，清站点数据仍会丢失。不是永久备份。
- 回看以选择的完整记录与当前编辑框对照（不是另一页最新正文），复用原有有界差异呈现，超过算法预算仍逐字段分段读取完整原文（8192 UTF-16，避开代理对/CRLF）；恢复时锁内复核完整所选记录，新ID避开来源、当前编辑及所有占用号，原稿不复活，直接给新增草稿链接但不切换或替换当前输入、原版本保留。初版独审实际发现快速离开再返回时排队恢复未退队：2→3稿。 [修订](https://github.com/despaoy/zhixing-blog/commit/8edd11caa8023e58825bd017f1269a3f8f6a915b) 首次导航即撤回排队操作，含支持/缺少Navigation API 两种，修后2→2、队列1→0；不改变#34逻辑、豁免本机下载。保留取消、队列重复、已有版本不变、无锁/空间不可用保护。无远程依赖或上传；真实公开页不读取版本库。
- [正式测试](https://github.com/despaoy/zhixing-blog/commit/6749311b26c5a3509fd807cb39eaafabe1612161) 开发 Astra/ultra 9/9新浏览器、13/13相关旧入口/严格网络控制回归；初次2个测试错误是违反旧脏稿备份阻止下载，修正为确认保护并另开草稿箱，不放宽。整库恰好33,554,432字节成功，再添拒绝，IDB实际配额中止。独审 Astra/ultra 13组/27观察全通过、5/5变异在预期断言失败；1B冷启动配额真实 QuotaExceededError 分别阻止捕获/恢复、两库字节不变、解除后恢复只新增一稿且保留当前输入；33,554,420字节近上限拒绝不清理；两个真实旧客户端不影响版本。首次暖缓存未中止/路由未等组件挂载的夹具观测保留，不报通过；冷档/正确挂载复测通过。独审资料 [A/B](docs/assistant-evidence/round35/independent/rapid-before-after.json)、[开发](docs/assistant-evidence/round35/development/README.md)、[独立](docs/assistant-evidence/round35/independent/README.md)。
- 根冻结 dist tree `9fd47e9951576a45cf04691ff715b2e6cc1bdae4`，语法、Node66/66、Python冒烟6/6通过；完整新远程CI待验（预计66+324+6，不提前宣称通过）。Windows请固定 LEGACY_DIST, `node --test --test-name-pattern="^article versions:|^article fork:|^article compare:|^parked editor:|^article editor:|^editor exit:|^legacy note recovery:" tests/app.test.browser.cjs` 及原单元；未验Windows/实体设备/读屏/真实IME/线上。仅协作分支，未部署。

## 2027-01-02 · 第三十六轮：独立历史版本备份（#36）

- 纳入所有者 `e48aa84dfb7afec7482ff40cbaa9458f790c4267`：#35 Windows Node66/66、隔离Edge84/84，其中版本9/9；[精确远程396/396](https://github.com/despaoy/zhixing-blog/actions/runs/53260275189/job/164937498941)。未验实体设备/IME/读屏。以上为上轮验收。
- [Issue #36](https://github.com/despaoy/zhixing-blog/issues/36)：基线实测一篇手动快照，旧七字段草稿备份在空配置仅恢复一篇稿、零历史。[产品](https://github.com/despaoy/zhixing-blog/commit/e7be74ee5fc67218e3881cf83044459ffecd63ee) 在现有本机版本模态新增历史备份，预览不受查询/来源筛选的全库份数和准确文件字节数，明确明文、全文、备注/时间/版本及来源编号/修订的隐私范围。专用 `zx.articlelog.v1` JSON，不含当前草稿、未保留输入、私人笔记或壁纸，不上传。旧七字段备份保持不变。导入严格UTF-8、字段/类型/日期/源修订对、重复JSON键及版本ID验证，完全相同按值跳过（对象键顺序无关），同ID不同内容整批拒绝；不猜标题或同来源编号身份，不复活原稿。只有明确从历史恢复才创建独立rev1草稿，排除所有现存和已记录来源编号。内部与备份紧凑封套均23字节，旧版已满33,554,432字节可原样往返；单文件/合并库各限32MiB，真实浏览器配额另计，不清理旧记录。
- 仍用原独立版本IDB与文章Web Lock；事务内复核当前全库、预览新增授权，原重复记录消失/同号冲突或超过限额均无写，其他页新增不覆盖，已变完全重复不重写。取消/快速离开后再返回/迟到文件读取不复活；导出发现预览后变化需重新预览。保留真正事务回执和失败重试。公开文章列表不打开历史或文章草稿库；既有私人笔记异步健康检查仍有，不能声称所有公开页对全部本地存储零读。无自动发布/运行时新依赖。
- 两真实Astra ultra。开发 [正式测试](https://github.com/despaoy/zhixing-blog/commit/f9954de0b1ec98d7aa82dd80443facd67e50419d) 20/20（7新增、9原版本、4相邻旧）；[测试专用收尾](https://github.com/despaoy/zhixing-blog/commit/bf537cdd55c4d585e2ae6df8beb4da920d4b9c1b) 修正先关闭持久浏览器再清理临时资料目录，两受影响场景2/2复跑。两种独立持久浏览器资料、重启、原稿删除后仍恢复新稿、同名异源及有意ID冲突、无覆盖。首次暖缓存配额未诱发中止并真的提交，不报通过；冷重开1字节配额真实IDB QuotaExceededError，旧数据逐字节不变，解除后重试正常。精确33,554,432字节导出再导入，文件和合并库+1字节分别拒绝。
- 独审320px筛选1份仍导出全部34份、7,317B/SHA44fb7860…，无新请求、持久写或草稿/笔记读；新资料预览取消库不存在，导入重启后恢复已删除的原稿为独立新稿，旧#35客户端可读并再追加（34→35）。8种同ID字段冲突、27损坏/异类文件，完全重复零写；并发/回退/迟到文件/过期导出验证。原32MiB库精确导回SHAa2e26727…，队列合并超1字节保留旧33,554,229B。冷启动实际导入1,398,534B原生配额中止，旧301B/sha ba579e72…不变，解除后1→3。8/8负控捕捉；未验Windows Edge/实体设备。证据：[开发](docs/assistant-evidence/round36/development/README.md)、[独审](docs/assistant-evidence/round36/independent/README.md)。
- 根冻结产品同一SHA，Node66/66、Python6/6、JS语法；远程完整CI待跑（预计66＋331＋6＝403，不预报通过）。Windows请固定LEGACY_DIST并跑 `node --test --test-name-pattern="^history backup:|^article versions:|^article backup:|^article fork:|^parked editor:|^article editor:|^editor exit:|^legacy note recovery:" tests/app.test.browser.cjs` 与Node单测。未验原生Windows、实体设备、输入法、读屏或线上，未部署；仅协作分支。

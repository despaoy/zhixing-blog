# #32 来源摘录本地 Markdown · 开发验证

**版本/范围。** 最初复现的协作分支基线为 `5a1dd1082c11fec0c8ebde72655b5810b4032c32`，其树为 `de0a0537f8c2b1bbc559c1b6647ed68c384ae356`。后续交付叠在所有者补充的反馈提交 `a3bb1ed` 之上，不用旧快照替换反馈文件。本目录只记录开发复现与验证；独立验收和整站结果分开报告。全部笔记、文章来源及“私人想法”均是一次性的合成夹具。Linux、Node v24.24.0、Playwright 及 Chromium headless shell 151.0.7922.34，环回 HTTP 或内存测试；未接触实际浏览器资料，不是 Windows Edge、实体手机、读屏器或线上验收。

## 原因及实现

父版中 13 条同源摘录确实能按 12+1 浏览，但回顾区没有面向当前来源的导出或隐私选择。见 `parent-probe.cjs` 及 `parent-probe.log`。不能用全库 JSON（包括普通笔记和私人字段），也不能取当前 12 条 DOM（其他页及未展开的长条目会丢失）。

- 复用 #31 的已存来源键、条目顺序及不完整/未知来源的单条隔离逻辑。每次打开、确认皆用已有 `noteStore.read()` 读取。IDB 可用时以其事务记录为准；尚未迁移才读取旧数组。出错不改用缓存或可读的旧副本来核发下载。没有新后端、运行依赖、存储键、写锁、迁移、编辑、发布或网络查询。
- 预览说明选中的文章、全组条数、涵盖所有页、首末引文短样本；选择想法后改变隐私说明。每次重新打开均默认关闭。下载的当前篇名（如能核对）、摘录时篇名、原引文及可选的私人正文均为明确的字段白名单。固定文件名 `知行札记-来源摘录.md`。不序列化内部 URL、来源/笔记键、用户给笔记拟的标题、日期、摘要或标签；引文里本来就写到的网址/文字不会被删。
- 每个字段各用不会被该字串闭合的无语言 Markdown 围栏；结构的换行在字段以外，正文中的换行不改写。文件是有效 UTF-8；如果应输出的字段包含孤立 UTF-16 代理单元则拒绝，不会静默替换。未经选择的私人正文不进入编码过程。
- 确认的时间边界是最后一次权威只读操作的观察值。按选中来源比较有序记录身份、引文、摘时篇名、当前文章名、想法和回顾所示的笔记名/日期。数据不是按引用地址比较。与其他普通笔记无关的变化不会中断。读后同步比较和生成文件；不声称能阻止未来的另一笔写入。异步操作有访问实例/来源/票据边界；取消、换组、折叠、离开或 pagehide 后不能迟发下载。浏览器发起下载不代表用户已把文件成功落盘。

## 如何复跑

在仓库根目录执行（Playwright 仅为开发用；非默认 Chromium 时设置 CHROMIUM_PATH；完整旧版回归另需按仓库 README 指定 LEGACY_DIST）：

```sh
node --check dist/app.js
node --check dist/excerpt-export.js
node --test tests/*.test.cjs
node --test --test-name-pattern='^excerpt export|^excerpt review' tests/app.test.browser.cjs
python docs/assistant-evidence/round32/development/mutations.py
node docs/assistant-evidence/round32/development/size-probe.cjs
node docs/assistant-evidence/round32/development/capture-scope.cjs
sha256sum -c docs/assistant-evidence/round32/development/freeze.sha256
```

`parent-probe.cjs [父版dist目录]` 检查缺少导出入口，只能用于未经修复的父版。旧版文件可在检出精确父提交的单独目录取得。

## 覆盖与数据

- `node-test.log`：Node 单测全套，含 3 条本轮新增。检查独立的 Markdown 解析结果（开启 HTML 和 linkify 仍不生成活动资源）、精确换行、巨大双围栏、非法字符串拒绝及作用域比较。
- `chromium-targeted.log`：已注册的 #32 新 18 项及 #31 来源回顾原 6 项。320 像素为真实规范 IDB + 不同的残留旧数组，1280 像素为未迁移旧数组。源 A 15 条混有同名源 B 和普通笔记；从第 2 页（可见 3 条，最后 1 条长摘录未展开）导出全 15 条。下载事件给出的磁盘字节经逐字段核对，包含长引文、前后空白、Unicode、CR/CRLF/末尾换行、代码围栏、链接和字面 HTML；生成文件再用允许 HTML 的 Markdown 解析器独立计数和核对。两宽度每次默认/含想法各一次；操作期间本页新资源请求 0，存储写操作 0，原串、历史和 URL 不变。
- 两宽度默认下载均为 **106,677** 字节，SHA-256 `f7319c84ca443e0b65ddba00215377118ee6a047a3567f426749fb0ceab7ba9d`；显式包含想法均为 **212,572** 字节，SHA-256 `d77a61a2f121add44c51775c5a79a1f1d5acd585f542108be4e3457c789b6259`。夹具不同的其他运行不应期待相同摘要。
- 另一实际同源标签页 **无通知** 提交增、删、不可见页正文、同数量换 ID、篇名、想法、挪到同名源等修改；陈旧确认均无下载，哪个来源变了就重新核对哪个；无关普通笔记变化仍可成功。另有实际 BC 变更、不可核对/不完整/未来版本隔离。真实 IDB 写事务只占队不改数据，验证在确认读排队时取消、换组、折叠、离开或模拟 pagehide 的迟到结果不产生下载。IDB 读故障和合成 Blob 锚点点击故障只注入相应边界，不声称磁盘/系统实际故障；原库未改，已创建的 Blob URL 仍得到释放。
- `mutations.*`：7 个独立副本负对照。分别故意强行导出想法、输出来源键、改用固定围栏、只取 12 条、确认绕过权威、忽略等数替换的记录身份、按标题合并；均由指定断言捕获，不是把启动失败算成通过。
- `size-probe.*`：单独的 Node 格式化压力例，33,424,449 字节的单条引文在输出中原样连续出现一次，选择长度 70,001 的安全围栏。不是浏览器容量、性能或 IDB 配额证明。
- `confirm-320.png` / `confirm-1280.png` 及 `capture.log` 是同组第 2 页打开后的局部截图；前者默认排除、后者显式包含私人想法。截图不需要任何线上资源。

## 静态启动资源清单补登记

首页现在在加载阶段需同源脚本 `excerpt-export.js`，不是在使用导出操作时新增网络访问。本轮的四个原有启动资源清单各插入**这一个精确文件名**；保留原有的同源/按入口精确 URL、GET、无 body、资源类别/成功响应和启动结束后零流量等各自的约束，没有新增前缀、通配符、额外域名或对下载阶段的网络豁免。旧脚本目录、固定旧版测试和网络负控均未改动。`boot-inventory.cjs` 将四个清单分别与实际 HTML 中 **13 个**脚本逐个、有序核对，并枚举使用这些检查的测试，包括复用阅读页初始化的字号和选段套件。

`registered-boot.sha256` 固定相对首个产品提交的六份清单/注册文档更新。CI 只多一条 `node --check dist/excerpt-export.js`；README 同步实际文件用途和检查命令。`behavior-freeze.sha256` 保留首次功能定向验收时的摘要；`freeze.sha256` 是含之后 README、CI 与旧测试精确登记的交付清单。产品四个文件、三个新回归/总入口的摘要没有变化。

独立复跑方式：

```sh
node docs/assistant-evidence/round32/development/boot-inventory.cjs
node --test --test-name-pattern='^(reading appearance:|search context:|search traffic guard:|topic filter:|read later:)' tests/app.test.browser.cjs
node --test --test-name-pattern='^(reading type:|reading excerpt:)' tests/app.test.browser.cjs
python -B tests/browser_smoke.py
```

两组浏览器验收总计 **37 + 14 = 51 项**；对应 `chromium-boot-guards.log`、`chromium-inherited-guards.log`。原“在输入时偷偷向同一壁纸 URL 发 GET”两个负控仍对已完成/未完成的真实壁纸请求分别执行，并要求观察器报出那一个额外的 GET。Python smoke 单独记 `python-smoke.log`。

开发机首次 Python smoke 完整跑了 6 项，5 项通过；原有畸形锚点测试的 `#%` 子例在 `Page.goto` 等待页面 `load` 时超过测试原定 **5,000 ms**，不是一次通过的 6/6。结果仅证明此次运行超时；当时多任务共享机器资源，不能仅凭这一点断言超时的根因。在开发回合未放宽阈值或重复并发运行来覆盖首败；整站串行复核请看根验收证据。对外日志只归一化执行机目录前缀；原始失败输出 SHA-256 为 `0394fd5ca9f101af3a099b4cf71238cd44cc3ec74b673f4ad37bbf5541630207`。

开发验证封版：Node **62/62**；摘录功能与原来源回顾 Chromium **24/24**（18 新增 + 6 原用例）；四份静态清单及复用者 **51/51**（37 + 14）。上述测试均 0 跳过、0 取消。开发负对照 **7/7** 检出。首次 Python smoke **5/6**，详见上段；此处不将根机构建/发布/其他平台复测计入。

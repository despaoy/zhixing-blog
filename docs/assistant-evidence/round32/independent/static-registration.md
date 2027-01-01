# #32 静态资源登记独审（原有网络回归用例）

新增的固定本地脚本在 `dist/index.html` 中确实只有一条 `<script src="excerpt-export.js"></script>`；去掉此条后索引与功能提交前完全相同。应计入每次完整文档初始化的一次固定脚本加载，非路由切换或用户导出触发的额外请求。原回归的旧完整静态清单若不登记该资源，会把这个正常的初始化脚本请求当作非法请求。

已运行 `node static-registration.cjs` 做逐字节逆变换检查：与冻结功能提交 c46b854c7306fae8c1fa20a674098dcf7b11ca2b、其父 39fab0c 对比，四个旧文件各只添加一次字符串 `'excerpt-export',`（完整路径为 excerpt-export.js），删除新字符串后其余字节和所有断言均与原文件相同。无新增正则通配、跨域允许、方法豁免、请求数阈值、延迟等待或广泛放行。

| 旧回归 | 保持原样的边界 |
|---|---|
| reading-appearance（含 reading-type、reading-excerpts 共用 fixture） | 固定路径、同源、无查询、GET、无请求体；响应成功；其原有两段外观切换零额外请求以及存储、错误检查均不变。 |
| search-context | 精确路径 + script 类型，同源、无查询、GET、无请求体；成功真实响应；记录初始游标，搜索/交互阶段外网和新增请求均为零。 |
| topic-filter | 固定完整 URL + script 类型，HTTP 同源 / file 本地固定文件入口；GET、无请求体、无查询、不含任何私有字串；交互游标后零请求。 |
| read-later | 固定完整 URL + script 类型、同源 / 固定 file 入口；GET、无请求体和实际响应检查；每次实际页面负载前后游标严格核对，互动阶段零请求。 |

读取全体历史测试文件，完整旧 JS 脚本清单仅以上四处。未修改历史升级客户端的固定哈希清单。原计数断言未改；原壁纸回归中的冷启动请求总数属于诊断项（真实请求中会多见每页一个固定脚本），不是硬编码预期。没有将任何新增业务请求解释为初始化。

Workflow 只添加 `node --check dist/excerpt-export.js`；README 仅添加相应文件说明、语法检查命令。全部 29 个 dist 文件与已冻功能提交逐字节一致，上一轮记录的全部 JS/index/CSS 摘要完全一致。独审的 11 项实际浏览器检查、7 种变异检查仍指向相同产品代码；未重复执行它们来虚增计数。

结果见 static-registration.json（含被核对的测试、workflow、README、成品 SHA）。此次是独立静态严格审查及新脚本实际 Node 语法检查，不另声明 Windows 或远程 CI 成功。

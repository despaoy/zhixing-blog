# #35 独立复验方法

仅用虚构文章/备注和临时浏览器资料。测试对象是实际静态站界面；原始已提交记录另通过 IDB read-only 事务核对，不调用产品的读取函数证明写入正确。仅 Linux / Chromium，不代表 Windows、实体手机、读屏、系统输入法或线上环境。

- 原始 owner：`87c49269b8c9c32d95abe562fe16016deeefa160`，Git tree `fe94e8ca32cfd848cdbd9de8c8175f8243b20e05`。
- 第一次产品冻结：`b0962daf3816b3cfcb4464741a34c49283cb2b5c`，双导航快速离开再回同址后仍会提交一笔排队恢复，故未验收此版。first-freeze-rapid.log 前两行保留实测摘要。
- 修订产品：`787792f9df3e20086b76b50e746db97b7c1b09eb`，tree `8d23e9ce8e430202b33a3bfb19d79541f8eb6716`。分别 `git archive` 到独立目录，未在开发树运行变异或修改代码。
- 引擎：Chrome for Testing headless shell 151.0.7922.34（Linux）。本机回环 HTTP、生成临时浏览器资料；旧客户端是 ad9e878 的原始 dist 和另一个 owner 客户端，而非伪造 JS 接口。1 字节配额使用 DevTools 原生配额覆盖（模拟低空间，非物理盘占满）。受控 IDB 替换模拟无删除 UI 的外部原稿删除、损坏、近上限库及审批期间的变化。
- 公开页面检查针对真实挂载的首页/目录/归档、关键词搜索、版本库 IDB open 和请求；非对所有扩展、浏览器插件、整机的隐私安全承诺。
- 故障复现/变异脚本只修改新建的副本。它不是用户站点的附加脚本或测试依赖。

复现（需 Node、Playwright 及本地可运行 Chromium）：

1. 将 owner tree 和修订 tree 分别 git archive 至两个独立目录；将 `ad9e87889af92df8cd8299418b0446e15c789783:dist` 提取至第三个目录。
2. 设置 `REVIEW_BASE`（owner tree 根目录）、`LEGACY_DIST`（ad9e878 的 dist 目录）及 `CHROMIUM_PATH`（Chromium 绝对路径）；令 Node 可以解析 playwright。
3. `node scripts/baseline.cjs "$REVIEW_BASE"` 复现旧行为。对修订运行 `node scripts/candidate.cjs "$CANDIDATE" <mode>`，各自运行 story、meta、stale、rapid、rapidLegacy、failures、coldQuota、corrupt、cap、legacy、lifecycle、isolation、probes。每个模式在独立的合成环境启动，按实际提交后的记录确认。
4. `node scripts/negative.cjs "$CANDIDATE" "$OUT/negative"` 在修订树外生成五个单一变异，用相同正向探针分别验证对应断言确实失败。正式结果按组件/行为报告，测试输出分项不与注册 CI 数相加。

两条夹具初次观测保存在 exploratory/：warm 配额覆盖没有得到预期 abort，不能据此证明低空间保护；正式 coldQuota 关闭并重新启动同一合成持久 profile，直接记录两类真实事务的中止。lifecycle 首次只等 URL，不等目标编辑器挂载，误把随导航短暂保留的旧表单作新稿；正式版等界面显示目标草稿编号，返回时等新建编辑标题再核验。

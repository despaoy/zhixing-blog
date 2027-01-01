# #21 独立验收：本机稍后阅读

范围：在只读回环静态服务器 + Chromium 的实际页面入口跑验收。基线从 `git archive 5a5f80ef91e60c2487844ee84350556e8b5b00a2 dist` 单独展开（tree `01c45ef20e7c82f5c4fa33bfe25f16288056def6`）；最终候选另复制到冻结目录，不在产品文件上打测试补丁。Chromium headless-shell 151.0.7922.34、Playwright 1.62.1，视口 320×768 与 1280×768。测试响应仅把公开示例数组换成合成记录，其余页面逻辑和资源照原样提供。私人及草稿使用空白浏览器上下文里的合成旧格式数据，含需逐字保留的扩展字段；未连接用户资料、账号、外网服务或部署。

## 结论与发现

- 基线两种宽度都实测没有文章收藏操作；两篇同标题的记录是不同链接。首次候选 `662031f4…` 的 14 个常规场景全过，却在新增的长书架测试中失败：30 条收藏，以键盘打开最后一条、取消后返回，焦点在标题，屏幕却仍停在底部。其标题 top 分别为 −6787、−2971px（详 `review-deep-initial.log`）。这不是静态推测。
- 最终 `4232bdd4…` 在两个宽度都把焦点还给相邻第 29 篇；其 top 分别为 421、409px（可视高度 768px）。最后一篇也取消、书架完全为空时仍有可用焦点。冻结产品三文件哈希见 `review-frozen.sha256`。
- 最终 10 组 × 2 个宽度实测，详 `review-candidate.log`。8 个一次一个修改的负控均在临时副本中被同一套验收检出，见 `review-negative-final.log`。没有遗留的已复现阻塞。

## 覆盖与边界

| 项目 | 实际验证 |
|---|---|
| 身份、范围、隐私 | 两篇同名公开文章异 ID，从列表和阅读页分别操作，核对按钮、书架实际链接、重载后的状态。确定私人笔记列表/阅读、草稿箱/编辑页没有收藏功能，注入私人笔记/草稿 ID 的合成旧收藏值不会用两库解析、显示 ID 或提供链接。被动访问这些页面不创建收藏，也不写访问历史。 |
| 存储与失败 | 收藏的唯一新增键是 `zx-read-later-v1`，实际值只含所选 ID 的 JSON 数组，无标题、时间、摘要、访问顺序日志或设备身份。删除最后一个时可不保留键。所有旧笔记、未发布文章、壁纸设置和哨兵键逐字节比较。捕捉到与基线完全相同的一次同值主题初始化；**不宣称全站从不写本地存储**。`getItem/setItem/removeItem` 失败、原文非 JSON、整个 Window.localStorage getter 在加载后被拒、没有 Web Locks 分别实测；失败不替换原文，也不冒充保存，正常权限下重新进入可读。 |
| 并发 | 两个真实标签页、同一 origin，先由另一项任务持有原生 Web Lock，触发两页受信任点击后解锁。不同 ID 同时加、不同 ID 一删一加、两页同时加同 ID、同时删同 ID；断言最终保存内容和两页按钮状态而非仅统计行数。另一页搜索焦点和输入不丢、书架自动反映删除。 |
| 下架 | 先通过按钮收藏 A/B，更新仅供测试的公开目录使 B 不再存在并重载；只显示 A，存储仍保留两项，显式清理后才移除 B。未访问未知/私人 ID 的阅读页，且不输出它们的内容。 |
| 上下文、可达性 | 真实 Tab → Enter / Space，不用 DOM click 代替键盘；验证可见焦点、无 link/button 嵌套、无横向溢出。分类 × 标签 × 关键词交集正确；从第二篇同名文章返回，精确恢复原链接、三项筛选与状态。区分从书架打开再返回和回到原来的已筛选文章目录。 |
| 网络边界 | 在**第一次导航之前**监听请求，关闭自动壁纸；只允许该回环 origin。每次加载/刷新核验完整 14 资源集合的原始同源 GET、无请求体/查询参数、正常响应、加载结束；等实际 CSS 壁纸及 ResourceTiming 完成后分段。打开目录、筛选、书签、编辑页、两标签页与文内导航无新增请求；后续冷启动另计，不赦免继续请求已知资源。特意插回 `fetch("manga.css")` 的负控会失败。 |

限制：仅这套 Chromium 的合成 profile 和本机 HTTP 路径。两标签页是共享同一 origin 的真实 browser pages，没有跨来源同步承诺。未测试真实设备、用户浏览器、Safari/Firefox、屏幕阅读器、浏览器插件、`file://` 差异、甚至在脚本加载前完全禁用所有浏览器存储的系统级情形；“整体存储拒绝”测试发生在静态页面启动后，“旧数据”指合成夹具。“零请求”只指已完成静态启动后被覆盖的交互，并非全站离线或浏览器从无磁盘写入。这是独立专项检验，不代替全量 CI/发布验收。

## 复跑

在仓库根目录，Node 可解析 Playwright，`CHROMIUM_BIN` 指向兼容的 Chromium 可执行文件：

```sh
OUT=docs/assistant-evidence/round21
BASE=$(mktemp -d)
git archive 5a5f80ef91e60c2487844ee84350556e8b5b00a2 dist | tar -xf - -C "$BASE"
node "$OUT/review-acceptance.cjs" "$BASE/dist" baseline
sha256sum -c "$OUT/review-frozen.sha256"
node "$OUT/review-acceptance.cjs" dist candidate
node "$OUT/review-controls.cjs" dist
```

`review-acceptance.cjs dist candidate long-return 320` 单独复验关键回归；其他组名见候选 JSONL。负控分别检查：被动跟踪、按标题合并、持锁但使用旧快照、混入私人库、交互重新请求合法静态资源、书架返回链接错误、损坏值当空集合、删除深书架焦点修正。临时副本与 profile 用完关闭；未修改产品、开发方测试、交接文件；未直接提交或推送。

### 全量旧用例失败的再审（冻结 4232bdd4）

主代理全量测试中旧用例 “journal list, keyboard focus and article history at 320/1280” 报错。独立从同一基线归档完整原 tests：旧 tests + 原 dist 2/2；旧 tests + 冻结候选 dist 0/2，唯一失败都在原 `tests/app.test.browser.cjs:626`，首 Tab 后的活动元素 `href` 是 null 而原断言为 `#post/entry-13`。两者见 `review-old-tab-baseline.log` 与 `review-old-tab-candidate.log`。

在独立临时副本仅强化旧断言所需的新增停靠点，其他原有断言（包括原下一卡链接断言）保留。原列表 scrollY 恢复值在 320/1280 为 3618/1891，在阅读页历史前进均恢复 640；显式返回仍为 `#post/entry-12`，搜索值仍为“观测簿”。第一次 Tab 确实是这个文章链接的同级按钮 data-later=entry-12，aria-pressed=false、focus-visible 且在视口，滚动位置不变；第二次 Tab 才是 `#post/entry-13`，同样可见焦点。结果 2/2（`review-old-tab-probe.log`）。这是新增可访问操作改变旧 Tab 顺序的预期行为，而非滚动、列表历史、筛选或焦点恢复回归。

复验时先用同一 commit 的 `git archive … tests` 解包到上节的 $BASE，再在仓库根执行：

```sh
CHROMIUM_PATH="$CHROMIUM_BIN" node --test --test-name-pattern 'journal list, keyboard focus and article history' "$BASE/tests/app.test.browser.cjs"
CHROMIUM_PATH="$CHROMIUM_BIN" node "$OUT/review-old-tab-probe.cjs" "$BASE/tests" dist
```

原样旧用例对冻结候选的失败可复现：另复制该归档 tests 与当前 dist 到具有 Playwright 模块解析能力的独立目录，再执行相同 name-pattern。这些追加探针只评审功能变化，未直接改开发用例。原用例使用其现成的壁纸设置；该追加探针没有新的网络断言。先前专项网络断言及关闭自动壁纸的验收不变。

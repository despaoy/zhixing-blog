# #19 冷启动隐私断言 · 独立评审

**结论：确认是监测边界问题，不建议改博客产品代码。** 在两种宽度，真实壁纸可以在搜索框可见之后继续加载，不需要发生任何搜索。旧测试在“搜索框可见”处才挂请求监听，不能据此把之后的请求归因于输入。此处验证的是可重复的因果机制，不是对用户 Windows Edge 那 8 次请求的原始调用栈取证。

**对象与范围。** 基线是反馈提交 `6867a360f641d9ffddb8230eb686acd3635c4357`（树 `f48484fbf381da9191280a8f163de1ff687b353a`）独立导出的 dist、tests。与候选比较，26 个产品文件逐字节不变，变动只有两份测试文件。[snapshot.json](snapshot.json) 给出覆盖 49 个 dist/tests 文件的指纹与两个变更文件的 Git blob / SHA-256。环境是 Linux x64、Node 24.24.0、Playwright 1.62.1、Chromium headless shell 151.0.7922.34；没有测试用户的本机 Edge。合成内容、一次性新配置及环回连接，不含真实笔记。

| 试验 | 两阶段边界能否区分？ |
|---|---|
| 未改归档、自然运行 | 原定向命令一次 3/3；此环境并非自然每次失败。[日志](legacy-natural.log) |
| 真实 HTTP 响应未结束；无输入 | 在 320、1280 均只送出原壁纸前 16 字节；搜索框已经可见，开始 1 / 完成 0、壁纸状态空。送完原字节后完成 1、状态变成“当前壁纸：漫画手账”，输入仍为 0。[逐阶段记录](response-hold.json) |
| 晚发起；同一调度控制比较基线和候选 | 避免 CSS 预先取到图片；保留、延迟并最终转发原应用的第一次 `img.src` 赋值（无人工发起第二个请求）。记录栈为 `wall.js:537 → selectWall:325 → decodeImage:226`；搜索框可见，输入 0，随后出现同源 `GET /wallpapers/manga.webp`，无查询、无正文。基线两宽度均**只在原断言第 72 行**失败，候选两宽度完整场景均通过。[旧断言](legacy-fail.log) · [320](old-320.json) / [1280](old-1280.json) · [同一门控的新用例](fixed-same-gate.log) |
| 候选、自然冷启动 | 连续 5 个独立 Node / 浏览器进程，原样执行用户的 `^search context:` 命令。两个视口共 10/10，Unicode 5/5，总计 15/15。[1](cold-1.log) · [2](cold-2.log) · [3](cold-3.log) · [4](cold-4.log) · [5](cold-5.log) |
| 候选自身的壁纸/隐私对照 | 默认壁纸仍阻塞时真正输入私人搜索并命中、搜索框可见后才发起已保存壁纸、额外同路径 GET 在初始化完成与仍在加载两态分别触发真断言，共 4/4。[日志](traffic-guards.log) |

**独立负控。** 分别在已完成初始化的 320px 完整交互、初始壁纸仍阻塞的 320px 真实输入场景各跑五个隔离子进程；均在第一次真正的私人笔记输入事件中产生一个额外请求，不修改被测请求监听器或断言。十个子进程都应退出 1，且红在真实 `assertQuiet`，不是等待超时或页面异常。其他源也用环回地址，生产请求拦截仍生效。日志同时给出独审浏览器记录、真实断言和非空实际值：

- [同源同路径，GET，没有参数或正文](neg-same-wall.log)；[仍加载时](pending-neg-same-wall.log)
- [同路径 GET，带合成查询参数](neg-query-wall.log)；[仍加载时](pending-neg-query-wall.log)
- [同路径 POST，带合成正文](neg-post-wall.log)；[仍加载时](pending-neg-post-wall.log)
- [另一同源静态路径，即使是启动阶段见过的 CSS](neg-other-static.log)；[仍加载时](pending-neg-other-static.log)
- [另一源的环回 GET](neg-other-origin.log)；[仍加载时](pending-neg-other-origin.log)

**为何不算放宽。** 在创建页面之前就开始监视整个 context，以不清空的单一 journal 记录所有请求开始事件；已发起的请求完成时不重复记一次。初始化时只认确定的静态 GET、既定资源类型、同源且无查询/正文，并核对 HTTP 成功且已结束。就绪检查确认页面加载、当前选定壁纸的状态与内联/计算样式、对应 Resource Timing 完成记录及绘制机会。第一个类别点击、搜索输入和后续路由都发生在切换到严格断言之后；此阶段不按地址、类型或方法放行任何请求，也不清空已记录的请求。另外，加载中的专门对照先确认原默认壁纸已发起并保持阻塞，在首次输入前记下 journal 游标，然后验证实际搜索和新请求数为零；同路径第二个 GET 与原请求对象不同，不得算成原请求完成。默认自动轮播仅在隔离配置中关闭，避免它污染本来只测搜索的窗口；没有改动用户保存的状态。有限的交互窗口不构成对任意定时器、机器或浏览器的全面隐私证明。加载中监测区间刻意维持壁纸阻塞，释放阻塞至静态资源准备完成有独立初始化校验；后续首次新交互重新从严格游标开始，不把此加载测试等同于对所有可能延后至准备阶段的 image 请求因果证明。

## 在隔离副本重做

已有 Node 24、Playwright 1.62.1，设置 `CHROMIUM_PATH` 为要用的浏览器。以下是 POSIX shell 示例；`BASE` 指一次性基线 dist/tests 导出目录，`FIX` 为候选的另一个一次性副本；确保其中的 Node 能解析 Playwright。所有临时 runner 都只放在这两个副本内。修复源码本身没有加入调试钩子。

```sh
E="$PWD/docs/assistant-evidence/round19-cold-fix/review"
mkdir -p "$BASE" "$FIX" "$OUT"
git archive 6867a360f641d9ffddb8230eb686acd3635c4357 dist tests | tar -x -C "$BASE"
cp -R dist tests "$FIX/"
node "$E/response-hold.cjs" "$BASE/dist"

# 不改原 search-context 文件；仅在一次性公共入口挂载探针。
node "$E/inject.cjs" "$BASE/tests/app.test.browser.cjs" "$BASE/tests/legacy.cjs"
REVIEW_HELPER="$E/legacy-control.cjs" REVIEW_OUT="$OUT" node --test \
  --test-name-pattern='^search context: scoped' "$BASE/tests/legacy.cjs"  # 预期退出 1

node "$E/attach-input.cjs" "$FIX/tests/app.test.browser.cjs" "$FIX/tests/observed.cjs"
REVIEW_HELPER="$E/fixed-control.cjs" node --test \
  --test-name-pattern='^search context: scoped' "$FIX/tests/observed.cjs"  # 预期退出 0
for kind in same-wall query-wall post-wall other-static other-origin; do
  REVIEW_HELPER="$E/input-control.cjs" REVIEW_KIND="$kind" node --test \
    --test-name-pattern='^search context: scoped.*320px$' "$FIX/tests/observed.cjs" # 各预期退出 1
  REVIEW_HELPER="$E/input-control.cjs" REVIEW_KIND="$kind" node --test \
    --test-name-pattern='^search traffic guard: private search works' "$FIX/tests/observed.cjs" # 加载中，同样预期退出 1
done

# 原入口，不挂控件：
for round in 1 2 3 4 5; do
  node --test --test-name-pattern='^search context:' "$FIX/tests/app.test.browser.cjs" || break
done
node --test --test-name-pattern='^search traffic guard:' "$FIX/tests/app.test.browser.cjs"
```

整套 CI、远程提交/运行状态和用户本机复验不由此独立定向测试代替。

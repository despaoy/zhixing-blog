# #27 静态脚本冷启动许可表补登记：独立复核

## 变更边界

使用产品提交 `f930783` 内原有三份测试文件作基准。对每一份旧文件，仅作一次如下字节替换，再与修订后的整个文件逐字节比较，三份全相等：

```diff
-'article-markdown-import','article-studio'
+'article-markdown-import','article-reference-check','article-studio'
```

| 测试 | 原 SHA-256 | 修订 SHA-256 |
| --- | --- | --- |
| search-context.browser-cases.cjs | e76fca8460380950eb341c43de687dbd437393878d4c3959c7e5ca8700871080 | 79b2e9aabe2fb6f4bc159faeef176848928f71f69ac820fc0255be2083a63db6 |
| topic-filter.browser-cases.cjs | 804f49c0f50256b0013a8da7622f212c49d25b1f401b3976f488f8c7c9e045af | 7f3701c6629d90a6f72acf60a1e911b3915dc40e614157f3eb88ed8114a31bfa |
| read-later.browser-cases.cjs | 07e7b72cdfe79fdeec83301996b1f989d3c307c5674fc1a70e2e05798691e8c4 | bfbf1b522ea1500c81c106ccc9537fa122e3ea5afafda70a6cd23d5f41c35266 |

该成员只进入 **已知静态资源、resourceType 必须为 script 的冷启动许可表**。没有增加允许任意同源、任意 JS、未来对该 URL 的重复请求或私人 URL 的规则。method GET、空 postData、状态码/响应完成、外部来源与查询、私人数据、请求日志的 cut/cursor 和冷启动以外的零请求断言均未改。产品 dist 无变化；根线程冻结的 7 个产品/定向测试 SHA-256 全部原值，独立矩阵记录的模块 1172f710d5cbad5fff484c8b94873784508409b725a7630bb809f6633e91212a 未变。

## 失败复现及检测力

根线程初轮全量日志已出现 30 个以失败标记列出的场景（search 6、topic 5、read-later 19）。为区分真实产品行为与新静态脚本漏登记，独立从 f930783 导出完全相同的 dist + 原版 tests，在隔离 Chromium 151 中重测，再切到三份精确修改后的 tests：

- search context、topic filter、read later 各任选一个 320px 原用户入口场景。旧许可表在真正功能动作之前均以 `unexpected/unknown startup request: …/article-reference-check.js` 失败，actual=undefined、expected='script'。补表后同一三条真实流程全部通过（3/3），topic 检测到冷启动之后请求为 0。非旧行为通过与否的推断。
- 原有两条 search 同路径 GET 检测负控不改一字，也从真实旧/新测试入口重跑。未补表时 settled 在 ready() 冷启动报上述同一错误，pending 条件下的负控已能通过。
- 补表后 settled 和 pending 两条原负控 **2/2** 通过。它们实际在搜索输入时发出与已加载壁纸相同路径的 GET，`assert.throws(() => assertQuiet(...))` 确认请求日志的 actual 为唯一新的 `[[wallURL,null]]`，expected 为 []；pending 还验证该 GET 不是先前真实壁纸请求。请求最终成功响应。这是原严格**测试检测**能拒绝“零请求”断言成立，并非产品阻止浏览器已经发出的请求。
- 本次 #27 自身的独立 HTTP 双宽及 file:// 窄屏报告中，实际检查、跳转、复查期间观测的请求、存储写、引用文件读调用保持 0；独立注入同源额外 GET 的负控仍命中，不以冷启动许可表豁免它们。

详细输出：guard-before.log / guard-after.log 及 guard-three-before.log / guard-three-after.log。所有实验绑定临时环回服务及合成资料；首轮完整套件状态以实际最终日志为准。本补登记不替代全量回归或 Windows 实机验收。

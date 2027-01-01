# 根任务最终集成验证

产品提交 [c6e40d8](https://github.com/despaoy/zhixing-blog/commit/c6e40d8a737bc531cc7cbacd5862588cc3c6da0d)，dist tree `1d62f731b3fb02641741979fa476f763b3ba1dae`，与独审冻结快照相同。

- 冻版 JavaScript语法检查、Node [55/55](unit-final.log)、Python [6/6](smoke.log)、Chromium [166/166](browser.log)，共 **227/227**，0 fail/skip/cancelled。浏览器包含原163项和新增3项。所有DOM/测试源的 SHA-256 运行前后一致，见 source-sha256.txt。
- 第一轮全量启动后发现新增测试文件由调试版改为现有默认时限（仅删两处调试专用6秒设置，既有测试断言、标准、时限未改）。根主动中止那次执行，不冒充全量通过；[当时日志](browser-initial-interrupted.log)保留。确认最后源码和测试冻结后，从头执行上述完整回归。
- 日志使用隔离合成数据、Linux无头Chromium151；仅清理内部路径及行尾空白。未在实体手机、使用Windows读屏、Safari/Firefox或真实生产账号上测。无部署、发布或主分支合并。

复跑：`node --test tests/*.test.cjs`；`python -B tests/browser_smoke.py`；`node --test tests/app.test.browser.cjs`。

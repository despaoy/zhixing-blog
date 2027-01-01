# 根任务最终集成验证

最终候选产品提交 [d7fc340](https://github.com/despaoy/zhixing-blog/commit/d7fc340554b8c0d81e8167625bde841089e4d785)，完整 dist Git tree `12510cd96aa311053dfe8233238a692987784ba3`。冻结源码哈希见 source-sha256.txt，完整浏览器全量运行前后哈希校验通过；所有数据为本地合成。

- JavaScript 语法检查全部通过；CI 增加新脚本语法检查，不改变原测试标准。
- Node 单元最终 [55/55](unit-final.log)，Python 冒烟最终 [6/6](smoke-final-retry.log)，Chromium 完整 [163/163](browser.log)，合计 **224/224**。浏览器全量一次运行 0 fail / skip / cancelled，含旧155项及新增8项。
- Python 冒烟第一轮与跨版本编译/多路浏览器同时执行，出现两例 Page.goto 5s 超时（[记录](smoke.log)）。最终冻版第一次也在另一项目编译并发时出现两例同一导航超时（[记录](smoke-final.log)）。未改任何断言或超时。相同既有测试/执行程序按顺序重跑了基线 dist tree `720de3ec5d7a58830f492dfc6b514e0b72a752b7` [6/6](smoke-baseline.log)，再运行冻版 [6/6](smoke-final-retry.log)。负载可能相关，但不是因果证明；不把最初的两次失败改写为通过，后续远程 CI 还需验收。
- 当前仅云端无头 Chromium/Linux 和本地 file: / 环回 HTTP，未验证实体手机、Windows本机、屏幕阅读器、Firefox/Safari。未将草稿发布，不访问真实私人内容。日志仅清理内部路径和行尾空格，未删掉失败信息。

复跑：`node --test tests/*.test.cjs`；`python -B tests/browser_smoke.py`；`node --test tests/app.test.browser.cjs`。依赖和浏览器由现有 CI 安装；CHROMIUM_EXECUTABLE/CHROMIUM_PATH 可指定本机 Chromium。

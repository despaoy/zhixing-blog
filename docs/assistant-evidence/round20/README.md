# 第20轮 · 标签主题筛选
基线 669a8f1a3753d0005add556f8dbe6e4097acf6ac；所有者于验证期间追加仅文档提交 8ee918578e453d9e617939c487adca2608175e66，已重新接续该反馈。复核旧/新产品树只差 ASSISTANT_FEEDBACK.md；四份已测源文件用 root-frozen.sha 重新校验一致。产品提交 3e047367cb6eefbd055a3929ace73c1dda0aee6e。

## 实际验证
- 两名独立真实 gpt-6.2-astra/ultra 子代理：开发及专项回归、独立基线审查及负控。主代理复核源、冻结哈希、全量运行和快进交付。
- 开发：旧 file:// 320px 搜索「点云」包含「点云衍生」，没有精确选择器/读页按钮。新开发回归 3/3：公开合成 2、私人 3，同类加正文词均只剩 1；两宽度交互后无请求，另 file:// 双页更新后失效标签和零结果保留。详细见 dev-check.md。
- 独审：实际旧版公开关键词 2、私人关键词 4，新精确标签分别 1、3，私人 3→2→1。独立基线 2/2、候选 16/16，4种错误在两宽度共8/8被拒绝。按真实备份导入，公开页面在有无私人数据、跨页导入及冷刷新时 DOM/计数/链接一致，原始数据保真。详见 review-report.md。
- 冻结版独立全量：Node 24.24.0、Chrome for Testing 151.0.7922.34、Python 3.12.16；JS 语法检查，55 Node 单元＋173 浏览器（含新增3）＋6 Python = **234/234**，0失败、跳过、取消。root-browser.log、root-unit.log、root-python.log；源哈希前后均一致。
- root-browser-initial-stopped.log 是首次全量尚未结束就主动中止的如实记录，root-initial-stop.txt 说明原因：发现新增测试默认壁纸自动轮播和启动请求屏障不足，随后固定 auto:false、逐项检查首导航全部真实静态请求，交互期仍严格零请求。此前 #19 的生产和测试不变。不是失败或已通过的完整运行，也不把本次耗时当页面性能指标。

复跑（预先安装仓库CI指定的 Playwright/Chromium）：
```sh
node --test tests/*.test.cjs
node --test --test-name-pattern='^topic filter:' tests/app.test.browser.cjs
node --test tests/app.test.browser.cjs
python -B tests/browser_smoke.py
sha256sum -c docs/assistant-evidence/round20/root-frozen.sha
```
独立评审复跑见 review-report.md。仅合成数据、回环HTTP或实际本地文件；未验证 Windows Edge、Safari、真实手机、系统读屏及发布环境。

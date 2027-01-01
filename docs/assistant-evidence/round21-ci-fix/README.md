# #21 远程 CI 修订：真实 file 存储范围及等待实际界面
精确失败 75196b50ec2f34a2086614bd63d083e1127cfab9，[GitHub Actions 53073731719/job164347001983](https://github.com/despaoy/zhixing-blog/actions/runs/53073731719/job/164347001983)：Node55、Python6 已过，Chromium184/185；新增12全过，唯一旧 #20 file 双页替换后 .empty 30s超时。用户 Windows Edge 原版定向26/26、原 file 5/5，仍暂缓验收；已接续仅反馈的 bdb28cee。产品 dist tree ce97336e19b4f2415c7de70f7e6d008c4664ea4c **完全不变**。测试和README提交 eebc044b1ce23d37cf1c838b42a361dcb950247e。

- 两真实 gpt-6.2-astra/ultra 开发和独立审查。旧测试自然独立组合第3轮30s失败；真实诊断观察不同文件页面的 storage 区域可能不共享。开发16次3隔离（写入另一页后原页仍旧数据、零事件），独审32次1隔离。中间 opener 方案也在独审第三新进程失败，拒绝该候选，不能以相同 file URL 判断共享。远程此次没有读写诊断，不能说已知道其确切内部时序。
- 文件入口单页实际选择标签、真实笔记删除、Back、失效标签与零结果/清空/公开隔离无条件验证；HTTP 同源独立双页无条件保留原全部 UI、焦点、精确数据及真实可信 storage 事件。file 双页另根据实际存储和可信事件判断共享或隔离；共享事件必须执行原所有断言；隔离验证两页各自值不串、无假清空；共享数据但有限时间未观察到事件只核明确导航，不冒称即时更新。受控缺事件路径实测通过，HTTP忽略事件负控仍原30s失败。
- 增强测试暴露 #21 file reload 五键全不可见（开发24次4例、独审24次2例；其余完整恢复），任何原夹具种子或产品启动前已有这一结果。最终同文档收藏/打开/取消/返回/再加无条件；刷新时任一旧键可见需所有旧值一致且实际收藏恢复，仅五键全不可见验证空书架/no重种/无异常写入，不认定旧数据已删除或必存在。HTTP 两宽原严格刷新不变；部分键丢失、擅自 clear、错误重种均被负控检出。
- 另实际文件回书架流程自然36次有1次原通用 href 先匹配未卸载首页（URL已切，DOM尚未切）；真实延迟旧2/2失败、新2/2通过，改为等待实际书架标题/焦点及 scoped link、检查回链 #later。未删原存储、隐私及网络断言，没有延长产品测试超时或伪造原生事件。
- 最终冻结 topic 52d55fb5、read-later 521d4c2a；开发新进程五轮跨#19/#20/#21 120/120，独审最终五冷45/45、额外18/18（含自然新域不可见），此前同版topic自然隔离及受控无事件对照、故障控制均检出；详细区分各阶段/实际命中/未命中见 dev-report.md、review-report.md。独立新旧调试脚本及拒绝的中间候选日志保留。
- 主代理先后主动中止两次中间全量（见 root-initial-stop.txt 与 root-second-stop.txt），不计为通过。最终冻结版 **248/248**：55 Node、187 Chromium（比原185增加2条独立file单页和HTTP跨页）、6 Python；0失败/跳过/取消。JS语法、源哈希、整个dist tree一致。实际 root 一次 file 共享可信事件、HTTP共享事件、file reload五键完全保留，其他能力分支由真实独立/受控证据覆盖。远程新CI和Windows仍待复测。
- README 补充文件入口限制：不同文件文档/刷新看到的存储域由浏览器决定，需要稳定跨页时用固定本机 HTTP（127.0.0.1:8000），切换入口不自动迁移旧数据；不接入线上服务。全部使用合成数据。
- 打包仅去除证据空白行尾、规范本地工作路径（原日志/一处脚本哈希见 root-original-log-sha256.txt），更新清单，不改实测数字或语义。

复跑（预装CI同版本 Playwright 和 Chromium）：

    node --test --test-name-pattern='^topic filter:|^read later:|^search context:|^search traffic guard:' tests/app.test.browser.cjs
    node --test tests/*.test.cjs
    node --test tests/app.test.browser.cjs
    python -B tests/browser_smoke.py
    sha256sum -c docs/assistant-evidence/round21-ci-fix/root-frozen.sha

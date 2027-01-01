# #22 并发收藏：区分真实状态、浏览器事件与等待误报
基线 356d4c375d940d5c8e0e349fce43d31c7acd93bb，tree f718adc99770a7577f87d369bdae55474033f6e8。此前#21精确CI248/248，用户Windows标签双页五轮均过；但新报告的原定向在并行编译中27/28（read-later:149:27 等P.B aria-pressed=true 8s），之后单项5/5、全套28/28，未证实Windows那次数据丢失或负载因果。产品 dist tree ce97336e19b4f2415c7de70f7e6d008c4664ea4c 完全不变，测试提交651b794c88d26f34ce054f5352961f52c71e12fb。

- 两名真实 gpt-6.2-astra/ultra。开发与独审旧原定向均28/28，旧自然重复16/16以及独立5新进程5/5，无法重现实际Windows那次自然时序。受控真实 Chromium BeginFrameControl 只停P合成帧，保留真实两页点击、Web Locks、写入、可信原生事件，旧属性等待8000ms红、双方真实字节/四按钮已正确（开发3/3红→新3/3绿）。独审实测716ms已有正确DOM、新1132ms观测通过、旧8107ms一次采样超时；阻塞真实接收任务另例数据已存但P未收到事件/仍false，新旧均约8s失败，释放后真实事件更新。受控结果不是Windows后台调度证明。
- 原异步 waitForFunction 接收Promise truthy，实测空队列会返回false handle。真实推迟Q提交请求对照，旧2/2在1 held+1 pending时已开闸，整项仍成功；新2/2等1+2不同client的实际排队。两个缺陷独立，不把门锁漏洞直接宣称Windows超时成因。
- 仅修改并发测试：同样8s上限的精确ID/aria attached，非下一帧；等待Node已解析的排他锁快照，关闸直到真实两页入队；全程比较两页raw和四按钮、匹配逐笔真实setItem与对端可信storage event的URL及原值/新值，双加双删同ID单写幂等，保留书架焦点及旧隐私/零请求。没有修改产品、调前台、刷新掩盖实际失败或提高超时。
- [开发](dev-report.md) 冻结28/28和5冷5/5；[独审](review-evidence/README.md) 冻结28/28和5冷5/5、候选6/6及独立观测5/5故障负控；真实并发不同顺序均出现，并发不同ID保存两条、同ID双删/双加仅一次，真实 Chromium 正常关闭再重启另一进程前boot读到同样两篇。只确认受测正常重开，不承诺断电/Windows性能或自然超时因果。旧/新及独立脚本数据均为合成内容。
- 最终根全量冻结 **248/248**：55 Node＋187 Chromium＋6 Python，0失败/取消/跳过；语法与源哈希一致。实际并行编译/多代理压力下完整浏览器运行654s，非页面性能；Python后串行通过。这不证明用户设备负载同因。文件入口本轮实际reload五键全部不可见，按此前#21已验证的真实能力边界核无重种/无伪恢复；HTTP严格原恢复不变。Windows Edge及新远程CI仍待验。
- 用户原命令复跑：node --test --test-name-pattern='^topic filter:|^search traffic guard:|^read later:|^journal list, keyboard focus|^search context:|^studio search: 320px|^a directly opened article' tests/app.test.browser.cjs 。完整 node --test tests/*.test.cjs 、node --test tests/app.test.browser.cjs 、python -B tests/browser_smoke.py 。预装CI同版本依赖，仅合成数据、不接线上或部署。

打包仅去除独审故障TAP日志行尾空白，保留原哈希并复验清单。

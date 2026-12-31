# #15：同源标签页的自定义壁纸同步

基线 e87884a082e5665ecdd22f21e8dec9e7929620ad；[产品与回归 73808f7](https://github.com/despaoy/zhixing-blog/commit/73808f7b2a2d63b8fdf83647c83907866d707249)。真实 gpt-6.2-astra/ultra 开发及独立审查。上轮用户 Windows 单元55/55、Edge126/126（剪贴板2项仅CI实测）；本轮使用 Linux 隔离资料、合成图片，不读取真实资料。

## 原版实证
同源 A 上传3×3/4×4合成 PNG 并选中；B 进入设置，localStorage 已指向 custom ID 但只见4内置，仍显示默认，必须刷新才能切换删除；B 删除后 A 已回默认但旧无效卡片仍存在，操作旧卡或刷新才消失。正常路径没有 IDB 数据复活。
独立受控复现：B 首次恢复图时延迟真实成功 decode 的续体，让 A 先删除，IDB 已空、偏好已 manga，旧 B 随后重新画已删图（实际解码4px、选中旧卡），属于**内存旧图重画**，不是把图写回IDB。见 [原版直接回归](baseline-red.log)、[独立证据](independent/README.md)及 [前后探针](probes.json)。

## 改动与核对
图片库原有 IndexedDB 记录与 localStorage 偏好分开。利用原 IDB 只读事务取 key 并仅载新的 Blob，按 immutable ID 对账复用已有码 URL；移除确认的缺项后先切换背景再撤销对应 URL。存储失败不当空库。成功增删提交后发送同源 BroadcastChannel **仅变更通知**，不发图片、名字、URL 或正文；设置事件、打开/切回标签页可主动对账。缺 API 时不承诺所有闲置页即时同步。IDB读取与本地提交的版本校验、restore 的存在性及当前选择检查避免迟到回调覆盖新选择。保留原图源限制、手动选择/轮播、默认恢复、偏好及图片库格式；不自动覆盖不可读设置，也不修改笔记/文章。点击「漫画手账」可手动恢复默认；先删除成功但设置写失败时，已删图不重画、旧设置保留并显示限度，需手动确认默认后持久化。

## 真实浏览器证据
独立320×690及1200×850 2/2，开发320/1280。删除/重开/刷新无旧卡，实际图片 decode 正常。独立十边界10/10：未选中图删除且设置字节不变、无通道重开回退、真实 IDB add/delete 事务注入 abort、读失败不当空库、启动不可读/坏图、设置quota写失败与恢复默认、迟到 decode 成功或失败、轮播设置内暂停与关闭恢复。原生浏览器计时/IDB与故障时序注入区分；headless visibility 用显式模拟，不代表真实系统后台。合并固定探针再跑10/10，315回环 HTTP GET 200，15路径，0外部/非GET。详见 [独立脚本与复跑](independent/README.md)、[10组实测](independent/final-full-edge.json)。

开发每规格两页冷24请求/全流程45请求，均同源 GET，外部及非GET 0。每页冷启动旧/新均12请求、只默认背景462960B；静态响应文件合计旧995433B→新999168B（wall.js +3735B），首次打开设置均加3内置，无非必要图片网络请求。见 [资源记录](resources.json)。这是静态文件响应字节，不当成压缩网络传输量。两个非空合成文章、私人笔记库前后逐字不变，正式下载 JSON 分库且不含壁纸；图片无外传。

初次新增专项错误：已选卡的 CSS ::after ✓ 实际进入Chromium AX名称，exact role 名误等/计数0；[DOM诊断](selector-diagnostic.log)、[首次日志](initial-targeted.log)与[修正定位](selector-fixed.log)；按卡内真实标题定位，保留 aria-pressed、焦点、存储、URL和网请求断言。再修时序夹具：必须在页面注册处理器前安装受控 storage 拦截器；[重跑](order-fixed.log)。不通过改产品或删断言来隐藏驱动失效。

## 复跑
Linux Node24.24.0/Playwright1.62.1、Python3.12.16/Python Playwright1.62.0，Chrome Headless Shell151.0.7922.34。在可安装测试依赖的 checkout 中：
```sh
export CHROMIUM_PATH=/path/to/chromium
node --test --test-name-pattern='^wall sync:' tests/app.test.browser.cjs
node --test tests/*.test.cjs
CHROMIUM_EXECUTABLE="$CHROMIUM_PATH" python -B tests/browser_smoke.py
node --test tests/app.test.browser.cjs
```
[精确冻结指纹](fingerprints.txt)，[单元](unit.log)、[Python](python.log)。独审复跑另列，不重复累加。只验证隔离 Chromium 而非实体移动、系统切后台、Windows Edge、Safari/Firefox或已部署站点。无真实上传、发布、主分支变更。

**最终串行验收**：4项JS语法、[55/55单元](unit.log)、[6/6 Python](python.log)、[138/138真实Chromium](browser.log)（新增10项），合199/199，零失败或跳过。实际本机浏览器全套863.728s，受同电脑资源影响，不是站点性能指标或远程CI时长。

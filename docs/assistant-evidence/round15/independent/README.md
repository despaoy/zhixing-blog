# 壁纸同步独立复核

从 `git archive e87884a082e5665ecdd22f21e8dec9e7929620ad` 获取独立目录，不在开发工作区运行。候选仅替入 `dist/wall.js`，SHA-256 为 `ca1b2d39e9ac31dab9c077bfd3943fb75f7cb3d947a1a263579481797e84ac0f`。浏览器 Chromium Headless Shell 151.0.7922.34，Playwright 1.62.1。每场景新建浏览器资料，在回环 HTTP 上从「背景设置」进入；仅使用程序构造的 4×4 PNG 和合成文稿。没有读取个人资料、真实图片或访问已部署的站点。

## 结果

- **两标签正常路径（320×690、1200×850）**：改前 A 新增选中后，B 首开仍只见四张内置图，等待也不出现；刷新才能操作。B 删除后，A 已显示默认背景，旧卡仍可见，点旧卡才移除。改后 B 不刷新即可切换、选中和删除；A 主动清掉旧卡，背景 URL 实际可解码。关开、切换、刷新均不复现，IDB 为空，手动默认有效。
- **旧图重画，不是 IDB 数据复活**：延迟 B 首次恢复壁纸时真实图片 decode 成功后的回调，让 A 先删除，再放行。旧版 B 把已删除图重新画到背景，CSS/选中卡是旧图，宽为 4px，IDB 却空、偏好也是 manga。候选未写入过这张旧图的 CSS，撤销了其本页 blob URL；真正显示的是宽 1672px 的 manga.webp。另一个受控场景让已删图的延迟 decode 报错，候选没有报错指向已删文件，也没有抹掉有效状态。
- **存储异常**：对真正的 IDB add/delete 请求注入事务 abort，分别看到未保存/原图保留，既有行和可解码背景不变；短暂阻断新清单的只读事务没有把失败当空库，解除后重开可收敛。拒绝启动时打开壁纸库、模拟 localStorage 配额失败均保留原始数据。库中故意放入损坏的合成 blob 原生解码失败时仍有可解码默认背景。另测删除事务确已提交、设置写入却失败：图片不回库，旧 preference 暂存；在可写标签点击当前已显示的「漫画手账」后才修复该 ID，并能跨刷新保存。
- **通知/轮播**：即使删除未选中图从而令偏好字符串完全不变，正常通道仍会排除旧卡。禁用 BroadcastChannel 时关开设置仍能追上，不声称此时所有闲置标签立即同步。加速 10 秒计时器后，设置面板内暂停，关闭后从漫画切到樱花；模拟隐藏不前进，恢复后切到夏日。headless 中两个页均可报告 visible，隐藏测试不是物理最小化或真机切后台。
- **资源和隔离**：候选两种尺寸主路径各 45 个回环 GET，均 200；15 个不同 URL 路径均为页面、样式、脚本或四张内置图；无外域、POST、上传文件名或图片请求。两个非空合成库在两标签操作前后字节完全相同；从正式界面分别下载的私人笔记 JSON、文章 JSON 仅含本类数据。首轮基线使用空库哨兵，未将它计为非空备份验证。该结论不等于线上、真机或其他浏览器已验收。

`results.json` 记录基线/候选各阶段的界面状态、回环路径及计数、旧图竞态和十个边界测试。实际 IDB、localStorage、storage 事件、多标签、Blob URL、图像解码和静态 HTTP 均由 Chromium 执行。只有异常或顺序被主动控制：事务 abort、配额/打开存储异常、延迟/拒绝 decode、禁用 BroadcastChannel、visibility 属性及加速计时器。第一版计时器探针因选中按钮的 AX 名含 CSS 生成的「✓」而漏选；在发现该工具定位原因后用 DOM 真实选中值重跑，未据此推断产品失效。

## 复跑

指定现成的 Chromium 可执行文件与 Playwright 模块；以仓库根目录（其中有 dist/）为第一个参数，输出 JSON 到站点外：

```sh
export CHROMIUM_PATH=/path/to/chrome-headless-shell
export NODE_PATH=/path/to/node_modules
node probe.cjs /path/to/archived-baseline 320 base > baseline-mobile.json
node probe.cjs /path/to/candidate 320 candidate > mobile.json
node probe.cjs /path/to/candidate 1200 candidate > desktop.json
REVIEW_CASE=during_boot node edge.cjs /path/to/archived-baseline 1200 base > baseline-race.json
node edge.cjs /path/to/candidate 1200 candidate > edges.json
```

不需要从网络安装资源或把图片放入仓库。检查根节点是否有 failure、error 或非空 bad，不要只数 JSON 的条目。边界探针可用 REVIEW_CASE 的正则单独选择某一场景。

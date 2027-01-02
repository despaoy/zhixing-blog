# #39 独立补充复核：参考阶段等待资源结束

此前本目录上一层的 12 项独立复核对应 `68bc036854fd016af83922f69e57927c37205b5b`。开发方随后在该版本完整 58 项中发现 2 个失败：第一个发生在**独立参考页放行 CSS 后**的 `painted-wall.cjs:93`（正等待该 URL 的 CSS Resource Timing 项具有正的 decodedBodySize），时限 30 秒；第二个约 6.7ms 即复用了先前被拒绝的参考 Promise。两者未开始观察实际站点，不是壁纸真实错图或操作请求超标，之前三次 11 项组合通过不能覆盖这个新失败。

新版本核对：`7d9ae48bf725c51a9fd5704109269cf7f856cdb1`，tests 子树 `d896c2d22076e7dcdbbee595f2239632630c591b`，dist 子树仍是 `2fea0fb29c62d8cb028a4d46d15dec8db498ee23`、像素比较器仍是 blob `de9ffddeae08f1d688f1e270a20af3418766f4c8`。Linux Chromium 151.0.7922.34，Playwright 1.62.1，Node 24。验证只走独立的合成阅读页、回环服务器和白名单磁盘响应；没有 Windows/真实用户数据。

## 确认的区别和独立复核

1. **可复现的判据依赖，不等同于真实 flake 根因。** 在旧参考页仅用故障注入令 `performance.getEntriesByName` 返回 CSS night 的 decodedBodySize=0，不改变网络、图片字节、DOM 样式或截图。浏览器事件记录两个 target 请求均 200、finished，未被修改的 byType API 还记录了 CSS 325454 字节。旧函数仍停在同一行93，实验把该等待上限设为3秒（真正的运行记录是30秒），见 `68bc036-mask-css.log`。这证明严格依赖可选观测值能造成假失败。中间版 4571803690434a0b1c883b4ee934f8ef3e8b50d4 修正 CSS 等待之后，单独屏蔽参考默认图的 decodedBodySize 又可令清理对照阶段等待失败（见 457180-mask-default.log，仅中间版证据，不计最终）。因此新版一并修正三个实际独立参考响应的核验；由于真实 56/58 运行未保留参考页资源事件，不能断言这就是当时缺失项或 Windows 的故障原因。
2. **最新参考不以 Resource Timing 的可用性作为成功凭据。** 它等待独立脚本原生 decode 后设定 CSS，验证真实 detached 请求的 200、结束和磁盘已知内容，再等待准确捕获过的真实 CSS 请求，确认响应仍挂起并截图。开闸后严格核验该不同的请求的 200、结束及磁盘已知内容。最后经过判别力足够的显著画面变化、空白和默认控制。参考默认图也必须有对应完成的真实响应和磁盘已知字节。时限独立且有诊断；实页仍调用原有 paintedWall、同一个固定 512 像素严格比较器和原有请求游标，未降低标准。
3. **10 个有针对性的参考生命周期控制（不以这些作为开发方的大组合通过数）。** 正常、参考三条资源的 decodedBodySize 观测全为零（byType仍可验证三个真实响应）、延迟第一张默认图直到观察到目标 CSS 这三种应通过。真实 CSS 被取消、503、同路径错图、CSS 发起缺失、detached取消、detached错图、默认错图这七种都应拒绝在恰当阶段。所有日志只显示固定合成资源的类型、相对路径和阶段；外部 HTTP 命中均为0。故意取消 detached 的 native decode 等待也配了3秒加速限制，不代替正常的正式等待上限。
4. **13 项独立浏览器矩阵。** 完整重跑前一版的 12 项（包括真实实页错图、两个消费者各自被扣、同路径就绪后 503、严格像素反例、弱参考反例），另在弱参考导致准备失败后不清空实例内部缓存，切回无注入，运行下一个注册用例，验证只新建一个独立参考且实页确实完成。首个有问题的用例仍失败，不在其内部重试。这样不会让错误的缓存 Promise 假造下一项失败。详见 `browser-matrix.log`。

上述故障注入不是实际 Windows 现场；不主张自动修复原生浏览器的资源计时或像素量化，也不把补充截图作为通过路径。

## 本地复查
具备 Node24、Playwright1.62.1 和对应 Chromium，然后从这里执行：
```sh
# 唯一故意失败的旧参考复现
node reference-lifecycle.cjs <68bc036-checkout> missingTiming
for mode in normal missingAll holdDefault abortCSS response503 wrongCSS absentCSS abortImg wrongImg wrongDefault; do
  node reference-lifecycle.cjs <7d9ae48-checkout> "$mode"
done
node browser-matrix.cjs <7d9ae48-checkout> candidate
node check.cjs
```
前3种正常参考预期进程退出0，7种反例加旧复现预期非0。检查器核对保存日志的确切通过、失败阶段和原因。对于旧复现，日志来自等价的最初小探针；后续脚本在输出中额外标出了被屏蔽的 API 观测值，不改变故障注入的含义或旧等待的上限。

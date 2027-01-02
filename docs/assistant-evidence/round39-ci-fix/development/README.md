# 文献引用返回原行：第 39 轮 CI 回归

[原 CI 作业](https://github.com/despaoy/zhixing-blog/actions/runs/53275184009/job/164984868437) 在 #39 基线 `a1d670535b3848675a125321fb3d76835c105989`：Node 73/73，Python 6/6，浏览器 352/353。失败的是 #38 的原测试 `bibliography: pointer at sticky edge returns to the exact reading line after focus settles`，严格像素断言实际 6739、预期 6744。#39 自身新增的 11 个关联用例都通过。该阅读器文件在 #38 与 #39 的基线上相同；CI 没有浏览器逐帧记录，不把时序猜测或私人笔记变更说成那次失败的唯一原因。自然时序下，原测试在开发环境的旧版也成功过一次。

产品／正式回归测试提交 `260deb0080fad55bc28f4cfa3fa039ec4de7bf68`，`dist` 树 `2fea0fb29c62d8cb028a4d46d15dec8db498ee23`。仅变更阅读器的 `dist/reading-chapters.js`（原 blob `bd5f2b78f42ee5e1a5ec0b1ac46b6f4465545611`；现 `d5a869e7a71d0904f940d7345ecf741b16aeb101`，SHA-256 `191a9890d2daee5e668faf52608e35c2e15a2f7ffbf4fb1fb71d483ba66b4fa4`）与现有的文献浏览器测试。原断言不动、仍为 0 像素容差。无依赖、存储、私笔结构、出版或历史记录变更。

## 从现象分离出两条时序

320px 宽度，分别把引用顶端放在粘性工具栏底部 +1px 或 −7px。合成文章相应阅读位置为 6744、6752；下缘始终可点击。下面的前后位置是文档滚动像素，不是延迟毫秒。

| 检查 | 旧产品 | 新产品 |
| --- | --- | --- |
| 鼠标点击 → Tab/Enter 返回 → 放行**首次 focusin** 的请求帧 | 回到正确 6744/6752 后才被推到 6739 | 都停在原位；按下的引用没有请求补滚动 |
| Tab 获焦 → Enter 跳转 → Tab/Enter 返回 → 放行首次帧 | 同一 DOM 节点重新成为 activeElement，旧工作仍把两处推至 6739 | 原先的一个回调确实已经放行，发现它属于更早的一次聚焦，不再动视口 |
| 真实鼠标按住跨两个原生帧再松开，**不拦截 RAF** | 松手**前**已到 6739；点击捕获了错误起点，返回仍为 6739 | 按住时、返回后均为原位 |
| 引用已由 Tab 获焦且帧仍待处理，按住后移到外面松手 | 未重新 focusin，放行旧帧导致 6752→6739 | 无引用跳转；保持 6752。下一次正常 Tab 仍将被遮引用露出，滚到 6739，工具栏下有约 5.98px 净空 |

每次 focusin 都生成新的序号，异步纠偏除了比较节点，还要核对它当初的聚焦序号；指针按下已有焦点的引用也让前一次序号失效。原生处于 `:active` 的引用已经在指针下，不在点击前把它移开。没有持久的指针／键盘模式或计时阈值。普通 Tab 的粘栏露出逻辑与原有返回时禁止二次纠偏的约束保留。章导航、书目校对、笔记关系代码本身未改。

## 证据与复跑

- `targeted-candidate.tap`：修复提交上的真实浏览器定向 42/42，无跳过。包括书目 11（原 7＋新 4）、章节导航 8、章节引用 11、普通 Tab 露出代码复制按钮 1、私笔关系 11（含固定旧客户端迁移）。该数字不是整套运行。
- `baseline-unforced.log`：未加时序控制的旧书目测试和旧 Tab 露出对照在旧产品均通过一次，不能据此排除竞态。
- `baseline-four.tap`：正式新增四测试，使用旧 `dist`，四项均定向报错；不是偶然多跑一次等红灯。
- `mutation-missing-pointerdown.tap`：在临时副本中只把引用 pointerdown 推进序号的那一行替成空操作，其余新防护不动。已获焦引用的放弃手势被测试检出：实际 6739，而不是 6752。
- `touch-cancel.tap`：附加诊断，临时将“松手到外面”换作浏览器 CDP 输入的 touchStart→touchCancel，启用 hasTouch。页面观测到可信 touch 类型 pointercancel 且目标为引用；原位 6752、再次 Tab 能露出。非手机实测，亦非新增的第五条 CI 测试。
- 正式测试中仅在特定引用**首次** focusin 事件传播期间暂存新申请的 RAF，并支持撤销；其余动画帧、真实鼠标／按键流程、导航、绘制都不暂停。长按用例完全不拦截 RAF，避免把两个原因混在一起。
- 环境：Node 24.24.0、Playwright 1.62.1、Linux Chrome for Testing headless shell 151.0.7922.34，临时空资料、合成内容、仅本机回环站点。不是 Windows Edge 或移动设备实测；本开发记录不是新远端 CI 结果。

相关回归命令（按照仓库方式设置 `CHROMIUM_PATH`；`LEGACY_DIST` 指向既有 ad9e878 锁定的旧站点 dist）：

```sh
node --check dist/reading-chapters.js
node --check tests/article-bibliography.browser-cases.cjs
node --test --test-reporter=tap --test-name-pattern='^bibliography:|^reading type: first visible paragraph|^reading chapters:|^chapter citations:|^note links:' tests/app.test.browser.cjs
```

复跑旧版四项：在单独工作区使用 `a1d6705` 的 `dist` 和 `260deb0` 的 `tests`，以 `^bibliography: (a delayed first|abandoned pointer|a pointer held across)` 筛选。以上 TAP 输出已将临时工作区绝对路径记为 `<checkout>`，并去掉行末空格。

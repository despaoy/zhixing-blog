# #39：把真实重取和分层诊断分开

这里的 Linux 检查全部是一次性配置、合成文章/笔记、环回 HTTP 和仓库自带的三张公开壁纸；不会访问个人文件与正式站点。

## 先分清两个已知现象

- 所有者原生 Windows Edge 159 最新复验：在 #40 交付上三轮分别 10/11、10/11、8/11。第一、三轮 **320 浅色排版进入专注时**，CDP 确实记录到 `/manga.css` 发起新的 `GET image /wallpapers/sakura.webp`（362.45 / 351.75 ms）；此前各有独立文档和 CSS 请求。这不是把同一个请求的 response 当成新请求，不能从流量守卫中豁免。另一次旧 settled 负控在注入前多出 night 请求，当时没有充分来源证据。
- 此前 Windows 分层失败中，night 已收到相同字节，几何相同，底图 321 像素不同（最大5）、最终合成159（最大2）；sakura 合成242（最大3）。参考对参考：night 差0；sakura 原始分层代码有时收到“文档1 + manga.css 2”，无法完成比较。关分层时两次参考差0。请求相同、图片摘要相同不是绘制相同的证明。

## 生产修订（一份样式表）

之前切 `html[data-quiet-reader]` 会向 html/body 的继承样式新增/删除四个 CSS 变量，并在拥有固定壁纸的 body 上生成/移除一个伪元素。现在把调色盘常驻在页面外壳 `.shell`，明/暗只由主题决定；同一块纯色桌面也由 `.shell::before` 绘制。切换不再改变壁纸所有者的变量或创建其伪元素。未改 `--wall`、壁纸管理器、轮播、存储、资源、图谱或打印逻辑。**该修订消除了已证实的样式耦合，不证明原生 Edge 的内部重取原因，也不预报 Windows 已通过。**

## 参考为何会干扰测量，修订如何区分

1. 原夜景负控有一个正在截图的循环跨越 CSS 放行。原参考却先等两个响应收完才取正样。现在先让“扣住 CSS 时像素不匹配”单独结束；然后两边都等真实文档、CSS 两笔独立 HTTP 200 响应完整，校验两份固定摘要，才开始保存正样。**仍须对比原位置 4×128 像素，两个通道各差1就失败。** 不依赖 Resource Timing 一定枚举两个条目。
2. 参考 A 永远独立产生，收图后不用可选组件诊断。开启 `READING_WALL_LAYERS=1` 时另建参考 B。先冻结 A/B 原始图，再只在 B 调整样式。B 匹配不能替 A；若 B 自身请求异常或 A/B 不可重复，独立诊断也会报错。参考 A/B 均保持原来“恰好文档1 + CSS1”的严格计数；关闭前仍查新请求。事件脱敏记录所属页面、收到阶段、CDP发起源/时间与 Resource Timing；操作阶段不等于因果结论。
3. 旧“纯色层”测试把照片大小从 cover 改为零再改回。新的“壁纸层”只隐藏渐变；“纯色层”使仍为 cover 的照片以 lighten 与白色混合，再让原渐变正常叠加。因此 tintOnly 现在是**同一中性白底上的渐变比较**，不是旧的无照片主题底色。未重新声明、移除、缩小或重新插入照片 URL；原合成、还原、全视口裁剪都单独检查。即便某浏览器在分层过程中重取，仍按所属参考/实页与具体阶段拒绝，不滤掉。
4. 常规外观/排版、两个解码及延迟排版、pending/settled 负控保留原游标；需要注入时，只接受本例已经专门验证的**那一个 Request 对象**。直到实页 context 关闭都检查没有任何其他请求；图层诊断参考的请求永远不写入实页账本。错图、多像素差、未绘制和实际额外 GET 检测器没有放宽。
5. 新增控制发送正确的 WebP 响应头和前 **32/325454** 字节，扣住 CSS 剩余字节，同时让分离的文档图片完整到达。此时 CSS 交付关卡不能通过；放行后才做严格截图。这是在环回服务器主动安排的验证，不是声称在 Windows 捕获了半张图。

## 本轮本地记录（不是 Windows 复验）

- [manifest.txt](manifest.txt)：Linux Chrome for Testing 151.0.7922.34，Playwright 1.62.1，Node 24.24.0。记录精确候选 dist/tests 树及 6 份改动文件的摘要；固定像素比较器和原静态请求守卫也列有摘要。
- [baseline-four.log](baseline-four.log)：原代码，分层开启，同一进程 4/4（两项 decoded、延迟 sakura、settled），未在此重现 Windows 自然失败。不是“修复前一定红”。
- [intermediate-stopped.log](intermediate-stopped.log)：中间候选的八项组合在第一项 320 浅色通过后由开发主动中止，给冻结版独审让出浏览器；没有把未运行完的组合算作通过。
- [final-node.log](final-node.log)：本轮冻结候选 83/83 项单元断言通过，0 跳过、取消或失败（含既已存在的 #40 单测）。
- 同一冻结候选独立串行、启用分层 8/8，0 跳过：320 浅色原地阅读；扣住 CSS 的夜景；同路径 503；32 字节的 CSS 半流；错图；pending/settled 额外 GET 控制；延迟樱花。夜景原始实页/首参 512 像素完全相同；四份分层输出中首参/诊断参均差0，各自只有文档、CSS 两个目标图像请求（缓存复用故并非四套独立参考）。错放樱花时合成差512/512，壁纸层差512/512；白底渐变及还原漂移均差0，仍被拒绝。详见同轮[独立证据](../independent/)；独审的故意失败与正常八项分开记录。
- 本地**未完成**当前原定 59 项完整组合、三个新进程各 12 项、全 374 项浏览器或本轮 Windows 验收。59 / 12 / 374 是固定旧客户端设定下的测试登记数量，不是通过数量。完整 CI 以确切运行日志为准。

## Windows 复测

固定 `CHROMIUM_PATH` 为实际 Edge，`LEGACY_DIST` 指向旧提交 `ad9e87889af92df8cd8299418b0446e15c789783` 的 dist。每次用新 Node 进程，依赖与 CI 一致（Node 24、Playwright 1.62.1）。

```powershell
node --test tests/*.test.cjs
node --test --test-name-pattern="^bibliography:|^note links:|^note link traffic:|^reading appearance:|^reading appearance traffic:|^reading type:|^reading excerpt:|^search context:|^search traffic guard:" tests/app.test.browser.cjs
$env:READING_TYPE_TRACE="1"
1..3 | ForEach-Object { node --test --test-name-pattern="^reading appearance: same visible paragraph.*at 320 (dark|light)|^reading type: character.*at 320 (dark|light)|^reading appearance traffic:|^reading type: trace delayed sakura" tests/app.test.browser.cjs }
$env:READING_WALL_LAYERS="1"
node --test --test-name-pattern="painted but wrong|decoded image|split 200 header|trace delayed sakura" tests/app.test.browser.cjs
```

回传真实的场景名与阶段、primary/diagnostic/reader 标记、原始游标、CDP 发起源、完整像素差及请求数。不要用重跑的通过覆盖先前的失败。当前候选的原生 Windows、实体显示器、系统打印未经本机验证。

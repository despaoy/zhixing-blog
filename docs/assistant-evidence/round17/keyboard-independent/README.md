# #17 键盘序列兼容性补核
原交付的精确本地提交 6718fec19456fde178b86ee3f22af1badbbc1b55（git archive 独立目录）。在 Chromium 151.0.7922.34、Node 24.24.0、Playwright 1.62.1 下，原既有 320px 单测重跑 0/1，同样在 tests/studio-search.browser-cases.cjs:118:12 失败。此断言不是不必要的脆弱断言：正常 Tab 从「查看私人笔记」直接到关键词搜索，移动了原有导航顺序。用独立合成文章、真实 keyboard.press('Tab') 测得旧版 320/1280 两种宽度均进入 #mdFile，而非 #studioQuery；详见 keyboard-red*.log。

仅将 Markdown 模块放到草稿列表之后、整库备份之前，并在列表上加一句位置说明。冻结 article-studio.js SHA-256 `ccb641fb63109bcbb6e7b3de1269e29063f9ca06bb07b7e7a3889fb4ee648e10`，导入模块及其他生产代码不变、既有用例未改。同一原用例 1/1。独立日志 final-focus.log 在两个宽度都证实现有 query → category → reset → row 顺序、原 JSON 预览及原库字节保持。沿正常 Tab 可到新模块的文件输入；第一次用 Enter 触发浏览器真实 FileChooser，选合成磁盘文件，标题可键盘修改、源码只读且完整、Tab 到取消/Enter 原库不改。取消后原焦点回文件输入，然后 Tab 和 Shift+Tab 往返，Space 打开第二次浏览器原生 FileChooser；新预览再核对、修改标题、Tab 到确认/Enter 只新增，焦点是新稿链接；Enter 确实打开目标记录。私人笔记、壁纸状态、旧稿扩展字段未动；列表期间 JSON 预览保留；320px 文档无横向溢出。全程拒绝非环回静态资源 GET，断言无外部请求及页面异常。

探索性独立 keyboard-green.log 留存：极快取消后立即在 file input 上再次 Enter 曾一次未收到 Playwright filechooser 事件（当时文件输入焦点正确，先前取消也已生效；不能认定原生浏览器键盘激活抑制原因或用户实际故障概率），后续独立标准 Tab/Shift+Tab+Space 路径两宽度通过。本次没有以此为理由改现有用例或生产文件。未实测系统原生文件选择面板、屏幕阅读器、用户 Windows/Edge 或实体手机。

复跑：Node 可解析 Playwright、CHROMIUM_PATH 指定浏览器时，在独立临时备份内运行
```sh
node --test --test-name-pattern='^studio search: 320px keyboard-only filter' tests/app.test.browser.cjs
node keyboard-only.cjs /tmp/old/dist old
node keyboard-only.cjs /tmp/final/dist new
```
脚本第二次由正常 Tab/Shift+Tab 重新聚焦并 Space 触发选择。因为红/绿脚本使用可写合成文件夹，建议在临时目录运行。

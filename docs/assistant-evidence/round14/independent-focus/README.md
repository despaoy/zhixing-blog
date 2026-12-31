# #14 异步 close 抢走新编辑焦点

最初独立快照的 3 个渲染文件为 b9199584c/643da7688/a040c3882。追加修复只换独立副本的 `dist/article-studio.js`（见单文件 SHA-256）。无修改开发目录、数据或资源上限。

开发全套第 126/127 通过，失败是第一次返回草稿编辑后第二次粘贴超限正文，等待校样 source-only 超时。独立 Chromium 实测用正常用户操作复现：在关闭阅读预览后，新焦点已回到正文框；真实原生 close 稍迟派发，旧回调把焦点强制抢回预览按钮，导致两次真实按键投错目标（正文未接到 insertFromPaste，仍为短稿）。另一轮清空也因焦点被夺未生效。

脚本还提供了一个明确的交错复现：监听真正的返回按钮 click，在原应用程序的原生 dialog.close() 已完成、排队的原生 close 事件尚未触发时，受控将焦点移回正文并全选。没有伪造 close/click 或调用应用处理器。真实 close 的 isTrusted 为 true；旧回调抢焦点后，用 page.keyboard 发送 Ctrl+V 无法输入。修正版保持实际编辑焦点，只在丢失焦点时兜底返回 opener，已重开对话框也不受旧 close 影响。普通 Escape、回车和点击返回仍正确恢复 opener。输入检查来自真实剪贴板与可信浏览器键盘事件。

10 个无人工调度的正常粘贴—撤销—打开预览—返回—再次粘贴—关闭—清空循环中，旧版 3 次失效（2 次未粘贴、1 次未清空），候选 10/10。这个样本仅说明实际存在并修复了故障，不估算真实用户故障概率。另三组（受控 close、普通三种退出、快速重开）结果与期望一致。见 JSON 原始顺序记录。报告中的基线受控组 “ok=true” 意为预期的旧版错误被成功观察，并非旧版通过业务验收。

在相同 Linux Chromium 151.0.7922.34／Node 24.24.0／Playwright 1.62.1 下复跑：

```sh
export CHROMIUM_PATH=/path/to/chromium
node focus.cjs "$PRE_FIX_SITE_ROOT" focus-baseline.json  # 可能有正常路径失效（退出非零）
EXPECT_FIXED=1 node focus.cjs "$FIXED_SITE_ROOT" focus-final.json
```

仅测试 Chromium，不能代表实体触屏/所有浏览器事件调度。不改渲染、保存、下载、导入功能。

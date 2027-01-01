# 第17轮 · 单篇 Markdown 本机导入

[Issue #17](https://github.com/despaoy/zhixing-blog/issues/17)，精确用户基线 `ab4240d5f8b949fcb500d2ad94bdf6d86de4f78b`。[产品及测试 8a7764a](https://github.com/despaoy/zhixing-blog/commit/8a7764a62748d549d17eac9ecf369f448916122d)；[原键盘顺序补修6087cdd](https://github.com/despaoy/zhixing-blog/commit/6087cdd807179efaad8155f73f9e27d26108707f)。

## 实现与边界

- 基线真实 1280/320px 列表仅整库 JSON 输入；选择普通 Markdown 报非 JSON。新入口在草稿箱列表下、JSON 备份前。核对文件名/字节数/可改的标题建议/只读源码，确认才生成新 ID，仅新增一个本机记录，不改旧同名、原正文、其他未保存输入、私人笔记、壁纸或站点公开内容。标题取文件名建议、分类摘要留空，不自动剥标题行，不上传。
- 有效 UTF-8、1..16,777,216 字节（含已有 BOM），保留 CR/LF/CRLF、首尾空白、emoji、已有 BOM；拒绝非法编码、空文件、NUL/DEL/非换行或制表的 ASCII 控制字符、超限，提示保留原件/正确编码另存/分篇。不猜测或截断。源码每约16,384 UTF-16 单元分段，避免代理对/CRLF切断；文本框统一可见换行，不改变确认存入的原始字符串。16MiB是文件读入/核对上限，不是保证设备有足额 localStorage。写锁/真实配额/坏库拒绝，原预览可在处理后重试。符合这些限制的旧稿可无损往返，而非所有 #16 文件无条件恢复。
- 预览仅 read-only textarea/value 与文本元数据，脚本/图链/HTML/CSS 不执行也不触发资源，确认只走现有文章锁和唯一 ID，保护整个原库扩展字段和跨标签更改；已编辑稿的阅读预览还沿用既有安全 renderer。用户主动点击合法外链不是“自动请求”。实际网络只环回静态 GET。
- 独立红测试发现，在另一标签真实持锁＋当前列表暂存旧编辑的原生退出确认弹窗打开时释放锁，初稿会在最终离开前仍写入。修为预览与待提交 attempt 生命周期分离、beforeunload 同步撤回未提交锁请求，Stay 能继续核对但必须重新明确确认；真实离开/快返清理，不干扰过去已提交的写入或保存退出提醒。4种原生 reload/close×Leave/Stay 红版均1→2；候选均仅原稿，Stay 两种能恢复和手动新增一次。真实锁下双击等不会重复写；再次明确选择同一文件可以新建另外一稿。
- Root 完整回归抓到旧 320px 键盘筛选测试0/1（新输入置于列表前改变 Tab）。保留旧测试原断言，将单篇入口移动至列表后并在顶部明确文字提示，原 query→category→reset→row 顺序恢复，之后 Tab 到新入口。开发原+新增11/11同轮过；独审双宽度实际 FileChooser、Tab/Enter/Space、取消及明确新增均验证，JSON待确认预览保留。[红绿](keyboard-red.log)、[11项](keyboard-green.log)、[独立](keyboard-independent/README.md)。极快取消立刻第二个 Enter 一次未发 filechooser 事件（浏览器行为未定），常规Tab/ShiftTab+Space再选两宽过，未宣称原生系统 chooser 已验。

## 实测

- Astra/xhigh开发，Astra/ultra独审。在独立临时 Chromium 151.0.7922.34 / Playwright1.62.1 / Node24.24.0 的 1280×800 和320×800，实际本地文件选择、下载保存再逐字节检查。开发384B含BOM/合成公式/表格/围栏脚本图链混合换行，双宽导入/下载/再导入/刷新再下载相同SHA b6f5e578…，1,172,482B多段稿实际往返。最终新增10/10并额外原键盘，零外站访问。
- [独审28个命名场景和跨版实证](independent/README.md)：外稿595B逐字节、实际 #16旧版导出1,423,136B到全新窄屏资料，32段逐段核对再导出 SHA `28de597626a6f48dd3e94296aefbfb3280c03b25254ac4314a396328a8a1b376`；旧/私人库、壁纸原值不变。16MiB±1、真实配额不足释放后同预览重试、无锁/坏库、迟读/拒读、挂起写锁/取消/真实退出、并发新增、另一页旧稿更新等实测。不是缺磁盘权限实测或第三方编辑器GUI。
- 全部仅合成数据与本机，未测试 Windows 原生、实体手机、Safari/Firefox/第三方编辑器；没有真实数据、线上服务或发布。正式测试保留断言及期限。

```sh
node --check dist/article-markdown-import.js
node --test tests/*.test.cjs
node --test --test-name-pattern='^markdown import:|studio search: 320px keyboard-only' tests/app.test.browser.cjs
node --test tests/app.test.browser.cjs
python -B tests/browser_smoke.py
```
开发依赖/Chromium 配置见项目 README。独审脚本的复跑命令在各子目录。完整源散列见 fingerprints.txt；远程最终提交CI另核。

## 冻结最终完整回归

**216/216**（[55 Node单元](unit-final.log)、[6 Python整站](python.log)、[155实际 Chromium](browser.log)，含新增10，0失败/跳过）。最终浏览器完整运行 677.184s；这是混合真实功能测试运行时间，不是页面性能。此前 [中途完整回归](browser-pre-layout-fix.log) 遇原键盘顺序失败即停止（不是最终整套，保留失败）；[原定向红](keyboard-red.log)与独立红绿保留原断言。布局修复后全套从头运行，未删除测试或延长等待。精确最终散列 `fingerprints.txt` 全部通过；此前候选定向日志为阶段证据，不计入216。远程协作分支的精确 CI 提交后另核。

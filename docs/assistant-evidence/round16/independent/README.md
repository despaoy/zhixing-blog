# #16 独立回环浏览器复核

不需要发布、登录、读取作者资料或使用线上服务。合成数据放在各自的新 Chromium context。baseline.cjs 仅跑旧版；其余验证修正版。可在同一台已安装 Playwright 的机器分别以独立 dist 路径运行：

```sh
# 在仓库根目录执行；将 DIR 改成这些脚本放置的位置。
DIR=docs/assistant-evidence/round16/reviewer
export CHROMIUM_PATH=/path/to/chrome-headless-shell
# 若 Playwright 装在仓库之外，提供 NODE_PATH=/path/to/node_modules。
# 已安装 Pandoc (pandoc 在 PATH 中)。输出目录可不指定，默认写入临时目录。
REVIEW_DIST=/path/to/ec3eb3e/dist node "$DIR/baseline.cjs"
REVIEW_DIST=dist node "$DIR/candidate.cjs"
REVIEW_DIST=dist node "$DIR/backup-nav.cjs"
REVIEW_DIST=dist node "$DIR/controls.cjs"
```

common.cjs 提供临时回环服务、合成源稿、失败即停止的检查、真实下载读取。脚本依赖 Node、Playwright、Chromium；candidate.cjs 还调用 Pandoc 打开实际客户端下载件，按 GFM+TeX 解析。仅绑定 127.0.0.1 随机端口，页面所有非当前 origin 或非 GET 请求都会被阻断并让用例失败。默认不打开真实用户资料。示例路径可换；打包版本相对实测脚本仅调整浏览器、Playwright、dist 及输出目录的解析，未改变交互/断言/样本。

**实机范围：** Linux x64、Chromium headless shell 151.0.7922.34、Playwright 1.62.1、Node 24.24.0、Pandoc 3.1.11.1。宽屏与窄屏为 1280×800、320×800 CSS 像素，不是物理设备。未测试 Windows／NTFS、系统另存或同名提示、实体手机、Firefox/Safari、第三方编辑器 GUI 或线上服务。Windows 部分验证的是生成名规则与 Chromium 实际提供的名字，不是 Windows 操作系统验收。

**产品指纹：** 与基线 ec3eb3e 相比，dist 中只有 article-studio.js（SHA256 a44d5273d3a5b411fc47c0fb30f5065957a77d2630928bcf8b90089b03f97d6a）和 article-backup.js（9e72594e0c7be385753f07f219a097f39f89b51c42d096dcd7e146daa70f5383）改变。

- baseline.log 是旧版两个宽度：无单篇，实际文件只有两篇的 JSON 709 字节，未保存时拒绝下载。
- c3.log 是最终版：两个同名 ID 的 A（207 B，ce86ef50…）、B（45 B，0ffe2af0…）、未保存/离开返回的 A（212 B，d6e2e5d0…）在两个宽度上各自字节相等；文件只取本页正文，保持硬换行、围栏、LaTeX、表格和首尾空格。另有冲突中的旧编辑、新建无标题、混合 CR/CRLF/LF、命名边界。每笔主矩阵下载无新增 HTTP 请求、无 localStorage/IDB 方法调用，原始键值逐一不变。可用日志中的全 SHA 复算；未保存时浏览器字段中的换行为 LF，不能把未持久化编辑当作原始 CRLF 文件。
- backup-nav-red.log vs backup-nav-final.log：中间候选在已有 JSON 预览时下载 MD 会使确认按钮消失；最终版保持预览。已确认导入、等待其他页的真实 Web Lock 时，hash 离开→Back 与整页 reload 均不批准旧队列；若仅下载则原授权可在解锁后完成恰好一次。
- controls-final.log：正文超预览排版上限亦未截断，实际 408007 B，34b9e2ea190c4a6e432e49a7ccdd0d37c628a98a18757b69f2a2a0551cc270df；私人笔记和文章使用完全相同 ID、已通过 UI 上传的试验壁纸及存储扩展均未进入下载，IDB 内图片名称、ID、457882 B 及内容散列前后相同。正常按 Enter 保存不触发 MD，排队中的保存不能误触 MD，离开再恢复后可下载未保存输入。
- nameprobe.log 记录修订前的实测：Chromium 偶尔将建议文件名的 ZWJ 替成下划线（例如 emoji 组合，且系统还可能处理同名）。最终 UI 报“建议文件名，以浏览器下载记录为准”。它没有改动正文里的 Unicode。下载的可读格式通过独立解析器验证，并非 Windows/移动端/每个编辑器的排版外观保证。

最终主矩阵共检查 27 个真实文件（两个视口各 7 个，加 12 个命名样本、1 个专门的混合行尾样本）。两个并发/隔离负对照脚本另外读取 5 个实际下载；合计 32 个最终版下载。首次在并发启动条件下出现一次未到断言的 4 秒导航超时；放宽加载等待后独立重跑。没有删除失败的功能对照来取得通过结果。完整散列与大小在 c3.log、controls-final.log 中；backup-nav-final.log 的两份 207 B 下载均按相同 A 源稿逐字节对照。

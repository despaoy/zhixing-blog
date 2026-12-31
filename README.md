# 知行札记 · 个人博客

漫画手账风的个人博客，支持文章分类、搜索、归档、写笔记以及壁纸轮播、上传与选择。

## 本地运行

这是无需安装依赖的纯静态网站（HTML、CSS、JavaScript）。

```bash
git clone https://github.com/despaoy/zhixing-blog.git
cd zhixing-blog
python -m http.server 8000 --directory dist
```

然后访问 `http://localhost:8000`。

## 项目结构

- `dist/index.html` — 网页入口和基础布局
- `dist/app.js` — 文章、搜索、归档及本地笔记管理
- `dist/manga.css` — 漫画手账视觉主题及响应式布局
- `dist/wall.js` — 壁纸设置、轮播和本地上传
- `dist/wallpapers/` — 四张内置壁纸资源

## 数据说明

本地笔记和设置使用浏览器的本地存储，自定义壁纸使用 IndexedDB。它们不会自动同步到 GitHub 或其他设备。部署时将 `dist` 目录作为静态网站根目录即可。

本仓库是已部署站点前端源码的独立副本，不包含原托管平台的专属部署配置或凭据。

## 开发与验证

网站运行仍不需要安装依赖。使用 Node.js 24 可执行零依赖回归测试：

```bash
node --check dist/app.js
node --check dist/wall.js
node --test tests/*.test.cjs
```

需要浏览器、IndexedDB 和移动窄屏实际回归时，可选安装开发依赖：

```bash
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python -B tests/browser_smoke.py
```

如需进一步验证笔记同条修改冲突、并发保存及原始数据导出，可运行 Node 浏览器回归（Playwright 仅作为开发依赖）：

```bash
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
node --test tests/app.test.browser.cjs
```

可通过 `CHROMIUM_PATH` 为 Node 浏览器回归指定现有 Chromium。

浏览器测试启动本机临时 HTTP 服务并使用独立浏览器上下文、合成笔记与仓库自带的示例壁纸，不访问已有浏览器资料。也可以通过 `CHROMIUM_EXECUTABLE` 指定已安装的 Chromium。CI 检查仅构建测试环境和执行检查，不发布站点。

笔记导出为 JSON，不包含壁纸。更换设备或站点地址前，请在「写笔记」中导出并保存备份；新浏览器可在同页选择「导入笔记备份（JSON）」，预览新增、重复及冲突数量，再确认仅新增。单个文件最大 5 MB，同 ID 的现有笔记不会被覆盖，也不会清空或上传数据。若发现本地存储异常，请先下载原始数据，不要通过清空浏览器来解决。

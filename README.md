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
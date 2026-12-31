# Issue #4 · 星轨手账改版的合成浏览器对照

以下为隔离 Chromium 158.0.8127.0 的实际页面截图（同一组人工合成笔记、仓库原壁纸、同主题、同尺寸），由原 PNG 转为同尺寸 WebP（仅格式压缩，未重绘、未裁切）。桌面 1280 × 900，窄屏 320 × 800。新封面使用 CSS 纸面、胶带、明信片取景及原创内联 SVG 猫贴纸，没有新增外部素材/图像请求。真实个人笔记未使用。原截图/压缩文件 SHA256 与尺寸见 [capture-manifest.json](capture-manifest.json)。

|场景|旧版|新版|
|---|---|---|
|桌面首页|[查看原尺寸](before-desktop-home.webp)|[查看原尺寸](after-desktop-home.webp)|
|桌面阅读页|[查看原尺寸](before-desktop-article.webp)|[查看原尺寸](after-desktop-article.webp)|
|桌面返回目录|[查看原尺寸](before-desktop-return.webp)|[查看原尺寸](after-desktop-return.webp)|
|320px 首页|[查看原尺寸](before-narrow-home.webp)|[查看原尺寸](after-narrow-home.webp)|
|320px 阅读页|[查看原尺寸](before-narrow-article.webp)|[查看原尺寸](after-narrow-article.webp)|
|320px 返回目录|[查看原尺寸](before-narrow-return.webp)|[查看原尺寸](after-narrow-return.webp)|

[桌面新版首页](after-desktop-home.webp) · [窄屏新版阅读](after-narrow-article.webp)。

## 同浏览器冷上下文资源

[旧版记录](before-home-resources.json) · [新版记录](after-home-resources.json)。两尺寸均为本地环回 HTTP 200；请求保持 10 个（HTML 1、CSS 2、JS 6、壁纸 1）。正文 932,132 → 948,765 字节，增加 16,633（约 1.78%）；浏览器 transfer 935,132 → 951,765 字节。壁纸 462,960 B、HTML 10,725 B 不变；新增仅内嵌矢量/CSS 和导航逻辑。未测线上时延。

## 返回位置与焦点

[实际导航记录](navigation.json)：18 个合成笔记，搜索“观测手记”，第 13 章卡片，窗口高 700px。旧版浏览器原生后退已回到各自列表离开位置，前进文章保留 640px，但焦点均为 BODY，页面自己的“返回”跳 #articles 顶部 0px。新版页面返回 320px 下 #home 3275→3275px，1280px 下 1576→1576px，焦点正确恢复 #post/sky-12；文章聚焦标题，原生历史仍保留 640px。不是将旧有浏览器滚动行为算作新功能，也不以不同布局绝对高度作性能比较。

采用 `tests/journal_capture.py` 可重复采集本地合成数据；原真实个人数据不参与，不部署、不联网采集访客。

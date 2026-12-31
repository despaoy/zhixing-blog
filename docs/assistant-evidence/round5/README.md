# 第五轮 · 本地文章草稿与阅读预览

关联 [Issue #5](https://github.com/despaoy/zhixing-blog/issues/5)。

以下是 Linux Chromium Headless Shell 151.0.7922.34（Playwright 1.62.1）实际浏览器的合成内容：只使用仓库现有示例壁纸和人工构造的文章，不包含私人笔记、真实用户资料或外部图片。原始 PNG 转为完整尺寸 WebP（质量90，未裁切、未修改界面），源图及交付文件 SHA256 见 [capture-manifest.json](capture-manifest.json)。

| 流程 | 桌面 1280×900 | 窄屏 320×740 |
|---|---|---|
| 本机草稿箱 | [截图](1280-studio.webp) | [截图](320-studio.webp) |
| 编辑文章 | [截图](1280-edit.webp) | [截图](320-edit.webp) |
| 阅读预览，返回编辑 | [截图](1280-proof.webp) | [截图](320-proof.webp) |

320px 下页面实际宽度 320px，预览对话框 304px。打开预览时焦点落在「返回编辑」，关闭后回到触发按钮，现场输入保留。桌面同样验证；本机直接打开 file:// 也进行了实际保存、刷新读回合成文本的验证。原始 [焦点及布局测量](navigation.json)。

本轮新增独立文章草稿库，公开目录仍只显示仓库示例文章。预览不会写入草稿、笔记或公网。后续后台尚未实现，浏览器本机数据并非加密或跨设备备份。验证步骤及完整测试结论以根目录 ASSISTANT_HANDOFF.md 为准。

同一 Chromium 151 的冷加载实测：[资源清单](home-resources.json)。首页请求 10→11（新增同源 article-studio.js），响应正文 948,769→963,746 B（+14,977 B，1.58%），既有唯一壁纸 462,960 B 不变。没有新增远程资源请求；响应字节不代表首屏实际耗时。

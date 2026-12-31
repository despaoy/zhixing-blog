# 第六轮 · 文章草稿独立备份

关联 [Issue #6](https://github.com/despaoy/zhixing-blog/issues/6)。以下是 Chromium Headless Shell 151.0.7922.34 的实际页面组件截图，全部为人工合成稿件，未读取真实私人资料；PNG 原始像素/文件不变。

- [导入预览](draft-import-preview.png)：三篇备份，新增1、重复1、冲突1，确认仅新增或取消，明确不含私人笔记、壁纸和未保存稿。
- [误选私人笔记](wrong-notebook-file.png)：错误明确指出应到私人笔记导入，无修改提示。[图像散列](capture-manifest.json)。

新增独立带类型与版本的 JSON，导出七字段白名单，保留源文、换行与元数据。导入先核对类型、结构、唯一 ID，再预览、确认，真实跨标签锁内重读，只添加已明确预览同意且仍不存在的 ID。重复/冲突跳过，零新增不写原始存储；取消或离开撤回未写入导入。不会修改私人笔记库、壁纸 IndexedDB 或公开列表。编辑器中未保存输入不会伪装成已备份，提供保存提示；草稿恢复到空白浏览器后可继续编辑。

独立 Chromium151 评审共18组通过；[独立实测日志](independent-pass.log)、[附加场景](independent-extra-pass.log)、[新增浏览器定向回归日志](independent-official-targeted.log)。实际触发6.5M ASCII 字符 localStorage 配额失败、5,400,222 B 合法中文备份往返、真实 IndexedDB 合成壁纸与两类 JSON 下载隔离、真实锁/并发冲突/取消，以及快速离开并后退8/8；扩展字段并发更新仍保留旧版编辑保存的严格全记录冲突保护。所有请求仅本机测试服务器，未发布。完整冻结版测试及远程 CI 详见交接记录。

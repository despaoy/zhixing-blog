# #13：离开编辑器后，列表刷新/关闭是否会无声丢稿？

基线 878b32463e79892cd082cc7e9398d0cde0b438ab（已含用户第12轮 Windows Edge 复测，54单元+105浏览器通过）。[产品与回归 6721c5f](https://github.com/despaoy/zhixing-blog/commit/6721c5f38cbbcbdd992206160df5287f7f810f93)。开发、独立审查均真实 gpt-6.2-astra/ultra；负责人核验最终哈希与 Git tree。

## 原版实证及耦合
从原 route/rememberView 阅读：编辑字段存在 tab 内 visitCache，history.state 只保存 opaque token；编辑器 snapshot 停止直接退出 guard，随后 list 未挂专门提示。笔记在异页改/删原记录时不拾回旧 snapshot，文章保留原 base 并提示冲突；不是持久草稿备份。本轮不改变后两者既有规则。
- [开发实测](baseline.log)：Chromium 151.0.7922.34（Linux），两类×Back 各恢复原输入；进入列表后原生刷新、真正关闭标签页各无确认且原输入不复存在，两库字节不变。
- [独立基线](independent/baseline.log)：两类×新建/已有，Back 4/4 恢复，列表 reload/close 8/8 无提示丢失。说明是未保存输入丢失、不是已存库损坏。原草稿箱普通备份说明不是本次编辑风险提示。

## 修复与真实反例
列表只在关联有未存访问时告知“只暂留在此标签页，刷新或关闭会丢失”，并在可验证时提供 **返回编辑** 按钮，依据原 history token/真实 Navigation API entry，不重新打开相同 URL 造成串稿。提示获焦点，窄屏可见。相关列表的实际退出用浏览器原生确认，选择留下仍能继续编辑；接受退出后的 pagehide 清理全部内存暂存，未改、已保存、明确取消、无关页不反复弹。编辑器提示同步更新。未保存正文不进入列表、URL、history.state、sessionStorage 或另一类数据；没有自动写入、上传或发布。
独立审查中实际发现并修复（日志按阶段标记，不把中间候选当作最终）：
1. 同一列表两侧不同访问，另一空白/明确取消不能挤掉仍未存的第一份；同一 hash 的不同访问之间真实 popstate 不一定触发 hashchange。
2. 重复截断前进历史五次，失效收据挤走可达的较早稿：旧候选 0/12，补修 12/12。左右方向独立保留，不猜测未知方向。
3. 模拟无 Navigation API，归档因另一标签真实 storage 事件重绘，不得复活旧前进项；只延续实际已展示的未知方向来源。受控同任务三次点击不允许错误 Back，校验真实地址与 visit。
4. 原笔记 Back 时仍聚焦的 textarea 在卸载过程晚发 change，原 guard 已 stop 却再次注册，导致无关关于页刷新误弹；保存 snapshot 后 dispose 旧挂载避免重挂，撤回排队写；文章本就 dispose。见 [独立中间反例](independent/intermediate.log)（含真实对话框和受控事件跟踪，非实际用户发生频率）。

## 验证与复跑
最终产品 app.js SHA-256 7be1c6da7620a1cd904b02c02acd6231dc19864f4b7ef3b08e6d728632c6d51b、studio c342f2a7aa3864e506c69d31e2b85b52697820c159eee5cb716f2bb4e9261beb，[全部指纹](fingerprints.txt)。Node24.24.0/Playwright1.62.1，Python3.12.16/Playwright1.62.0，Chromium151.0.7922.34；环回服务和各测试隔离的一次性浏览器资料，只用合成文本。

```sh
# 事先安装 npm playwright@1.62.1、测试用 Python requirements，并准备浏览器
export CHROMIUM_PATH=/path/to/chromium
node --test tests/*.test.cjs
node --test --test-name-pattern='parked editor' tests/app.test.browser.cjs
node --test tests/app.test.browser.cjs
CHROMIUM_EXECUTABLE="$CHROMIUM_PATH" python -B tests/browser_smoke.py
# 基线另建临时目录，原版不会被修改
OLD=$(mktemp -d)
git archive 878b32463e79892cd082cc7e9398d0cde0b438ab dist | tar -x -C "$OLD"
node docs/assistant-evidence/round13/baseline.cjs "$OLD/dist"
node docs/assistant-evidence/round13/independent/independent.cjs "$OLD/dist" before
```

独立审查用真实浏览器最终 70 个分组全过（有交叉场景，不相加到正式套件）；[最终逐组日志](independent/final.log)。其中 19 基础矩阵、10 主流程、8 file://、4 两稿旁支、6 双稿/同 hash/320px、12 截断、4 归档、2 聚焦 Back、2 受控快点、3 跨文档/校准。证据脚本按如下各传入最终 dist：
```sh
cd docs/assistant-evidence/round13/independent
# DIST 应为候选 dist 的绝对路径，CHROMIUM_PATH 同上
node independent.cjs "$DIST" candidate
node adversarial.cjs "$DIST" candidate
node file-entry.cjs "$DIST" candidate
node side-visit.cjs "$DIST" final
node side-dirty-cancel.cjs "$DIST" final
node dual-and-320.cjs "$DIST" final
node truncate-forward.cjs "$DIST" final
node archive-legacy.cjs "$DIST" final
node focused-back.cjs "$DIST" final
node rapid-legacy.cjs "$DIST" final
node bfcache.cjs "$DIST" final
```

320×640 窄视口实际提示可见、焦点在提示，Tab 到返回按钮、Enter 恢复正确访问。关闭用真实 runBeforeUnload，不用强制销毁或伪派发证明；刷新取消和继续编辑、确认离开和重新打开分组验证。受控 API 缺失、事件时序不是 Firefox/Safari 实测。尝试 BFCache 后的 Back 清理无复活，实际 pageshow.persisted=false，不能声称真 BFCache 命中。实体手机、系统进程强杀、崩溃、浏览器恢复已关标签、Windows Edge 待实机；提示不是自动备份。

正式冻结后全套串行： [Node 单元54/54](unit.log)、[Python全站6/6](python.log)、[真实 Chromium123/123](browser.log)（含新增18条），合183/183、无失败或跳过。独立70组单列。未部署站点。

# #16 CI 独立定向复核

故障：远程 CI 53053589983 / job164281534957 / 28a3d4e 的最后一个单篇 Markdown 测试在文件下载前等待 "预计新增 1 篇" 超时。两份产品源码在测试修订前后完全不变。直接运行同样的 fixture、列表点击、setInputFiles 与等待序列，而非用预置成功状态替代它。

源码：本地基线 87f4a6b（git tree 624be0252804e26f94166ba75b49e33d09d22f9d；等同远程 28a3d4e 的树）。已 archive 隔离其 dist/tests。测试旧 SHA256 dbefc0e11c955b0f073935415d98d39c54868ddcf2f8c266524446c46e322f53，第一次修订版 c888bfcfd5fa0557a7eff12252c90f06f3065fab5f0ce77d4378a7d59bdbb093；最终又将确认按钮限制到已挂载编辑器，SHA256 3aa58cde4b8e44cc058052924a3e3f4c10a050df310d6476b42e83eeddd73fee；产品 article-studio.js a44d5273d3a5b411fc47c0fb30f5065957a77d2630928bcf8b90089b03f97d6a、article-backup.js 9e72594e0c7be385753f07f219a097f39f89b51c42d096dcd7e146daa70f5383、app.js b9199584c109c5ac733b88cc3eb833383813c4d713d7b4ceb92c25f3d10e3512。

环境：Linux Chromium 151.0.7922.34（headless shell），Node 24.24.0 / Playwright 1.62.1，320×800 CSS px。测试只用环回静态服务器和人工数据，新 context，拦截外部网络；不调用生产站点。无修改 timeout 或产品。Node/Playwright、Chromium 安装好后从仓库根运行，以下 DIR 改成证据目录。

    DIR=docs/assistant-evidence/round16-ci-fix/reviewer
    export CHROMIUM_PATH=/path/to/chrome-headless-shell
    # 若需要，export NODE_PATH=/path/to/node_modules
    REVIEW_DIST=dist N=40 STOP=1 MODE=red node "$DIR/passive-natural.cjs"
    REVIEW_DIST=dist N=25 STOP=1 MODE=red node "$DIR/direct-natural.cjs"
    REVIEW_DIST=dist N=15 MODE=green node "$DIR/direct-natural.cjs"
    REVIEW_DIST=dist node "$DIR/native-hold.cjs"

- red1.log：正常 CPU（无事件延迟）且观察原生导航/输入、DOM mutation。在第6个新 context 原断言确实超时，前5次通过。失败路径进入目标 URL、旧 input #2 变为新 input #4，但 document 从未收到文件 input/change；新编辑器 status 与 error 均空，不曾下载。两库原始字节一致。没有证据显示新输入正常获选而其导入预览被 "迟到的 hashchange" 取消。被动探针可能改变调度，不应把 1/6 解释为实际故障率；但超时真实自然发生，不靠延迟路由。远程没有同样粒度的 trace，不能宣称已观测其具体事件次序。
- 受控 native-hold.cjs：延后一次真实 hashchange 的产品 route 回调而保存原始 isTrusted=true event 对象，无重新派发合成事件。使用真实 click、Playwright 真实文件选择（buffer 走其标准 setInputFiles 路径；不声称是原生 OS chooser）、浏览器下载和 Web Locks。原 locator 可以选到旧 list input；它被丢弃后新编辑器状态为空。修订 locator 等待目标 hash、独有正文表单、摘要和正文，并限定备份面板到已挂载的编辑器，因此同样延迟下不会选旧 input，原字节下载和显式确认导入均通过。
- 这是测试用例绑定元素的生命周期竞态，不是新 MD 下载 cancel/apply 失败。不能将 URL 等待当作编辑器 readiness；只等 shared #articleImport 也不够。源码同步 mount 完毕之后才可选 scoped input，且导航无后续操作；无须绕过产品的旧访问任务失效保护。
- direct-natural.cjs 多加每个实际 input 的直接监听，便于记录已断开的旧节点收到的文件事件；green 使用修订版入口等待及 scoped locator，且仍检查下载字节/文件名、预览不变、两库存储和显式确认后的精确数据。

- 直接监听输入的辅助自然重复：旧定位完成6次通过，修订定位完成5次通过；均无超时。本次停止尚未完成余下次数，在产品全量回归前让出资源。它们不推翻 red1.log 的自然复现，也未增加失败节点身份的观测结果。辅助 CPU=4 的旧定位另11次通过后主动停止；同样不计为完整重复批次。

最终确认按钮 locator 的额外收紧与独审等价，因为独审在预览完成后确认期间没有再导航；该收紧更明确地阻断其他页面同 ID。修订没有延长原 30s Playwright 等待或删除实际下载/私簿/显式写入断言。

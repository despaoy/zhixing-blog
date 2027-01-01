# #23 CI 冷启动/深链接回归：独立复核

复核基线是远端交付 6d3ec39 对应 Git 树 8c2b6402fa1c094ae8899ad75b6b6764d4519b81（本地镜像 HEAD bdf48cc014b7d2b6057ff924234854a59f60afda）。候选业务 app.js 的 SHA256 为 36cf30428cf1bc46eddaf98ccaefef2f760c263d30abede7d724c11498718001；其余事务与备份业务文件不变，逐项核对 source.sha256。Linux x86-64、Chrome for Testing 151.0.7922.34 headless、Node 24.24.0。只用环回服务、合成记录及临时隔离浏览器页。

## 自然故障及边界

| 实际 goto → goto(fragment) → reload | 交付基线 | 修订业务 |
|---|---:|---:|
| 无额外导航监控，原 30 秒标题断言，五个隔离上下文并行重复 | 30/40 | 40/40 |
| 另一次被动监听 framenavigated、各命令返回时记录实际 URL | 29/35 | 35/35 |
| 先确认实际文章已显示、URL 为目标，再刷新（两版相同门槛） | 25/25 | 25/25 |

16 次基线自然失败均为同一个等待 .article-title 超时 30 秒，最终 URL 为根路径，渲染的是首页，且没有页面异常。被动记录的六次失败中，fragment goto 返回时 URL 仍是根路径；部分随后才出现真正的 #post/point-dg 导航事件，接着刷新重新打开了根路径；部分没有出现目标片段事件。实测支持**导航尚未落在目标就发出刷新**的测试调度窗口。这不是延长等待时间解决，而是刷新之前证明真正打开目标正文，刷新后重新核对标题、路径以及可用的六篇公开文章目录。额外新增从空白文档直接深链接再刷新。远端 CI 没有提供该内部导航顺序，不能把本地故障发生率、具体浏览器时序或下面受控场景断言为远端唯一根因。

## 独立受控业务缺陷：9 项

在独立第三页打开真实 IndexedDB readwrite 事务，一个 get-success→get 链暂持事务，不写记录，显式释放前其余页的 readonly 事务真正排队。基线 2/9，候选 9/9：

- 公共文章直达/刷新/点击目录回退/浏览器 Back，私人笔记事务仍持有。基线阻塞于不相关的私人读取，修订版这四步均正常且原库无变化。
- 公共、私人笔记、文章稿三个路由，等待期间在同一 URL 调用真正的 history.pushState，观察 Navigation API key 确实变化；基线挂在“正在打开…”，释放后仍不渲染；修订版正常。
- 从两个真正同 URL 历史条目做浏览器 Back，观察实际 popstate、key 改变、地址不变，释放后正确打开原稿，绝不写存储。
- 两个私人编辑器分别切往被真实事务阻塞的另一私有范围，旧表单立即从 DOM 移除；在目标尚未读完时 Back，原来的未保存正文仍在，原始存储不变。旧版此两项原有保障仍通过。
- 用损坏的合成私人库制造真实延迟的诊断：公开文章实际显示时事务尚未完成；释放后等待真实 readonly 完成和损坏恢复提示，再核对原标题节点 identity 及 URL 未被重建，原始损坏字节未改动、未显示私人正文。另一次从公开文章转到另一范围的正在编辑的文章编辑器，释放旧诊断后原表单和文字保持、不出现错误范围的笔记恢复提示。

这些是有意控制的实际浏览器操作，不伪造渲染、Web Locks、IDB 结果或浏览器导航事件；不能把同 URL 条目变化直接当作上面自然导航故障的实际根因。业务上的修订分别消除公开视图的私人存储前置依赖、避免过时诊断重绘已渲染视图、在权威数据路由中重新处理仍为当前的 key 变化。

## 保存保障与负控

原 #23 的独立持久资料实验重新运行 6 种（两仓，各不同记录新增、同记录编辑、编辑与导入；同样受控旧缓存；一组真实锁顺序），6/6 通过，重启 Chromium 后重新打开逐篇正文和下载 JSON。见 stale-write-regression.jsonl。此处不与全量站点测试重复计数。

隔离的故意错误实现分别恢复公共路径私人存储依赖、忽略 entry key 变化、重绘已显示的公共标题、错误应用旧诊断、保留离开范围的私人编辑控件。负控结果保留真实停留状态、节点身份/提示检查及合成编辑器原值。未在交付树中修改代码。未测试 Windows/Edge 或其他浏览器，未读取真实个人内容。

## 入口与日志

route-audit.cjs 支持 native-untraced、native（被动导航记录）、native-ready（刷新前验证文章）、controlled。最后参数可选逗号分隔受控名称。以新的结果文件运行，例如：

    NODE_PATH=... CHROMIUM_PATH=... node route-audit.cjs /path/to/dist /tmp/before.jsonl native-untraced 40
    NODE_PATH=... CHROMIUM_PATH=... node route-audit.cjs /path/to/dist /tmp/trace.jsonl native 35
    NODE_PATH=... CHROMIUM_PATH=... node route-audit.cjs /path/to/dist /tmp/ready.jsonl native-ready 25
    NODE_PATH=... CHROMIUM_PATH=... node route-audit.cjs /path/to/dist /tmp/controlled.jsonl controlled
    NODE_PATH=... CHROMIUM_PATH=... python mutations.py /path/to/dist /path/to/this/evidence

baseline-native/candidate-native 是原顺序无监控重复；traced-* 是被动监控与已打开文章的重复。baseline/candidate-controlled 与 -late 是相同九个控制场景。verify-evidence.py 检查已有日志各项完整性与计数。

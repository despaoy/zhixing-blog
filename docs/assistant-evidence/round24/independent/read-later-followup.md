# #24 全量回归中历史收藏用例的独立诊断

第一次全量回归仅一项历史用例失败：断言 `#laterCount` 应为「1 篇文章」，实际「0 篇文章」。其此前等待的是 `a.post[href="#post/..."]`，但原目录与稍后阅读中同时使用此选择器；可在切页完成之前误取旧目录链接。这不是存储写入收据，也不是对新阅读收藏的就绪判断。

**30 次自然运行：** 从原 fixture 中复制该用例，在临时目录保留原通用链接等待并记录原时点的计数，再独立等待新页实际收藏链接及原精确计数。30/30 自然运行均通过，没有再次观察到原时点的 0。保留原有的分别观察原生 IDB、提交次数、私人存储无改动、静默请求断言。不能把未复现的自然次数声称为故障复现。

**5 次受控调度：** 不改产品代码，真正点击收藏与按 Enter 导航，屏蔽写者唯一一次 BroadcastChannel 通知，读者明确仍显示未收藏。第三页用真实 readwrite IDB 事务，仅循环 get()，暂时占着读取的顺序。暂存浏览器实际产生的 hashchange 回调，验证旧选择器当时匹配的是 #posts 下的目录链接；hash 已经是 #later，但 #laterEntries 下尚无对应链接。然后放行真正的路由回调：

- 5/5 在新页原断言时点精确得到「0 篇文章」。
- 5/5 放行事务后实际 `#laterEntries` 出现正确 ID，精确计数为「1 篇文章」，只出现一条卡片。
- 两页/独立第三页原生 IDB 中的数组保持相同，无额外写入。写者一次有效提交，读者及占锁页零次；两份合成私人库未变化；浏览器加载后零 HTTP 请求。

这证明通用选择器提前完成与异步权威读取同时存在时，可以出现全量日志所示症状。不是对原自然失败唯一原因的证明，也未改变异步读取的产品逻辑或取消原精确断言。修订等待 #laterHeading 及 #laterEntries 下的特定链接，使断言确实针对目标视图。

浏览器 Chrome for Testing 151.0.7922.34 Linux headless；产品 app.js SHA-256 `afea8535b31f686f8f2ad7df16af9d37d334824f4376e3b4e948d31c5eaf2a9b` 与 #24 冻结版一致。Windows/Edge 未测。自然日志 `read-later-natural.tap`，受控日志 `read-later-controlled.jsonl`。使用独立探针时提供 Python Playwright 和 `CHROMIUM_PATH`；自然复核需要 Node Playwright 及相应 NODE_PATH。

```sh
python read-later-natural.py /path/to/checkout
python read_later_hold.py /path/to/checkout/dist 5
```

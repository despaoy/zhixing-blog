# 隔离副本负控的复验

以下修改仅用于独立副本，不进入产品或冻结测试。须备份或复制 dist/tests 到临时目录后运行。如自然 file 文档落在整域不同的 browser storage area，可据日志区分能力分支，不计为程序集 bug 负控命中。

1. **HTTP 删除真实应用监听负控**，在副本 dist/app.js 的原 storage handler 把唯一一行 `if(event.key!==DRAFT_KEY&&event.key!==null)return;` 替换为无条件 `return;`。运行 `node --test --test-name-pattern='^topic filter: same HTTP origin' tests/app.test.browser.cjs`。真实跨文档 storage 事件字段通过时，失效标签的 UI 必须仍被原 .empty 等待检出；见 dev-negative-http-final.log。
2. **File 没有可见事件的控制模拟**，副本测试 `ctx.addInitScript` 中在创建 `topicStorageEvents` 前，插入：

   ```js
   if(location.protocol==='file:')window.addEventListener('storage',event=>{
     if(event.key==='zx-drafts')event.stopImmediatePropagation();
   });
   ```

   保留生产 app 和真实写入完全不变，运行 `node --test --test-name-pattern='^topic filter: actual file entry and another tab' tests/app.test.browser.cjs`。只模拟 app 与观察器的不可见事件；不伪造任何 storage event。若真浏览器共享 bytes，测试必须明确区分观察不到 event、只能验证实际导航恢复，不能冒充即时同步。见 dev-controlled-unobserved-file.log。
3. **文件 reload 产品主动清空负控**，副本 dist/app.js 文件末尾追加 `window.addEventListener("beforeunload",()=>localStorage.clear());`。运行 `node --test --test-name-pattern='^read later: local file' tests/app.test.browser.cjs`。即使下次 file bootstrap 五键全空，实际 clear 记录仍要拒绝；见 dev-negative-reload-beforeunload-clear.log：观测到实际 clear，明确拒绝。另 pagehide 版本的单轮未观测到实际调用且自然全空（dev-negative-reload-clear.log），不计为负控命中或作为没有清空的证明。
4. **文件 bookmark-only 缺失负控**，在副本 `tests/read-later.browser-cases.cjs` file bootstrap 采集 `laterFileBeforeBoot` 前插入：

   ```js
   if(location.hash==='#later'&&localStorage.getItem('zx-wall-state')!==null)
     localStorage.removeItem('zx-read-later-v1');
   ```

   同样运行 file read-later 定向测试。其他 prior keys 仍在的 scope 必须拒绝只少收藏的部分 store。若浏览器自然整域全空，该副本当轮未施加 mutation，本身不算捕获负控。见 dev-negative-reload-partial.log。

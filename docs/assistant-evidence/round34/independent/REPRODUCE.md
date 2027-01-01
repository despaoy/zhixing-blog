# #34 独立验收：复现说明

开发注册用例不参与这里的断言。本目录只包含合成测试，不需要真实草稿、私人笔记或网络服务。从 Git 的确切归档运行页面，浏览器仅访问临时回环站点；真实旧页的四个入口文件另按其历史 Git blob 核对。

## 布局及固定版本

在干净临时目录创建 `review-baseline`、`review-candidate`、`legacy-pinned`、`review-evidence`。用 `git archive` 将下列版本分别解包到对应目录，再将本证据目录放入 `review-evidence`。将 Playwright 置于父目录的 `node_modules`。若可执行文件不在测试环境的默认布局，请设置绝对路径 `CHROMIUM_PATH`。

- `review-baseline`：owner `c3167ae70fdbfeacee6c836c13e70c892a16b339`，tree `2a332212fd787adc028cd2ba2dcb5a3acf159e28`。
- `review-candidate`：产品 `a94bb37bbe2ae5375ddb45167a515d42dad4a389`，tree `62e6d2742c61df7ef49098bfb74077fae6e0865a`，不包含后来注册的 #34 测试。
- `legacy-pinned`：`ad9e878` 的 `dist`；基线的 `tests/legacy-dist.cjs` 对其四个入口执行 Git blob 验证。
- 浏览器：Chromium Headless Shell 151.0.7922.34。测试脚本从基线复用的只读/写入、原生锁队列检查及旧页固定文件配送 helper，不导入开发方 #34 断言，也不伪造应用提交成功。

## 运行

在 `review-evidence` 目录执行，建议各组**串行**：

```sh
node baseline.cjs
OUTPUT=core node candidate.cjs
GROUP='^(edit-confirm-reopen-import-private-320|delete-colliding-ids)' OUTPUT=serial-repeat node candidate.cjs
GROUP='^(same-title|native-put|cancel-before|unrelated-row|history-|review-untouched|genuine-legacy|real-)' OUTPUT=extra-run node candidate.cjs
python3 mutations.py
sh mutate-run.sh
python3 assemble.py
```

`mutations.py` 只在兄弟目录 `review-mutants` **拷贝**产品代码并施加一处有意错误，不会修改任何产品归档。负控预期由相应正控断言拒绝；不能把无关启动错误当成检出。测试创建的浏览器资料/下载都在临时目录中。

## 观察边界

- A、B 页在同一 browser context，彼此真实可见。B 页更新用普通编辑表单；此版本没有文章草稿逐条删除按钮，删除及需要卡在持锁区的二次变更通过 B 页原生 IndexedDB 读写事务，更改**合成**权威行，并发送既有变化通知。这不是对一个不存在的“删除按钮”做点击测试。
- 确认保存、Esc/返回、路由、草稿箱、下载和新资料恢复均走实际页面入口。判断真正保存使用独立读取的权威原始数据、事务 `complete/abort`、`put` 计数，而不单凭成功提示。完整备份按原协议只含七字段，不把旧扩展复制到新稿。
- 仅在 ID 冲突测试中将生成器设成可预知序列；这不是模拟成功保存。另有原生生成器正常路径和持续冲突后的有限失败路径。缺锁有“原生不安全源的上下文”及显式切换特性的两类，后者便于在同一页同一输入恢复后重试。
- 没有浏览用户本机或线上站点。不声称实测 Windows Edge、Safari、真实输入法、读屏、移动设备、磁盘断电、浏览器清理后的无备份恢复。

补充：独立冷档配额的原阈值单独复核可运行 `GROUP='^real-quota-' OUTPUT=extra-retry node candidate.cjs`。确定性负控命令为 `node unit-negative.cjs`（先运行 `python3 mutations.py`）。原运行中个别初始入页及回环解析未成功，见 `summary.json`；只计命中预期产品行为断言的浏览器变体，和单位层分开报告。

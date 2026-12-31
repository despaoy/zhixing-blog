# #11 CI 修复：接受弹窗并不等于保存结束

[原失败 run 53031141694 / job 164207590164](https://github.com/despaoy/zhixing-blog/actions/runs/53031141694/job/164207590164) 检查的是 `699d4f99a770e794c858046026d64518e97ee94e`。单元 54/54、Python 浏览器 6/6，Node 浏览器 68/69。失败处是两页同意无锁保存后的 `#body.isEditable()`，不是存储条数、正文或导出断言。

**修复 `c8b22d55a5b392173fbc34d141b3d0823c4bd532` 只改一项已有浏览器测试。** 原生确认返回后，界面先显示“正在保存”并禁用六个控件，再让出一个浏览器任务，复读、验证并尝试写入。Playwright 的点击可以在让出的那一刻结束。旧测试有时检查的是这段正常等待，不是最终能否继续编辑。受控探针确认了这个顺序；并非假设每次红灯都源自丢失输入。

## 复现、修复与反例

环境：Linux、Node 24.24.0、Python 3.12.16、Playwright（Node 1.62.1 / Python 1.62.0）、Chrome Headless Shell 151.0.7922.34，隔离同源上下文、真实原生确认框和合成本地笔记。以下为单一目标用例的独立进程结果，不加进全套数量。

| 条件 | 原测试 | 修复测试 |
| --- | --- | --- |
| 不加延时，反复打开全新上下文 | 5/10 过，5 次均在旧文件 63:45 提前发现不可编辑 | 15/15 过 |
| 仅将同意保存后原本的 0 ms 定时器延至 450 ms，无拦截存储 | 0/3 过；两页原文 A/B 都在、六个控件正被禁用 | 5/5 过；成功或拒写后原文可编辑、无禁用控件 |
| 第二位独立审查者 | 延长至 900 ms，确认两次点击完成时仍为“正在保存”，旧断言如期失败 | 普通 3/3；延长至 700 ms 另跑 1/1，四次点击返回后均仍在等待，此后才验证终态 |

[逐次目标用例输出](repeat-runs.log)；[独立跟踪及以下四种反例的完整输出](independent.log)。日志仅将临时机器路径改成占位符、清理行末空白。450/700/900 ms 都只用于诊断，未把 sleep 加入正式测试；样本频数不代表用户触发概率。

新测试先确认全新编辑表单的状态是空白，本页只有这一次提交，再等待以“本页已提交保存”或“未保存”开头的**当次**结果。不等待按钮变好来代替断言：到达终态后仍立即核对两页各自的标题、正文、可编辑性及表单控件。随后在新核对页读取存储，只接受一至两篇，逐一核对唯一 ID、对应编辑页核对链接及标题/正文。同篇陈旧编辑必须明确拒写，保留第二页未提交的源文和 TXT，JSON 仍是第一版已提交的正文。没有新增“无锁同时写入两篇一定都在”的保证，产品代码和数据格式均未改。

独立负对照只改临时副本，每一种都令新测试按预期报错（不是产品出现了四个故障）：

- 恢复控件时唯独让正文继续禁用：`isEditable()` 断言失败。
- 提交后清空正文：原文与当前输入不相等。
- 去掉同篇陈旧版本检查：得不到所需的“未保存”终态。
- 成功路径永远显示“正在保存”：得不到任何合法终态。后两项在反例副本中缩短等待上限至 5 秒，正式测试未改超时。

## 复跑

先按仓库 CI 安装上述 Playwright 及 Chromium。以下使用 Bash，在仓库根目录执行；`CHROMIUM_PATH` 为实际已安装的 Headless Shell 绝对路径。如使用各 Playwright 自带的 Chromium，可不设置对应环境变量。

```sh
D="$PWD/docs/assistant-evidence/round11-ci-fix"
ROOT=$(mktemp -d)
old=699d4f99a770e794c858046026d64518e97ee94e
fix=c8b22d55a5b392173fbc34d141b3d0823c4bd532
for pair in "old:$old" "frozen:$fix"; do
  name=${pair%%:*}; rev=${pair#*:}
  mkdir "$ROOT/$name"
  git archive "$rev" dist tests | tar -x -C "$ROOT/$name"
  ln -s "$PWD/node_modules" "$ROOT/$name/node_modules"
done
pattern='simultaneous distinct submissions'
one() { (cd "$ROOT/$1" && node "${@:2}" --test --test-name-pattern="$pattern" tests/app.test.browser.cjs); }
for i in {1..10}; do one old; done
for i in {1..3};  do one old --require "$D/delay.cjs"; done     # 预期失败
for i in {1..15}; do one frozen; done
for i in {1..5};  do one frozen --require "$D/delay.cjs"; done

python -B "$D/independent-fixtures.py" "$ROOT"
one controlled                         # 900 ms，旧测试预期失败
for i in {1..3}; do one frozen; done
one frozen-delay                       # 700 ms，新测试应通过
for kind in stuck textloss badbase neverterminal; do one "frozen-$kind"; done  # 四次预期失败
```

完整套件不加载上述任何探针或故障副本，按下面次序串行运行（有显式浏览器路径时把 Python 变量指向同一可执行文件）：

```sh
cd "$ROOT/frozen"
if [ -n "${CHROMIUM_PATH:-}" ]; then export CHROMIUM_EXECUTABLE="$CHROMIUM_PATH"; fi
for f in dist/{app,article-backup,article-studio,wall}.js; do node --check "$f" || exit 1; done
node --test --test-concurrency=1 tests/*.test.cjs &&
python -B tests/browser_smoke.py &&
node --test --test-concurrency=1 tests/app.test.browser.cjs
```

冻结测试文件 SHA-256 为 `ae891b2b9526359280c53e8007f1e10d8ebe0830ec6fca2d641a8ecd3ff0aad9`，旧文件为 `be1b33be0652f35a6279c01a74dc1624650551a53973910babf901e261f63626`。本机复验与 GitHub Actions、Windows 或其他浏览器验收是不同证据。

**完整本地结果：129/129 全过，0 跳过。** 四个产品 JavaScript 入口通过语法检查；随后是 [Node 单元 54/54](full-unit.log) → [Python 真实浏览器 6/6](full-python.log) → [Node 真实浏览器 69/69](full-browser.log)。完整运行前后均核对同一测试文件哈希。此结果针对上面的修复提交，不表示已验证新的远端 CI。

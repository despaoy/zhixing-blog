const { test } = require('node:test');
const assert = require('node:assert/strict');
globalThis.markdownit = require('../dist/vendor/markdown-it.min.js');
globalThis.katex = require('../dist/vendor/katex.min.js');
globalThis.Prism = require('../dist/vendor/prism-notes.min.js');
require('../dist/note-render.js');
const render = globalThis.ZXNote.render;

test('currency, escaped dollars and code spans do not become formula delimiters', () => {
  const html = render('价格 $5 和 $10；\\$x\\$；未完成 $n + `literal $a$`，再写 $b_{1}$。');
  assert.equal((html.match(/<math\b/g) || []).length, 1);
  assert.match(html, /\$5 和 \$10；\$x\$；未完成 \$n \+ <code>literal \$a\$<\/code>/);
  assert.match(html, /annotation encoding="application\/x-tex">b_\{1\}/);
});

test('code fences, indented blocks, and unsupported languages preserve code text', () => {
  for (const source of ['~~~python\na = "$z$"\n~~~','    $z$','```other\n$z$ <data>\n```']) {
    const html = render(source);
    assert.match(html, /<pre><code/);
    assert.match(html, /\$z\$/);
    assert.doesNotMatch(html, /<math\b|<data>/);
  }
});

test('unclosed display, invalid TeX and denied commands show source, not partial math', () => {
  const html = render('$$\nx_{1}\n```python\na = "$z$"\n```\n\n坏 $\\Unrecognized{q}$，好 $n^2$。');
  assert.match(html, /\$\$\nx_\{1\}<\/div><pre>/);
  assert.match(html, /\$\\Unrecognized\{q\}\$/);
  assert.equal((html.match(/<math\b/g)||[]).length, 1);
  const denied = '$\\includegraphics{https://media.example.invalid/p}$';
  assert.ok(render(denied).includes(denied));
});

test('plain-text limits bound typesetting but keep the original available', () => {
  assert.throws(() => render('文'.repeat(128*1024+1)), RangeError);
  const html = render(Array.from({length:129}, () => '$x$').join('，'));
  assert.equal((html.match(/<math\b/g)||[]).length, 128);
  assert.match(html, /class="math-inline math-source"/);
  assert.equal((render('$x$').match(/<math\b/g)||[]).length, 1); // fresh per note
});

test('link destinations and fence info never become arbitrary attributes', () => {
  const html = render('[网页](https://example.invalid) [非网页](javascript:void(0))\n\n```constructor irrelevant\n<sample>\n```');
  assert.match(html, /href="https:\/\/example.invalid"/);
  assert.doesNotMatch(html, /href="javascript:|class="language-constructor"|<sample>/);
});

test('multiline Markdown code spans win over interior display delimiters', () => {
  const code = render('`price\n$$\nx_1\n$$\nnext`');
  assert.match(code, /<code>price \$\$ x_1 \$\$ next<\/code>/);
  assert.doesNotMatch(code, /<math\b/);
  assert.match(render('紧接上一行\n$$\nx_1\n$$\n继续'), /class="math-block".*?<math\b/);
});

test('unfinished TeX escapes stay literal without consuming code or following emphasis', () => {
  const html = render('未写完 $\\left\\{x_i\\right\\}；`$z$` 和 **后文**，成本 $5。');
  assert.ok(html.includes('$\\left\\{x_i\\right\\}；<code>$z$</code> 和 <strong>后文</strong>'));
  assert.doesNotMatch(html, /<math\b/);
});

test('standalone display arithmetic wins over list markers; currency does not steal a math opener', () => {
  const html = render('减免 $2.50，$n$ 个样本。\n$$\nL = a\n+ b\n- c\n$$');
  assert.equal((html.match(/<math\b/g)||[]).length, 2);
  assert.match(html, /减免 \$2\.50，<span class="math-inline"/);
  assert.match(html, /application\/x-tex">n<\/annotation>/);
  assert.match(html, /application\/x-tex">L = a\n\+ b\n- c<\/annotation>/);
  assert.doesNotMatch(html, /<[uo]l>/);
  const incomplete = render('未完成 $a，后面是$b$。');
  assert.match(incomplete, /\$a，后面是<span class="math-inline"/);
  assert.match(incomplete, /application\/x-tex">b<\/annotation>/);
  assert.match(render('$$\nx_{1}\n- 恢复列表'), /math-source.*?\$\$\nx_\{1\}<\/div><ul>/s);
});

test('repeated Markdown-code probes share one per-note budget, reset on the next render', () => {
  const row = '实验用 `mean` 记录均值\n$$\nL=a+b\n$$\n';
  assert.throws(() => render(row.repeat(480)),RangeError);
  assert.match(render(row),/<math\b/);
});

test('per-render budget explanations distinguish eligible formulas, per-block highlighting, and whole-note fallback', () => {
  const info = source => { const feedback={}; render(source,feedback); return feedback; };
  const good='$x$', bad=String.raw`$\unknownTestMacro{x}$`, oversized='$'+'x'.repeat(4097)+'$';
  const formulas=Array(128).fill(good).join('，');
  assert.deepEqual(info(bad),{});
  assert.deepEqual(Object.keys(info(oversized)),['longMath']);
  assert.deepEqual(Object.keys(info(oversized+'，'+formulas)),['longMath']); // too-long formula does not consume a slot
  assert.deepEqual(Object.keys(info(formulas+'，'+good)),['math']);
  const block=(lang,n)=>'```'+lang+'\n'+'x'.repeat(n-1)+'\n```';
  assert.deepEqual(info([block('js',12000),block('js',12000),block('other',12001)].join('\n')),{});
  assert.deepEqual(Object.keys(info(block('js',12001))),['code']);
  const fb={};assert.throws(()=>render('文'.repeat(131073),fb),RangeError);assert.match(fb.whole,/131072/);
  const scan={};assert.throws(()=>render('实验用 `mean` 记录均值\n$$\nL=a+b\n$$\n'.repeat(480),scan),RangeError);
  assert.match(scan.whole,/扫描上限/);
});

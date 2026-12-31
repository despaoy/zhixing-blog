# 正文渲染：本地第三方文件

仅分发用于静态页面的浏览器构建，无需 npm install，无 CDN、远程字体、worker 或自动加载语言插件。

| 本地文件 | npm 包和对应包内路径（固定版本） | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| markdown-it.min.js | [markdown-it 15.3.0](https://registry.npmjs.org/markdown-it/-/markdown-it-15.3.0.tgz)：`dist/browser/markdown-it.umd.min.js`，原样复制 | 105632 | `d8cd5e99cbd1d729ca6baf67f749bccf02dcddd3e894edb7b4b302c6c45f8224` |
| katex.min.js | [katex 0.19.6](https://registry.npmjs.org/katex/-/katex-0.19.6.tgz)：`dist/katex.min.js`，原样复制，不分发字体或 CSS，只输出 MathML | 273280 | `44911655bc66ff7c0e5c0b9b60b6cc9a8f53aafee64c7e3398da672d306c5cf8` |
| prism-notes.min.js | [prismjs 1.30.0](https://registry.npmjs.org/prismjs/-/prismjs-1.30.0.tgz)：顺序拼接 `components/prism-{core,clike,javascript,python,json}.min.js`，文件之间插入单个 LF | 15346 | `04c4ae94bddf77a0e344789e21db26c0d8ddfcd133d38657324fa6993e794f5f` |

这三个运行时脚本共 394258 字节（约 385 KiB，未计传输压缩）。上游三个包均使用 MIT 许可证，见 [markdown-it](licenses/markdown-it.txt)、[KaTeX](licenses/katex.txt)、[Prism](licenses/prismjs.txt)。

markdown-it 的浏览器包另内嵌 [mdurl 2.1.0](licenses/mdurl.txt)（MIT，含 Node/Joyent 声明）、[uc.micro 3.0.0](licenses/uc.micro.txt)（MIT）、[entities 8.1.0](licenses/entities.txt)（BSD-2-Clause）、[linkify-it 6.1.2](licenses/linkify-it.txt)（MIT）、[punycode.js 2.3.1](licenses/punycode.js.txt)（MIT）。版本依据 [15.3.0 的上游锁文件](https://github.com/markdown-it/markdown-it/blob/15.3.0/package-lock.json)及该构建的源码映射；许可文本均取自相应 npm 包。

维护时下载固定 tarball、对照 npm `dist.integrity` 验证后再替换上述文件，保留许可证，同时运行渲染与浏览器测试。当前三份 tarball 的 SHA-512（SRI）：

- markdown-it: `sha512-phuQb7yf3trNLSuYOVjh21ELavvwouTD9jFqxvgY4VzYdWbcv0v2icOe4ewmcmTvl4phVxDFJorfIZBa7mMjlQ==`
- katex: `sha512-qGzJuAhb7s45cptNaUWwvDN2gPbsYpCcC5TfJDQGtPPCu4JJAAu15ajiBQUGbSODpgu1ZjDDPJoUEVtAONPdCw==`
- prismjs: `sha512-DEvV2ZF2r2/63V+tK8hQvrR2ZGn10srHbXviTlcv7Kpzw8jWiNTqbVgjO3IY8RxrrOUF8VPMQQFysYYYv0YZxw==`

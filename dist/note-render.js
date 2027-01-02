// Rendering is derived, never persisted. All three libraries are local, pinned assets.
(() => {
  "use strict";
  const MAX_RICH_BODY = 128 * 1024; // UTF-16 units; larger notes remain readable/editable as source.
  const MAX_TEX = 4096, MAX_MATH_PER_NOTE = 128, MAX_HIGHLIGHT = 12000;
  const languages = new Map([["python","python"],["py","python"],["javascript","javascript"],["js","javascript"],["json","json"]]);
  let parser;
  // Shared across the entire render, not reset per formula/paragraph. Count
  // delimiter lookahead and repeated inline-code probes before parsing them.
  const MAX_SCAN = 96 * 1024;
  function spend(state, chars) {
    if ((state.env.scanLeft -= chars) < 0) {
      state.env.feedback.whole = "公式或代码标记较复杂，已达到扫描上限。整篇显示纯文本原文，正文未截断。";
      throw new RangeError("Use source view");
    }
  }

  // Markdown-it dispatches these rules at token boundaries, not over generated HTML.
  // A backtick span, indented code or fenced block is consumed by Markdown itself.
  function inlineMath(state, silent) {
    const { src, pos, posMax } = state;
    if (state.env.probeCode || src[pos] !== "$") return false;
    if (!src[pos + 1] || /[\s$]/u.test(src[pos + 1]) || src[pos - 1] === "$") return false;
    let end = pos + 1;
    for (; end < posMax; end++) {
      spend(state,1);
      const char = src[end];
      if (char === "\n" || char === "`") break; // never pair across a line or inline code
      if (char === "\\" && src[end + 1] && /[\\$]/.test(src[end + 1])) { end++; continue; }
      if (char !== "$") continue;
      if (/\s/u.test(src[end - 1]) || /[0-9$]/.test(src[end + 1] || "")) break;
      const between = src.slice(pos + 1, end);
      // Chinese prose can abut a real opener without an ASCII space:
      // "$2.50，$n$" or "$a，后面是$b$". Prefer the fresh TeX opener to
      // treating unbraced prose as part of the previous expression. A
      // completed \\text{…} is unaffected.
      const plainTail = between.slice(1 + Math.max(between.lastIndexOf("{"),between.lastIndexOf("}")));
      if (/[，。；：！？、\p{Script=Han}]/u.test(plainTail) && /[a-zA-Z0-9\\{]/.test(src[end + 1] || "")) break;
      if (!silent) {
        const token = state.push("note_math", "", 0);
        token.content = between;
        token.meta = { raw: src.slice(pos, end + 1), display: false };
      }
      state.pos = end + 1;
      return true;
    }
    // An unfinished TeX-like expression is literal, including \\{ and subscripts.
    // Stop before prose punctuation/formatting, a code span or a new math opener.
    // Ordinary unmatched money signs still follow normal Markdown rules.
    const tail = src.slice(pos, end);
    if (/^\$(?:\\|[a-zA-Z0-9]+[_^{]|[_^{])/.test(tail)) {
      const literal = tail.split(/[，。；！？]|(?=\s(?:\*\*|__|!?\[))/, 1)[0];
      if (!silent) state.pending += literal;
      state.pos = pos + literal.length;
      return true;
    }
    return false;
  }

  // Only needed when a prospective display interrupts prose containing backticks.
  // Ask the same Markdown parser which delimiter lines are inside an actual
  // code span. Cache once per paragraph; do not guess by counting backticks.
  const guarded = new WeakMap();
  function lineInCodeSpan(state, line, end) {
    if (state.parentType !== "paragraph") return false;
    const from = state.line, hit = guarded.get(state);
    if (hit?.from === from && hit.end === end) return hit.lines.has(line);
    spend(state,state.bMarks[line] - state.bMarks[from]);
    if (!state.getLines(from, line, state.blkIndent, false).includes("`")) return false;
    const parts = [], lines = new Set();
    for (let i = from; i < end && !state.isEmpty(i); i++) {
      spend(state,2 * (state.eMarks[i] - state.bMarks[i] + 1)); // inspect, then inline-parse
      const text = state.getLines(i, i + 1, state.blkIndent, false);
      if (i > from && /^\s*(?:`{3,}|~{3,})/.test(text)) break;
      // Core Markdown normalization already replaced source NULs, so these
      // temporary markers cannot collide with note text. Never render them.
      parts.push(text.trimStart().startsWith("$$") ? "\0" + i + "\0" + text : text);
    }
    const tokens = [];
    state.md.inline.parse(parts.join("\n"), state.md, {probeCode:true}, tokens);
    for (const token of tokens) if (token.type === "code_inline") {
      for (const m of token.content.matchAll(/\0(\d+)\0/g)) lines.add(Number(m[1]));
    }
    guarded.set(state, {from, end, lines});
    return lines.has(line);
  }

  function displayMath(state, start, end, silent) {
    const line = i => state.src.slice(state.bMarks[i] + state.tShift[i], state.eMarks[i]);
    if (state.sCount[start] - state.blkIndent >= 4 || !state.src.startsWith("$$",state.bMarks[start]+state.tShift[start])) return false;
    spend(state,state.eMarks[start] - state.bMarks[start] + 1);
    const first = line(start).trimEnd();
    if (silent) return !lineInCodeSpan(state, start, end);
    let next = start + 1, tex = null;
    let raw = first;
    if (first.length > 4 && first.endsWith("$$")) {
      tex = first.slice(2, -2);
    } else if (first === "$$") {
      let resume = null;
      while (next < end && !state.isEmpty(next) && state.sCount[next] >= state.blkIndent) {
        spend(state,state.eMarks[next] - state.bMarks[next] + 1);
        const value = line(next);
        if (value.trimEnd() === "$$") {
          tex = state.getLines(start + 1, next, state.blkIndent, false);
          next++;
          break;
        }
        // Never pair across code. List-looking lines such as "+ b" or "- c"
        // are legal TeX; use that recovery point only if no closer exists.
        if (value.includes("`") || /^(?:~{3,}|\$\$)/.test(value)) break;
        if (resume === null && /^(?:#{1,6}(?:\s|$)|>|[-*+]\s|\d+[.)]\s)/.test(value)) resume = next;
        next++;
      }
      if (tex === null && resume !== null) next = resume;
      raw = state.getLines(start, next, state.blkIndent, false);
    }
    const token = state.push("note_math", "", 0);
    token.block = true;
    token.content = tex || "";
    token.meta = { raw, display: true, incomplete: tex === null };
    token.map = [start, next];
    state.line = next;
    return true;
  }

  function syntaxParser() {
    const md = new globalThis.markdownit({ html: false, linkify: false, typographer: false, breaks: true });
    md.inline.ruler.before("escape", "note_math", inlineMath);
    md.block.ruler.after("fence", "note_math", displayMath, {alt:["paragraph","reference","blockquote","list"]});
    return md;
  }

  function makeParser() {
    const md = syntaxParser(), esc = md.utils.escapeHtml;
    globalThis.ZXBibliography?.install(md);
    // Only the public reader supplies this array. Bind real rendered headings
    // to the original source without parsing Markdown again or emitting IDs.
    md.renderer.rules.heading_open=(tokens,i,opts,env,self)=>{
      env.headingStarts?.push(tokens[i].map[0]);
      return self.renderToken(tokens,i,opts);
    };
    md.renderer.rules.note_math = (tokens, i, opts, env) => {
      const { content, meta } = tokens[i];
      const tag = tokens[i].block ? "div" : "span", cls = meta.display ? "math-block" : "math-inline";
      const available = !meta.incomplete && (typeof document === "undefined" || globalThis.CSS?.supports?.("math-style", "normal"));
      const eligible = available && content.length <= MAX_TEX;
      if (eligible && ++env.formulas <= MAX_MATH_PER_NOTE) {
        try {
          let denied = false;
          const html = globalThis.katex.renderToString(content, {
            output: "mathml", displayMode: meta.display, strict: "error",
            // Same deny-all policy as trust:false; remember denial to show full source.
            trust: () => { denied = true; return false; },
            throwOnError: true, maxExpand: 300, maxSize: 12
          });
          if (!denied) return `<${tag} class="${cls}">${html}</${tag}>`;
        } catch { /* Unsupported TeX or unavailable engine: keep the original delimiters. */ }
      } else if (eligible) {
        env.feedback.math = `本篇已用满 ${MAX_MATH_PER_NOTE} 次公式排版额度，后续公式显示源码。`;
      } else if (available && content.length > MAX_TEX) {
        env.feedback.longMath = `超过 ${MAX_TEX} 个 UTF-16 单元的单个公式显示源码，其余公式不受此长度限制影响。`;
      }
      return `<${tag} class="${cls} math-source" title="未排版，显示公式源码">${esc(meta.raw)}</${tag}>`;
    };
    // Do not load note-controlled media. Web references open only on explicit click.
    md.renderer.rules.image = (tokens, i) => `<span class="note-image">[图片：${esc(tokens[i].content || "未命名")}]</span>`;
    const safe = md.validateLink.bind(md);
    md.validateLink = url => /^(?:https?:\/\/|mailto:)/i.test(url) && safe(url);
    md.renderer.rules.link_open = (tokens, i, options, env, self) => {
      tokens[i].attrSet("rel", "noreferrer noopener nofollow");
      tokens[i].attrSet("target", "_blank");
      return self.renderToken(tokens, i, options);
    };
    // Only the public reader requests these payloads. Capture Markdown's actual
    // block content before HTML escaping and Prism (which normalizes NBSP).
    const indented = md.renderer.rules.code_block;
    md.renderer.rules.code_block = (tokens,i,opts,env,self) => {
      env.codeBlocks?.push(tokens[i].content);
      return indented(tokens,i,opts,env,self);
    };
    md.renderer.rules.fence = (tokens, i, opts, env) => {
      const { info, content } = tokens[i];
      env.codeBlocks?.push(content);
      const language = languages.get(info.trim().split(/\s+/, 1)[0].toLowerCase());
      let html = esc(content);
      if (language && content.length <= MAX_HIGHLIGHT) {
        try {
          const prism = globalThis.Prism;
          html = prism.highlight(content, prism.languages[language], language);
        } catch { /* Plain escaped code is a complete, usable fallback. */ }
      } else if (language) {
        env.feedback.code = `超过 ${MAX_HIGHLIGHT} 个 UTF-16 单元的代码块不加高亮，代码完整保留。`;
      }
      // Neither the info string nor note code is used as raw markup.
      return `<pre><code${language ? ` class="language-${language}"` : ""}>${html}</code></pre>\n`;
    };
    md.renderer.rules.table_open = () => '<div class="note-table"><table>';
    md.renderer.rules.table_close = () => '</table></div>\n';
    return md;
  }

  globalThis.ZXNote = Object.freeze({
    // A fresh local tokenizer, never the renderer or its URL policy.
    syntaxParser,
    render(source, feedback = {}, headingStarts, codeBlocks, bibliography) {
      if (source.length > MAX_RICH_BODY) {
        feedback.whole = `正文超过排版上限（${MAX_RICH_BODY} 个 UTF-16 单元），整篇显示纯文本原文，未截断。缩短后会重新尝试排版。`;
        throw new RangeError("Use source view");
      }
      parser ||= makeParser();
      return parser.render(source, { formulas: 0, scanLeft: MAX_SCAN, feedback, headingStarts, codeBlocks,
        bibliography:source.includes("{{")?bibliography:undefined });
    }
  });
})();

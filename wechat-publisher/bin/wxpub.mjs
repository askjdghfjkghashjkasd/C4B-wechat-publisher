#!/usr/bin/env node
// wechat-publisher：确定性 Markdown → 微信公众号富文本
// 设计约束（都是踩过的坑，不是审美偏好）：
// 1) 只用内联样式：微信编辑器会剥掉 <style>/<script>/class，外部样式表一律失效。
// 2) 正文不保留外链：公众号正文禁止跳转外链，因此链接降级为「正文锚点 + 文末脚注」。
// 3) 确定性：同输入同输出，便于测试与 diff。
import fs from 'node:fs';
import path from 'node:path';

export const THEME = {
  wrap: 'margin:0 auto;padding:8px 4px;max-width:677px;font-size:16px;line-height:1.75;color:#2b2b2b;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif;word-break:break-word;',
  h1: 'margin:32px 0 16px;font-size:22px;font-weight:700;line-height:1.4;color:#141414;',
  h2: 'margin:28px 0 14px;padding-left:10px;border-left:4px solid #2f6fed;font-size:19px;font-weight:700;line-height:1.4;color:#141414;',
  h3: 'margin:22px 0 12px;font-size:17px;font-weight:700;line-height:1.4;color:#141414;',
  h4: 'margin:18px 0 10px;font-size:16px;font-weight:700;color:#141414;',
  p: 'margin:0 0 16px;',
  strong: 'font-weight:700;color:#141414;',
  em: 'font-style:italic;',
  code: 'padding:2px 5px;border-radius:4px;background:#f2f3f5;font-size:14px;font-family:Menlo,Consolas,monospace;color:#c7254e;',
  pre: 'margin:0 0 16px;padding:14px 16px;border-radius:8px;background:#1f2430;color:#e6e6e6;font-size:13px;line-height:1.6;overflow-x:auto;white-space:pre;',
  quote: 'margin:0 0 16px;padding:12px 16px;border-left:4px solid #d9dde3;background:#f7f8fa;color:#5a6270;',
  ul: 'margin:0 0 16px;padding-left:22px;',
  li: 'margin:0 0 8px;',
  hr: 'margin:28px 0;border:none;border-top:1px solid #e6e8eb;',
  table: 'margin:0 0 16px;width:100%;border-collapse:collapse;font-size:14px;',
  th: 'padding:8px 10px;border:1px solid #e6e8eb;background:#f5f7fa;text-align:left;font-weight:700;',
  td: 'padding:8px 10px;border:1px solid #e6e8eb;',
  img: 'max-width:100%;display:block;margin:0 auto 6px;border-radius:6px;',
  caption: 'margin:0 0 18px;text-align:center;font-size:13px;color:#8a9099;',
  footnotes: 'margin:28px 0 0;padding-top:12px;border-top:1px solid #e6e8eb;font-size:13px;line-height:1.9;color:#7a8290;',
  sup: 'font-size:12px;color:#2f6fed;',
};

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function createRenderer() {
  const footnotes = [];

  function inline(text) {
    let s = escapeHtml(text);
    s = s.replace(/`([^`]+)`/g, (_, c) => `<code style="${THEME.code}">${c}</code>`);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) =>
      `<img style="${THEME.img}" src="${src}" alt="${alt}">`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
      footnotes.push({ label, url });
      return `${label}<sup style="${THEME.sup}">[${footnotes.length}]</sup>`;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, (_, t) => `<strong style="${THEME.strong}">${t}</strong>`);
    s = s.replace(/(^|[\s（(])\*([^*\n]+)\*/g, (_, pre, t) => `${pre}<em style="${THEME.em}">${t}</em>`);
    return s;
  }

  return { inline, footnotes };
}

export function renderMarkdown(md) {
  const { inline, footnotes } = createRenderer();
  const lines = String(md).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    // 代码块
    if (/^```/.test(line)) {
      const lang = line.slice(3).trim();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre style="${THEME.pre}" data-lang="${escapeHtml(lang)}"><code>${escapeHtml(buf.join('\n'))}</code></pre>`);
      continue;
    }

    // 标题
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const lv = h[1].length;
      out.push(`<h${lv} style="${THEME['h' + lv]}">${inline(h[2])}</h${lv}>`);
      i++;
      continue;
    }

    // 分隔线
    if (/^(---|\*\*\*)\s*$/.test(line)) { out.push(`<hr style="${THEME.hr}">`); i++; continue; }

    // 表格
    if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const cells = (l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const body = [];
      while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim()) body.push(cells(lines[i++]));
      out.push(`<table style="${THEME.table}"><thead><tr>${head.map((c) => `<th style="${THEME.th}">${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td style="${THEME.td}">${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }

    // 引用
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote style="${THEME.quote}">${inline(buf.join(' '))}</blockquote>`);
      continue;
    }

    // 列表
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag} style="${THEME.ul}">${items.map((t) => `<li style="${THEME.li}">${inline(t)}</li>`).join('')}</${tag}>`);
      continue;
    }

    // 段落
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>|\s*([-*]|\d+\.)\s|---)/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { buf.push(lines[i++]); }
    out.push(`<p style="${THEME.p}">${inline(buf.join(' '))}</p>`);
  }

  if (footnotes.length) {
    out.push(`<div style="${THEME.footnotes}"><p style="margin:0 0 6px;font-weight:700;color:#5a6270;">参考链接</p>${footnotes.map((f, k) => `<p style="margin:0;">[${k + 1}] ${escapeHtml(f.label)}：${escapeHtml(f.url)}</p>`).join('')}</div>`);
  }

  return {
    body: out.join('\n'),
    stats: {
      headings: out.filter((l) => /^<h[1-4]/.test(l)).length,
      paragraphs: out.filter((l) => /^<p /.test(l)).length,
      listItems: (out.join('').match(/<li /g) || []).length,
      codeBlocks: out.filter((l) => /^<pre /.test(l)).length,
      tables: out.filter((l) => /^<table /.test(l)).length,
      images: (out.join('').match(/<img /g) || []).length,
      footnotes: footnotes.length,
      chars: out.join('').replace(/<[^>]+>/g, '').length,
    },
  };
}

export function renderDocument(md, opts = {}) {
  const { body, stats } = renderMarkdown(md);
  const title = opts.title || (String(md).match(/^#\s+(.*)$/m) || [, '未命名文章'])[1];
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#eef1f5;">
<div style="max-width:720px;margin:0 auto;padding:16px 8px 40px;">
<div style="background:#fff;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,.06);padding:20px 18px;">
<section id="wx-body" style="${THEME.wrap}">
${body}
</section>
<hr style="${THEME.hr}">
<button id="copy" style="display:block;width:100%;padding:12px;border:none;border-radius:8px;background:#2f6fed;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">复制正文到公众号编辑器</button>
<p id="hint" style="margin:10px 0 0;font-size:13px;color:#8a9099;text-align:center;">复制后到公众号后台正文区直接粘贴（Cmd/Ctrl+V），样式随内联属性一起带入。</p>
</div></div>
<script>
document.getElementById('copy').addEventListener('click', function () {
  var el = document.getElementById('wx-body');
  var html = el.innerHTML;
  function done() { document.getElementById('hint').textContent = '已复制 ' + html.length + ' 字符，去公众号后台粘贴即可。'; }
  if (navigator.clipboard && window.ClipboardItem) {
    var item = new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([el.innerText], { type: 'text/plain' }) });
    navigator.clipboard.write([item]).then(done, done);
  } else {
    var r = document.createRange(); r.selectNode(el);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('copy'); s.removeAllRanges(); done();
  }
});
</script>
</body></html>`;
  return { html, body, stats, title };
}

export function renderStats(stats) {
  return `标题 ${stats.headings} 个｜段落 ${stats.paragraphs} 段｜列表项 ${stats.listItems} 条｜代码块 ${stats.codeBlocks} 个｜表格 ${stats.tables} 个｜图片 ${stats.images} 张｜脚注 ${stats.footnotes} 条｜正文 ${stats.chars} 字符`;
}

const isMain = process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]));
if (isMain) {
  const [cmd, file, ...rest] = process.argv.slice(2);
  if (cmd === 'render' && file) {
    const md = fs.readFileSync(path.resolve(file), 'utf8');
    const outIdx = rest.indexOf('--out');
    const out = outIdx >= 0 ? rest[outIdx + 1] : file.replace(/\.md$/i, '') + '.wechat.html';
    const { html, stats } = renderDocument(md);
    fs.writeFileSync(path.resolve(out), html, 'utf8');
    console.log('已写出 ' + out);
    console.log(renderStats(stats));
  } else if (cmd === 'stats' && file) {
    fs.writeFileSync(path.resolve(file), fs.readFileSync(path.resolve(file), 'utf8'));
    const md = fs.readFileSync(path.resolve(file), 'utf8');
    console.log(renderStats(renderMarkdown(md).stats));
  } else {
    console.log('用法: wxpub render <article.md> [--out article.html] | wxpub stats <article.md>');
    process.exit(2);
  }
}

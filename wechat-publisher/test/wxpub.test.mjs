import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, renderDocument, renderStats, escapeHtml, THEME } from '../bin/wxpub.mjs';

const MD = `# 标题一

第一段，含 **加粗** 与 \`行内代码\`，还有[外链](https://example.com/a)。

## 二级标题

> 引用一句话。

- 列表项一
- 列表项二

1. 有序一
2. 有序二

\`\`\`js
const a = "<div>";
\`\`\`

| 指标 | 值 |
| --- | --- |
| 段落 | 3 |

---
`;

test('只用内联样式，不含 style 标签与 class', () => {
  const { html } = renderDocument(MD);
  assert.equal(/<style/i.test(html), false, '不应出现 <style> 标签');
  assert.equal(/\sclass=/.test(html), false, '不应出现 class 属性（会被微信剥离）');
  assert.ok(html.includes('style="margin:0 0 16px;"'), '段落应带内联样式');
});

test('标题按层级输出并带主题样式', () => {
  const { body } = renderMarkdown(MD);
  assert.ok(body.includes(`<h1 style="${THEME.h1}">标题一</h1>`), 'h1 应匹配主题');
  assert.ok(body.includes(`<h2 style="${THEME.h2}">二级标题</h2>`), 'h2 应匹配主题');
});

test('加粗与行内代码渲染', () => {
  const { body } = renderMarkdown(MD);
  assert.ok(body.includes('<strong style='), '应输出 strong');
  assert.ok(body.includes('<code style='), '应输出 code');
});

test('外链降级为脚注，正文不残留 href', () => {
  const { body } = renderMarkdown(MD);
  assert.equal(/href=/.test(body), false, '正文不应含 href（公众号禁止外链）');
  assert.ok(body.includes('<sup style='), '应输出上标锚点');
  assert.ok(body.includes('参考链接'), '应生成文末脚注区');
  assert.ok(body.includes('https://example.com/a'), '脚注应保留原始链接');
});

test('代码块转义 HTML 且保留原样文本', () => {
  const { body } = renderMarkdown(MD);
  assert.ok(body.includes('&lt;div&gt;'), '尖括号必须转义');
  assert.ok(body.includes('<pre style='), '应输出 pre');
});

test('表格输出 thead/tbody 与单元格样式', () => {
  const { body } = renderMarkdown(MD);
  assert.ok(body.includes('<thead>') && body.includes('<tbody>'), '表格结构完整');
  assert.ok(body.includes(`<th style="${THEME.th}">指标</th>`), '表头单元格样式');
  assert.ok(body.includes('>段落</td>'), '表体单元格内容');
});

test('无序与有序列表结构正确', () => {
  const { body } = renderMarkdown(MD);
  assert.ok(body.includes('<ul style=') && body.includes('<ol style='), '两种列表都渲染');
  assert.equal((body.match(/<li /g) || []).length, 4, '共 4 个列表项');
});

test('引用与分隔线渲染', () => {
  const { body } = renderMarkdown(MD);
  assert.ok(body.includes('<blockquote style='), '应输出 blockquote');
  assert.ok(body.includes('<hr style='), '应输出 hr');
});

test('渲染确定性：同输入两次输出完全一致', () => {
  const a = renderDocument(MD).html;
  const b = renderDocument(MD).html;
  assert.equal(a, b);
});

test('统计口径正确', () => {
  const { stats } = renderMarkdown(MD);
  assert.equal(stats.codeBlocks, 1);
  assert.equal(stats.tables, 1);
  assert.equal(stats.headings, 2);
  assert.equal(stats.footnotes, 1);
  assert.ok(stats.chars > 40, '正文字符数应大于 40');
  assert.ok(renderStats(stats).includes('脚注 1 条'));
});

test('转义函数处理引号与尖括号', () => {
  assert.equal(escapeHtml('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
});

test('标题缺失时使用兜底标题', () => {
  const { title } = renderDocument('普通一段话，没有一级标题。');
  assert.equal(title, '未命名文章');
});

test('图片输出内联样式与 alt', () => {
  const { body } = renderMarkdown('![架构图](./arch.png)');
  assert.ok(body.includes('<img style='), '应输出 img');
  assert.ok(body.includes('alt="架构图"'), '应保留 alt');
  assert.ok(body.includes(`src="./arch.png"`), '应保留 src');
});

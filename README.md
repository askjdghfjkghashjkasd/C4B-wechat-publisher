# C4B · 公众号文章生成（wechat-publisher）

把 Markdown 文章确定性渲染成可直接粘贴进微信公众号编辑器的富文本 HTML。

## 产出物

| 交付物 | 位置 |
| --- | --- |
| **wechat-publisher 技能** | `wechat-publisher/`（`SKILL.md` + `bin/wxpub.mjs` + `test/wxpub.test.mjs`） |
| **文章（源文件）** | `articles/wechat-pipeline.md` |
| **文章链接（在线可访问）** | https://askjdghfjkghashjkasd.github.io/C4B-wechat-publisher/articles/wechat-pipeline.wechat.html |
| **文章（发布版源文件）** | `articles/wechat-pipeline.wechat.html`（GitHub Pages 托管，打开即可一键复制正文） |
| **AI 日志** | `docs/AI日志.md` |
| **AAR** | `docs/AAR.md` |

## 快速开始

```bash
node wechat-publisher/bin/wxpub.mjs render articles/wechat-pipeline.md --out articles/wechat-pipeline.wechat.html
node wechat-publisher/bin/wxpub.mjs stats articles/wechat-pipeline.md
node --test wechat-publisher/test/
```

## 三条硬约束

1. 只输出内联样式——微信会剥离 `<style>` / `<script>` / `class`。
2. 正文不留 `href`——外链降级成上标锚点 + 文末脚注。
3. 图片只做占位——必须上传素材库后回填 `mmbiz.qpic.cn` 地址。

## 结构

```
wechat-publisher/
├── SKILL.md                 技能说明（何时用/怎么用/边界）
├── bin/wxpub.mjs            渲染器：解析 → 主题映射 → 内联渲染
└── test/wxpub.test.mjs      13 条测试（约束/正确/安全/稳定性）
articles/
├── wechat-pipeline.md       文章源文件
└── wechat-pipeline.wechat.html  渲染产物（带一键复制按钮）
docs/
├── AI日志.md
└── AAR.md
```

## 设计取舍

- **主题集中**：所有样式在 `THEME` 常量，改配色不碰解析逻辑。
- **先转义再包样式**：代码块顺序反了会撑爆结构，有专门测试守着。
- **677px 正文宽度**：对齐公众号正文容器，预览与手机换行基本一致。
- **零依赖、确定性**：同输入同输出，所以能写「两次渲染逐字节相等」的测试。
- **统计即自检**：输出标题/段落/列表/代码块/表格/图片/脚注/字符数，发稿前一眼过。

## 已知边界

不支持嵌套列表、表格合并单元格；脚注不是真超链接；只有一套主题；图片需人工上传素材库。
